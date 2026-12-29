// Maquetas de cada lugar. Cada función llena un grupo cuyo piso está en y = 0 y
// mide SIZE × SIZE; las paredes van en -x y -z, lejos de la cámara.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const SIZE = 6;
const H = SIZE / 2;

const mats = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...opts }));
  return mats.get(key);
}
const metal = (c) => mat(c, { metalness: 0.45, roughness: 0.42 });
const glow = (c, i = 1.6) => mat(c, { emissive: c, emissiveIntensity: i });

function add(parent, geo, material, x, y, z) {
  const m = new THREE.Mesh(geo, typeof material === "string" ? mat(material) : material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
// `y` es la base del objeto, no su centro: así todo queda apoyado.
export function box(p, w, h, d, m, x, y, z, r = 0.04) {
  const rad = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  return add(p, new RoundedBoxGeometry(w, h, d, 2, rad), m, x, y + h / 2, z);
}
export function cyl(p, r1, r2, h, m, x, y, z, seg = 24) {
  return add(p, new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y + h / 2, z);
}
function rod(p, a, b, r, m) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const mesh = add(p, new THREE.CylinderGeometry(r, r, A.distanceTo(B), 12), m, 0, 0, 0);
  mesh.position.copy(A).lerp(B, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
  return mesh;
}
export function group(p, x, y, z, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  p.add(g);
  return g;
}

// Una hoja que gira sobre su bisagra. `side` es el borde delantero: "x" (derecha) o "z" (izquierda).
function door(g, side, at, color) {
  const d = group(g, side === "x" ? H - 0.16 : at, 0, side === "x" ? at : H - 0.16, side === "x" ? Math.PI / 2 : 0);
  for (const x of [-0.62, 0.62]) box(d, 0.14, 1.72, 0.2, "#fbfaf6", x, 0, 0, 0.02);
  box(d, 1.38, 0.16, 0.22, "#fbfaf6", 0, 1.66, 0, 0.02);
  box(d, 1.1, 0.03, 0.5, "#6b5a48", 0, 0, 0.1, 0.01).castShadow = false;
  const leaf = group(d, -0.54, 0, 0);
  leaf.userData.live = true;
  box(leaf, 1.06, 1.6, 0.08, color, 0.54, 0.03, 0, 0.02);
  box(leaf, 0.66, 0.5, 0.1, "#cfe3e6", 0.54, 0.94, 0, 0.02);
  add(leaf, new THREE.SphereGeometry(0.055, 12, 10), metal("#e9b949"), 0.95, 0.76, 0.07);
  const p = (k) => (side === "x" ? [H + k, at] : [at, H + k]);
  return { inside: p(-0.75), outside: p(0.7), leaf, open: 0 };
}

function shell(g, floor, wallA, wallB, h = 2.1, entry = ["z", 0, "#2f6d64"]) {
  // Muros bajos al frente, con el hueco de la puerta, para que se vea el interior.
  const [side, at, doorColor] = entry, L = SIZE - 0.16, low = 0.42;
  for (const s of ["x", "z"]) {
    const spans = s === side ? [[-L / 2, at - 0.69], [at + 0.69, L / 2]] : [[-L / 2, L / 2]];
    for (const [a, b] of spans) {
      const c = (a + b) / 2;
      if (s === "x") box(g, 0.16, low, b - a, wallA, H - 0.16, 0, c, 0.02);
      else box(g, b - a, low, 0.16, wallB, c, 0, H - 0.16, 0.02);
    }
  }
  const f = box(g, SIZE - 0.16, 0.08, SIZE - 0.16, floor, 0, -0.08, 0, 0.02);
  f.castShadow = false;
  box(g, 0.16, h, SIZE - 0.16, wallA, -H + 0.16, 0, 0, 0.02);
  box(g, SIZE - 0.32, h, 0.16, wallB, 0.08, 0, -H + 0.16, 0.02);
  return door(g, side, at, doorColor);
}

function plant(p, x, z, s = 1) {
  const g = group(p, x, 0, z);
  g.scale.setScalar(s);
  cyl(g, 0.2, 0.15, 0.32, "#c56a45", 0, 0, 0);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, up = 0.55 + (i % 3) * 0.17;
    const leaf = add(g, new THREE.SphereGeometry(0.17, 10, 8), i % 2 ? "#3f7d54" : "#569468", Math.cos(a) * 0.19, up, Math.sin(a) * 0.19);
    leaf.scale.set(0.55, 1.25, 0.3);
    leaf.rotation.set(Math.sin(a) * 0.5, -a, Math.cos(a) * 0.5);
  }
}

function screen(p, w, h, draw) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = Math.round((256 * h) / w);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  m.userData.live = true;
  p.add(m);
  const paint = (t) => { draw(c.getContext("2d"), c.width, c.height, t); tex.needsUpdate = true; };
  paint(0);
  return { mesh: m, paint };
}

