import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { AGENTS, CONFIG, PLACES } from "./data.js";
import { BUILDERS, SIZE, board, box, cyl, garland } from "./places.js";
import { PLAZA, RING, at, bake, buildWorld } from "./world.js";
import { makeAgent } from "./agents.js";
import { renderBoard, renderToday } from "./board.js";
import { makeSky } from "./sky.js";

const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const BASE = 0.24; // alto del piso de cada lugar

// ---------- Escena ----------
const renderer = new THREE.WebGLRenderer({ canvas: $("scene"), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene();

// ---------- Lugares ----------
const places = PLACES.map((p) => {
  const group = new THREE.Group();
  group.position.copy(at(p.at, BASE));
  group.scale.setScalar(p.scale ?? 1);
  const w = p.id === "deporte" ? SIZE + 1.4 : SIZE;
  box(group, w + 0.1, 0.3, SIZE + 0.1, "#cdb08a", 0, -0.38, 0, 0.03);
  const built = BUILDERS[p.id](group, p.color ?? undefined);
  garland(group, w / 2);
  scene.add(group);
  group.updateMatrixWorld(true);
  const world = ([x, z], y = 0) => group.localToWorld(new THREE.Vector3(x, y, z));
  const door = { inside: world(built.entry.inside), outside: world(built.entry.outside).setY(0) };
  // El tablero va afuera, junto a la puerta, del lado que no tapa la entrada.
  const [dx, dz] = built.entry.outside;
  const paint = board(group, ...(dx > dz ? [dx + 0.25, dz - 1.9] : p.id === "deporte" ? [-3.2, 3.6] : [dx + 1.9, dz + 0.25]));
  bake(group);
  group.traverse((o) => { o.userData.place = p.id; });
  const spot = ([x, z, ry]) => ({ pos: world([x, z]), ry });
  return { ...p, group, pos: group.position, door, leaf: built.entry.leaf, open: 0, paint, boss: spot(built.boss), guest: spot(built.guest), subs: built.subs.map(spot), tick: built.tick, show: built.show };
});
const placeOf = (id) => places.find((p) => p.id === id);
const land = buildWorld(scene, places);

// ---------- Hora del día ----------
const paintSky = makeSky(scene, places, PLAZA, CONFIG.spot ?? undefined);
// `?hora=18:20` muestra el mapa a otra hora de hoy.
const asked = new URLSearchParams(location.search).get("hora");
const clockOf = (hhmm) => new Date(`${new Date().toLocaleDateString("en-CA")}T${hhmm}:00`);
const skyNow = () => paintSky(/^\d\d:\d\d$/.test(asked ?? "") ? clockOf(asked) : new Date());
skyNow();
setInterval(skyNow, 60_000);

// ---------- Agentes ----------
const agents = AGENTS.map((a) => {
  const p = placeOf(a.place), ag = makeAgent(a);
  const s = a.boss ? p.boss : p.subs[AGENTS.filter((x) => x.place === a.place && !x.boss).findIndex((x) => x.id === a.id)];
  Object.assign(ag, { home: s, at: a.place, busy: false });
  ag.root.position.copy(s.pos);
  ag.root.rotation.y = s.ry;
  scene.add(ag.root);
  return ag;
});
const agentOf = (id) => agents.find((a) => a.id === id);

// De un lugar a otro: sale por su puerta, sigue el camino, bordea la plaza y entra por la otra.
function ringArc(a, b) {
  const from = Math.atan2(a.z - PLAZA.z, a.x - PLAZA.x);
  let d = Math.atan2(b.z - PLAZA.z, b.x - PLAZA.x) - from;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const n = Math.max(1, Math.ceil(Math.abs(d) / 0.25));
  return Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(PLAZA.x + Math.cos(from + (d * i) / n) * RING, 0, PLAZA.z + Math.sin(from + (d * i) / n) * RING));
}
function go(agent, placeId, spot) {
  const from = placeOf(agent.at), to = placeOf(placeId);
  if (calm) { agent.root.position.copy(spot.pos); agent.root.rotation.y = spot.ry; agent.at = placeId; return Promise.resolve(); }
  const pts = [agent.root.position.clone()];
  if (from !== to) pts.push(from.door.inside, from.door.outside, ...from.path, ...ringArc(from.path.at(-1), to.path.at(-1)), ...[...to.path].reverse(), to.door.outside, to.door.inside);
  pts.push(spot.pos);
  const clean = pts.filter((p, i) => !i || p.distanceTo(pts[i - 1]) > 0.01);
  return new Promise((done) => { agent.path = { pts: clean, i: 1, ry: spot.ry, place: placeId, done }; });
}

function step(a, dt) {
  const q = a.path;
  let left = dt * 4.6;
  while (left > 0 && q.i < q.pts.length) {
    const d = a.root.position.distanceTo(q.pts[q.i]);
    if (d <= left) { a.root.position.copy(q.pts[q.i++]); left -= d; } else { a.root.position.lerp(q.pts[q.i], left / d); left = 0; }
  }
  if (q.i >= q.pts.length) { a.path = null; a.at = q.place; a.root.rotation.y = q.ry; q.done(); if (selected) refresh(); return; }
  const p = a.root.position, n = q.pts[q.i], want = Math.atan2(n.x - p.x, n.z - p.z);
  a.root.rotation.y += Math.atan2(Math.sin(want - a.root.rotation.y), Math.cos(want - a.root.rotation.y)) * Math.min(1, dt * 10);
}

// De vez en cuando alguien sale a dar una vuelta. Es solo ambiente: no significa que trabaje.
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
async function stroll() {
  await wait(9 + Math.random() * 9);
  const free = agents.filter((a) => a.boss && !a.busy && !a.path && a.id !== "claude" && a.status === "free");
  if (!document.hidden && free.length) {
    const a = free[Math.floor(Math.random() * free.length)];
    const others = places.filter((p) => p.id !== a.place && !agents.some((x) => x.at === p.id && x.place !== p.id));
    const to = others[Math.floor(Math.random() * others.length)];
    a.busy = true;
    await go(a, to.id, to.guest); await wait(3); await go(a, a.place, a.home);
    a.busy = false;
  }
  stroll();
}

// ---------- Datos ----------
let world = { boards: {}, lights: [], errors: [], at: null };
let work = [], selected = null, loaded = false, offline = false, readAt = 0, hush;
const say = (t) => { $("live").textContent = t; clearTimeout(hush); hush = setTimeout(() => { $("live").textContent = ""; }, 9000); };
const post = (path, data) => api(path, { method: "POST", body: JSON.stringify(data) });
const api = async (path, opts) => {
  const r = await fetch(path, opts && { ...opts, headers: { "content-type": "application/json" } });
  if (!r.ok) throw new Error(r.status);
  return r.json();
};
async function load(force) {
  try { world = await api(`/api/world${force ? "?force" : ""}`); offline = false; work = world.work; readAt = Date.now(); } catch { offline = true; }
  loaded = true;
  placeOf("servidor")?.show(offline ? [false] : world.lights);
  refresh();
}

// Quién se ve ocupado: el responsable del lugar con una sesión de Claude Code abierta. Esto es real.
const RANK = { working: 0, opening: 1, waiting: 2 };
const workOf = (id) => work.filter((w) => w.place === id).sort((a, b) => RANK[a.state] - RANK[b.state])[0]?.state;
function showWork() {
  for (const a of agents.filter((x) => x.boss)) {
    const state = workOf(a.place);
    a.working = state === "working" || state === "opening";
    placeOf(a.place).busy = a.working;
    a.setStatus(a.working ? "busy" : state === "waiting" ? "wait" : "free");
  }
}
let asking = false;
async function watch() {
  if (document.hidden || asking || offline) return;
  asking = true;
  const before = JSON.stringify(work);
  work = await api("/api/work").catch(() => work);
  asking = false;
  if (JSON.stringify(work) !== before) refresh();
}
// ---------- Interfaz ----------
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const labels = places.map((p) => {
  const b = el("button", null, "label");
  b.type = "button";
  b.addEventListener("click", () => select(selected === p.id ? null : p.id));
  $("labels").append(b);
  const h = (p.id === "deporte" ? 0.9 : 2.75) * (p.scale ?? 1), k = (-SIZE / 2 + 0.2) * (p.scale ?? 1);
  const tab = el("button", p.name);
  tab.type = "button";
  tab.addEventListener("click", () => select(p.id));
  $("places").append(tab);
  return { el: b, tab, place: p, at: p.pos.clone().add(new THREE.Vector3(k, h, k)) };
});

const actions = {
  day: () => world.today ?? { state: "unread", tasks: [], missed: [] }, stateOf: workOf, placeName: (id) => placeOf(id)?.name ?? "", go: (id) => select(id), places: PLACES.map((p) => [p.id, p.name]),
  open: openClaude,
  async back(id) { try { await post("/api/return", { id }); } catch { say(CONFIG.sample ? "Es el ejemplo: aquí volverías a esa sesión de Claude Code." : "No encontré esa sesión. Búscala en la lista de Claude Code."); } },
  async close(id) { try { work = await post("/api/close", { id }); } catch { say("No se pudo quitar. Vuelve a intentarlo."); } refresh(); },
  async mark(id, done) { try { world = await post("/api/mark", { id, done }); work = world.work; } catch { say("No se pudo marcar. Pulsa «Volver a leer» y prueba otra vez."); } refresh(); },
};
// Abre la sesión con el pedido escrito y manda a Claude con la carta al lugar que toca.
async function openClaude(task) {
  let end;
  try { end = await post("/api/claude", task); } catch { say("No se pudo abrir Claude Code. ¿Está instalado en esta computadora?"); return false; }
  work = end.work;
  say(CONFIG.sample ? "Es el ejemplo: aquí se abre Claude Code con el pedido ya escrito." : "Abierto en Claude Code. Revisa el pedido y envíalo.");
  refresh();
  deliver(placeOf(end.place));
  return true;
}

function sayToday() {
  const { say = "", state, tasks: list = [] } = world.today ?? {}, done = list.filter((t) => t.done).length;
  return state === "today" && list.length && done < list.length ? `${say} ${done ? `Van ${done} de ${list.length}` : list.length === 1 ? "Es lo único del día" : `Son ${list.length} para hoy`}.` : say;
}
const join = (list) => list.join(", ").replace(/, ([^,]*)$/, " y $1");
function sayTeam() {
  const names = (...states) => places.filter((p) => states.includes(actions.stateOf(p.id))).map((p) => p.name), on = names("working"), done = names("waiting");
  return [on.length ? `Hay trabajo en ${join(on)}.` : "Claude está libre.", done.length && `Te esperan en ${join(done)}.`].filter(Boolean).join(" ");
}

function refresh() {
  showWork();
  const isToday = world.today?.state === "today";
  for (const p of places) {
    const mine = isToday ? world.today.tasks.filter((t) => t.place === p.id) : [];
    p.paint(mine.filter((t) => !t.done).length, isToday && !mine.length && !actions.stateOf(p.id));
  }
  $("define").hidden = !loaded || offline || world.today?.state !== "empty";
  for (const l of labels) {
    const b = world.boards[l.place.id], state = workOf(l.place.id);
    l.el.replaceChildren(document.createTextNode(l.place.name));
    if (b?.badge) l.el.append(el("small", b.badge, b.todo ?? ""));
    if (state) l.el.append(el("small", { opening: "abierto en Claude", waiting: "te espera" }[state] ?? "trabajando", state === "waiting" ? "wait" : "busy"));
    for (const x of [l.el, l.tab]) x.setAttribute("aria-pressed", String(selected === l.place.id));
  }
  $("summary").textContent = !loaded ? "Leyendo tu información" : offline ? "No pude leer tus datos. ¿Sigue abierta la oficina en la terminal?" : sayToday();
  const hour = world.at && new Date(world.at).toLocaleTimeString("es-PE", { hour: "numeric", minute: "2-digit" });
  $("fresh").textContent = !world.at ? "" : world.errors.length ? `No se pudo leer: ${world.errors.join(", ")}` : `${CONFIG.sample ? "Datos de ejemplo. " : ""}Leído a las ${hour}`;

  document.body.classList.toggle("open", !!selected);
  $("panel").hidden = !selected;
  if (!selected) return;
  const p = placeOf(selected), mine = world.boards[p.id], here = agents.filter((a) => a.at === p.id && !a.path);
  $("p-name").textContent = p.name;
  $("p-lead").textContent = (p.id === "casa" && loaded && !offline ? sayTeam() : mine?.lead) || (loaded ? p.about : "Leyendo");
  if (mine) renderToday($("p-today"), p.id, mine.today, work, actions); else $("p-today").replaceChildren();
  if (mine) renderBoard($("p-board"), p.id, mine, actions); else $("p-board").replaceChildren();
  $("p-team").textContent = here.length ? `Aquí están: ${here.map((a) => a.name).join(", ")}.` : "";
}
let sizing;
addEventListener("resize", () => { clearTimeout(sizing); sizing = setTimeout(() => { if (selected) refresh(); frameOn(selected); }, 150); });

$("order").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("text").value.trim();
  if (!text) return $("text").focus();
  // Si hay un lugar abierto, va ahí; si no, el servidor lo deduce por las palabras del pedido.
  if (await openClaude({ text, place: selected ?? undefined })) $("text").value = "";
});

