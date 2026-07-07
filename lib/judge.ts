// Juez de validez por criterio (reglas explicables), calibrado en vista lateral.
// Para cada repetición decide si es válida y, si no, por qué: falta de profundidad
// (no romper el paralelo) o falta de extensión de cadera (lockout).
//
// Trabaja sobre el tramo de características de una repetición (un ciclo entre dos
// puntos bajos): la profundidad se mide en el punto más bajo y la extensión de
// cadera en la posición de pie del tramo.

import { N_FEATURES } from "./features";

const KNEE_L = 0, KNEE_R = 1, HIP_L = 2, HIP_R = 3, DEPTH = 4;

export type Verdict = { valid: boolean; reason: string };

export type JudgeThresholds = {
  depth_threshold: number;   // profundidad mínima en el punto bajo (más alto = más profundo)
  lockout_threshold: number; // ángulo de cadera mínimo de pie (grados)
  standing_knee: number;     // rodilla por encima de este ángulo = de pie
};

export function judgeRep(segment: number[][], t: JudgeThresholds): Verdict {
  if (segment.length === 0) return { valid: true, reason: "" };

  // Profundidad: el valor más alto (cadera más cerca/por debajo de la rodilla).
  let depthAtBottom = -Infinity;
  for (const f of segment) depthAtBottom = Math.max(depthAtBottom, f[DEPTH]);

  // Extensión de cadera de pie: máximo ángulo de cadera en los fotogramas erguidos.
  let hipExtTop = -Infinity;
  for (const f of segment) {
    const knee = (f[KNEE_L] + f[KNEE_R]) / 2;
    if (knee >= t.standing_knee) hipExtTop = Math.max(hipExtTop, (f[HIP_L] + f[HIP_R]) / 2);
  }

  if (depthAtBottom < t.depth_threshold) {
    return { valid: false, reason: "Poca profundidad" };
  }
  if (hipExtTop !== -Infinity && hipExtTop < t.lockout_threshold) {
    return { valid: false, reason: "Sin extensión de cadera" };
  }
  return { valid: true, reason: "" };
}

export const _N = N_FEATURES; // (referencia para mantener el orden de características)