function casa(g, tone) {
  const entry = shell(g, "#c79a6b", "#e9dfcb", "#dfe7df", 2.1, ["x", 1.9, tone ?? "#b3492f"]);
  for (let i = -4; i <= 4; i++) box(g, 0.018, 0.012, SIZE - 0.4, "#a97d51", i * 0.62, 0, 0, 0.004).castShadow = false;
  // Ventana
  box(g, 1.7, 1.1, 0.07, "#fbfaf6", 1.35, 0.72, -H + 0.27, 0.02);
  box(g, 1.5, 0.9, 0.06, glow("#bfe0ea", 0.35), 1.35, 0.82, -H + 0.29, 0.01);
  box(g, 0.05, 0.9, 0.08, "#fbfaf6", 1.35, 0.82, -H + 0.3, 0.01);
  // Alfombra, sofá y mesa
  cyl(g, 1.42, 1.42, 0.03, "#2f6d64", 0.75, 0, 0.85, 48);
  cyl(g, 1.18, 1.18, 0.035, "#e6d9bd", 0.75, 0, 0.85, 48);
  const s = group(g, 0.75, 0, -1.35);
  box(s, 2.3, 0.34, 0.95, "#b3492f", 0, 0.12, 0, 0.1);
  box(s, 2.3, 0.62, 0.28, "#a64029", 0, 0.36, -0.36, 0.12);
  for (const x of [-1.05, 1.05]) box(s, 0.27, 0.56, 0.95, "#a64029", x, 0.12, 0, 0.11);
  for (const x of [-0.45, 0.45]) box(s, 0.86, 0.15, 0.68, "#c85a3d", x, 0.43, 0.09, 0.07);
  const cushion = box(s, 0.42, 0.4, 0.16, "#e9b949", 0.66, 0.54, -0.12, 0.08);
  cushion.rotation.x = -0.25;
  cyl(g, 0.48, 0.48, 0.07, "#8a5a36", 0.75, 0.36, 0.7);
  cyl(g, 0.07, 0.2, 0.36, "#5c3b22", 0.75, 0, 0.7);
  cyl(g, 0.075, 0.06, 0.13, "#fbfaf6", 0.9, 0.43, 0.75, 16);
  // Repisa con una laptop cerrada y el router
  const r = group(g, -2.42, 0, 0.35);
  box(r, 0.62, 1.02, 2.1, "#8a5a36", 0, 0, 0, 0.03);
  for (const z of [-0.5, 0.5]) box(r, 0.05, 0.8, 0.9, "#a87247", 0.31, 0.11, z, 0.02);
  box(r, 0.5, 0.08, 0.78, metal("#23282d"), 0, 1.02, -0.3, 0.03);
  box(r, 0.5, 0.025, 0.78, metal("#30373d"), 0, 1.105, -0.3, 0.01);
  const led = add(r, new THREE.SphereGeometry(0.03, 10, 8), glow("#45e08a", 2.4), 0.26, 1.07, 0);
  led.castShadow = false;
  led.userData.live = true;
  box(r, 0.3, 0.07, 0.42, "#fbfaf6", 0, 1.02, 0.62, 0.03);
  for (const z of [0.46, 0.78]) cyl(r, 0.018, 0.018, 0.36, "#fbfaf6", -0.08, 1.07, z, 8);
  // Lámpara
  cyl(g, 0.22, 0.24, 0.05, "#2a3236", -1.15, 0, -2.25);
  cyl(g, 0.025, 0.025, 1.5, "#2a3236", -1.15, 0.03, -2.25, 10);
  cyl(g, 0.2, 0.32, 0.36, glow("#ffdf9e", 0.75), -1.15, 1.42, -2.25);
  plant(g, 2.4, -2.3, 1.15);
  plant(g, -2.35, 2.3, 0.95);
  return { entry, boss: [-0.75, 1.9, 0.8], guest: [0.35, 2.35, -0.6], subs: [], tick: (t) => { led.visible = Math.sin(t * 4) > -0.6; } };
}

