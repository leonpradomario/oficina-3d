// Dibuja el tablero de un lugar con los bloques que arma server/boards.mjs.
import { drawChart, fmt, xLabel } from "./charts.js";

const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat().filter((k) => k != null && k !== false && k !== "")); return e; };
const button = (cls, onclick, ...kids) => { const b = h("button", cls, ...kids); b.type = "button"; b.addEventListener("click", onclick); return b; };
const DAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"], MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const dayName = ({ iso, days }) => {
  const d = new Date(`${iso}T00:00`);
  return days < 14 ? `${DAYS[d.getDay()]} ${d.getDate()}` : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
const left = (d) => (d < -1 ? `hace ${-d} días` : d === -1 ? "ayer" : d === 0 ? "hoy" : d === 1 ? "mañana" : `en ${d} días`);

// Abre el pedido en una sesión nueva. Allá se revisa y se envía.
function opener(ctx, task) { const b = button("ask", () => ctx.open(task), "Abrir en Claude"); b.setAttribute("aria-label", `Abrir en Claude: ${task.text}`); return b; }
const ticker = (ctx, t) => { const c = Object.assign(h("input", ""), { type: "checkbox", checked: t.done }); c.setAttribute("aria-label", `Hecho: ${t.text}`); c.addEventListener("change", () => ctx.mark(t.id, c.checked)); return c; };

// Lo que el usuario eligió (pestaña, rango, abierto) sobrevive a que se vuelvan a leer los datos.
const memory = new Map();