// Claude lleva la carta caminando y vuelve a casa.
async function deliver(target) {
  const claude = agentOf("claude");
  if (calm || claude.busy || target.id === "casa") return;
  claude.busy = true;
  const letter = new THREE.Group();
  box(letter, 0.5, 0.36, 0.05, "#fbfaf6", 0, 0, 0, 0.02);
  const seal = cyl(letter, 0.06, 0.06, 0.03, "#c4623f", 0, 0, 0, 16); seal.rotation.x = Math.PI / 2; seal.position.set(0, 0.18, 0.035);
  letter.position.set(0, 0.34, 0.42);
  claude.root.add(letter);
  await go(claude, target.id, target.guest);
  claude.root.remove(letter);
  await wait(1.2);
  await go(claude, "casa", claude.home);
  claude.busy = false;
}

$("define").addEventListener("click", () => openClaude({ place: "casa", text: "definir mi día", plan: true }));
$("close").addEventListener("click", () => select(null));
$("reload").addEventListener("click", async () => { $("reload").disabled = true; $("fresh").textContent = "Leyendo"; await load(true); $("reload").disabled = false; });
addEventListener("keydown", (e) => { if (e.key === "Escape") select(null); });

// ---------- Cámara: arrastrar mueve el mapa, la rueda acerca ----------
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 260);
const controls = new MapControls(camera, $("scene"));
Object.assign(controls, { enableDamping: true, zoomToCursor: true, minPolarAngle: 0.55, maxPolarAngle: 1.2, minAzimuthAngle: 0.2, maxAzimuthAngle: 1.37, minZoom: 0.7, maxZoom: 6 });
const center = at([2, 0.6], 0.6);
const goal = { target: center.clone(), zoom: 1, active: false };
controls.target.copy(center);
camera.position.copy(center).add(new THREE.Vector3(56, 49, 56));

