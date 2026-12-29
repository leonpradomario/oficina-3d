// Lee las fuentes de cada lugar: archivos .md, carpetas y notas de Apple.
// Lo único que se escribe es la casilla de una tarea, y solo cuando la marcas en el mapa.
import { execFile } from "node:child_process";
import { readFile, readdir, realpath, stat, writeFile } from "node:fs/promises";
import { basename, join, relative, sep } from "node:path";
import { promisify } from "node:util";
import { placeBy, plain, slug } from "./config.mjs";
import { isoOf, parseDay, parsePlace, toggle } from "./parse.mjs";

const run = promisify(execFile), MAX_FILES = 300, MAX_BYTES = 1e6, NOTES_MS = 5 * 60_000;
const isMd = (f) => /\.(md|markdown)$/i.test(f);

// ---------- Notas de Apple ----------
// Las del iPhone llegan por iCloud a la app Notas de la Mac. Solo se leen las que nombra oficina.json.
const JXA = `function run(argv){const want=new Set(argv),N=Application("Notes"),bin=N.folders().filter(f=>/^(Recently Deleted|Eliminad[oa]s)/.test(f.name())).flatMap(f=>f.notes.id()),gone=new Set(bin);
const all=N.notes,name=all.name(),id=all.id(),at=all.modificationDate(),lock=all.passwordProtected(),seen={};
return JSON.stringify(name.map((title,i)=>({title,i,at:at[i].toISOString()})).filter(({title,i})=>want.has(title)&&!lock[i]&&!gone.has(id[i]))
.sort((a,b)=>a.at<b.at?1:-1).filter(({title})=>!seen[title]&&(seen[title]=1)).map(({title,i,at})=>({title,at,text:all.byId(id[i]).plaintext()})))}`;
export async function appleNotes(titles) {
  if (process.platform !== "darwin") throw new Error("Las notas de Apple solo se pueden leer en una Mac");
  const { stdout } = await run("osascript", ["-l", "JavaScript", "-e", JXA, ...titles], { timeout: 45000, maxBuffer: 2e7 });
  return JSON.parse(stdout);
}

// ---------- Archivos ----------
async function filesIn(dir, out = []) {
  for (const d of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (out.length >= MAX_FILES) break;
    if (d.name.startsWith(".") || d.name === "node_modules") continue;
    if (d.isDirectory()) await filesIn(join(dir, d.name), out); else if (d.isFile() && isMd(d.name)) out.push(join(dir, d.name));
  }
  return out;
}
async function expand(source) {
  const s = await stat(source.path);
  return s.isDirectory() ? filesIn(source.path) : [source.path];
}

// El ejemplo escribe sus fechas como {{+3}} (dentro de tres días) para no verse viejo nunca.
const DAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"], MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const fillDates = (text, now) => text.replace(/\{\{([+-]\d+)(\|iso)?\}\}/g, (_, k, iso) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Number(k)); return iso ? isoOf(d) : `${DAYS[d.getDay()]} ${d.getDate()}-${MONTHS[d.getMonth()]}`; });

export function makeReader(config, { sample = false, notes = appleNotes } = {}) {
  const ticks = new Map(); // en el ejemplo, lo marcado vive en memoria: la plantilla no se toca
  let kept = null;
  const show = (path) => relative(config.base, path).startsWith("..") ? path : relative(config.base, path).split(sep).join("/");

  async function open(path, now) {
    const s = await stat(path);
    if (s.size > MAX_BYTES) throw new Error("pesa más de 1 MB");
    let text = await readFile(path, "utf8");
    if (sample) { text = fillDates(text, now); for (const [id, done] of ticks) text = toggle(text, path, id, done) ?? text; }
    return { text, modified: sample ? +now : s.mtimeMs };
  }
  async function readNotes(titles, force) {
    if (!titles.length) return [];
    if (!force && kept && Date.now() - kept.at < NOTES_MS) return kept.list;
    const list = await notes(titles);
    kept = { at: Date.now(), list };
    return list;
  }

  return {
    async read(now, force) {
      const errors = [], lights = [], places = Object.fromEntries(config.places.map((p) => [p.id, []])), used = new Set();
      const fail = (label, e) => { errors.push(label); lights.push(false); console.error(label, String(e?.stderr || e?.message || e).slice(0, 200)); };
      const titles = [...new Set([config.today, ...config.places.flatMap((p) => p.sources)].filter((s) => s.kind === "note").map((s) => s.title))];
      const found = await readNotes(titles, force).catch((e) => { console.error("Notas de Apple", String(e.stderr || e.message).slice(0, 200)); return null; });
      const noteOf = (s) => { const n = found?.find((x) => x.title === s.title); if (!n) throw new Error(found ? "no hay una nota con ese título exacto" : "no pude leer las notas"); return n; };

      let day = null;
      if (config.today.kind === "file") used.add(plain(config.today.path));
      try {
        const n = config.today.kind === "note" ? noteOf(config.today) : null, f = n ? { text: n.text, modified: Date.parse(n.at) } : await open(config.today.path, now);
        day = parseDay(f.text, { file: config.today.path ?? `nota:${config.today.title}`, note: !!n, modified: f.modified, now, places: config.places });
        lights.push(true);
      } catch (e) { if (e.code === "ENOENT") day = { day: isoOf(now), tasks: [], none: [], missing: true }; else fail(config.today.label, e); }

      const add = async (id, path) => {
        if (used.has(plain(path))) return;
        used.add(plain(path));
        try { places[id].push(parsePlace((await open(path, now)).text, { file: path, now })); lights.push(true); } catch (e) { fail(show(path), e); }
      };
      for (const p of config.places) for (const s of p.sources) {
        if (s.kind === "note") { try { places[p.id].push(parsePlace(noteOf(s).text, { file: `nota:${s.title}`, note: true, now })); lights.push(true); } catch (e) { fail(s.label, e); } continue; }
        const files = await expand(s).catch((e) => { if (!s.optional || e.code !== "ENOENT") fail(s.label, e); return []; });
        for (const f of files) await add(p.id, f);
      }
      // Lo que está en recursos/ sin dueño se reparte por su nombre y su título; si no dice nada, va a Casa.
      const loose = (await filesIn(config.resources).catch(() => [])).filter((f) => !used.has(plain(f)) && !/^(leeme|readme)$/.test(slug(basename(f).replace(/\.\w+$/, ""))));
      for (const f of loose) {
        const text = await open(f, now).then((x) => x.text, () => "");
        await add(placeBy(`${relative(config.resources, f).replace(/[_/\\-]+/g, " ")} ${text.match(/^#\s+(.*)$/m)?.[1] ?? ""}`, config.places) ?? "casa", f);
      }
      return { at: now.toISOString(), day, places, errors, lights };
    },
    // `task` sale de la última lectura: nunca se escribe en un archivo que la oficina no leyó.
    async tick(task, done) {
      if (sample) { ticks.set(task.id, done); return true; }
      const path = await realpath(task.file), next = toggle(await readFile(path, "utf8"), task.file, task.id, done);
      if (next != null) await writeFile(path, next);
      return next != null;
    },
  };
}
