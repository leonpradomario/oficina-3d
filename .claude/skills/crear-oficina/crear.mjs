#!/usr/bin/env node
// Crea una oficina nueva, o actualiza la app de una que ya existe. No instala nada.
//   node crear.mjs [carpeta] [--nombre "Oficina de Ana"] [--lugares "Casa, Trabajo=taller, Estudio"] [--hoy "nota:HOY"]
//   node crear.mjs [carpeta] --actualizar      cambia solo app/ y abrir.mjs; oficina.json y recursos/ no se tocan
import { cp, mkdir, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { BUILDINGS, placeBy, plain, readConfig, slug } from "./app/server/config.mjs";

const APP = fileURLToPath(new URL("./app/", import.meta.url));
const there = (p) => stat(p).then(() => true, () => false);

// «Trabajo=taller» dice el edificio; «Trabajo» a secas lo deduce por el nombre y, si no, toma uno libre.
export function choosePlaces(text) {
  const kinds = Object.entries(BUILDINGS).map(([id, b]) => ({ id, name: b.name, words: [b.name, ...b.words].map(plain) }));
  const asked = text.split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const [name, kind] = s.split("=").map((x) => x.trim()); return { name, kind: kind || kinds.find((k) => plain(k.name) === plain(name))?.id || null }; });
  const used = new Set(asked.map((a) => a.kind).filter(Boolean)), free = () => kinds.filter((k) => !used.has(k.id));
  for (const a of asked) if (!a.kind) { a.kind = placeBy(a.name, free()); if (a.kind) used.add(a.kind); }
  for (const a of asked) if (!a.kind) { a.kind = free().find((k) => k.id !== "casa")?.id; if (!a.kind) throw new Error(`Hay ${Object.keys(BUILDINGS).length} edificios: no alcanza para tantos lugares`); used.add(a.kind); }
  return asked.map((a) => ({ edificio: a.kind, nombre: a.name }));
}

const today = () => { const d = new Date(), two = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const dayFile = (places) => `# ${today()}

<!-- Una línea por tarea: «- [ ] Lugar: tarea — detalle · hora». La fecha de arriba dice de qué día es la lista.
     Tus lugares: ${places.map((p) => p.name).join(", ")}. Ejemplo:
- [ ] ${places.at(-1).name}: Primera tarea — con su detalle · 5pm
-->
`;
const placeFile = (p) => `# ${p.name}

<!-- Todo es opcional. La oficina entiende esto:
- [ ] Tarea — detalle · vie 8-ene
Meta: Libros del año — 2 de 12

| Proyecto | Estado | Avance | Sigue |
|---|---|---|---|
| Mi app | En marcha | 3 de 10 | Diseñar el inicio |
-->
`;
const OPEN = `// Abre tu oficina: node abrir.mjs        (con datos inventados: node abrir.mjs --ejemplo)
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

if (Number(process.versions.node.split(".")[0]) < 22) { console.error(\`Hace falta Node 22 o más nuevo; tienes \${process.version}. Descárgalo de https://nodejs.org\`); process.exit(1); }
const { main } = await import("./app/server/serve.mjs");
await main(process.argv.slice(2), dirname(fileURLToPath(import.meta.url)));
`;

async function putApp(dest) {
  const next = join(dest, ".app-nueva"), old = join(dest, ".app-vieja"), app = join(dest, "app");
  for (const d of [next, old]) await rm(d, { recursive: true, force: true });
  await cp(APP, next, { recursive: true, filter: (f) => !/(^|[\\/])node_modules([\\/]|$)/.test(relative(APP, f)) });
  if (await there(app)) await rename(app, old);
  await rename(next, app);
  await rm(old, { recursive: true, force: true });
  await writeFile(join(dest, "abrir.mjs"), OPEN);
}

export async function create(dest, { nombre, lugares, hoy, actualizar } = {}) {
  const mine = await there(join(dest, "oficina.json"));
  if (actualizar) { if (!mine) throw new Error(`En ${dest} no hay una oficina para actualizar`); await putApp(dest); return { dest, updated: true }; }
  if (mine) throw new Error(`En ${dest} ya hay una oficina. Para poner la app nueva sin tocar tus datos: --actualizar`);
  if ((await readdir(dest).catch(() => [])).filter((f) => f !== ".DS_Store").length) throw new Error(`${dest} no está vacía. Elige otra carpeta, por ejemplo ${join(dest, "oficina")}`);
  const raw = { nombre: nombre?.trim() || "Mi oficina", hoy: hoy?.trim() || "recursos/HOY.md", lugares: choosePlaces(lugares?.trim() || Object.values(BUILDINGS).map((b) => b.name).join(", ")) };
  if (!raw.lugares.some((p) => p.edificio === "casa")) raw.lugares.unshift({ edificio: "casa", nombre: "Casa" });
  const config = readConfig(raw, dest), res = join(dest, "recursos");
  await mkdir(res, { recursive: true });
  await writeFile(join(dest, "oficina.json"), JSON.stringify(raw, null, 2) + "\n");
  if (config.today.kind === "file") await writeFile(join(res, "HOY.md"), dayFile(config.places));
  for (const p of config.places) await writeFile(join(res, `${slug(p.name)}.md`), placeFile(p));
  await putApp(dest);
  return { dest, places: config.places };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { nombre: { type: "string" }, lugares: { type: "string" }, hoy: { type: "string" }, actualizar: { type: "boolean" } } });
    const end = await create(resolve(positionals[0] ?? "oficina"), values), near = relative(process.cwd(), end.dest), at = near.startsWith("..") ? end.dest : near || ".";
    console.log(end.updated ? `App actualizada en ${at}. Tus datos no cambiaron.` : `Oficina creada en ${at}\n  oficina.json   lugares y fuentes\n  recursos/      tu información\n  app/           el programa\n${end.places.map((p) => `  · ${p.name}: edificio ${p.id}`).join("\n")}`);
    console.log(`\nÁbrela con:\n  node ${JSON.stringify(join(at, "abrir.mjs"))}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
