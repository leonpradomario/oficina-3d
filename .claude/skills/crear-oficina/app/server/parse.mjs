// Convierte archivos .md y notas en datos. Funciones puras: texto entra, datos salen.
// El formato está explicado en referencias/formato.md de la skill.
import { createHash } from "node:crypto";
import { byName, namesRe, plain } from "./config.mjs";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const WEEK = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];
const MONTH_RE = "ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sep(?:tiembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?";
const WEEK_RE = "lun(?:es)?|mar(?:tes)?|mie(?:rcoles)?|jue(?:ves)?|vie(?:rnes)?|sab(?:ado)?|dom(?:ingo)?";
export const clean = (s) => s.replace(/\*\*|`/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const idOf = (...parts) => createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 12);

// «1.234,5», «1234.5», «1.200» → número. Un solo separador con tres cifras detrás es de miles.
export function number(text) {
  const s = String(text ?? "").replace(/[^\d.,-]/g, "");
  if (!/\d/.test(s)) return null;
  const last = Math.max(s.lastIndexOf("."), s.lastIndexOf(",")), marks = s.match(/[.,]/g) ?? [];
  const decimal = last >= 0 && (new Set(marks).size === 2 || (marks.length === 1 && s.length - last - 1 !== 3));
  const n = Number(decimal ? `${s.slice(0, last).replace(/[.,]/g, "")}.${s.slice(last + 1)}` : s.replace(/[.,]/g, ""));
  return Number.isFinite(n) ? n : null;
}

// ---------- Fechas ----------
export const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const daysTo = (iso, now) => Math.round((new Date(`${iso}T00:00`) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
const real = (y, m, d) => { const x = new Date(y, m, d); return x.getMonth() === m && x.getDate() === d ? isoOf(x) : null; };
const FULL = new RegExp(`(?<!\\d)(\\d{1,2})(?:-| de | )(${MONTH_RE})(?![a-z])(?:(?:-| de | )(\\d{4}))?`), SHORT = new RegExp(`(?<![a-z])(${WEEK_RE}) (\\d{1,2})(?![\\d:/]| ?[ap]\\.? ?m| ?h)`);

// «2027-01-08», «08/01/2027», «8-ene», «8 de enero de 2027» o «vie 8» (el día de la semana tiene que calzar).
export function findDate(text, now) {
  const t = plain(text), iso = t.match(/(?<!\d)(\d{4})-(\d\d)-(\d\d)(?!\d)/), slash = t.match(/(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/);
  if (iso) return real(+iso[1], iso[2] - 1, +iso[3]);
  if (slash) return real(+slash[3], slash[2] - 1, +slash[1]);
  const nearest = (list) => list.filter(Boolean).sort((a, b) => Math.abs(daysTo(a, now)) - Math.abs(daysTo(b, now)))[0] ?? null;
  const full = t.match(FULL);
  if (full) { const m = MONTHS.indexOf(full[2].slice(0, 3)), d = +full[1]; return full[3] ? real(+full[3], m, d) : nearest([-1, 0, 1].map((k) => real(now.getFullYear() + k, m, d))); }
  const short = t.match(SHORT);
  return short ? nearest([-1, 0, 1].map((k) => { const x = new Date(now.getFullYear(), now.getMonth() + k, +short[2]); return x.getDate() === +short[2] && WEEK[x.getDay()] === short[1].slice(0, 3) ? isoOf(x) : null; })) : null;
}
const HOUR = /(?<!\d)\d{1,2}(?::\d\d)? ?(?:[ap]\. ?m\.|[ap]m\b|h\b)|(?<!\d)\d{1,2}:\d\d(?!\d)/i;
const isWhen = (s, now) => s.length <= 32 && (!!findDate(s, now) || HOUR.test(s) || /^(?:en|a|por) la (?:mañana|tarde|noche)$/i.test(s));

// «Tarea — detalle · cuándo». El detalle y el cuándo son opcionales.
const pieces = (s) => s.split(/ · (?![^(]*\))/).map((x) => x.trim()).filter(Boolean);
export function parseTask(line, now) {
  const [head, ...rest] = line.split(/ [—–] /), bits = pieces(rest.length ? rest.join(" — ") : head), when = bits.length > 1 && isWhen(bits.at(-1), now) ? bits.pop() : rest.length && isWhen(bits[0] ?? "", now) && bits.length === 1 ? bits.pop() : "";
  return { text: cap(clean(rest.length ? head : bits.join(" · "))), note: clean(rest.length ? bits.join(" · ") : ""), when: clean(when), iso: findDate(when || line, now) };
}
const BOX = /^\s*(?:[-*+•]\s+|\d+[.)]\s+)?\[( |x|X)\]\s+(.*)$/, BULLET = /^\s*[-*+•]\s+(.*)$/, STEP = /^\s*\d+[.)]\s+\[( |x|X)\]\s+(.*)$/;
export const boxId = (file, line) => idOf(file, clean(line.match(BOX)?.[2] ?? line));

// Quita lo que no es contenido, sin correr los números de línea.
function visible(text) {
  let code = false;
  const lines = text.replace(/^\uFEFF/, "").replace(/<!--[\s\S]*?(?:-->|$)/g, (c) => c.replace(/[^\n]/g, "")).split(/\r?\n/), end = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  return lines.map((l, i) => { if (/^\s*(```|~~~)/.test(l)) { code = !code; return ""; } return code || i <= end ? "" : l; });
}