let half = 16;
function resize() {
  const w = innerWidth, h = innerHeight, aspect = w / h;
  half = Math.max(12.4, 25.5 / aspect);
  Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
addEventListener("resize", resize);
resize();
if (innerWidth < 760) { goal.zoom = camera.zoom = 2; camera.updateProjectionMatrix(); }

// Encuadra el lugar en el espacio que deja libre el tablero; sin lugar, todo el mapa.
function frameOn(id) {
  goal.active = true;
  if (!id) { goal.target.copy(center); goal.zoom = innerWidth < 760 ? 2 : 1; return; }
  const p = placeOf(id), wide = innerWidth > 900, taken = wide ? $("panel").offsetWidth + 40 : 0, free = (innerWidth - taken) / innerWidth, view = 2 * half * (innerWidth / innerHeight);
  goal.zoom = (wide ? Math.min(half / 5.4, (view * free) / 11.5) : half / 11) / Math.max(1, p.scale ?? 1);
  goal.target.copy(p.pos).add(at(wide ? [((taken / 2) / innerWidth) * (view / goal.zoom), 0.4] : [0, 6]));
}
function select(id) {
  selected = id;
  refresh();
  $("panel").scrollTop = 0;
  frameOn(id);
}
controls.addEventListener("start", () => { goal.active = false; });

// Clic en un lugar o un agente = abrirlo (arrastrar no cuenta).
const ray = new THREE.Raycaster();
let down = null;
$("scene").addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
$("scene").addEventListener("pointerup", (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera);
  const o = ray.intersectObjects(scene.children, true)[0]?.object.userData;
  select(o?.agent ? agentOf(o.agent).at : o?.place ?? null);
});

