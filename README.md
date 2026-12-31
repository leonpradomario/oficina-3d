# Oficina 3D

Tus pendientes en un mapa: cada parte de tu vida es un edificio, y lo que toca hoy se ve en su puerta. Tú escribes en archivos de texto o en las notas de tu iPhone; la oficina los lee y los ordena.

![Ocho edificios en una isla, cada uno con sus pendientes de hoy](docs/portada.jpg)

Es una skill para [Claude Code](https://claude.com/claude-code): le cuentas cómo es tu día y te arma la carpeta. También puedes crearla tú con un comando.

## Pruébala

Necesitas [Node.js](https://nodejs.org/) 22 o más nuevo. No hay nada más que instalar.

**Si no usas git:** en esta página, botón verde **Code → Download ZIP**. Descomprímelo, abre la terminal en esa carpeta y corre `npm run ejemplo`.

**Con git:**

```bash
git clone https://github.com/leonpradomario/oficina-3d.git
cd oficina-3d
npm run ejemplo
```

Abre el enlace que sale en la terminal (casi siempre `http://localhost:4180`). Todo lo que ves ahí es inventado. Para verla de noche: `http://localhost:4180/?hora=19:30`.

## Crea la tuya

Abre la carpeta con Claude Code y pídelo con tus palabras:

> Créame mi oficina. Quiero ver mi trabajo, la universidad y el gimnasio.

O créala sin Claude:

```bash
npm run crear -- oficina --nombre "Oficina de Ana" --lugares "Trabajo, Universidad, Gimnasio"
node oficina/abrir.mjs
```

De las dos formas queda esta carpeta:

```
oficina/
├── oficina.json     tus lugares y de dónde lee cada uno
├── recursos/        tu información: HOY.md y un .md por lugar
├── abrir.mjs        abre la oficina
└── app/             el programa
```

Para usar la skill desde cualquier carpeta, copia `.claude/skills/crear-oficina` a `~/.claude/skills/`.

## De dónde lee

**Si no le dices nada, de `recursos/`.** Escribes esto en `recursos/universidad.md` y aparece en su edificio:

```markdown
- [ ] Entregar el informe — con las fotos · vie 8-ene
Meta: Créditos aprobados — 142 de 200
```

Si ya tienes tu información en otro lado, se lo dices en `oficina.json`:

```json
{ "edificio": "estudio", "nombre": "Universidad", "fuentes": ["~/Documentos/uni", "nota:Exámenes"] }
```

| Fuente | Cómo se escribe | Funciona en |
|---|---|---|
| Un archivo o una carpeta con `.md` | `"~/Documentos/uni"` | Mac y Linux; en Windows debería |
| Una nota del iPhone | `"nota:Exámenes"` | Solo Mac, con las notas en iCloud |

Entiende tareas, fechas, metas, pasos, tablas y series de números. [Todo el formato, con ejemplos](.claude/skills/crear-oficina/referencias/formato.md).

## Qué puedes hacer en el mapa

- **Entrar a un lugar** con un clic y ver lo de hoy, lo que vence y cómo vas.
- **Marcar una tarea.** Se marca también en tu archivo. En las notas de Apple no se escribe nada: lo marcado se guarda aparte.
- **Abrir una tarea en Claude.** Se abre la app de escritorio de Claude Code con el pedido escrito; tú lo revisas y lo envías. Mientras trabaja, el robot de ese lugar se ve ocupado.

## Tu información se queda contigo

- La oficina se abre solo en tu computadora y no manda nada a internet.
- Lee únicamente `recursos/` y las fuentes que tú pongas en `oficina.json`.
- Solo escribe la casilla que marcas y un archivo propio, `.estado.json`, sin el texto de tus tareas.
- Si le pides algo a Claude, él sí lee lo que haga falta para ayudarte, como en cualquier conversación.
- `oficina/` está en el `.gitignore` de este repositorio, para que no la subas por accidente.

## Lo que falta

La probé en Mac. En Linux probé crearla, abrirla y leer los `.md`, pero no abrir tareas en Claude. En Windows no la he probado. Si la usas ahí, cuéntame cómo te fue.

## Licencia

MIT. El mapa usa [three.js](https://github.com/mrdoob/three.js); ver [créditos](.claude/skills/crear-oficina/app/CREDITOS.md).