function taller(g, tone) {
  const entry = shell(g, "#9ba3a3", "#d7dad4", "#c8cecb", 2.3, ["z", 1.45, tone ?? "#2f8f83"]);
  // Franja y líneas de seguridad
  box(g, 0.03, 0.34, SIZE - 0.34, "#e9b949", -H + 0.26, 0.55, 0, 0.01);
  box(g, SIZE - 0.5, 0.34, 0.03, "#e9b949", 0.08, 0.55, -H + 0.26, 0.01);
  for (const [w, d, x, z] of [[4.9, 0.09, 0.2, 1.5], [0.09, 3.9, 2.65, -0.45]]) box(g, w, 0.012, d, "#e9b949", x, 0, z, 0.004).castShadow = false;
  // Máquina herramienta: bancada, columna, cabezal y mesa con una pieza
  const m = group(g, -0.15, 0, -1.05);
  box(m, 3.9, 0.36, 1.25, metal("#3b4449"), 0, 0, 0, 0.05);
  for (const z of [-0.36, 0.36]) box(m, 3.7, 0.06, 0.12, metal("#aeb6b8"), 0, 0.36, z, 0.01);
  box(m, 0.92, 1.75, 1.05, "#2f8f83", -1.35, 0.36, 0, 0.06);
  box(m, 0.5, 0.34, 0.5, "#2b3236", -1.35, 2.11, 0, 0.05);
  box(m, 0.62, 0.62, 0.72, metal("#4b555a"), -0.72, 0.86, 0, 0.06);
  const spindle = group(m, -0.36, 1.17, 0);
  spindle.userData.live = true;
  const s1 = cyl(spindle, 0.2, 0.2, 0.24, metal("#8d979a"), 0, -0.12, 0); s1.rotation.z = Math.PI / 2; s1.position.set(0.1, 0, 0);
  const s2 = cyl(spindle, 0.075, 0.075, 0.82, metal("#ccd2d3"), 0, 0, 0); s2.rotation.z = Math.PI / 2; s2.position.set(0.55, 0, 0);
  box(spindle, 0.09, 0.26, 0.07, metal("#d5dadb"), 0.84, -0.13, 0, 0.01);
  const table = group(m, 1.02, 0.42, 0);
  box(table, 1.15, 0.18, 1.1, metal("#6c777b"), 0, 0, 0, 0.03);
  box(table, 0.34, 0.24, 0.84, metal("#525c60"), 0, 0.18, 0, 0.03);
  // La pieza, de pie frente al husillo
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.36, 0, Math.PI * 2);
  shape.holes.push(new THREE.Path().absarc(0, 0, 0.215, 0, Math.PI * 2));
  const ext = { depth: 0.2, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 32 };
  const piece = group(table, -0.1, 0.75, 0, Math.PI / 2);
  add(piece, new THREE.ExtrudeGeometry(shape, ext), metal("#b9c0c1"), 0, 0, 0);
  const small = new THREE.Shape();
  small.absarc(0, 0, 0.2, 0, Math.PI * 2);
  small.holes.push(new THREE.Path().absarc(0, 0, 0.11, 0, Math.PI * 2));
  add(piece, new THREE.ExtrudeGeometry(small, ext), metal("#b9c0c1"), 0, 1.02, 0);
  const web = new THREE.Shape([new THREE.Vector2(-0.19, 0.3), new THREE.Vector2(0.19, 0.3), new THREE.Vector2(0.1, 0.86), new THREE.Vector2(-0.1, 0.86)]);
  add(piece, new THREE.ExtrudeGeometry(web, { ...ext, depth: 0.12 }), metal("#a4acad"), 0, 0, 0.04);
  // Puente grúa
  for (const z of [-2.35, 2.55]) { box(g, 0.17, 2.5, 0.17, "#2f8f83", 2.3, 0, z, 0.02); box(g, 0.42, 0.06, 0.42, "#2b3236", 2.3, 0, z, 0.02); }
  box(g, 0.24, 0.26, 5.1, "#2f8f83", 2.3, 2.45, 0.1, 0.03);
  const hoist = group(g, 2.3, 2.45, 0.2);
  hoist.userData.live = true;
  box(hoist, 0.42, 0.24, 0.42, "#2b3236", 0, -0.22, 0, 0.04);
  rod(hoist, [0, -0.2, 0], [0, -0.95, 0], 0.018, metal("#30373a"));
  const hook = add(hoist, new THREE.TorusGeometry(0.1, 0.032, 8, 20, Math.PI * 1.5), metal("#c4531f"), 0, -1.05, 0);
  hook.rotation.z = Math.PI * 0.75;
  // Un eje sobre caballetes
  const c = group(g, -0.55, 0, 2.15);
  for (const x of [-1.05, 1.05]) { box(c, 0.16, 0.5, 0.5, "#8a5a36", x, 0, 0, 0.02); }
  const shaft = group(c, 0, 0.62, 0);
  const main = (x, w, r = 0.12) => { const k = cyl(shaft, r, r, w, metal("#c3c9ca"), 0, 0, 0, 20); k.rotation.z = Math.PI / 2; k.position.set(x, 0, 0); };
  main(-1.05, 0.5); main(1.05, 0.5); main(0, 0.24); main(-1.36, 0.1, 0.25);
  [-0.6, 0.6].forEach((x, i) => {
    const s = i ? -1 : 1;
    for (const dx of [-0.23, 0.23]) box(shaft, 0.12, 0.62, 0.32, metal("#89938f"), x + dx, -0.31 + s * 0.07, 0, 0.05);
    const pin = cyl(shaft, 0.1, 0.1, 0.36, metal("#d8dddd"), 0, 0, 0, 18); pin.rotation.z = Math.PI / 2; pin.position.set(x, s * 0.2, 0);
  });
  // Carro de herramientas
  const t = group(g, -2.3, 0, 0.75);
  box(t, 0.62, 0.8, 0.95, "#b3492f", 0, 0.12, 0, 0.04);
  for (let i = 0; i < 4; i++) box(t, 0.03, 0.04, 0.7, metal("#d5dadb"), 0.32, 0.25 + i * 0.17, 0, 0.01);
  for (const x of [-0.2, 0.2]) for (const z of [-0.35, 0.35]) cyl(t, 0.07, 0.07, 0.12, "#23282d", x, 0, z, 12);
  return {
    entry, boss: [1.6, 0.1, 0.6], guest: [2.45, 1.1, 0.2], subs: [[-1.5, 0.95, 0.5], [-0.55, 0.85, 0.9], [0.45, 1.0, 0.5]],
    tick: (time, busy) => { if (busy) spindle.rotation.x = time * 7; hoist.position.z = 0.2 + Math.sin(time * (busy ? 0.7 : 0.16)) * 1.3; },
  };
}

