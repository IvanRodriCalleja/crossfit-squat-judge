// Copia los binarios WASM de onnxruntime-web y de MediaPipe a public/ para
// servirlos desde la propia app (sin depender de una CDN). Se ejecuta antes de
// `dev` y `build` (ver package.json).
import { existsSync, mkdirSync, readdirSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url)) + "/..";

function copyDir(srcDir, dstDir, filter) {
  if (!existsSync(srcDir)) {
    console.warn(`[copy-wasm] no existe ${srcDir} (¿npm install?)`);
    return 0;
  }
  mkdirSync(dstDir, { recursive: true });
  let n = 0;
  for (const f of readdirSync(srcDir)) {
    if (filter && !filter(f)) continue;
    copyFileSync(join(srcDir, f), join(dstDir, f));
    n++;
  }
  return n;
}

const ort = copyDir(
  join(root, "node_modules/onnxruntime-web/dist"),
  join(root, "public/ort"),
  (f) => f.endsWith(".wasm") || f.endsWith(".mjs")
);
const mp = copyDir(
  join(root, "node_modules/@mediapipe/tasks-vision/wasm"),
  join(root, "public/mediapipe/wasm"),
  null
);
console.log(`[copy-wasm] onnxruntime: ${ort} ficheros, mediapipe: ${mp} ficheros`);
