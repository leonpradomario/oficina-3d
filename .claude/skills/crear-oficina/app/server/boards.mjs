// Arma lo que ve la pantalla: el día y el tablero de cada lugar. Funciones puras.
// Un tablero es: una etiqueta para el mapa, una frase y bloques que sabe dibujar src/board.js.
import { placeBy, plain } from "./config.mjs";
import { daysTo, isoOf, number, same } from "./parse.mjs";

const inDays = (d) => (d < -1 ? `hace ${-d} días` : d === -1 ? "ayer" : d === 0 ? "hoy" : d === 1 ? "mañana" : `en ${d} días`);
const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;

// `now` corrido 4 horas: a la 1 a. m. todavía se está cerrando el día anterior.
export const workday = (now) => new Date(now - 4 * 36e5);

export function buildToday(day, tasks, marked, places, now) {
  if (!day) return { state: "unread", tasks: [], none: [], missed: [] };
  const iso = isoOf(now), gap = daysTo(day.day, now), full = day.tasks.length || day.none.length, state = full && gap === 0 ? "today" : full && gap === 1 ? "tomorrow" : "empty";
  if (state === "empty") return { state, day: iso, tasks: [], none: [], missed: [] };
  const mine = day.tasks.map((t) => ({ ...t, place: t.place ?? placeBy(`${t.text} ${t.note}`, places) ?? "casa", done: t.file ? t.done : marked.includes(t.id) })).sort((a, b) => (a.key ?? 9) - (b.key ?? 9));
  const missed = state === "today" ? tasks.filter((t) => t.iso === iso && !t.done && !mine.some((m) => same(`${m.text} ${m.note}`, t.text))) : [];
  return { state, day: day.day, tasks: mine, none: day.none, missed };
}
export function sayDay({ state, tasks }) {
  const left = tasks.filter((t) => !t.done), first = left[0];
  if (state === "unread") return "No pude leer lo de hoy.";
  if (state === "empty") return "Todavía no definiste el día.";
  if (state === "tomorrow") return first ? `Mañana manda: ${first.text}.` : "Mañana no hay nada anotado.";
  if (!tasks.length) return "Hoy no hay nada anotado.";
  return !first ? "Terminaste lo de hoy." : first === tasks[0] ? `Hoy manda: ${first.text}.` : `Sigue: ${first.text}.`;
}

// Una tabla se vuelve tarjetas: la primera columna es el nombre; Estado agrupa, Avance dibuja la barra.
function cards({ group, names, rows }) {
  const col = (re) => names.findIndex((n, i) => i && re.test(plain(n))), state = col(/^(estado|etapa|fase)$/), pct = col(/^(avance|progreso)$/), next = col(/^(sigue|siguiente|proximo paso|que sigue)$/);
  const items = rows.map((r) => {
    const said = pct > 0 ? r[pct] ?? "" : "", part = said.match(/([\d.,]+)\s*(?:de|\/)\s*([\d.,]+)/), v = part ? number(part[1]) / number(part[2]) : /\d/.test(said) ? number(said) / 100 : null;
    return { name: r[0], group: state > 0 ? r[state] || "Sin estado" : "", next: next > 0 ? r[next] ?? "" : "", facts: names.map((n, i) => ({ name: n, text: r[i] })).filter((f, i) => i && ![state, pct, next].includes(i) && f.text), meter: Number.isFinite(v) ? { pct: Math.min(1, Math.max(0, v)), text: said } : null };
  });
  return { kind: "cards", title: group || names[0], wide: true, groups: state > 0 ? [...new Set(items.map((i) => i.group))] : null, items };
}