// ---------- El archivo de un lugar ----------
const isRow = (l) => /^\s*\|.*\|\s*$/.test(l), isRule = (l) => /^[\s|:-]+$/.test(l), cells = (l) => l.trim().slice(1, -1).split("|").map((c) => clean(c));
const GOAL = /^\s*(?:[-*+•]\s+)?(?:\*\*)?Meta(?:\*\*)?:\s*(?:\*\*)?\s*(.+?)\s*(?: [—–] |: |\| )\s*([^\d\s]{0,4}\s?-?[\d.,]*\d)\s*(?:de|\/)\s*([^\d\s]{0,4}\s?-?[\d.,]*\d)\s*(.*)$/i;
export function parsePlace(text, { file, note = false, now }) {
  const out = { title: "", tasks: [], goals: [], steps: [], tables: [], series: [], notes: [] }, lines = visible(text);
  let group = "";
  const write = (l) => { let g = out.notes.findLast((x) => x.group === group); if (!g) out.notes.push((g = { group, lines: [] })); g.lines.push(clean(l)); };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], trimmed = line.trim(), head = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (!trimmed || /^(?:---+|\*\*\*+|___+)$/.test(trimmed)) continue;
    if (head) { if (head[1].length === 1 && !out.title) out.title = clean(head[2]); else group = clean(head[2]); continue; }
    if (note && i === 0) { out.title = clean(trimmed); continue; }
    if (isRow(line) && isRow(lines[i + 1] ?? "") && isRule(lines[i + 1])) {
      const names = cells(line), rows = [];
      for (i += 2; i < lines.length && isRow(lines[i]); i++) rows.push(cells(lines[i]));
      i--;
      if (/^(fecha|d[ií]a|mes|semana)$/i.test(names[0])) names.slice(1).forEach((label, k) => { const points = rows.map((r) => [findDate(r[0], now), number(r[k + 1])]).filter(([d, v]) => d && v != null).sort(([a], [b]) => a.localeCompare(b)); if (points.length > 1) out.series.push({ group, label, points }); });
      else out.tables.push({ group, names, rows: rows.filter((r) => r[0]) });
      continue;
    }
    const goal = trimmed.match(GOAL), step = line.match(STEP), box = line.match(BOX), bullet = line.match(BULLET);
    if (goal && number(goal[3])) { out.goals.push({ name: cap(clean(goal[1])), now: clean(goal[2]), goal: clean(goal[3]), unit: clean(goal[4]), pct: number(goal[2]) / number(goal[3]) }); continue; }
    if (step) { let s = out.steps.findLast((x) => x.group === group); if (!s) out.steps.push((s = { group, items: [] })); s.items.push({ name: cap(clean(step[2])), done: step[1] !== " " }); continue; }
    // En una nota de Apple las casillas llegan sin marca: cada viñeta cuenta como tarea.
    if (box || (note && bullet)) {
      const body = box ? box[2] : bullet[1];
      if (clean(body)) out.tasks.push({ ...parseTask(body, now), id: idOf(file, clean(body)), done: !!box && box[1] !== " ", group, file: box && !note ? file : null });
      continue;
    }
    if (note && trimmed.length < 60 && !/[.:;,]$/.test(trimmed) && (trimmed === trimmed.toUpperCase() || BULLET.test(lines.slice(i + 1).find((l) => l.trim()) ?? ""))) { group = cap(trimmed.toLowerCase()); continue; }
    write(bullet?.[1] ?? trimmed);
  }
  return out;
}

