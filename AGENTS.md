# Instrucciones para agentes

Este repositorio contiene una skill que crea oficinas 3D. Cuando te pidan crear, ordenar o cambiar una oficina, lee y sigue `.claude/skills/crear-oficina/SKILL.md`.

- La información de cada persona vive en la carpeta `oficina/` que crea la skill, nunca dentro de `.claude/skills/crear-oficina/`.
- `app/ejemplo/` son datos inventados. No pongas ahí información real.
- Pruebas: `npm test`. No hay nada que instalar.
- Si cambias `app/src/`, compila: `cd .claude/skills/crear-oficina/app && npm install && npm run build`.
