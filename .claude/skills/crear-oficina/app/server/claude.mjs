// La oficina no corre a Claude: abre Claude Code con el pedido escrito y mira, en el registro que
// Claude Code deja en esta computadora, si esa sesión está trabajando o te espera.
// Solo se fija en las sesiones que salieron de aquí: llevan su seña, [oficina:lugar:id].
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { open, readFile, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile), HEAD = 256 * 1024, KEEP_MS = 18 * 36e5, OPENING_MS = 10 * 60_000;
const LOGS = join(homedir(), ".claude", "projects"), CARDS = join(homedir(), "Library", "Application Support", "Claude", "claude-code-sessions");
export const idFor = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12);

export function promptFor({ id, place, text, note, when, today, plan }, config) {
  const p = config.places.find((x) => x.id === place), mark = `[oficina:${place}:${id}]`, title = `Oficina · ${p.name}: ${text}`;
  if (plan) {
    const file = config.today.kind === "file";
    return [title, "", `Ayúdame a definir mi día. Lee antes ${config.todayText}, oficina.json y los archivos de recursos/ para ver qué vence. Después pregúntame, lugar por lugar (${config.places.map((x) => x.name).join(", ")}), si hoy avanzo algo; «nada» es una respuesta válida.`,
      `Cuando yo confirme, ${file ? `escribe ${config.todayText}` : `dame el texto listo para pegar en ${config.today.label}`} así: la primera línea con la fecha de hoy y después una línea por tarea, como «${file ? "- [ ] " : ""}${p.name}: tarea — detalle · hora».`, "", mark].join("\n");
  }
  const from = p.sources.map((s) => s.label).join(", ");
  return [title, note ? `Detalle: ${note}` : null, when ? `Cuándo: ${when}` : null, "",
    `${today ? "Es un pendiente mío de hoy. " : ""}Lee antes lo que haya en ${from}. Dime en pocas líneas qué entendiste, qué puedes hacer tú y qué me toca a mí, y avanzamos.`, "", mark].filter((l) => typeof l === "string").join("\n");
}
export const linkFor = (task, config) => `claude://code/new?folder=${encodeURIComponent(config.claude)}&q=${encodeURIComponent(promptFor(task, config))}`;
const launch = (link) => process.platform === "darwin" ? run("/usr/bin/open", [link], { timeout: 10000 }) : process.platform === "win32" ? run("rundll32", ["url.dll,FileProtocolHandler", link], { timeout: 10000 }) : run("xdg-open", [link], { timeout: 10000 });

