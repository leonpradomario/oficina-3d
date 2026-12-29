// El terreno: isla, caminos, plaza y árboles. Todo lo que no es un lugar ni un agente.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SIZE, boat, box, cyl, mat } from "./places.js";

const R = Math.SQRT1_2;
// [derecha, abajo] en pantalla → posición en el mundo.
export const at = ([u, v], y = 0) => new THREE.Vector3((u + v) * R, y, (v - u) * R);
export const PLAZA = at([0.4, 0]);
export const RING = 2.35;

export const water = new THREE.MeshStandardMaterial({ color: "#8fc3cc", roughness: 0.5 }); // su color cambia con la hora: sky.js

function island(scene) {
  const make = (grow, y, h, color) => {
    const pts = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2, k = 1 + Math.sin(a * 3 + 0.6) * 0.035 + Math.sin(a * 5) * 0.025;
      const p = at([2 + Math.cos(a) * (28.5 + grow) * k, 0.8 + Math.sin(a) * (17.2 + grow) * k]);
      pts.push(new THREE.Vector2(p.x, -p.z));
    }
    const shape = new THREE.Shape(); shape.setFromPoints(new THREE.SplineCurve([...pts, pts[0]]).getPoints(160));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.12, bevelSegments: 2 }), mat(color));
    m.rotation.x = -Math.PI / 2; m.position.y = y - h - 0.12; m.receiveShadow = true;
    scene.add(m);
  };
  make(1.5, -0.32, 0.6, "#ecd9ae");
  make(0, 0, 0.5, "#a9c58a");
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), water);
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.62; sea.receiveShadow = true;
  scene.add(sea);
}

function ribbon(scene, pts, width, y) {
  const pos = [], idx = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const d = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    pos.push(p.x - d.z * width / 2, y, p.z + d.x * width / 2, p.x + d.z * width / 2, y, p.z - d.x * width / 2);
    if (i) { const k = i * 2; for (const [p1, p2, p3] of [[k - 2, k - 1, k], [k - 1, k + 1, k]]) {
      // En una curva cerrada la cinta se dobla: cada triángulo se orienta hacia arriba.
      const X = (n) => pos[n * 3], Z = (n) => pos[n * 3 + 2];
      const up = (Z(p2) - Z(p1)) * (X(p3) - X(p1)) - (X(p2) - X(p1)) * (Z(p3) - Z(p1)) > 0;
      idx.push(p1, up ? p2 : p3, up ? p3 : p2);
    } }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const m = new THREE.Mesh(g, mat("#e8d8b4"));
  m.receiveShadow = true;
  scene.add(m);
}

export function buildWorld(scene, places) {
  island(scene);
  // Caminos: de cada puerta a la plaza.
  places.forEach((p, i) => {
    const first = p.door.outside.clone().setY(0);
    const mids = p.road.map((q) => at(q));
    const last = mids.at(-1).clone().sub(PLAZA).setLength(RING).add(PLAZA);
    p.path = new THREE.CatmullRomCurve3([first, ...mids, last], false, "centripetal").getSpacedPoints(36);
    const start = p.door.inside.clone().setY(0).lerp(first, 0.55);
    ribbon(scene, [start, ...p.path], 1.25, 0.02 + i * 0.003);
  });

  const deco = new THREE.Group();
  const disc = cyl(deco, RING + 0.85, RING + 0.85, 0.05, "#e8d8b4", PLAZA.x, 0, PLAZA.z, 56); disc.castShadow = false;
  cyl(deco, 1.35, 1.45, 0.38, "#dcb98a", PLAZA.x, 0, PLAZA.z, 40);
  cyl(deco, 1.2, 1.2, 0.4, "#7fae6a", PLAZA.x, 0, PLAZA.z, 40);
  const crown = (x, z, s, tone) => {
    cyl(deco, 0.09 * s, 0.14 * s, 1.0 * s, "#7a5638", x, 0, z, 10);
    for (const [dx, y, dz, r] of [[0, 1.45, 0, 0.72], [0.42, 1.15, 0.12, 0.46], [-0.36, 1.2, 0.26, 0.48], [0.04, 1.9, -0.1, 0.44]]) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 2), mat(tone));
      m.position.set(x + dx * s, y * s, z + dz * s); m.castShadow = m.receiveShadow = true; deco.add(m);
    }
  };
  crown(PLAZA.x, PLAZA.z, 1.35, "#4f8f5a");

  // Árboles y piedras solo donde no estorban a un lugar, un camino o la vista de una puerta.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const placed = [];
  for (let i = 0; i < 900 && placed.length < 46; i++) {
    const a = rnd() * Math.PI * 2, k = Math.sqrt(rnd()) * 0.93;
    const uv = [2 + Math.cos(a) * 27 * k, 0.8 + Math.sin(a) * 15.8 * k], p = at(uv);
    const clear = places.every((b) => {
      const half = (SIZE / 2) * (b.scale ?? 1), dx = p.x - b.pos.x, dz = p.z - b.pos.z;
      const front = dx + dz > 0 ? 3.0 : 1.0; // delante se deja más aire: un árbol taparía la sala
      return Math.abs(dx) > half + front + (b.id === "deporte" ? 0.8 : 0) || Math.abs(dz) > half + front;
    });
    if (!clear || p.distanceTo(PLAZA) < 4.4 || placed.some((q) => q.distanceTo(p) < 1.5)) continue;
    if (places.some((b) => b.path.some((q) => q.distanceTo(p) < 1.7))) continue;
    placed.push(p);
    if (i % 5 === 0) { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + rnd() * 0.25), mat("#a9aea6")); m.position.copy(p).setY(0.12); m.rotation.set(rnd() * 3, rnd() * 3, 0); m.castShadow = true; deco.add(m); }
    else crown(p.x, p.z, 0.7 + rnd() * 0.5, ["#4f8f5a", "#5f9c5c", "#7aa652"][i % 3]);
  }
  bake(deco);
  scene.add(deco);

  // Un velero, frente a la isla.
  const b = boat(new THREE.Group(), 1.15);
  b.position.copy(at([-19, 16.4], -0.55)); b.rotation.y = 0.5;
  scene.add(b);
  return { tick: (t) => { b.position.y = -0.55 + Math.sin(t * 1.3) * 0.05; b.rotation.z = Math.sin(t * 1.1) * 0.04; } };
}

// Funde lo que no se mueve en una malla por material: muchísimo menos trabajo para la computadora.
export function bake(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert(), byMat = new Map(), gone = [];
  (function walk(o) {
    if (o.userData.live) return;
    if (o.isMesh) { const key = o.material.uuid + o.castShadow; if (!byMat.has(key)) byMat.set(key, []); byMat.get(key).push(o); gone.push(o); }
    o.children.forEach(walk);
  })(root);
  for (const meshes of byMat.values()) {
    const geos = meshes.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const n of Object.keys(g.attributes)) if (n !== "position" && n !== "normal") g.deleteAttribute(n);
      g.clearGroups();
      return g.applyMatrix4(inverse.clone().multiply(m.matrixWorld));
    });
    const m = new THREE.Mesh(mergeGeometries(geos), meshes[0].material);
    m.castShadow = meshes[0].castShadow; m.receiveShadow = true;
    root.add(m);
  }
  gone.forEach((o) => { o.removeFromParent(); o.geometry.dispose(); });
}
