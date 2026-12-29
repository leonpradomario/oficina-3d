# Qué entiende la oficina

## oficina.json

```json
{
  "nombre": "Oficina de Ana",
  "hoy": "recursos/HOY.md",
  "lugares": [
    { "edificio": "casa", "nombre": "Casa" },
    { "edificio": "estudio", "nombre": "Universidad", "fuentes": ["~/Documentos/uni", "nota:Exámenes"] },
    { "edificio": "deporte", "nombre": "Gimnasio", "color": "#3f8f5f", "palabras": ["gym", "pesas"] }
  ]
}
```

| Campo | Qué hace | Si falta |
|---|---|---|
| `nombre` | Título de la oficina | «Mi oficina» |
| `hoy` | De dónde sale el día: un `.md` o una nota | `recursos/HOY.md` |
| `lugares[].edificio` | Uno de los ocho, sin repetir | Es obligatorio |
| `lugares[].nombre` | Cómo lo llama la persona | El nombre del edificio |
| `lugares[].fuentes` | Lista de archivos, carpetas o notas | `recursos/<nombre>.md` y la carpeta `recursos/<nombre>/` |
| `lugares[].palabras` | Palabras que mandan una tarea suelta a este lugar | Las del edificio |
| `lugares[].descripcion` | Frase que se ve cuando no hay pendientes | La del edificio |
| `lugares[].color` | Color del robot y de la puerta, como `"#3f8f5f"` | El del edificio |
| `lugares[].ayudantes` | Nombres de robots chicos. Son decoración | Ninguno |
| `ubicacion` | `{ "lat": -12.05, "lon": -77.04 }`, para que anochezca a la hora real | Amanece cerca de las 6 y anochece cerca de las 18 |
| `carpetaClaude` | Carpeta que se abre en Claude Code | La de la oficina |

Las rutas parten de la carpeta de la oficina; también valen las completas y las que empiezan con `~`. De una carpeta se leen todos sus `.md`, hasta 300.

El nombre del archivo es el del lugar en minúsculas, sin tildes y con guiones: «Diseño y Música» lee `recursos/diseno-y-musica.md`.

Un `.md` suelto en `recursos/` que no es de ningún lugar se reparte por su nombre y su título; si no dice nada, va a Casa.

## El archivo de un lugar

Todo es opcional y puede ir en cualquier orden.

```markdown
# Universidad

- [ ] Entregar el informe — con las fotos del laboratorio · vie 8-ene
- [ ] Matricularme
- [x] Comprar el libro

Meta: Créditos aprobados — 142 de 200

## Camino a la titulación
1. [x] Elegir el tema
2. [ ] Escribir el primer capítulo
3. [ ] Sustentar

## Cursos
| Curso | Estado | Avance | Sigue |
|---|---|---|---|
| Control | En marcha | 3 de 8 semanas | Resolver la guía 4 |

## Notas de los exámenes
| Fecha | Nota |
|---|---|
| 2027-03-01 | 14 |
| 2027-04-01 | 16 |

## Ideas
- Estudiar con Rocío los jueves
```

| Lo que escribes | Lo que se ve |
|---|---|
| `- [ ] Tarea — detalle · cuándo` | Pendiente con casilla. Con fecha, va a «Con fecha» |
| `Meta: Nombre — 2 de 12` | Número con barra de avance |
| `1. [x] Paso` | Camino por etapas |
| Tabla | Tarjetas. La primera columna es el nombre; `Estado` o `Etapa` las agrupa, `Avance` dibuja la barra y `Sigue` es el siguiente paso |
| Tabla que empieza con `Fecha`, `Día`, `Mes` o `Semana` | Gráfico de línea, uno por columna. Necesita dos fechas o más |
| Viñetas y párrafos sin casilla | Notas, agrupadas por su título |

**Separadores:** ` — ` (raya, con espacios) antes del detalle y ` · ` (punto medio) antes del cuándo.

**Fechas:** `8-ene`, `vie 8-ene`, `8 de enero`, `vie 8`, `2027-01-08` o `08/01/2027`. Sin año, toma la más cercana. Puede llevar hora: `vie 8-ene 4pm`.

Los comentarios `<!-- … -->` y los bloques de código no se muestran.

## HOY.md

```markdown
# 2027-01-04

- [ ] 1/3 Universidad: Terminar el informe — solo falta la conclusión · 10am
- [ ] 2/3 Gimnasio: Pierna · 6pm
- [ ] Comprar pan
- Casa: nada
```

- **La fecha de arriba dice de qué día es la lista.** Si no es de hoy, la oficina dice que falta definir el día. El día cambia a las 4 a. m. Sin fecha, vale la última vez que se guardó el archivo.
- `Lugar:` manda la tarea a su edificio. Sin lugar, se decide por las palabras; si ninguna coincide, va a Casa.
- `1/3`, `2/3`, `3/3` marcan las tres más importantes. Es opcional.
- `Lugar: nada` pone el letrero de «Día libre», igual que no escribirlo.
- Si la misma tarea está también en el archivo de su lugar, con el mismo texto, al marcarla se marcan las dos.

## Notas de Apple

Se escriben igual, con dos diferencias:

- Las casillas de Notas llegan sin marca, así que **cada viñeta con guion cuenta como tarea**. En la nota del día cuenta cada línea.
- En la nota del día se pueden poner varias tareas en una línea: `Universidad: leer · resolver la guía · 7pm`. Una hora se une a la tarea anterior.