function board(p, docs, today, now) {
  const tasks = docs.flatMap((d) => d.tasks), open = tasks.filter((t) => !t.done), dated = open.filter((t) => t.iso).map((t) => ({ ...t, days: daysTo(t.iso, now) })).sort((a, b) => a.days - b.days);
  const late = dated.filter((t) => t.days < 0), next = dated.find((t) => t.days >= 0), goals = docs.flatMap((d) => d.goals), series = docs.flatMap((d) => d.series), notes = docs.flatMap((d) => d.notes);
  const mine = today.tasks.filter((t) => t.place === p.id), left = mine.filter((t) => !t.done).length;
  const badge = today.state === "today" && mine.length ? (left ? { badge: left < mine.length ? `falta${left > 1 ? "n" : ""} ${left} de ${mine.length}` : `${left} para hoy`, todo: "left" } : { badge: "listo por hoy", todo: "done" })
    : { badge: late.length ? plural(late.length, "vencida", "vencidas") : next ? `vence ${inDays(next.days)}` : open.length ? plural(open.length, "pendiente", "pendientes") : "" };
  const lead = [open.length ? `${plural(open.length, "pendiente", "pendientes")}.` : "", next ? `Lo próximo, ${inDays(next.days)}: ${next.text}.` : "", late.length ? `${plural(late.length, "se venció", "se vencieron")}.` : ""].filter(Boolean).join(" ");
  const loose = open.filter((t) => !t.iso), done = tasks.filter((t) => t.done);
  return {
    ...badge, lead: lead || p.about,
    today: { state: today.state, tasks: mine, missed: today.missed.filter((m) => m.place === p.id) },
    blocks: [
      goals.length && { kind: "stats", title: goals.length === 1 ? "Meta" : "Metas", wide: true, items: goals.map((g) => ({ label: g.name, value: g.now, meter: { pct: g.pct, text: `de ${g.goal}${g.unit ? ` ${g.unit}` : ""}` } })) },
      ...docs.flatMap((d) => d.steps).map((s) => { const at = s.items.findIndex((i) => !i.done); return { kind: "plan", title: s.group || "Pasos", wide: true, items: s.items.map((i, k) => ({ name: i.name, state: i.done ? "done" : k === at ? "doing" : "" })) }; }),
      dated.length && { kind: "dates", title: "Con fecha", wide: true, check: true, max: 6, items: dated },
      ...docs.flatMap((d) => d.tables).map(cards),
      ...[...Map.groupBy(series, (s) => s.group)].map(([group, list]) => ({ kind: "chart", title: group || "Cómo va", shape: "line", wide: true, series: list.map(({ label, points }) => ({ label, points })) })),
      loose.length && { kind: "todo", title: "Pendientes", wide: true, max: 6, items: loose },
      notes.length && { kind: "notes", title: "Notas", wide: true, tabs: notes.map((n, i) => ({ label: n.group || "General", key: i, lines: n.lines })) },
      done.length && { kind: "todo", title: "Hecho", wide: true, max: 3, items: done },
      !docs.length && { kind: "empty", title: "Sin información todavía", wide: true, sources: p.sources.filter((s, i) => !s.optional || !i).map((s) => s.label) },
    ].filter(Boolean),
  };
}

export function buildWorld({ at, day, places: docs, errors, lights }, config, marked, clock) {
  const now = workday(clock), tasksOf = (id) => docs[id].flatMap((d) => d.tasks);
  for (const p of config.places) for (const t of tasksOf(p.id)) { t.place = p.id; if (!t.file) t.done = marked.includes(t.id); }
  const all = config.places.flatMap((p) => tasksOf(p.id)), today = buildToday(day, all, marked, config.places, now);
  const boards = Object.fromEntries(config.places.map((p) => [p.id, board(p, docs[p.id], today, now)]));
  const agenda = all.filter((t) => t.iso && !t.done && t.place !== "casa").map((t) => ({ ...t, days: daysTo(t.iso, now) })).filter((t) => t.days >= 0 && t.days <= 14).sort((a, b) => a.days - b.days);
  if (agenda.length) boards.casa.blocks.unshift({ kind: "dates", title: "Próximas dos semanas, de todo", wide: true, places: true, max: 7, items: agenda });
  return { at, today: { ...today, say: sayDay(today) }, boards, lights, errors, tasks: [...today.tasks, ...all] };
}