function contenido(g, tone) {
  const entry = shell(g, "#6d5a55", "#46606a", "#46606a", 2.1, ["x", 2.1, tone ?? "#d5562f"]);
  // Fondo de papel curvo
  const pts = [];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * (Math.PI / 2); pts.push([0.7 - Math.sin(a) * 0.7, 0.7 - Math.cos(a) * 0.7]); }
  const prof = [[2.3, 0], ...pts, [0, 1.95]];
  const pos = [], idx = [];
  prof.forEach(([d, y], i) => { pos.push(-1.05, y + 0.015, d, 1.05, y + 0.015, d); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const sweep = add(g, geo, mat("#ee9f7c", { side: THREE.DoubleSide }), 1.45, 0, -2.6);
  sweep.castShadow = false;
  const roll = cyl(g, 0.07, 0.07, 2.4, "#e9dfcb", 1.45, 1.9, -2.58); roll.rotation.z = Math.PI / 2; roll.position.y = 1.98;
  box(g, 0.42, 0.44, 0.42, "#fbfaf6", 1.45, 0.02, -1.75, 0.03);
  // Aro de luz y cámara con trípode
  const legs = (x, z, h, m) => { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; rod(g, [x, h, z], [x + Math.cos(a) * 0.4, 0, z + Math.sin(a) * 0.4], 0.022, m); } };
  legs(0.1, 0.35, 0.95, "#23282d");
  rod(g, [0.1, 0.95, 0.35], [0.1, 1.35, 0.35], 0.022, "#23282d");
  const ring = add(g, new THREE.TorusGeometry(0.34, 0.055, 12, 40), glow("#fff1d2", 1.5), 0.1, 1.68, 0.35);
  ring.rotation.y = Math.atan2(1.35, -2.1); ring.castShadow = false;
  legs(1.75, 1.0, 1.02, "#23282d");
  const cam = group(g, 1.75, 1.05, 1.0, 0.12);
  box(cam, 0.46, 0.32, 0.26, "#2a3034", 0, 0, 0, 0.05);
  box(cam, 0.18, 0.1, 0.18, "#2a3034", 0, 0.31, 0, 0.03);
  const lens = cyl(cam, 0.11, 0.12, 0.28, metal("#3f484d"), 0, 0, 0); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.16, -0.24);
  const rec = add(cam, new THREE.SphereGeometry(0.028, 8, 8), glow("#ff4a35", 2.2), 0.16, 0.33, 0.1);
  rec.userData.live = true;
  // Escritorio con dos monitores
  const d = group(g, -2.0, 0, -0.35);
  box(d, 1.15, 0.09, 3.0, "#d9b483", 0, 0.78, 0, 0.03);
  for (const x of [-0.45, 0.45]) for (const z of [-1.35, 1.35]) box(d, 0.08, 0.78, 0.08, "#23282d", x, 0, z, 0.01);
  const bars = [0.35, 0.5, 0.42, 0.7, 0.58, 0.82, 0.66];
  const s1 = [];
  [[-0.68, 0], [0.62, 1]].forEach(([z, k]) => {
    const mon = group(d, -0.22, 0.87, z, Math.PI / 2 + (k ? 0.16 : -0.16));
    box(mon, 0.34, 0.03, 0.24, "#23282d", 0, 0, 0, 0.01);
    box(mon, 0.07, 0.24, 0.05, "#23282d", 0, 0, -0.03, 0.01);
    box(mon, 1.18, 0.74, 0.07, "#1c2124", 0, 0.2, 0, 0.03);
    const s = screen(mon, 1.08, 0.64, (c, w, h, t) => {
      c.fillStyle = k ? "#17353d" : "#fbfaf6"; c.fillRect(0, 0, w, h);
      if (k) {
        c.strokeStyle = "#f3c969"; c.lineWidth = 6; c.beginPath();
        for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.72 - (x / w) * h * 0.38 + Math.sin(x / 22 + t * 2) * 9);
        c.stroke();
      } else bars.forEach((b, i) => {
        const v = Math.min(0.9, b + Math.sin(t * 1.6 + i) * 0.07);
        c.fillStyle = i === 5 ? "#d5562f" : "#2f6d64"; c.fillRect(18 + i * 32, h - 14 - v * h * 0.8, 22, v * h * 0.8);
      });
    });
    s.mesh.position.set(0, 0.57, 0.04); s1.push(s);
  });
  box(d, 0.26, 0.03, 0.8, "#fbfaf6", 0.32, 0.87, -0.1, 0.012);
  box(g, 0.62, 0.1, 0.62, "#d5562f", -0.85, 0.48, -0.4, 0.05);
  box(g, 0.1, 0.62, 0.6, "#d5562f", -0.52, 0.62, -0.4, 0.05);
  cyl(g, 0.045, 0.045, 0.48, metal("#30373a"), -0.85, 0, -0.4, 12);
  cyl(g, 0.3, 0.32, 0.05, "#23282d", -0.85, 0, -0.4);
  plant(g, -2.35, 2.35, 1.1);
  let last = 0;
  return {
    entry, boss: [-0.35, 1.05, 0.8], guest: [1.3, -0.55, 0.5], subs: [[0.0, 2.35, 0.6], [-1.4, 1.95, 0.9]],
    tick: (t, busy) => { rec.visible = Math.sin(t * 5) > 0; if (busy && t - last > 0.12) { last = t; s1.forEach((s) => s.paint(t)); } },
  };
}

