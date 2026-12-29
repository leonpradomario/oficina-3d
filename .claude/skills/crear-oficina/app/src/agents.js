// Robots de escritorio: los jefes de cada lugar son grandes y tienen cabeza propia;
// los subagentes son la versión chica.
import * as THREE from "three";
import { box, cyl, mat } from "./places.js";

const STATUS = { free: "#3f9a6d", busy: "#d98a12", wait: "#2f6fc4" };
const cream = "#f4efe4", dark = "#23282d";

export function makeAgent(a) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const c = mat(a.color, { roughness: 0.55 });
  for (const x of [-0.13, 0.13]) box(body, 0.17, 0.16, 0.26, dark, x, 0, 0.02, 0.06);
  box(body, 0.54, 0.44, 0.4, c, 0, 0.13, 0, 0.13);
  const arms = [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.position.set(s * 0.32, 0.5, 0);
    body.add(p);
    box(p, 0.12, 0.33, 0.15, c, 0, -0.31, 0, 0.055);
    return p;
  });
  const head = new THREE.Group();
  head.position.y = 0.6;
  body.add(head);
  const eye = mat("#fff6dc", { emissive: "#fff0c2", emissiveIntensity: 0.9 });
  const eyes = (y, z, r, gap) => [-gap, gap].map((x) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), eye);
    m.position.set(x, y, z); m.scale.z = 0.45; head.add(m); return m;
  });
  let blink;
  if (a.head === "owl") {
    box(head, 0.6, 0.46, 0.46, c, 0, 0, 0, 0.17);
    for (const s of [-1, 1]) { const ear = cyl(head, 0, 0.1, 0.22, c, s * 0.2, 0.4, 0, 4); ear.rotation.z = -s * 0.3; }
    for (const s of [-1, 1]) { const d = cyl(head, 0.135, 0.135, 0.05, cream, 0, 0, 0, 24); d.rotation.x = Math.PI / 2; d.position.set(s * 0.135, 0.25, 0.225); }
    blink = [-0.135, 0.135].map((x) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), mat(dark)); m.position.set(x, 0.25, 0.255); m.scale.z = 0.4; head.add(m); return m; });
    const beak = cyl(head, 0, 0.05, 0.1, "#e9a03a", 0, 0.08, 0.25, 4); beak.rotation.x = Math.PI;
  } else {
    const cube = a.head === "cube";
    box(head, cube ? 0.6 : 0.56, cube ? 0.5 : 0.38, 0.44, cream, 0, 0, 0, cube ? 0.05 : 0.14);
    box(head, 0.44, cube ? 0.3 : 0.2, 0.04, dark, 0, cube ? 0.1 : 0.09, 0.21, 0.018);
    blink = eyes(cube ? 0.25 : 0.19, 0.235, 0.05, 0.11);
    if (a.head === "helmet") {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.33, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), c);
      h.position.y = 0.34; h.scale.y = 0.72; h.castShadow = true; head.add(h);
      cyl(head, 0.39, 0.39, 0.035, c, 0, 0.325, 0.03, 28);
      box(head, 0.09, 0.05, 0.56, cream, 0, 0.55, 0, 0.02);
    } else if (a.head === "dome") {
      // Destello de varias puntas sobre la cabeza del maestro
      const star = new THREE.Group(); star.position.set(0, 0.62, 0); head.add(star);
      for (let i = 0; i < 4; i++) { const r = box(star, 0.045, 0.34, 0.045, c, 0, -0.17, 0, 0.02); const q = new THREE.Group(); star.add(q); q.add(r); q.rotation.z = (i * Math.PI) / 4; }
      cyl(head, 0.018, 0.018, 0.12, dark, 0, 0.36, 0, 8);
    } else if (cube) {
      cyl(head, 0.018, 0.018, 0.2, dark, 0.18, 0.48, 0, 8);
      box(head, 0.09, 0.09, 0.09, c, 0.18, 0.66, 0, 0.01);
    }
    if (a.head === "tie") { const t = box(body, 0.1, 0.27, 0.03, cream, 0, 0.2, 0.2, 0.012); t.rotation.x = -0.05; box(head, 0.58, 0.1, 0.46, c, 0, 0.33, 0, 0.05); }
  }
  // Luz de estado
  const lampMat = new THREE.MeshStandardMaterial({ color: STATUS.free, emissive: STATUS.free, emissiveIntensity: 0.9 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), lampMat);
  lamp.position.set(0.15, 0.44, 0.215);
  body.add(lamp);

  // Globo de estado: tres puntos que saltan = trabajando; un signo de admiración = te espera.
  // Se dibuja encima de todo para que una máquina o una pared no lo tape.
  const bubble = new THREE.Group(), dots = new THREE.Group(), mark = new THREE.Group();
  bubble.position.y = 1.95; bubble.visible = false;
  const flat = (parent, geo, color, x, y, order) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false })); m.position.set(x, y, 0); m.renderOrder = order; parent.add(m); return m; };
  const card = new THREE.Shape(); card.absarc(-0.36, 0, 0.36, Math.PI / 2, Math.PI * 1.5); card.lineTo(-0.1, -0.36); card.lineTo(0, -0.56); card.lineTo(0.1, -0.36); card.absarc(0.36, 0, 0.36, -Math.PI / 2, Math.PI / 2);
  const paper = flat(bubble, new THREE.ShapeGeometry(card, 16), "#fbfaf6", 0, 0, 10);
  bubble.add(dots, mark);
  for (const x of [-0.34, 0, 0.34]) flat(dots, new THREE.CircleGeometry(0.11, 18), "#c46f00", x, 0, 11);
  flat(mark, new THREE.PlaneGeometry(0.13, 0.3), "#fbfaf6", 0, 0.08, 11); flat(mark, new THREE.CircleGeometry(0.075, 16), "#fbfaf6", 0, -0.17, 11);
  root.add(bubble);

  root.scale.setScalar(a.boss ? 1.18 : 0.74);
  root.traverse((o) => { o.userData.agent = a.id; });
  const phase = Math.random() * 10;
  return {
    ...a, root, status: "free", path: null,
    setStatus(s) { this.status = s; bubble.visible = s !== "free"; dots.visible = s === "busy"; mark.visible = s === "wait"; paper.material.color.set(s === "wait" ? STATUS.wait : "#fbfaf6"); lampMat.color.set(STATUS[s]); lampMat.emissive.set(STATUS[s]); },
    face(q) { if (bubble.visible) bubble.quaternion.copy(root.quaternion).invert().multiply(q); },
    tick(t) {
      if (dots.visible) dots.children.forEach((d, i) => { d.position.y = Math.max(0, Math.sin(t * 5 - i * 0.8)) * 0.14 - 0.04; });
      const busy = this.status === "busy", walking = !!this.path;
      body.position.y = walking ? Math.abs(Math.sin(t * 9)) * 0.07 : 0;
      head.rotation.y = busy ? 0 : Math.sin(t * 0.5 + phase) * 0.3;
      head.rotation.x = busy ? 0.16 + Math.sin(t * 6 + phase) * 0.04 : 0;
      arms.forEach((p, i) => { p.rotation.x = walking ? Math.sin(t * 9 + i * Math.PI) * 0.7 : busy ? -1.05 + Math.sin(t * 9 + i * 2.2) * 0.25 : 0; });
      const shut = (t + phase) % 4.3 < 0.12;
      blink.forEach((m) => { m.scale.y = shut ? 0.12 : 1; });
    },
  };
}
