# juez-crossfit-demo

Aplicación web de **demostración** del juez automático de sentadillas (Back Squat)
de CrossFit en tiempo real, del Trabajo Fin de Grado en Ciencia de Datos (UNIR) de
Iván Rodríguez Calleja.

Funciona **enteramente en el navegador**, sin servidor: usa la webcam o un vídeo,
estima la pose con MediaPipe, calcula las características cinemáticas, cuenta las
repeticiones con la red temporal (TCN, exportada a ONNX) y, en cada repetición,
avisa con un **flash verde** si es válida o **rojo con el motivo** si no cuenta
(poca profundidad o falta de extensión de cadera). No dibuja el esqueleto, para no
penalizar el rendimiento.

El modelo (`public/model/tcn.onnx`) y su configuración (`meta.json`) se generan en
el repositorio de investigación
[`juez-crossfit`](https://github.com/ivan-rodriguez-ag/juez-crossfit); esta app solo
lo ejecuta.

## Cómo ejecutarla

```bash
npm install     # descarga dependencias y copia los WASM a public/
npm run dev      # arranca en http://localhost:3000
```

Abre `http://localhost:3000`, pulsa **Usar webcam** (concede permiso de cámara) o
**Abrir vídeo** para procesar un archivo. La cámara requiere `localhost` o HTTPS.

## Cómo se genera el modelo (opcional)

El repositorio ya incluye `public/model/`. Para regenerarlo desde un checkpoint
entrenado en `juez-crossfit`:

```bash
python tools/export_onnx.py   # requiere el entorno de juez-crossfit (torch, onnx)
```

## Estructura

- `app/` — páginas (Next.js App Router).
- `components/SquatJudge.tsx` — captura de vídeo, bucle de inferencia y flashes.
- `lib/` — pipeline portado a TypeScript: `pose` (MediaPipe), `features` (las 6
  características), `tcn` (ONNX), `counting` (picos de densidad), `judge` (reglas de
  validez).
- `public/model/` — modelo de conteo (`tcn.onnx`), configuración (`meta.json`) y
  modelo de pose de MediaPipe.
- `tools/export_onnx.py` — exportación del TCN a ONNX (usa el entorno de juez-crossfit).