function proyectos(g, tone) {
  const entry = shell(g, "#7f9a94", "#efe6d2", "#efe6d2", 2.1, ["z", -0.45, tone ?? "#2f6fc4"]);
  // Tablero de herramientas
  box(g, 2.5, 1.05, 0.06, "#2f6d64", -0.75, 0.95, -H + 0.27, 0.02);
  for (let i = 0; i < 6; i++) box(g, 0.09, 0.42 + (i % 3) * 0.13, 0.06, metal(i % 2 ? "#d5dadb" : "#e9b949"), -1.72 + i * 0.39, 1.22 - (i % 3) * 0.05, -H + 0.33, 0.02);
  // Banco con brazo robótico
  box(g, 3.1, 0.12, 1.15, "#d9b483", -0.75, 0.74, -1.95, 0.03);
  for (const x of [-2.15, 0.65]) box(g, 0.12, 0.74, 1.0, "#23282d", x, 0, -1.95, 0.02);
  const arm = group(g, 0.95, 0, 0.55);
  cyl(arm, 0.62, 0.68, 0.16, "#46525c", 0, 0, 0, 40);
  const yaw = group(arm, 0, 0.16, 0);
  yaw.userData.live = true;
  cyl(yaw, 0.3, 0.38, 0.34, "#e4682f", 0, 0, 0, 32);
  const joint = (p, r, w) => { const k = cyl(p, r, r, w, "#2b3236", 0, 0, 0, 24); k.rotation.x = Math.PI / 2; k.position.set(0, 0, 0); };
  const sh = group(yaw, 0, 0.46, 0); joint(sh, 0.22, 0.46);
  box(sh, 0.27, 1.12, 0.27, "#e4682f", 0, 0.04, 0, 0.1);
  const el = group(sh, 0, 1.18, 0); joint(el, 0.18, 0.4);
  box(el, 0.22, 0.86, 0.22, "#e4682f", 0, 0.03, 0, 0.09);
  const wr = group(el, 0, 0.94, 0); joint(wr, 0.13, 0.3);
  cyl(wr, 0.08, 0.1, 0.22, metal("#aeb6b8"), 0, 0.04, 0, 16);
  for (const z of [-0.09, 0.09]) box(wr, 0.08, 0.24, 0.035, "#2b3236", 0, 0.26, z, 0.01);
  // Impresora 3D
  const p = group(g, -1.55, 0.86, -1.95);
  box(p, 0.95, 0.12, 0.85, "#23282d", 0, 0, 0, 0.03);
  for (const x of [-0.42, 0.42]) box(p, 0.07, 0.95, 0.07, metal("#555f63"), x, 0.12, -0.2, 0.01);
  box(p, 0.91, 0.08, 0.08, metal("#555f63"), 0, 1.05, -0.2, 0.01);
  box(p, 0.62, 0.03, 0.6, metal("#8d979a"), 0, 0.17, 0.02, 0.01);
  const piece = cyl(p, 0.13, 0.17, 0.28, "#2f6fc4", 0, 0.2, 0.02, 6);
  const gantry = group(p, 0, 0.62, -0.13);
  gantry.userData.live = true;
  box(gantry, 0.86, 0.06, 0.06, metal("#aeb6b8"), 0, 0, 0, 0.01);
  const head = group(gantry, 0, 0, 0.12);
  box(head, 0.18, 0.2, 0.18, "#e9b949", 0, -0.07, 0, 0.03);
  cyl(head, 0.045, 0.012, 0.08, metal("#c08a3a"), 0, -0.14, 0, 12);
  const spool = add(g, new THREE.TorusGeometry(0.17, 0.075, 10, 24), "#2f6fc4", 0.05, 1.12, -2.0); spool.rotation.y = 0.5;
  // Rover
  const v = group(g, -1.65, 0, 1.75, 0.5);
  box(v, 1.05, 0.2, 0.66, "#e9b949", 0, 0.2, 0, 0.07);
  box(v, 0.44, 0.14, 0.42, "#23282d", -0.12, 0.4, 0, 0.03);
  cyl(v, 0.13, 0.13, 0.12, "#46525c", 0.26, 0.4, 0, 20);
  for (const x of [-0.35, 0.35]) for (const z of [-0.38, 0.38]) { const w = cyl(v, 0.2, 0.2, 0.14, "#23282d", 0, 0, 0, 20); w.rotation.x = Math.PI / 2; w.position.set(x, 0.2, z); }
  // Cajas de piezas
  for (let i = 0; i < 6; i++) box(g, 0.42, 0.24, 0.42, ["#b3492f", "#2f6d64", "#e9b949"][i % 3], -2.45, (i % 3) * 0.26, -0.5 + Math.floor(i / 3) * 0.5, 0.03);
  const pose = (t, k) => {
    yaw.rotation.y = -0.6 + Math.sin(t * 0.8) * 0.9 * k;
    sh.rotation.z = -0.35 + Math.sin(t * 1.1) * 0.28 * k;
    el.rotation.z = -1.15 + Math.cos(t * 1.1) * 0.35 * k;
    wr.rotation.z = -0.75 + Math.sin(t * 1.7) * 0.3 * k;
    head.position.x = Math.sin(t * 2.3) * 0.24 * k;
  };
  pose(0, 0);
  return { entry, boss: [-0.3, 1.0, 0.8], guest: [2.3, 1.2, 0.2], subs: [[1.7, 2.35, 0.6], [-2.2, 0.8, 0.7]], tick: (t, busy) => { if (busy) pose(t, 1); piece.visible = true; } };
}

