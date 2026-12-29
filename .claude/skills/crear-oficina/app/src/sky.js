// Luz del mapa según la hora real: el sol cruza de derecha (este) a izquierda (oeste);
// de noche queda una luna tenue y se prenden las guirnaldas de cada lugar y los faroles de la plaza.
import * as THREE from "three";
import { bulbs, group, cyl, mat } from "./places.js";
import { sunAt } from "./sun.js";
import { water } from "./world.js";

// Altura del sol en grados → cielo, suelo, su fuerza, sol, su fuerza, fondo, mar.
const STEPS = [
  [-14, "#7f9ad6", "#39415a", 0.62, "#a9c1ff", 0.75, "#22384c", "#5f7f88"],
  [-5, "#9a8fc0", "#5a4a58", 0.8, "#c79ab0", 0, "#5d6684", "#a79fb4"],
  [0, "#f0c3b4", "#7b6a66", 1.05, "#ff9257", 1.3, "#d9a893", "#98a2dc"],
  [9, "#f6dcc0", "#8b7c69", 1.3, "#ffc07d", 2.4, "#c3cfc4", "#a3c6d6"],
  [28, "#f3f8f6", "#8d8574", 1.45, "#fff0d6", 2.6, "#a5d0d6", "#8fc3cc"],
];
const RIGHT = new THREE.Vector3(1, 0, -1).normalize(), FRONT = new THREE.Vector3(1, 0, 1).normalize();
const a = new THREE.Color(), b = new THREE.Color();

export function makeSky(scene, places, plaza, where) {
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 30, bottom: -30, near: 1, far: 130 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun);
  scene.background = new THREE.Color();

  // Una luz por lugar, en medio de su guirnalda; la de la plaza sale de sus tres faroles.
  const warm = places.map((p) => { const l = new THREE.PointLight("#ffbf73", 1, 9 * (p.scale ?? 1), 1.7); l.position.copy(p.group.localToWorld(new THREE.Vector3(0.3, 2.5, 0.3))); return l; });
  const posts = group(scene, plaza.x, 0, plaza.z);
  for (let i = 0; i < 3; i++) {
    const w = (i / 3) * Math.PI * 2 + 0.5, x = Math.cos(w) * 1.75, z = Math.sin(w) * 1.75;
    cyl(posts, 0.045, 0.06, 1.9, "#2c3438", x, 0, z, 10);
    cyl(posts, 0.17, 0.12, 0.26, bulbs, x, 1.9, z, 14).castShadow = false;
    cyl(posts, 0.02, 0.22, 0.12, "#2c3438", x, 2.16, z, 14);
  }
  const center = new THREE.PointLight("#ffbf73", 1, 11, 1.7); center.position.set(plaza.x, 3.4, plaza.z);
  const lamps = [...warm, center];
  scene.add(...lamps);

  return function paint(date) {
    const { altitude, east } = sunAt(date, where), k = STEPS.findIndex((s) => altitude < s[0]);
    const to = STEPS[k < 0 ? STEPS.length - 1 : k], from = STEPS[Math.max(0, (k < 0 ? STEPS.length : k) - 1)];
    const f = to === from ? 1 : THREE.MathUtils.smoothstep(altitude, from[0], to[0]);
    const blend = (out, i) => out.copy(a.set(from[i])).lerp(b.set(to[i]), f), num = (i) => from[i] + (to[i] - from[i]) * f;
    blend(hemi.color, 1); blend(hemi.groundColor, 2); hemi.intensity = num(3);
    blend(sun.color, 4); sun.intensity = num(5);
    blend(scene.background, 6); blend(water.color, 7);
    // Con el sol ya puesto, la misma luz hace de luna, alta y quieta. El cambio ocurre cuando vale 0.
    const day = altitude > -5, h = day ? Math.max(0.24, Math.sin(altitude * Math.PI / 180)) : 0.8;
    sun.position.copy(RIGHT).multiplyScalar(day ? east * 46 : -20).addScaledVector(FRONT, 24).setY(h * 46);
    const night = 1 - THREE.MathUtils.smoothstep(altitude, -6, 3);
    for (const l of lamps) { l.visible = night > 0; l.intensity = night * 15; }
    bulbs.emissiveIntensity = night * 2.4;
    return { altitude, night };
  };
}
