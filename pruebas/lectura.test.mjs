import test from "node:test";
import assert from "node:assert/strict";
import { placeBy, readConfig, slug } from "../.claude/skills/crear-oficina/app/server/config.mjs";
import { findDate, number, parseDay, parsePlace, parseTask, toggle } from "../.claude/skills/crear-oficina/app/server/parse.mjs";
import { sunAt } from "../.claude/skills/crear-oficina/app/src/sun.js";

const NOW = new Date(2026, 11, 29, 14); // martes
const config = (lugares) => readConfig({ nombre: "Prueba", lugares }, "/o");
const PLACES = config([{ edificio: "casa" }, { edificio: "taller", nombre: "Trabajo" }, { edificio: "estudio" }]).places;

test("fechas: con mes, ISO, con barras y solo día de la semana", () => {
  for (const [s, iso] of [["vie 8-ene", "2027-01-08"], ["8 de enero", "2027-01-08"], ["31-dic", "2026-12-31"], ["2027-02-03", "2027-02-03"], ["03/02/2027", "2027-02-03"], ["jue 31", "2026-12-31"], ["15 de marzo de 2028", "2028-03-15"]]) assert.equal(findDate(s, NOW), iso, s);
  for (const s of ["31-feb", "vie 31", "correr 5 km", "unidad 6", "1/3 del total", "mar 5pm", "2 marcos nuevos"]) assert.equal(findDate(s, NOW), null, s);
});
test("números con punto o coma", () => {
  for (const [s, n] of [["1.840", 1840], ["1,840", 1840], ["1.234,5", 1234.5], ["1,234.5", 1234.5], ["12,5", 12.5], ["S/ 3.200", 3200], ["80 %", 80], ["1.234.567", 1234567], ["—", null]]) assert.equal(number(s), n, s);
});
test("una tarea: texto, detalle y cuándo", () => {
  assert.deepEqual(parseTask("Entregar el informe — con fotos · vie 8-ene 4pm", NOW), { text: "Entregar el informe", note: "con fotos", when: "vie 8-ene 4pm", iso: "2027-01-08" });
  assert.deepEqual(parseTask("leer · 7pm", NOW), { text: "Leer", note: "", when: "7pm", iso: null });
  assert.equal(parseTask("Pan · leche · huevos", NOW).text, "Pan · leche · huevos");
  assert.equal(parseTask("Entregar el ensayo el 8 de enero", NOW).iso, "2027-01-08");
});
test("el archivo de un lugar: tareas, metas, pasos, tablas, series y notas", () => {
  const p = parsePlace(`---\ntags: x\n---\n# Estudio\n<!-- - [ ] esto no -->\n## Curso\n- [ ] Uno · 31-dic\n- [x] Dos\nMeta: Libros — 2 de 12\nMeta: Ahorro — S/ 3.200 de S/ 5.000\n1. [x] A\n2. [ ] B\n\n| Proyecto | Estado |\n|---|---|\n| App | En marcha |\n\n| Fecha | Vistas |\n|---|---|\n| 2026-12-08 | 1.200 |\n| 2026-12-01 | 900 |\n\n- una nota\n\`\`\`\n- [ ] código\n\`\`\`\n`, { file: "e.md", now: NOW });
  assert.deepEqual(p.tasks.map((t) => [t.text, t.done, t.group, t.file]), [["Uno", false, "Curso", "e.md"], ["Dos", true, "Curso", "e.md"]]);
  assert.deepEqual(p.goals.map((g) => [g.name, g.now, g.goal, g.pct]), [["Libros", "2", "12", 2 / 12], ["Ahorro", "S/ 3.200", "S/ 5.000", 0.64]]);
  assert.deepEqual(p.steps[0].items, [{ name: "A", done: true }, { name: "B", done: false }]);
  assert.deepEqual(p.tables[0].rows, [["App", "En marcha"]]);
  assert.deepEqual(p.series[0].points, [["2026-12-01", 900], ["2026-12-08", 1200]]);
  assert.deepEqual(p.notes, [{ group: "Curso", lines: ["una nota"] }]);
});
test("una nota de Apple: las viñetas son tareas y no se escriben", () => {
  const p = parsePlace("Pendientes\nTRABAJO\n- Llamar al proveedor · 31-dic\n- Pedir vacaciones\n", { file: "nota:Pendientes", note: true, now: NOW });
  assert.deepEqual(p.tasks.map((t) => [t.text, t.iso, t.group, t.file]), [["Llamar al proveedor", "2026-12-31", "Trabajo", null], ["Pedir vacaciones", null, "Trabajo", null]]);
});
test("el día en un archivo", () => {
  const d = parseDay("# mar 29-dic\n\nUn párrafo que no es tarea.\n- [ ] 2/3 Trabajo: enviar el informe — con fotos · 4pm\n- [x] Estudio: leer\nCasa: nada\n## Estudio\n- [ ] repasar\n", { file: "h", modified: 0, now: NOW, places: PLACES });
  assert.equal(d.day, "2026-12-29");
  assert.deepEqual(d.tasks.map((t) => [t.place, t.key, t.text, t.note, t.when, t.done]), [["taller", 2, "Enviar el informe", "con fotos", "4pm", false], ["estudio", null, "Leer", "", "", true], ["estudio", null, "Repasar", "", "", false]]);
  assert.deepEqual(d.none, ["casa"]);
});
test("el día en una nota: sin viñetas, con « · » y sin fecha", () => {
  const d = parseDay("HOY\nMartes 29 de diciembre\nEstudio: leer · 7pm · repasar\nTrabajo: nada\ncomprar pan", { file: "nota:HOY", note: true, modified: +NOW, now: NOW, places: PLACES });
  assert.deepEqual(d.tasks.map((t) => [t.place, t.text, t.when, t.file]), [["estudio", "Leer", "7pm", null], ["estudio", "Repasar", "", null], [null, "Comprar pan", "", null]]);
  assert.equal(d.day, "2026-12-29");
});
test("marcar cambia solo su casilla y respeta lo demás", () => {
  const text = "# A\r\n- [ ] Uno · 31-dic\r\n- [ ] Dos\r\n", [uno, dos] = parsePlace(text, { file: "a", now: NOW }).tasks;
  assert.equal(toggle(text, "a", dos.id, true), "# A\r\n- [ ] Uno · 31-dic\r\n- [x] Dos\r\n");
  assert.equal(toggle(toggle(text, "a", uno.id, true), "a", uno.id, false), text);
  assert.equal(toggle(text, "a", "no-existe", true), null);
  const twice = "<!--\n- [ ] Pan\n-->\n- [x] Pan\n- [ ] Pan\n", pan = parsePlace(twice, { file: "a", now: NOW }).tasks[0].id;
  assert.equal(toggle(twice, "a", pan, true), "<!--\n- [ ] Pan\n-->\n- [x] Pan\n- [x] Pan\n");
});
test("configuración: por defecto lee recursos/, y los errores se entienden", () => {
  assert.deepEqual(PLACES[1].sources.map((s) => s.label), ["recursos/trabajo.md", "recursos/trabajo"]);
  assert.equal(slug("Diseño y Música"), "diseno-y-musica");
  assert.equal(config([{ edificio: "taller" }]).places[0].id, "casa");
  assert.throws(() => config([{ edificio: "castillo" }]), /no existe el edificio «castillo»/);
  assert.throws(() => config([{ edificio: "taller" }, { edificio: "taller", nombre: "Otro" }]), /dos veces/);
  assert.equal(placeBy("Estudiar para el examen", PLACES), "estudio");
  assert.equal(placeBy("xyz", PLACES), null);
});
test("el sol sale y se pone a su hora", () => {
  const lima = { lat: -12.05, lon: -77.04 }, at = (h) => sunAt(new Date(`2026-12-25T${h}:00-05:00`), lima).altitude;
  assert.ok(at("05:25") < -1 && at("06:00") > 1 && at("18:15") > 1 && at("18:50") < -1);
});
