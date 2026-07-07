// Recuento de repeticiones como picos de la densidad predicha por el TCN.
// Equivalente a count_peaks() del repo de investigación (find_peaks con altura
// mínima y distancia mínima entre picos).

export function findPeaks(
  d: Float32Array | number[],
  height: number,
  minDistance: number
): number[] {
  const n = d.length;
  const candidates: number[] = [];
  for (let i = 1; i < n - 1; i++) {
    if (d[i] >= height && d[i] > d[i - 1] && d[i] >= d[i + 1]) candidates.push(i);
  }
  // Resolver solapes por distancia mínima quedándose con el pico más alto.
  candidates.sort((a, b) => d[b] - d[a]);
  const accepted: number[] = [];
  for (const i of candidates) {
    if (accepted.every((j) => Math.abs(i - j) >= minDistance)) accepted.push(i);
  }
  return accepted.sort((a, b) => a - b);
}
