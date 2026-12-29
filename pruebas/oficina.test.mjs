import test from "node:test";
import assert from "node:assert/strict";
import { appendFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { choosePlaces, create } from "../.claude/skills/crear-oficina/crear.mjs";
import { promptFor, readHead, readTail } from "../.claude/skills/crear-oficina/app/server/claude.mjs";
import { startOffice } from "../.claude/skills/crear-oficina/app/server/serve.mjs";

const quiet = { list: async () => [], open: async () => {}, back: async () => false, close() {} };
async function office(t, options = {}, start = {}) {
  const root = await mkdtemp(join(tmpdir(), "oficina-")), dest = join(root, "mi oficina");
  await create(dest, { nombre: "Prueba", lugares: "Casa, Trabajo=taller, Estudio", ...options });
  const boot = async () => {
    const o = await startOffice({ base: dest, port: 0, desk: quiet, ...start });
    t.after(() => o.server.close());
    const call = async (path, data) => { const r = await fetch(o.url + path, data && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) }); return { status: r.status, data: await r.json().catch(() => null) }; };
    return { ...o, call };
  };
  t.after(() => rm(root, { recursive: true, force: true }));
  return { root, dest, boot, put: (f, s) => writeFile(join(dest, "recursos", f), s), get: (f) => readFile(join(dest, "recursos", f), "utf8") };
}
const today = () => { const d = new Date(Date.now() - 4 * 36e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

test("elige edificios por el nombre y no repite", () => {
  assert.deepEqual(choosePlaces("Casa, Trabajo, Universidad, Gimnasio, Cosas").map((p) => p.edificio).slice(0, 4), ["casa", "taller", "estudio", "deporte"]);
  const all = choosePlaces("Uno, Dos, Tres, Cuatro").map((p) => p.edificio);
  assert.equal(new Set(all).size, 4);
});
test("recién creada: vacía, sin errores y lee solo de recursos/", async (t) => {
  const o = await office(t), { call } = await o.boot(), { data } = await call("/api/world");
  assert.deepEqual(data.errors, []);
  assert.equal(data.today.state, "empty");
  assert.equal(data.today.tasks.length, 0);
});
test("lee lo que se escribe en recursos/ y reparte lo que no tiene dueño", async (t) => {
  const o = await office(t), { call } = await o.boot();
  await o.put("HOY.md", `# ${today()}\n- [ ] Trabajo: Enviar el informe\n`);
  await o.put("estudio.md", "- [ ] Leer el capítulo 2\n");
  await o.put("examen de historia.md", "- [ ] Repasar fechas\n");
  await o.put("cosas.md", "- [ ] Regar las plantas\n");
  await mkdir(join(o.dest, "recursos", "trabajo")); await o.put("trabajo/marzo.md", "- [ ] Cerrar el mes\n");
  const { data } = await call("/api/world"), of = (id) => data.boards[id].blocks.filter((b) => b.kind === "todo").flatMap((b) => b.items.map((i) => i.text));
  assert.equal(data.today.say, "Hoy manda: Enviar el informe.");
  assert.deepEqual(of("estudio"), ["Leer el capítulo 2", "Repasar fechas"]);
  assert.deepEqual(of("casa"), ["Regar las plantas"]);
  assert.deepEqual(of("taller"), ["Cerrar el mes"]);
});
test("marcar una tarea escribe la casilla y se puede deshacer", async (t) => {
  const o = await office(t), { call } = await o.boot(), before = `# ${today()}\n- [ ] Trabajo: Enviar el informe\n- [ ] Estudio: Leer\n`;
  await o.put("HOY.md", before);
  const id = (await call("/api/world")).data.today.tasks[0].id;
  const [a] = await Promise.all([call("/api/mark", { id, done: true }), call("/api/world")]);
  assert.equal(a.data.today.tasks[0].done, true);
  assert.equal(await o.get("HOY.md"), before.replace("[ ] Trabajo", "[x] Trabajo"));
  await call("/api/mark", { id, done: false });
  assert.equal(await o.get("HOY.md"), before);
  assert.equal((await call("/api/mark", { id: "nada", done: true })).status, 404);
});
test("una tarea que está en HOY y en su lugar se marca en los dos", async (t) => {
  const o = await office(t), { call } = await o.boot();
  await o.put("HOY.md", `# ${today()}\n- [ ] Estudio: Leer el capítulo 2 — en la noche\n`); await o.put("estudio.md", "- [ ] leer el capitulo 2 · 31-dic\n- [ ] Leer el capítulo 3\n");
  await call("/api/mark", { id: (await call("/api/world")).data.today.tasks[0].id, done: true });
  assert.equal(await o.get("estudio.md"), "- [x] leer el capitulo 2 · 31-dic\n- [ ] Leer el capítulo 3\n");
  assert.match(await o.get("HOY.md"), /\[x\] Estudio/);
});
test("fuentes propias: otra carpeta, y una que falta se avisa sin tumbar lo demás", async (t) => {
  const o = await office(t), mine = join(o.root, "mis notas");
  await mkdir(mine); await writeFile(join(mine, "a.md"), "- [ ] Tarea de afuera\n");
  const file = join(o.dest, "oficina.json"), raw = JSON.parse(await readFile(file, "utf8"));
  raw.lugares.find((p) => p.nombre === "Estudio").fuentes = [mine];
  raw.lugares.find((p) => p.nombre === "Trabajo").fuentes = ["no-existe.md"];
  await writeFile(file, JSON.stringify(raw));
  const { call } = await o.boot(), { data } = await call("/api/world");
  assert.deepEqual(data.errors, ["no-existe.md"]);
  assert.equal(data.boards.estudio.blocks[0].items[0].text, "Tarea de afuera");
  assert.ok(data.lights.includes(false));
});
test("notas de Apple: se leen por título y lo marcado se guarda aparte, sin su texto", async (t) => {
  const asked = [], notes = async (titles) => { asked.push(titles); return [{ title: "HOY", at: new Date().toISOString(), text: `HOY\n${today()}\nEstudio: leer algo privado` }]; };
  const o = await office(t, { hoy: "nota:HOY" }, { notes }), { call } = await o.boot(), task = (await call("/api/world")).data.today.tasks[0];
  assert.deepEqual(asked, [["HOY"]]);
  assert.equal(task.place, "estudio");
  await call("/api/mark", { id: task.id, done: true });
  const saved = await readFile(join(o.dest, ".estado.json"), "utf8");
  assert.ok(saved.includes(task.id) && !saved.includes("privado"));
  assert.equal((await (await o.boot()).call("/api/world")).data.today.tasks[0].done, true);
});
test("si las notas no se pueden leer, lo dice y sigue", async (t) => {
  const o = await office(t, { hoy: "nota:HOY" }, { notes: async () => { throw new Error("sin permiso"); } }), { call } = await o.boot(), { data } = await call("/api/world");
  assert.equal(data.today.state, "unread");
  assert.deepEqual(data.errors, ["la nota «HOY»"]);
});
test("no pisa carpetas con cosas; actualizar cambia solo la app", async (t) => {
  const o = await office(t);
  await assert.rejects(create(o.dest), /ya hay una oficina/);
  await assert.rejects(create(o.root), /no está vacía/);
  await o.put("estudio.md", "- [ ] Mío\n"); await appendFile(join(o.dest, "app", "server", "serve.mjs"), "\n// viejo");
  await create(o.dest, { actualizar: true });
  assert.equal(await o.get("estudio.md"), "- [ ] Mío\n");
  assert.ok(!(await readFile(join(o.dest, "app", "server", "serve.mjs"), "utf8")).endsWith("// viejo"));
});
test("el ejemplo tiene los ocho lugares con datos y no se modifica al marcar", async (t) => {
  const path = new URL("../.claude/skills/crear-oficina/app/ejemplo/recursos/HOY.md", import.meta.url), before = await readFile(path, "utf8");
  const o = await startOffice({ sample: true, port: 0 }); t.after(() => o.server.close());
  const get = async () => (await fetch(`${o.url}/api/world`)).json(), w = await get();
  assert.deepEqual(w.errors, []);
  assert.equal(Object.keys(w.boards).length, 8);
  assert.equal(w.today.state, "today"); assert.equal(w.today.tasks.length, 7);
  for (const [id, b] of Object.entries(w.boards)) assert.ok(b.blocks.length && !b.blocks.some((x) => x.kind === "empty"), id);
  assert.ok(!JSON.stringify(w).includes("{{"));
  const r = await fetch(`${o.url}/api/mark`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: w.today.tasks[0].id, done: true }) });
  assert.equal((await r.json()).today.tasks[0].done, true);
  assert.equal(await readFile(path, "utf8"), before);
});
test("solo responde a esta computadora y a su propia página", async (t) => {
  const o = await office(t, { nombre: "</script><b>x" }), { url, server } = await o.boot(), port = server.address().port;
  assert.equal(server.address().address, "127.0.0.1");
  const status = (headers) => new Promise((ok, no) => request({ port, host: "127.0.0.1", path: "/api/world", headers }, (r) => { r.resume(); ok(r.statusCode); }).on("error", no).end());
  assert.equal(await status({ host: "malo.example" }), 403);
  assert.equal((await fetch(`${url}/api/mark`, { method: "POST", body: "{}" })).status, 415);
  const html = await (await fetch(url)).text();
  assert.ok(!html.includes("</script><b>x"));
});
test("un enlace que se muerde la cola no cuelga la lectura", async (t) => {
  const o = await office(t); await symlink(join(o.dest, "recursos"), join(o.dest, "recursos", "vuelta"));
  const { call } = await o.boot(); assert.equal((await call("/api/world")).status, 200);
});
test("el pedido lleva su seña y se reconoce en el registro de Claude Code", async (t) => {
  const o = await office(t), { config } = await o.boot(), text = promptFor({ id: "abc123def456", place: "estudio", text: "Leer", note: "cap. 2", today: true }, config);
  assert.match(text, /^Oficina · Estudio: Leer\nDetalle: cap\. 2\n\n/);
  assert.match(text, /recursos\/estudio\.md/);
  const line = JSON.stringify({ type: "user", message: { content: text } });
  assert.deepEqual(readHead(line), { place: "estudio", id: "abc123def456", title: "Leer" });
  assert.equal(readHead(JSON.stringify({ type: "user", message: { content: "hola" } })), false);
  assert.equal(readTail(JSON.stringify({ type: "assistant", message: { stop_reason: "end_turn" } }), 0), "waiting");
  assert.equal(readTail(line, 0), "working");
  assert.match(promptFor({ id: "abc123def456", place: "casa", text: "definir mi día", plan: true }, config), /escribe recursos\/HOY\.md así/);
});
