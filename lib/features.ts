// Cálculo de las 6 características cinemáticas de la sentadilla a partir de los
// world landmarks 3D de MediaPipe. Es el mismo cálculo que en el repo de
// investigación (squat/domain/features.py); portado a TypeScript para el navegador.

export type Lm = { x: number; y: number; z: number; visibility?: number };

// Índices BlazePose de las articulaciones que usa el análisis.
const L_SHOULDER = 11, R_SHOULDER = 12, L_HIP = 23, R_HIP = 24;
const L_KNEE = 25, R_KNEE = 26, L_ANKLE = 27, R_ANKLE = 28;

// Orden de las características: [knee_l, knee_r, hip_l, hip_r, hip_knee_depth, visibility].
export const N_FEATURES = 6;

function angle(a: Lm, b: Lm, c: Lm): number {
  // Ángulo en grados en el vértice b, entre los segmentos b->a y b->c (en 3D).
  const bax = a.x - b.x, bay = a.y - b.y, baz = a.z - b.z;
  const bcx = c.x - b.x, bcy = c.y - b.y, bcz = c.z - b.z;
  const dot = bax * bcx + bay * bcy + baz * bcz;
  const na = Math.hypot(bax, bay, baz);
  const nc = Math.hypot(bcx, bcy, bcz);
  if (na === 0 || nc === 0) return 0;
  const cos = Math.max(-1, Math.min(1, dot / (na * nc)));
  return (Math.acos(cos) * 180) / Math.PI;
}

function dist(a: Lm, b: Lm): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function computeFeatures(w: Lm[]): number[] {
  const kneeL = angle(w[L_HIP], w[L_KNEE], w[L_ANKLE]);
  const kneeR = angle(w[R_HIP], w[R_KNEE], w[R_ANKLE]);
  const hipL = angle(w[L_SHOULDER], w[L_HIP], w[L_KNEE]);
  const hipR = angle(w[R_SHOULDER], w[R_HIP], w[R_KNEE]);

  const hipY = (w[L_HIP].y + w[R_HIP].y) / 2;
  const kneeY = (w[L_KNEE].y + w[R_KNEE].y) / 2;
  const thigh = (dist(w[L_HIP], w[L_KNEE]) + dist(w[R_HIP], w[R_KNEE])) / 2;
  const depth = thigh > 0 ? (hipY - kneeY) / thigh : 0;

  const legs = [L_HIP, R_HIP, L_KNEE, R_KNEE, L_ANKLE, R_ANKLE];
  const visibility = legs.reduce((s, j) => s + (w[j].visibility ?? 0), 0) / legs.length;

  return [kneeL, kneeR, hipL, hipR, depth, visibility];
}