function clientes(g, tone) {
  const entry = shell(g, "#b98d64", "#3b6ea8", "#f1ece2", 2.1, ["z", -0.9, tone ?? "#46525c"]);
  // Pantalla de reunión
  box(g, 2.3, 1.2, 0.07, "#23282d", 0.5, 0.68, -H + 0.28, 0.03);
  const s = screen(g, 2.16, 1.06, (c, w, h, t) => {
    c.fillStyle = "#fbfaf6"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#3b6ea8"; c.fillRect(0, 0, w, 16);
    c.fillStyle = "#c9c4b8"; for (let i = 0; i < 4; i++) c.fillRect(16, 32 + i * 17, 96 - (i % 2) * 24, 7);
    [0.4, 0.62, 0.86].forEach((b, i) => { const v = b + Math.sin(t * 1.5 + i) * 0.05; c.fillStyle = i === 2 ? "#3b6ea8" : "#46525c"; c.fillRect(140 + i * 34, h - 14 - v * 78, 24, v * 78); });
  });
  s.mesh.position.set(0.5, 1.28, -H + 0.325);
  // Mesa con cuatro sillas y papeles
  box(g, 2.9, 0.1, 1.35, "#8a5a36", 0.5, 0.74, -0.55, 0.05);
  for (const x of [-0.5, 1.5]) { box(g, 0.14, 0.74, 0.7, "#23282d", x, 0, -0.55, 0.02); box(g, 0.2, 0.05, 1.05, "#23282d", x, 0, -0.55, 0.02); }
  for (const x of [-0.25, 1.25]) for (const [z, k] of [[-1.55, -1], [0.45, 1]]) {
    box(g, 0.56, 0.09, 0.54, "#46525c", x, 0.44, z, 0.04);
    box(g, 0.56, 0.52, 0.08, "#46525c", x, 0.56, z + k * 0.26, 0.04);
    for (const dx of [-0.22, 0.22]) for (const dz of [-0.2, 0.2]) cyl(g, 0.018, 0.018, 0.44, "#23282d", x + dx, 0, z + dz, 8);
  }
  for (const [x, z, a] of [[-0.3, -0.35, 0.2], [0.6, -0.72, -0.15], [1.3, -0.35, 0.1]]) { const p = box(g, 0.3, 0.012, 0.42, "#fbfaf6", x, 0.84, z, 0.004); p.rotation.y = a; }
  box(g, 0.42, 0.03, 0.3, metal("#aeb6b8"), 0.55, 0.84, -0.32, 0.01);
  // Archivador con carpetas
  const f = group(g, -2.42, 0, -0.9);
  box(f, 0.6, 1.15, 1.7, "#f1ece2", 0, 0, 0, 0.03);
  for (let i = 0; i < 3; i++) { box(f, 0.03, 0.31, 1.58, "#e0d8c8", 0.3, 0.06 + i * 0.36, 0, 0.01); box(f, 0.04, 0.04, 0.4, metal("#8d979a"), 0.33, 0.21 + i * 0.36, 0, 0.01); }
  for (let i = 0; i < 6; i++) box(f, 0.36, 0.4 + (i % 2) * 0.06, 0.12, ["#3b6ea8", "#46525c", "#e9b949"][i % 3], 0, 1.15, -0.62 + i * 0.15, 0.01);
  plant(g, 2.4, -2.3, 1.2);
  plant(g, -2.35, 2.3, 0.95);
  let last = 0;
  return { entry, boss: [0.4, 1.75, 0.7], guest: [-1.2, 1.2, 0.8], subs: [[1.75, 1.95, 0.5]], tick: (t, busy) => { if (busy && t - last > 0.12) { last = t; s.paint(t); } } };
}

function estudio(g, tone) {
  const entry = shell(g, "#a9835c", "#33566b", "#e8e2d3", 2.1, ["x", 1.6, tone ?? "#e9b949"]);
  // Estante de libros
  const sh = group(g, -0.9, 0, -2.5);
  box(sh, 2.9, 1.85, 0.08, "#6e4a30", 0, 0, -0.2, 0.01);
  for (const x of [-1.45, 0, 1.45]) box(sh, 0.08, 1.85, 0.48, "#8a5a36", x, 0, 0, 0.01);
  const tones = ["#b3492f", "#2f6d64", "#e9b949", "#46525c", "#e9dfcb", "#6b4f8a"];
  for (let k = 0; k < 4; k++) {
    box(sh, 2.9, 0.06, 0.48, "#8a5a36", 0, k * 0.6, 0, 0.01);
    if (k < 3) for (let i = 0; i < 17; i++) if ((i * 7 + k * 5) % 11 > 1) box(sh, 0.11, 0.34 + ((i * 3 + k) % 4) * 0.045, 0.3, tones[(i * 5 + k * 2) % 6], -1.32 + i * 0.165, 0.06 + k * 0.6, 0.02, 0.01);
  }
  // Pizarra con una curva y un triángulo
  const b = group(g, -H + 0.27, 0, 0.35, Math.PI / 2);
  box(b, 2.5, 1.25, 0.06, "#8a5a36", 0, 0.62, 0, 0.02);
  const s = screen(b, 2.34, 1.1, (c, w, h) => {
    c.fillStyle = "#24453b"; c.fillRect(0, 0, w, h);
    c.strokeStyle = "#e6efe6"; c.lineWidth = 3; c.lineJoin = "round";
    c.beginPath(); c.moveTo(24, 18); c.lineTo(24, 98); c.lineTo(128, 98); c.stroke();
    c.beginPath(); c.moveTo(168, 92); c.lineTo(228, 92); c.lineTo(228, 40); c.closePath(); c.stroke(); c.strokeRect(218, 82, 10, 10);
    c.strokeStyle = "#f3c969"; c.beginPath(); for (let x = 0; x <= 96; x += 4) c.lineTo(28 + x, 92 - 62 * (x / 96) ** 2); c.stroke();
  });
  s.mesh.position.set(0, 1.245, 0.035);
  // Escritorio con laptop y papeles
  box(g, 2.2, 0.09, 1.1, "#d9b483", 1.3, 0.76, -0.75, 0.03);
  for (const x of [0.32, 2.28]) for (const z of [-1.2, -0.3]) box(g, 0.08, 0.76, 0.08, "#23282d", x, 0, z, 0.01);
  box(g, 0.62, 0.03, 0.42, metal("#aeb6b8"), 1.1, 0.85, -0.62, 0.01);
  const lid = box(g, 0.62, 0.42, 0.03, metal("#aeb6b8"), 1.1, 0.87, -0.88, 0.01); lid.rotation.x = -0.25;
  for (const [x, z, a] of [[1.9, -0.6, 0.2], [1.95, -0.95, -0.3]]) { const p = box(g, 0.3, 0.03, 0.42, "#fbfaf6", x, 0.85, z, 0.004); p.rotation.y = a; }
  // Globo terráqueo sobre un pedestal
  box(g, 0.9, 0.55, 0.75, "#e8e2d3", -1.0, 0, -0.7, 0.04);
  cyl(g, 0.2, 0.24, 0.06, "#6e4a30", -1.0, 0.55, -0.7); cyl(g, 0.025, 0.025, 0.16, metal("#c08a3a"), -1.0, 0.6, -0.7, 10);
  add(g, new THREE.SphereGeometry(0.34, 28, 20), "#3f86b5", -1.0, 1.05, -0.7);
  for (const [a, y, r] of [[0.7, 0.12, 0.2], [1.5, -0.1, 0.17], [2.6, 0.08, 0.15]]) add(g, new THREE.SphereGeometry(r, 16, 12), "#7aa652", -1.0 + Math.cos(a) * 0.19, 1.05 + y, -0.7 + Math.sin(a) * 0.19);
  plant(g, 2.4, -2.3, 1.1);
  return { entry, boss: [-0.6, 1.55, 0.8], guest: [1.4, 1.0, 0.2], subs: [[-1.7, 2.1, 0.8]], tick: () => {} };
}

