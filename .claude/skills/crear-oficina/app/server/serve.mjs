// Sirve la oficina solo en esta computadora (127.0.0.1).
//   node server/serve.mjs [carpeta de la oficina]     tu oficina
//   node server/serve.mjs --ejemplo                   la de muestra, con datos inventados
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildWorld } from "./boards.mjs";
import { claudeDesk, idFor, sampleDesk } from "./claude.mjs";
import { loadConfig, placeBy, plain } from "./config.mjs";
import { makeReader } from "./sources.mjs";

const APP = fileURLToPath(new URL("../", import.meta.url));
const SAMPLE_WORK = [{ id: "muestra00001", place: "proyectos", title: "Diseñar el soporte del sensor", state: "working" }, { id: "muestra00002", place: "estudio", title: "Resumen del capítulo 3", state: "waiting" }];

export async function startOffice({ base = resolve(APP, ".."), sample = false, port = 4180, notes, desk } = {}) {
  if (sample) base = join(APP, "ejemplo");
  const config = await loadConfig(base), reader = makeReader(config, { sample, notes }), STATE = join(base, ".estado.json");
  desk ??= sample ? sampleDesk(SAMPLE_WORK) : claudeDesk(config);
  // Lo marcado que no tiene casilla en un archivo (las notas de Apple). Solo huellas, nunca el texto.
  let marked = sample ? [] : await readFile(STATE, "utf8").then(JSON.parse).then((x) => (Array.isArray(x) ? x : []), () => []);
  let last = null;

  async function world(force) {
    const now = new Date();
    last = buildWorld(await reader.read(now, force), config, marked, now);
    const { tasks, ...view } = last;
    return { ...view, work: await work() };
  }
  const work = () => desk.list(new Set((last?.tasks ?? []).filter((t) => t.done).map((t) => t.id)));
  // Una escritura a la vez, para que dos marcas seguidas no se pisen.
  let queue = Promise.resolve();
  const mark = (id, done) => (queue = queue.catch(() => {}).then(async () => {
    await world();
    const task = last.tasks.find((t) => t.id === id);
    if (!task) return false;
    // La misma tarea puede estar en HOY y en el archivo de su lugar: se marcan las dos.
    const twins = last.tasks.filter((t) => t.id !== id && t.file && t.place === task.place && plain(t.text) === plain(task.text));
    for (const t of twins) await reader.tick(t, done);
    if (task.file) return reader.tick(task, done);
    marked = done ? [id, ...marked.filter((x) => x !== id)].slice(0, 300) : marked.filter((x) => x !== id);
    if (!sample) await writeFile(STATE, JSON.stringify(marked));
    return true;
  }));

  const page = async () => {
    const seen = { name: config.name, sample, spot: config.spot, places: config.places.map(({ id, name, about, color, helpers }) => ({ id, name, about, color, helpers })) };
    return (await readFile(join(APP, "dist", "index.html"), "utf8")).replace("/*CONFIG*/", () => JSON.stringify(seen).replaceAll("<", "\\u003c"));
  };
  const body = async (req) => { let s = ""; for await (const c of req) { s += c; if (s.length > 4000) throw new Error("muy largo"); } return JSON.parse(s); };

  const server = createServer(async (req, res) => {
    const send = (code, data, type = "application/json; charset=utf-8") => {
      res.writeHead(code, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "no-referrer" });
      res.end(typeof data === "string" ? data : JSON.stringify(data));
    };
    try {
      // Otra web abierta en el navegador no puede leer ni escribir aquí.
      const at = server.address().port;
      if (![`localhost:${at}`, `127.0.0.1:${at}`].includes(req.headers.host)) return send(403, { error: "host" });
      const { pathname, searchParams } = new URL(req.url, "http://localhost");
      if (req.method !== "GET" && !req.headers["content-type"]?.startsWith("application/json")) return send(415, { error: "tipo" });
      if (req.method === "GET" && pathname === "/") return send(200, await page(), "text/html; charset=utf-8");
      if (req.method === "GET" && pathname === "/api/world") return send(200, await world(searchParams.has("force")));
      if (req.method === "GET" && pathname === "/api/work") return send(200, await work());
      if (req.method === "POST" && pathname === "/api/claude") {
        const { id, place, text, plan } = await body(req);
        if (typeof text !== "string" || !text.trim()) return send(400, { error: "datos" });
        const known = last?.tasks.find((t) => t.id === id), at = place ?? placeBy(text, config.places) ?? "casa";
        if (!config.places.some((p) => p.id === at)) return send(400, { error: "datos" });
        const task = known ? { ...known, today: last.today.tasks.some((t) => t.id === id) } : { id: idFor(`${at}|${text}`), place: at, text: text.trim().slice(0, 400), plan: plan === true };
        await desk.open(task);
        return send(200, { place: task.place, work: await work() });
      }
      if (req.method === "POST" && pathname === "/api/return") return (await desk.back((await body(req)).id)) ? send(200, { ok: true }) : send(404, { error: "no existe" });
      if (req.method === "POST" && pathname === "/api/close") { desk.close((await body(req)).id); return send(200, await work()); }
      if (req.method === "POST" && pathname === "/api/mark") {
        const { id, done } = await body(req);
        if (typeof id !== "string" || typeof done !== "boolean") return send(400, { error: "datos" });
        return (await mark(id, done)) ? send(200, await world()) : send(404, { error: "no existe" });
      }
      send(404, { error: "no existe" });
    } catch (e) { console.error(e.message); send(500, { error: "falló" }); }
  });
  await new Promise((ok, no) => server.once("error", no).listen(port, "127.0.0.1", ok));
  return { server, config, url: `http://localhost:${server.address().port}` };
}

export async function main(args = process.argv.slice(2), base) {
  const sample = args.includes("--ejemplo"), k = args.indexOf("--puerto"), asked = k >= 0 ? Number(args[k + 1]) : null, folder = args.find((a, i) => !a.startsWith("--") && (k < 0 || i !== k + 1));
  if (asked != null && !(asked > 0 && asked < 65536)) { console.error("--puerto necesita un número, por ejemplo: --puerto 4200"); process.exit(1); }
  // Si el puerto está ocupado y no pediste uno, prueba con los siguientes.
  for (let port = asked ?? 4180; ; port++) {
    try {
      const { url, config } = await startOffice({ base: folder ? resolve(folder) : base, sample, port });
      return console.log(`${config.name}${sample ? " (datos de ejemplo)" : ""}: ${url}\nPara cerrarla, presiona Ctrl+C.`);
    } catch (e) {
      if (e.code === "EADDRINUSE" && asked == null && port < 4200) continue;
      console.error(e.code === "EADDRINUSE" ? `El puerto ${port} está ocupado. Prueba con otro: --puerto ${port + 1}` : e.message);
      process.exit(1);
    }
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