// ---------- Registro de sesiones ----------
const json = (l) => { try { return JSON.parse(l); } catch { return null; } };
const said = (m) => (typeof m?.content === "string" ? m.content : Array.isArray(m?.content) ? m.content.map((c) => c.text ?? "").join("\n") : "");
// null: todavía no hay mensaje. false: no salió de la oficina.
export function readHead(text) {
  const first = text.split("\n").map(json).find((l) => l?.type === "user" && !l.isMeta && said(l.message));
  if (!first) return null;
  const body = said(first.message), mark = body.match(/^\[oficina:([a-z]+):([a-z0-9]{6,16})\]\s*$/m);
  return mark && body.startsWith("Oficina · ") ? { place: mark[1], id: mark[2], title: body.match(/^Oficina · [^:\n]+: (.+)$/m)?.[1] ?? "" } : false;
}
export function readTail(text, quietMs) {
  const last = text.split("\n").map(json).filter((l) => (l?.type === "assistant" || l?.type === "user") && !l.isSidechain).at(-1);
  if (last?.type === "assistant" && ["end_turn", "stop_sequence", "max_tokens"].includes(last.message?.stop_reason)) return "waiting";
  return quietMs > 10 * 60_000 ? "waiting" : "working";
}
async function piece(path, from, size) {
  const f = await open(path);
  try { const b = Buffer.alloc(size), { bytesRead } = await f.read(b, 0, size, from); return b.toString("utf8", 0, bytesRead); } finally { await f.close(); }
}
// Un mensaje con imágenes puede pesar más que el trozo: se agranda hasta encontrar uno entero.
async function lastPart(path, size) {
  for (let want = 256 * 1024; ; want *= 4) {
    const text = await piece(path, Math.max(0, size - want), Math.min(size, want));
    if (want >= size || want >= 16 * 1024 * 1024 || text.split("\n").slice(1).some((l) => /"type":"(?:assistant|user)"/.test(l) && json(l))) return text;
  }
}
const heads = new Map();
export async function sessions(folder, now = Date.now(), root = LOGS) {
  const dir = join(root, folder.replace(/[^A-Za-z0-9]/g, "-")), found = [];
  for (const f of (await readdir(dir).catch(() => [])).filter((x) => x.endsWith(".jsonl"))) {
    const path = join(dir, f), s = await stat(path).catch(() => null), quiet = s && now - s.mtimeMs;
    if (!s || quiet > KEEP_MS) continue;
    if (heads.get(path) == null) heads.set(path, readHead(await piece(path, 0, HEAD)) ?? (s.size > HEAD ? false : null));
    if (heads.get(path)) found.push({ ...heads.get(path), session: f.slice(0, -6), state: readTail(await lastPart(path, s.size), quiet), at: Math.round(s.mtimeMs) });
  }
  // Un pedido abierto dos veces cuenta por su sesión más reciente.
  return [...new Map(found.sort((a, b) => a.at - b.at).map((x) => [x.id, x])).values()].reverse();
}
// La app de escritorio guarda aparte el nombre con el que conoce cada sesión y si la archivaste (solo en Mac).
async function card(session) {
  for (const f of (await readdir(CARDS, { recursive: true }).catch(() => [])).filter((x) => /local_[\w-]+\.json$/.test(x))) {
    const d = json(await readFile(join(CARDS, f), "utf8").catch(() => ""));
    if (d?.cliSessionId === session) return { app: d.sessionId, archived: !!d.isArchived };
  }
  return null;
}

export function claudeDesk(config) {
  const opened = new Map(), closed = new Set();
  return {
    async list(done) {
      const now = Date.now(), out = [];
      for (const s of await sessions(config.claude, now)) {
        if (opened.get(s.id)?.at < s.at) opened.delete(s.id);
        if (opened.has(s.id) || closed.has(s.id) || (s.state !== "working" && done.has(s.id)) || !config.places.some((p) => p.id === s.place) || (await card(s.session))?.archived) continue;
        out.push({ id: s.id, place: s.place, title: s.title, state: s.state });
      }
      for (const [id, o] of opened) if (now - o.at > OPENING_MS) opened.delete(id); else out.unshift({ id, place: o.place, title: o.title, state: "opening" });
      return out;
    },
    async open(task) { await launch(linkFor(task, config)); closed.delete(task.id); opened.set(task.id, { place: task.place, title: task.text, at: Date.now() }); },
    async back(id) { const s = (await sessions(config.claude)).find((x) => x.id === id), c = s && await card(s.session); if (!c) return false; await launch(`claude://code/continue?session=${encodeURIComponent(c.app)}`); return true; },
    close(id) { opened.delete(id); closed.add(id); },
  };
}

// En el ejemplo no se abre ningún programa ni se mira ninguna sesión: solo se actúa.
export function sampleDesk(start = []) {
  const work = new Map(start.map((w) => [w.id, { ...w, at: null }]));
  const state = (w) => { if (w.at == null) return w.state; const s = (Date.now() - w.at) / 1000; return s < 6 ? "opening" : s < 60 ? "working" : "waiting"; };
  return {
    list: async (done) => [...work.values()].filter((w) => !done.has(w.id)).map((w) => ({ id: w.id, place: w.place, title: w.title, state: state(w) })),
    async open(task) { work.set(task.id, { id: task.id, place: task.place, title: task.text, at: Date.now() }); },
    async back() { return false; },
    close(id) { work.delete(id); },
  };
}