// Velero de adorno, frente a la isla.
export function boat(g, s = 1) {
  g.scale.setScalar(s);
  const hull = add(g, new THREE.CapsuleGeometry(0.42, 1.5, 6, 16), "#b3492f", 0, 0.12, 0);
  hull.rotation.z = Math.PI / 2; hull.scale.z = 0.8;
  box(g, 1.75, 0.08, 0.6, "#e6d9bd", 0, 0.42, 0, 0.03);
  cyl(g, 0.035, 0.045, 2.1, "#6e4a30", 0.1, 0.45, 0, 10);
  const sail = (pts, color) => { const m = add(g, new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))), mat(color, { side: THREE.DoubleSide }), 0, 0, 0.01); return m; };
  sail([[0.02, 0.75], [-0.95, 0.75], [0.02, 2.45]], "#fbfaf6");
  sail([[0.18, 0.75], [0.85, 0.75], [0.18, 2.1]], "#e9b949");
  return g;
}

function servidor(g, tone) {
  const entry = shell(g, "#59666c", "#2b363c", "#37454c", 2.1, ["x", 1.4, tone ?? "#3f9a6d"]);
  // La laptop con la tapa cerrada, sobre su mesa y en grande
  box(g, 3.3, 0.7, 2.0, "#d9b483", -0.6, 0, -1.4, 0.05);
  box(g, 2.3, 0.14, 1.55, metal("#23282d"), -0.6, 0.7, -1.4, 0.05);
  box(g, 2.3, 0.05, 1.55, metal("#343c42"), -0.6, 0.85, -1.4, 0.03);
  box(g, 0.5, 0.012, 0.1, glow("#c8372d", 0.9), -0.6, 0.9, -1.4, 0.004);
  const led = add(g, new THREE.SphereGeometry(0.045, 10, 8), glow("#45e08a", 2.4), 0.4, 0.78, -0.61);
  led.userData.live = true;
  // Los dos discos
  for (const [x, c] of [[1.75, "#8d979a"], [2.4, "#46525c"]]) { box(g, 0.5, 1.1, 0.8, metal(c), x, 0, -2.2, 0.04); box(g, 0.3, 0.05, 0.02, glow("#45e08a", 1.2), x, 0.85, -1.79, 0.005); }
  // Tablero de luces: una por cada fuente que lee la oficina; roja si no se pudo leer
  const panel = group(g, -H + 0.27, 0, 0.9, Math.PI / 2);
  box(panel, 2.5, 1.2, 0.07, "#1c2124", 0, 0.65, 0, 0.03);
  let state = [];
  const s = screen(panel, 2.36, 1.06, (c, w, h) => {
    c.fillStyle = "#11181b"; c.fillRect(0, 0, w, h);
    state.slice(0, 5).forEach((ok, i) => { c.fillStyle = ok ? "#45e08a" : "#ff5a45"; c.beginPath(); c.arc(28, 18 + i * 20, 6, 0, 7); c.fill(); c.fillStyle = "#4a5b62"; c.fillRect(48, 15 + i * 20, 150 - (i * 37) % 70, 6); });
  });
  s.mesh.position.set(0, 1.25, 0.04);
  return {
    entry, boss: [0.1, 1.5, 0.7], guest: [1.6, 0.6, 0.4], subs: [],
    tick: (t) => { led.visible = Math.sin(t * 4) > -0.6; },
    show: (list) => { state = list; s.paint(0); },
  };
}

