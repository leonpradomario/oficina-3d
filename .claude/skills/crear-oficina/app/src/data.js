// El mapa. Los nombres, colores y ayudantes vienen de oficina.json; el terreno de cada edificio, de aquí.
// `at` va en coordenadas de pantalla: [derecha, abajo]. `road` es el camino desde la puerta hasta la plaza.
export const CONFIG = JSON.parse(document.getElementById("config").textContent);
const LAND = {
  casa: { at: [-7.4, -7.6], road: [[-3.6, -3.6]] },
  taller: { at: [6.8, -8], scale: 1.18, road: [[2.4, -3.4]] },
  contenido: { at: [-15.6, 4.6], road: [[-9.8, 4.9], [-5, 1.3]] },
  proyectos: { at: [17, -3.4], road: [[11, -0.8], [6, -0.6]] },
  clientes: { at: [10, 8.2], road: [[4.2, 9.2], [1.8, 5]] },
  estudio: { at: [-4.8, 9.4], road: [[0.6, 9.8], [1.4, 5]] },
  deporte: { at: [21.5, 8.4], road: [[15.8, 3], [10.5, 0.1], [6, -0.3]] },
  servidor: { at: [-17.6, -7.6], scale: 0.78, road: [[-12.2, -2.4], [-5, -0.4]] },
};
export const PLACES = CONFIG.places.map((p) => ({ ...LAND[p.id], ...p }));

// Un responsable por lugar. Los ayudantes son decoración: acompañan, no trabajan.
const LOOK = {
  casa: ["#c4623f", "#c4623f", "dome"], taller: ["#2f8f83", "#6c777b", "helmet"], contenido: ["#6b4f8a", "#a58abf", "owl"], proyectos: ["#2f6fc4", "#7fa6d8", "cube"],
  clientes: ["#3b6ea8", "#93b3d4", "tie"], estudio: ["#33708f", "#86b3c9", "cube"], deporte: ["#3f8f5f", "#8fc2a3", "flat"], servidor: ["#46525c", "#7d8a93", "cube"],
};
export const AGENTS = PLACES.flatMap((p) => {
  const [boss, helper, head] = LOOK[p.id];
  return [{ id: p.id === "casa" ? "claude" : p.id, name: p.id === "casa" ? "Claude" : p.name, place: p.id, color: p.color ?? boss, head, boss: true },
    ...p.helpers.map((name, i) => ({ id: `${p.id}-${i}`, name, place: p.id, color: helper, head: "flat" }))];
});
