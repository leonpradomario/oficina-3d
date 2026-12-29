// Junta todo en un solo dist/index.html que abre sin internet. Solo hace falta si cambias src/:
//   npm install && npm run build
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (p) => new URL(p, import.meta.url);
const out = await build({ entryPoints: [fileURLToPath(here("src/main.js"))], bundle: true, minify: true, format: "iife", write: false, target: "es2022", legalComments: "inline" });
const js = out.outputFiles[0].text.replaceAll("</script", "<\\/script");
const html = readFileSync(here("src/index.html"), "utf8").replace("/*CSS*/", () => readFileSync(here("src/style.css"), "utf8")).replace("/*JS*/", () => js);
mkdirSync(here("dist"), { recursive: true });
writeFileSync(here("dist/index.html"), html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