export function renderBoard(host, id, board, ctx) {
  const remember = (key, start) => { const k = `${id}|${key}`; if (!memory.has(k)) memory.set(k, start); return { get v() { return memory.get(k); }, set v(x) { memory.set(k, x); } }; };
  const redraw = () => renderBoard(host, id, board, ctx);
  const tabs = (names, state, label, after = redraw) => h("div", "tabs", names.map((name) => { const b = button("", () => { state.v = name; after(); }, name); b.setAttribute("aria-pressed", String(state.v === name)); b.setAttribute("aria-label", `${label}: ${name}`); return b; }));
  // Lista con tope: el resto aparece al pedirlo.
  const capped = (key, items, max, row) => {
    const open = remember(`${key} más`, false), list = h("ul", "", (open.v ? items : items.slice(0, max)).map(row));
    return items.length <= max ? [list] : [list, button("more", () => { open.v = !open.v; redraw(); }, open.v ? "Ver menos" : `Ver ${items.length - max} más`)];
  };
  const later = []; // lo que necesita saber su ancho se dibuja ya puesto en la página

  const kinds = {
    todo: (b) => capped(b.title, b.items, b.max, (t) => h("li", t.done ? "task done" : "task", ticker(ctx, t), h("div", "", h("b", "", t.text), t.note && h("p", "", t.note), (t.when || t.group) && h("small", "", [t.when, t.group !== b.title && t.group].filter(Boolean).join(", "))), !t.done && opener(ctx, { id: t.id, place: t.place, text: t.text }))),

    dates: (b) => capped(b.title, b.items, b.max, (t) => h("li", t.days <= 1 ? "date soon" : "date", h("div", "", h("b", "", dayName(t)), h("small", "", left(t.days))),
      h("div", "", h("b", "", t.text), t.note && h("small", "", t.note), b.places && h("small", "", ctx.placeName(t.place))), b.check && h("div", "acts", h("label", "tick", ticker(ctx, t), "Hecho"), opener(ctx, { id: t.id, place: t.place, text: t.text })))),

    stats: (b) => [h("div", "stats", b.items.map((i) => {
      const inside = [h("span", "k", i.label), h("strong", "", i.value),
        i.meter && h("span", "meter", h("i", "")), i.meter?.text && h("small", "", i.meter.text),
      ];
      const tile = h("div", "stat", inside);
      if (i.meter) tile.querySelector("i").style.width = `${Math.min(100, Math.max(0, i.meter.pct * 100))}%`;
      return tile;
    }))],

    chart: (b) => {
      const mine = b.series;
      const metric = remember(b.title, mine[0].label), s = mine.find((x) => x.label === metric.v) ?? mine[0];
      const table = remember(`${b.title} tabla`, false), first = s.points[0][0], long = typeof first === "string" && /^\d{4}-/.test(first) && new Date(s.points.at(-1)[0]) - new Date(first) > 200 * 864e5;
      const range = remember(`${b.title} rango`, "3 meses"), cut = { "3 meses": 92, "1 año": 366 }[range.v];
      const points = long && cut ? s.points.filter(([d]) => new Date(s.points.at(-1)[0]) - new Date(d) <= cut * 864e5) : s.points;
      const plot = h("div", "plot"), span = new Date(points.at(-1)[0]) - new Date(points[0][0]);
      if (table.v) plot.append(h("div", "table", h("table", "", h("tbody", "", [...points].reverse().map(([x, v]) => h("tr", "", h("th", "", xLabel(x, span)), h("td", "", `${fmt(v, s.digits ?? 0)} ${s.unit ?? ""}`)))))));
      else later.push(() => drawChart(plot, { ...s, points, shape: b.shape, zero: b.zero }));
      return [
        b.lead && h("p", "lead2", b.lead),
        h("div", "tools", mine.length > 1 && tabs(mine.map((x) => x.label), metric, "Medida"), long && tabs(["3 meses", "1 año", "Todo"], range, "Rango"),
          button("link", () => { table.v = !table.v; redraw(); }, table.v ? "Ver gráfico" : "Ver tabla")),
        plot, b.note && h("p", "foot", b.note),
      ];
    },

    cards: (b) => {
      const draw = (list) => h("div", "cards", list.map((i) => {
        const card = h("div", "card", h("b", "", i.name));
        if (i.meter) { const m = h("span", "meter", h("i", "")); m.firstChild.style.width = `${i.meter.pct * 100}%`; card.append(m, h("small", "", i.meter.text)); }
        for (const f of i.facts) card.append(h("small", "", `${f.name}: ${f.text}`));
        if (i.next) card.append(h("p", "", h("span", "k", "Sigue: "), i.next), opener(ctx, { place: id, text: `${i.name}: ${i.next}` }));
        return card;
      }));
      return b.groups ? b.groups.flatMap((g) => { const list = b.items.filter((i) => i.group === g); return [h("h4", "", g, h("small", "", String(list.length))), draw(list)]; }) : [draw(b.items)];
    },

    empty: (b) => [h("p", "lead2", `Escribe en ${b.sources.join(" o ")} y pulsa «Volver a leer».`)],

    plan: (b) => [h("ol", "phases roomy", b.items.map((i) => { const li = h("li", i.state, h("i", "", i.state === "done" ? "✓" : i.state === "doing" ? "Ahora" : ""), h("span", "", i.name)); if (i.state === "doing") li.setAttribute("aria-current", "step"); return li; }))],

    notes: (b) => { const tab = remember(`${b.title} ${b.start ?? ""}`, b.start ?? b.tabs[0].label); return [h("div", "tools", tabs(b.tabs.map((t) => t.label), tab, "Ver")), h("ul", "plain", (b.tabs.find((t) => t.label === tab.v) ?? b.tabs[0]).lines.map((l) => h("li", "", l)))]; },
  };

  host.replaceChildren(...board.blocks.map((b) => h("section", `block b-${b.kind}${b.wide ? " wide" : ""}`, h("h3", "", b.title), kinds[b.kind](b))));
  for (const draw of later) draw();
}