// ---------- Animación: 30 cuadros por segundo y en pausa si no se ve ----------
const v = new THREE.Vector3(), clock = new THREE.Clock();
let t = 0, acc = 0;
function frame() {
  requestAnimationFrame(frame);
  acc += clock.getDelta();
  if (document.hidden || acc < 1 / 31) return;
  const dt = Math.min(acc, 0.1);
  acc = 0; t += dt;

  if (goal.active) {
    const k = calm ? 1 : 1 - Math.exp(-dt * 6), move = goal.target.clone().sub(controls.target).multiplyScalar(k);
    controls.target.add(move); camera.position.add(move);
    camera.zoom += (goal.zoom - camera.zoom) * k;
    camera.updateProjectionMatrix();
    if (move.length() < 0.001 && Math.abs(goal.zoom - camera.zoom) < 0.002) goal.active = false;
  }
  controls.update();
  // El mapa no se pierde de vista por arrastrar de más.
  const off = controls.target.clone().sub(center).setY(0);
  if (off.length() > 24) { const fix = off.setLength(24).add(center).setY(controls.target.y).sub(controls.target); controls.target.add(fix); camera.position.add(fix); }

  if (!calm) { land.tick(t); for (const p of places) p.tick(t, p.busy); }
  for (const a of agents) { if (!calm) a.tick(t); a.face(camera.quaternion); if (a.path) step(a, dt); }
  for (const p of places) if (p.leaf) {
    const near = agents.some((a) => a.path && Math.min(a.root.position.distanceTo(p.door.inside), a.root.position.distanceTo(p.door.outside)) < 1.3);
    p.open += ((near ? 1 : 0) - p.open) * Math.min(1, dt * 7);
    p.leaf.rotation.y = p.open * 1.75;
  }
  renderer.render(scene, camera);
  for (const l of labels) {
    v.copy(l.at).project(camera);
    l.el.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((0.5 - v.y * 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
  }
}

$("office").textContent = document.title = CONFIG.name;
refresh();
frame();
load();
setInterval(() => { if (!document.hidden) load(); }, 60_000);
setInterval(watch, 6000);
// Al volver a la oficina se relee, por si cambiaste un archivo.
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - readAt > 3000) load(); });
if (!calm) stroll();
window.oficina = { sky: (hhmm) => paintSky(clockOf(hhmm)), info: () => ({ ...renderer.info.render, agents: agents.map((a) => [a.id, a.at, !!a.path]) }) };
