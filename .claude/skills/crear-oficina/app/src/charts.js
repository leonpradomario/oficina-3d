// Gráficos SVG propios. Una sola serie por gráfico, un solo eje, y siempre con lectura
// al pasar el mouse, con el teclado y en tabla.
const NS = "http://www.w3.org/2000/svg";
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const fmt = (x, d = 0) => x.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" });
const node = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };

const toDate = (x) => (typeof x === "number" ? new Date(x) : /^\d{4}-\d\d-\d\d$/.test(x) ? new Date(`${x}T00:00`) : null);
export function xLabel(x, span) {
  const d = toDate(x);
  if (!d) return String(x);
  if (span < 3 * 864e5) return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${span > 300 * 864e5 ? ` ${String(d.getFullYear()).slice(2)}` : ""}`;
}

function niceTicks(lo, hi, count = 4) {
  const raw = (hi - lo) / count || 1, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw), out = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

export function drawChart(host, { points, unit = "", digits = 0, goal, goalName, shape, zero }) {
  const W = host.clientWidth, H = 188, L = 44, R = 14, T = 20, B = 26, values = points.map((p) => p[1]);
  const bars = shape === "columns", dates = points.map((p) => toDate(p[0])), timed = !bars && dates.every(Boolean);
  const all = goal == null ? values : [...values, goal];
  const ticks = niceTicks(bars || zero ? 0 : Math.min(...all), Math.max(...all)), lo = ticks[0], hi = ticks.at(-1), step = ticks[1] - ticks[0];
  const span = timed ? dates.at(-1) - dates[0] : 0, slot = (W - L - R) / points.length;
  const x = (i) => (timed ? L + 6 + ((dates[i] - dates[0]) / (span || 1)) * (W - L - R - 12) : L + slot * (i + 0.5));
  const y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const say = (v) => `${fmt(v, digits)}${unit ? ` ${unit}` : ""}`;
  const svg = node("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, tabindex: 0, role: "img", "aria-label": `${points.length} datos, de ${say(values[0])} a ${say(values.at(-1))}. Flechas para recorrerlos.` });

  for (const v of ticks) {
    svg.append(node("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === lo ? "axis" : "grid" }));
    svg.append(node("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, fmt(v, step % 1 ? 1 : 0)));
  }
  // Etiquetas del eje: solo las que entran sin tocarse.
  const names = points.map((p) => xLabel(p[0], span)), room = Math.max(...names.map((s) => s.length)) * 7 + 14;
  let edge = Infinity;
  for (let i = points.length - 1; i >= 0; i--) {
    const half = (names[i].length * 7) / 2, cx = Math.min(x(i), W - half - 2);
    if (cx + half > edge - 12 || cx - half < L - 24) continue;
    if (edge !== Infinity && timed && edge - cx < Math.max(room, (W - L) / 5)) continue;
    svg.append(node("text", { x: cx, y: H - 7, "text-anchor": "middle" }, names[i]));
    edge = cx - half;
  }

  let marks = [];
  if (bars) {
    const w = Math.min(24, slot - 3);
    marks = points.map(([, v], i) => {
      const top = y(v), h = y(lo) - top, r = Math.min(4, h, w / 2);
      const m = node("path", { class: "bar", d: h <= 0 ? "" : `M${x(i) - w / 2},${top + h}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z` });
      svg.append(m);
      return m;
    });
  } else {
    if (goal != null) svg.append(node("line", { x1: L, x2: W - R, y1: y(goal), y2: y(goal), class: "goal" }), node("text", { x: W - R, y: y(goal) - 6, "text-anchor": "end" }, `${goalName} ${say(goal)}`));
    const d = points.map(([, v], i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    svg.append(node("path", { d: `${d}L${x(points.length - 1)},${y(lo)}L${x(0)},${y(lo)}z`, class: "wash" }), node("path", { d, class: "line" }));
  }
  // El último valor se escribe donde no pise la línea: debajo si viene bajando, si no, sobre lo más alto del tramo.
  const last = points.length - 1, words = fmt(values[last], digits), close = values.filter((_, i) => x(i) > x(last) - words.length * 9 - 8), top = Math.max(...(bars ? [values[last]] : close));
  const under = !bars && top > values[last] && y(values[last]) + 22 < H - B, ty = under ? y(values[last]) + 21 : Math.max(12, y(top) - 10);
  // Encima de la meta tampoco: ahí el dato ya está en la frase y en la tabla.
  if (goal == null || Math.abs(y(goal) - ty) > 14) svg.append(node("text", { class: "end", x: Math.min(x(last), W - R - 2) + (bars ? 0 : 6), y: ty, "text-anchor": bars ? "middle" : "end" }, words));
  const hair = node("line", { y1: T, y2: H - B, class: "hair", visibility: "hidden" }), dot = node("circle", { r: 5, class: "dot", cx: x(last), cy: y(values[last]) });
  if (!bars) svg.append(hair, dot);

  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;
  let at = -1;
  const show = (i) => {
    marks[at]?.classList.remove("on");
    at = i;
    tip.hidden = i < 0;
    hair.setAttribute("visibility", i < 0 ? "hidden" : "visible");
    const k = i < 0 ? last : i;
    dot.setAttribute("cx", x(k)); dot.setAttribute("cy", y(values[k]));
    if (i < 0) return;
    marks[i]?.classList.add("on");
    hair.setAttribute("x1", x(i)); hair.setAttribute("x2", x(i));
    const b = document.createElement("b");
    b.textContent = say(values[i]);
    tip.replaceChildren(b, document.createTextNode(names[i]));
    tip.style.left = `${Math.min(Math.max(x(i), 52), W - 52)}px`;
    tip.style.top = `${Math.max(y(values[i]) - 12, 40)}px`;
  };
  svg.addEventListener("pointermove", (e) => {
    const px = e.clientX - svg.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    show(best);
  });
  svg.addEventListener("pointerleave", () => show(-1));
  svg.addEventListener("blur", () => show(-1));
  svg.addEventListener("keydown", (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    show(Math.min(last, Math.max(0, (at < 0 ? last + (move < 0 ? 1 : 0) : at) + move)));
  });
  host.replaceChildren(svg, tip);
}