// ---------- Lo de hoy ----------
// «Estudio: leer · repasar», «- [ ] Contenido: grabar — en casa · 7pm», «1/3 Taller: …» o «Deporte: nada».
// Un título «## Estudio» vale para las líneas que siguen.
export function parseDay(text, { file, note = false, modified, now, places }) {
  const re = namesRe(places), tasks = [], none = [], lines = visible(text);
  let day = null, under = null;
  const add = (t, extra) => { if (t.text) tasks.push({ ...t, ...extra }); };
  lines.forEach((raw, i) => {
    const line = raw.trim(), head = line.match(/^#{1,6}\s+(.*)$/), box = raw.match(BOX), bullet = raw.match(BULLET);
    if (!line) return;
    if (head || (!box && !bullet && !re.test(line) && !/^\d\/\d\s/.test(line))) {
      const said = clean(head?.[1] ?? line).replace(/:$/, ""), place = byName(said, places), date = tasks.length ? null : findDate(said, now);
      if (place) { under = place; return; }
      if (date) { day ??= date; return; }
      if (head) { under = null; return; }
      if (!note || i === 0) return; // en un .md, un párrafo suelto no es una tarea
    }
    let body = clean(box?.[2] ?? bullet?.[1] ?? line);
    const key = body.match(/^(\d)\/\d\s+/), named = body.slice(key?.[0].length ?? 0).match(re);
    if (key) body = body.slice(key[0].length);
    const place = named ? byName(named[1], places) : under, extra = { place, key: key ? +key[1] : null };
    if (named) body = body.slice(named[0].length);
    if (/^(?:nada\b.*|no|—|-)?\.?$/i.test(body)) { if (place) none.push(place); return; }
    if (box) return add(parseTask(body, now), { ...extra, id: idOf(file, clean(box[2])), done: box[1] !== " ", file: note ? null : file });
    // Sin casilla, « · » separa tareas; si lo que sigue es una hora, es de la tarea anterior.
    for (const p of pieces(body).reduce((l, p) => (l.length && isWhen(p, now) ? [...l.slice(0, -1), `${l.at(-1)} · ${p}`] : [...l, p]), [])) add(parseTask(p, now), { ...extra, id: idOf(file, day ?? "", p), done: false, file: null });
  });
  return { day: day ?? isoOf(new Date(modified)), tasks, none };
}

// Marca o desmarca una casilla del texto. null: esa tarea ya no está.
// Si la misma tarea está escrita dos veces, cambia la primera que todavía no esté como se pide.
export function toggle(text, file, id, done) {
  const raw = text.split("\n"), fits = visible(text).flatMap((l, i) => (BOX.test(l) && boxId(file, l) === id ? [{ i, on: l.match(BOX)[1] !== " " }] : []));
  if (!fits.length) return null;
  const { i } = fits.find((f) => f.on !== done) ?? fits[0];
  raw[i] = raw[i].replace(/\[( |x|X)\]/, done ? "[x]" : "[ ]");
  return raw.join("\n");
}

// ---------- ¿Es lo mismo dicho de otra forma? ----------
const EMPTY = new Set("para con los las del que una uno por como hoy esta este sobre hacer".split(" "));
const words = (s) => new Set(plain(s).match(/[a-z]{3,}|\d+/g)?.filter((w) => !EMPTY.has(w)).map((w) => w.replace(/s$/, "")) ?? []);
export function same(a, b) { const A = words(a), B = words(b), both = [...A].filter((w) => B.has(w)).length; return both >= 2 && both / Math.min(A.size, B.size) >= 0.5; }
