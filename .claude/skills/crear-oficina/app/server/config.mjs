// Lee oficina.json: qué lugares hay y de dónde sale la información de cada uno.
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

// Cada edificio tiene su terreno en el mapa, así que se usa una sola vez.
export const BUILDINGS = {
  casa: { name: "Casa", about: "Aquí vive Claude: quién trabaja y qué viene en los próximos días.", words: ["casa", "familia", "compras", "pagos", "dinero"], helpers: 0 },
  taller: { name: "Taller", about: "El trabajo de todos los días.", words: ["taller", "trabajo", "turno", "oficina", "jefe"], helpers: 3 },
  contenido: { name: "Contenido", about: "Videos, redes y todo lo que publicas.", words: ["contenido", "video", "redes", "publicar", "grabar", "editar", "guion", "post"], helpers: 2 },
  proyectos: { name: "Proyectos", about: "Lo que construyes por tu cuenta.", words: ["proyecto", "app", "robot", "prototipo", "codigo", "impresion 3d"], helpers: 2 },
  clientes: { name: "Clientes", about: "Reuniones, propuestas y cobros.", words: ["cliente", "cotizacion", "propuesta", "reunion", "factura", "cobrar"], helpers: 1 },
  estudio: { name: "Estudio", about: "Cursos, exámenes y lecturas.", words: ["estudio", "estudiar", "curso", "examen", "clase", "universidad", "colegio", "tesis", "idioma", "leer", "libro", "tarea"], helpers: 1 },
  deporte: { name: "Deporte", about: "Entrenamientos y carreras.", words: ["deporte", "gym", "gimnasio", "correr", "nadar", "entrenar", "carrera"], helpers: 0 },
  servidor: { name: "Servidor", about: "Tu computadora y lo que corre en ella.", words: ["servidor", "respaldo", "computadora", "laptop", "linux"], helpers: 0 },
};

export const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const slug = (s) => plain(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]).filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim());

// «nota:HOY», «~/Notas», «recursos/estudio.md» → qué es y dónde está.
export function sourceOf(text, base) {
  const note = text.match(/^nota:\s*(.+)$/i);
  if (note) return { kind: "note", title: note[1].trim(), label: `la nota «${note[1].trim()}»` };
  return { kind: "file", path: resolve(base, text.replace(/^~(?=$|[/\\])/, homedir())), label: text };
}

export function readConfig(raw, base) {
  const bad = (why) => { throw new Error(`oficina.json: ${why}`); };
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) bad("tiene que ser un objeto { … }");
  const wanted = raw.lugares ?? Object.keys(BUILDINGS).map((edificio) => ({ edificio }));
  if (!Array.isArray(wanted) || !wanted.length) bad("«lugares» tiene que ser una lista con al menos un lugar");
  const places = wanted.map((p) => {
    const kind = Object.hasOwn(BUILDINGS, p?.edificio ?? "") && BUILDINGS[p.edificio];
    if (!kind) bad(`no existe el edificio «${p?.edificio}». Hay: ${Object.keys(BUILDINGS).join(", ")}`);
    if (p.color != null && !/^#[0-9a-f]{6}$/i.test(p.color)) bad(`el color de «${p.nombre ?? p.edificio}» va así: "#3f8f5f"`);
    const name = String(p.nombre ?? kind.name).trim() || kind.name, own = list(p.fuentes);
    // Un edificio con otro nombre («Música» en el de contenido) no hereda palabras que no le tocan.
    const fits = [kind.name, ...kind.words].some((w) => plain(name).includes(plain(w)));
    return {
      id: p.edificio, name, about: String(p.descripcion ?? (fits ? kind.about : "")), color: p.color ?? null, helpers: list(p.ayudantes).slice(0, kind.helpers),
      words: [name, ...(p.palabras ? list(p.palabras) : fits ? kind.words : [])].map(plain),
      // Sin fuentes propias, lee recursos/<nombre>.md y la carpeta recursos/<nombre>/ si existen.
      sources: own.length ? own.map((s) => sourceOf(s, base)) : [`recursos/${slug(name)}.md`, `recursos/${slug(name)}`].map((s) => ({ ...sourceOf(s, base), optional: true })),
    };
  });
  // Casa siempre está: ahí vive Claude.
  if (!places.some((p) => p.id === "casa")) places.unshift(readConfig({ lugares: [{ edificio: "casa" }] }, base).places[0]);
  for (const key of ["id", "name"]) {
    const twice = places.find((p, i) => places.findIndex((q) => plain(q[key]) === plain(p[key])) !== i);
    if (twice) bad(key === "id" ? `el edificio «${twice.id}» está dos veces; cada uno se usa una sola vez` : `hay dos lugares que se llaman «${twice.name}»`);
  }
  const u = raw.ubicacion, spot = u && Number.isFinite(u.lat) && Number.isFinite(u.lon) ? { lat: u.lat, lon: u.lon } : null;
  return { name: String(raw.nombre ?? "Mi oficina"), base, places, spot, resources: join(base, "recursos"), today: sourceOf(list(raw.hoy)[0] ?? "recursos/HOY.md", base), todayText: list(raw.hoy)[0] ?? "recursos/HOY.md", claude: resolve(base, String(raw.carpetaClaude ?? ".").replace(/^~(?=$|[/\\])/, homedir())) };
}
export async function loadConfig(base) {
  const text = await readFile(join(base, "oficina.json"), "utf8").catch((e) => { throw e.code === "ENOENT" ? new Error(`No encontré oficina.json en ${base}`) : e; });
  let raw;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); } catch (e) { throw new Error(`oficina.json está mal escrito: ${e.message}`); }
  return readConfig(raw, base);
}

// A qué lugar pertenece un texto: gana el que más palabras suyas tenga; en empate, el primero.
export function placeBy(text, places) {
  const t = plain(text), hits = (p) => p.words.filter((w) => new RegExp(`(?:^|[^a-z0-9])${escape(w)}`).test(t)).length;
  const best = places.map((p) => [p, hits(p)]).sort((a, b) => b[1] - a[1])[0];
  return best?.[1] ? best[0].id : null;
}
export const namesRe = (places) => new RegExp(`^(${places.map((p) => escape(p.name)).sort((a, b) => b.length - a.length).join("|")})\\s*:\\s*`, "i");
export const byName = (name, places) => places.find((p) => plain(p.name) === plain(name.trim()))?.id ?? null;
