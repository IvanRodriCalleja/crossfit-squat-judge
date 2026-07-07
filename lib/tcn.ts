// Carga del TCN exportado a ONNX y ejecución en el navegador con onnxruntime-web.
// Reproduce el pipeline del repo de investigación: normaliza las características,
// las pasa por el modelo y devuelve la densidad (sigmoide de la salida).

import * as ort from "onnxruntime-web";

export type Meta = {
  n_features: number;
  mean: number[];
  std: number[];
  peak_height: number;
  peak_min_distance: number;
  depth_threshold: number;
  lockout_threshold: number;
  standing_knee: number;
};

let session: ort.InferenceSession | null = null;
let meta: Meta | null = null;

export async function loadModel(): Promise<Meta> {
  meta = (await fetch("/model/meta.json").then((r) => r.json())) as Meta;
  ort.env.wasm.numThreads = 1; // hilo único: no requiere aislamiento COOP/COEP
  ort.env.wasm.wasmPaths = "/ort/";
  session = await ort.InferenceSession.create("/model/tcn.onnx");
  return meta;
}

export function getMeta(): Meta {
  if (!meta) throw new Error("Modelo no cargado");
  return meta;
}

// featSeq: T x F (características por fotograma). Devuelve la densidad (longitud T).
export async function density(featSeq: number[][]): Promise<Float32Array> {
  if (!session || !meta) throw new Error("Modelo no cargado");
  const T = featSeq.length;
  const F = meta.n_features;
  const data = new Float32Array(F * T); // disposición (F, T)
  for (let t = 0; t < T; t++) {
    for (let f = 0; f < F; f++) {
      data[f * T + t] = (featSeq[t][f] - meta.mean[f]) / meta.std[f];
    }
  }
  const input = new ort.Tensor("float32", data, [1, F, T]);
  const out = await session.run({ features: input });
  const logits = out["density_logits"].data as Float32Array; // longitud T
  const d = new Float32Array(T);
  for (let i = 0; i < T; i++) d[i] = 1 / (1 + Math.exp(-logits[i]));
  return d;
}
