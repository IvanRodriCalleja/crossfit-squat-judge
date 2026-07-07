// Inicialización del estimador de pose de MediaPipe (BlazePose, API Tasks) en el
// navegador, en modo VIDEO para el seguimiento en tiempo real.

import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

export async function createPoseLandmarker(): Promise<PoseLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: "/model/pose_landmarker_full.task" },
    runningMode: "VIDEO",
    numPoses: 1,
  });
}