// La casa de Claude dice quién trabaja y quién está libre, no las tareas de cada uno.
function renderTeam(ctx) {
  const { state, tasks, missed } = ctx.day(), SAY = { working: "Trabajando", opening: "Abierto, falta que lo envíes", waiting: "Terminó y te espera" };
  return h("ul", "team", ctx.places.filter(([id]) => id !== "casa").map(([id, name]) => {
    const now = ctx.stateOf(id), mine = tasks.filter((t) => t.place === id), left = mine.filter((t) => !t.done).length, due = missed.filter((m) => m.place === id).length;
    const day = state !== "today" ? "" : left ? `${left} para hoy` : mine.length ? "listo por hoy" : "";
    return h("li", "", button("goto", () => ctx.go(id), h("i", `lamp ${now ?? "free"}`), h("b", "", name), h("span", now ? `work ${now}` : "", SAY[now] ?? "Libre"), h("small", "", [day, due && `${due} vence${due > 1 ? "n" : ""} hoy`].filter(Boolean).join(", "))));
  }));
}

// Arriba de todo: lo que se eligió para hoy en este lugar, y en qué va.
const WORK = { opening: "Abierto en Claude Code. Revisa el pedido y envíalo.", working: "Claude está trabajando en esto.", waiting: "Claude terminó su turno y te espera." };
export function renderToday(host, id, { state, tasks, missed }, work, ctx) {
  const home = id === "casa", busy = new Map(work.map((w) => [w.id, w]));
  const actions = (t, w) => h("div", "acts", w && w.state !== "opening" ? button("ask", () => ctx.back(w.id), "Ir a la sesión") : opener(ctx, { id: t.id, place: t.place, text: t.text }));
  const row = (t) => {
    const w = busy.get(t.id), check = ticker(ctx, t);
    check.disabled = state !== "today";
    return h("li", t.done ? "task done" : "task", check, h("div", "", h("b", "", t.text), t.note && h("p", "", t.note), t.when && h("small", "", t.when), w && h("small", `work ${w.state}`, WORK[w.state])), !t.done && actions(t, w));
  };
  const section = (title, ...kids) => h("section", "block wide b-today", title && h("h3", "", title), ...kids);
  const day = state === "tomorrow" ? "Mañana" : "Hoy", out = [];
  const define = (label) => { const b = button("main", () => ctx.open({ place: "casa", text: "definir mi día", plan: true }), label); return b; };
  if (state === "unread") out.push(section(null, h("p", "lead2", "No pude leer lo de hoy.")));
  else if (state === "empty") out.push(section(null, h("p", "lead2", "Todavía no definiste el día. Puedes escribirlo tú o conversarlo con Claude, lugar por lugar."), define("Definir el día con Claude")));
  else if (tasks.length) out.push(section(day, h("ul", "", tasks.map(row))));
  else if (!home) out.push(section(null, state === "today" && !ctx.stateOf(id) ? h("p", "free-day", "Día libre", h("small", "", "Hoy no hay tareas de este lugar.")) : h("p", "lead2", `${day} no hay tareas de este lugar.`)));
  if (home) out.push(section("Quién está trabajando", renderTeam(ctx)));

  const loose = work.filter((w) => w.place === id && !tasks.some((t) => t.id === w.id));
  if (loose.length) out.push(section("En Claude", h("ul", "", loose.map((w) => h("li", "task", h("i", `lamp ${w.state}`), h("div", "", h("b", "", w.title || "Sesión"), h("small", `work ${w.state}`, WORK[w.state])),
    h("div", "acts", w.state !== "opening" && button("ask", () => ctx.back(w.id), "Ir a la sesión"), w.state !== "working" && button("ask", () => ctx.close(w.id), "Quitar")))))));
  if (missed.length) out.push(section("Vence hoy y no está en tu día", h("ul", "", missed.map((m) => h("li", "task", h("i", "lamp"), h("div", "", h("b", "", m.text)), h("div", "acts", opener(ctx, { id: m.id, place: m.place, text: m.text })))))));
  host.replaceChildren(...out);
}