function deporte(g) {
  const f = box(g, SIZE + 1.4, 0.08, SIZE - 0.2, "#c2553a", 0, -0.08, 0, 0.02); f.castShadow = false;
  // Pista ovalada con carriles
  const oval = (rx, rz, m, y) => {
    const s = new THREE.Shape(), L = rx - rz;
    s.absarc(L, 0, rz, -Math.PI / 2, Math.PI / 2); s.absarc(-L, 0, rz, Math.PI / 2, Math.PI * 1.5);
    const o = add(g, new THREE.ShapeGeometry(s, 24), m, 0, y, 0); o.rotation.x = -Math.PI / 2; o.castShadow = false;
  };
  for (let i = 0; i < 4; i++) { oval(3.4 - i * 0.36, 2.65 - i * 0.36, "#f4e9dc", 0.01 + i * 0.012); oval(3.37 - i * 0.36, 2.62 - i * 0.36, "#c2553a", 0.016 + i * 0.012); }
  oval(2.0, 1.25, "#6fa368", 0.065);
  // Piscina, barra con discos y arco de meta
  box(g, 2.1, 0.12, 0.95, "#fbfaf6", 0, 0.06, -0.35, 0.04);
  box(g, 1.85, 0.03, 0.7, mat("#4bb3d1", { roughness: 0.15 }), 0, 0.165, -0.35, 0.01);
  for (const z of [-0.47, -0.23]) box(g, 1.8, 0.012, 0.025, "#e4682f", 0, 0.195, z, 0.004);
  rod(g, [-0.75, 0.24, 0.72], [0.75, 0.24, 0.72], 0.025, metal("#c3c9ca"));
  for (const x of [-0.6, -0.5, 0.5, 0.6]) { const p = cyl(g, 0.21, 0.21, 0.07, "#23282d", 0, 0, 0, 24); p.rotation.z = Math.PI / 2; p.position.set(x, 0.28, 0.72); }
  for (const z of [1.2, 2.7]) box(g, 0.14, 1.9, 0.14, "#23282d", 0.7, 0, z, 0.02);
  box(g, 0.16, 0.42, 1.65, "#e9b949", 0.7, 1.75, 1.95, 0.03);
  return { entry: { inside: [-3.0, 0], outside: [-4.2, 0], leaf: null }, boss: [-1.55, 1.9, 0.8], guest: [-2.9, 1.2, 0.8], subs: [], tick: () => {} };
}

// Guirnalda de focos de lado a lado: es de donde sale la luz del lugar por la noche.
export const bulbs = new THREE.MeshStandardMaterial({ color: "#fff3d6", emissive: "#ffb65c", emissiveIntensity: 0, roughness: 0.4 });
export function garland(g, reach = H) {
  const a = reach - 0.1, top = 2.75, at = (t) => [-a + 2 * a * t, top - Math.sin(t * Math.PI) * 0.34, a - 2 * a * t];
  for (const s of [-1, 1]) cyl(g, 0.035, 0.045, top + 0.05, "#4b4038", s * a, 0, -s * a, 8);
  for (let i = 0; i < 12; i++) rod(g, at(i / 12), at((i + 1) / 12), 0.012, mat("#4b4038")).castShadow = false;
  for (let i = 1; i < 12; i++) { const [x, y, z] = at(i / 12); add(g, new THREE.SphereGeometry(0.075, 12, 10), bulbs, x, y - 0.09, z).castShadow = false; }
}

// Tablero de corcho: un papelito por tarea de hoy que falta.
export function board(p, x, z) {
  const g = group(p, x, 0, z, Math.PI / 4);
  g.userData.live = true;
  for (const dx of [-0.78, 0.78]) box(g, 0.1, 1.75, 0.1, "#6e4a30", dx, 0, 0, 0.02);
  box(g, 1.8, 1.2, 0.09, "#8a5a36", 0, 0.62, 0, 0.03);
  let n = 0, free = false;
  const colors = ["#f7d774", "#f2a487", "#a9d6c5", "#fbfaf6"];
  const s = screen(g, 1.66, 1.06, (c, w, h) => {
    c.fillStyle = "#c89b68"; c.fillRect(0, 0, w, h);
    if (free) {
      c.fillStyle = "#fbfaf6"; c.fillRect(8, 8, w - 16, h - 16);
      c.fillStyle = "#1c6b34"; c.font = "800 78px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("Día", w / 2, h * 0.29); c.fillText("libre", w / 2, h * 0.71);
    }
    for (let i = 0; i < Math.min(n, 24); i++) {
      c.save(); c.translate(26 + (i % 6) * 41, 24 + Math.floor(i / 6) * 39); c.rotate(Math.sin(i * 2.7) * 0.13);
      c.fillStyle = colors[(i * 3 + (i % 5)) % 4]; c.fillRect(-15, -15, 31, 31);
      c.fillStyle = "rgba(31,43,46,.45)"; for (let k = 0; k < 3; k++) c.fillRect(-10, -8 + k * 7, k === 2 ? 12 : 20, 2.5);
      c.restore();
    }
  });
  s.mesh.position.set(0, 1.22, 0.05);
  return (count, nothing = false) => { n = count; free = nothing; s.paint(0); };
}

export const BUILDERS = { casa, taller, contenido, proyectos, clientes, estudio, deporte, servidor };
