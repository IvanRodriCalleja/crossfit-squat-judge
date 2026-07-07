"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { createPoseLandmarker } from "@/lib/pose";
import { computeFeatures, type Lm } from "@/lib/features";
import { findPeaks } from "@/lib/counting";
import { judgeRep, type Verdict } from "@/lib/judge";
import { density, getMeta, loadModel } from "@/lib/tcn";

const RECOMPUTE_EVERY = 5; // fotogramas entre evaluaciones del modelo
const DEPTH = 4; // índice de hip_knee_depth en el vector de características
// Margen respecto a la profundidad de pie (mínimo de la sesión) por debajo del cual
// se considera que la persona YA está arriba → dispara en cuanto vuelve de pie, sin
// esperar a la bajada siguiente (evita el retraso de "un paso por detrás").
const STAND_MARGIN = 0.15;
// Reps que no llegan del todo arriba (sin lockout): se cierran en el punto de retorno,
// cuando la profundidad vuelve a subir CONFIRM_RISE respecto al valle alcanzado.
const CONFIRM_RISE = 0.12;

type Flash = { color: "green" | "red"; text: string } | null;

export default function SquatJudge() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const poseRef = useRef<PoseLandmarker | null>(null);

  const bufferRef = useRef<number[][]>([]);
  const lastFeatRef = useRef<number[] | null>(null);
  const peaksRef = useRef<number[]>([]);      // fondos (picos de densidad) detectados
  const judgedCountRef = useRef(0);           // reps ya juzgadas = fondos con subida completada
  const lastTopRef = useRef(0);               // fotograma del último "arriba" (apex de profundidad)
  const frameTickRef = useRef(0);
  const inferringRef = useRef(false);
  const runningRef = useRef(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [status, setStatus] = useState("Cargando modelo…");
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState(0);
  const [noReps, setNoReps] = useState(0);
  const [flash, setFlash] = useState<Flash>(null);
  const [lastVerdict, setLastVerdict] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadModel();
        poseRef.current = await createPoseLandmarker();
        if (!cancelled) {
          setReady(true);
          setStatus("Listo. Elige webcam o un vídeo.");
        }
      } catch (e) {
        console.error(e);
        setStatus("Error al cargar el modelo (ver consola).");
      }
    })();
    return () => {
      cancelled = true;
      runningRef.current = false;
    };
  }, []);

  const resetState = () => {
    bufferRef.current = [];
    lastFeatRef.current = null;
    peaksRef.current = [];
    judgedCountRef.current = 0;
    lastTopRef.current = 0;
    frameTickRef.current = 0;
    setCount(0);
    setNoReps(0);
    setLastVerdict(null);
    setFlash(null);
  };

  const doFlash = (v: Verdict) => {
    setFlash(v.valid ? { color: "green", text: "VÁLIDA" } : { color: "red", text: v.reason });
    setLastVerdict({ ok: v.valid, text: v.valid ? "válida" : v.reason });
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 750);
  };

  // Cierra las repeticiones cuyo fondo ya tiene la SUBIDA completada. Cada fondo es
  // un pico de densidad del TCN (fiable: cae en el punto más bajo). El "arriba" es
  // el valle de la profundidad posterior al fondo, y se da por confirmado cuando la
  // profundidad vuelve a subir (empieza la siguiente bajada) —criterio relativo, sin
  // umbrales absolutos ni dependencia del lockout, así valen también las reps poco
  // profundas—. Solo entonces se juzga la rep con la ventana arriba → abajo → arriba
  // (apex anterior → fondo → apex posterior), sube el contador (o el de no-reps) y
  // salta el flash. Nunca abajo.
  // flush=true (al parar o terminar el vídeo) cierra la última rep con lo disponible.
  const finalizeReps = (peaks: number[], flush: boolean) => {
    const buf = bufferRef.current;
    if (!buf.length || !peaks.length) return;
    const meta = getMeta();
    // Profundidad de pie de referencia = la más "de pie" vista en la sesión.
    let standing = Infinity;
    for (const f of buf) if (f[DEPTH] < standing) standing = f[DEPTH];
    let judged = judgedCountRef.current;
    for (let i = judged; i < peaks.length; i++) {
      const b = peaks[i]; // fondo (pico de densidad)
      const bottomDepth = buf[b][DEPTH];
      const midUp = (bottomDepth + standing) / 2; // mitad de camino fondo→de pie
      // Buscar cuándo la persona vuelve ARRIBA tras el fondo. Dispara con lo primero:
      //  (a) regresa a posición de pie (dep <= de_pie + margen) → rep normal, sin retraso;
      //  (b) punto de retorno tras haber subido de verdad (valle ya por encima de la mitad):
      //      la profundidad rebota CONFIRM_RISE → rep sin lockout que no llega del todo arriba.
      //  El requisito de haber pasado la mitad evita disparar por ruido en el propio fondo.
      let top = -1, minDepth = Infinity, confirmed = false;
      for (let t = b + 1; t < buf.length; t++) {
        const dep = buf[t][DEPTH];
        if (dep < minDepth) { minDepth = dep; top = t; }
        if (dep <= standing + STAND_MARGIN) { top = t; confirmed = true; break; }
        if (minDepth <= midUp && dep > minDepth + CONFIRM_RISE) { confirmed = true; break; }
      }
      if (!confirmed) {
        if (!flush) break;         // aún no ha llegado arriba: esperar
        if (top === -1) break;     // nada tras el fondo
      }
      const lo = i > 0 ? lastTopRef.current : Math.max(0, b - 45);
      const verdict = judgeRep(buf.slice(lo, top + 1), meta); // arriba → abajo → arriba
      doFlash(verdict);
      if (verdict.valid) setCount((n) => n + 1);
      else setNoReps((n) => n + 1);
      lastTopRef.current = top;
      judged = i + 1;
    }
    judgedCountRef.current = judged;
  };

  const onFrame = useCallback(async () => {
    const video = videoRef.current;
    const pose = poseRef.current;
    if (!runningRef.current || !video || !pose) return;

    if (video.readyState >= 2) {
      const res = pose.detectForVideo(video, performance.now());
      const world = res.worldLandmarks?.[0] as Lm[] | undefined;
      if (world && world.length >= 29) {
        const f = computeFeatures(world);
        lastFeatRef.current = f;
        bufferRef.current.push(f);
      } else if (lastFeatRef.current) {
        bufferRef.current.push(lastFeatRef.current);
      }

      frameTickRef.current++;
      if (
        frameTickRef.current % RECOMPUTE_EVERY === 0 &&
        bufferRef.current.length > 8 &&
        !inferringRef.current
      ) {
        inferringRef.current = true;
        try {
          const meta = getMeta();
          const d = await density(bufferRef.current);
          const peaks = findPeaks(d, meta.peak_height, meta.peak_min_distance);
          peaksRef.current = peaks;
          finalizeReps(peaks, false);
        } catch (e) {
          console.error(e);
        } finally {
          inferringRef.current = false;
        }
      }
    }

    if (runningRef.current) requestAnimationFrame(onFrame);
  }, []);

  const startLoop = () => {
    runningRef.current = true;
    requestAnimationFrame(onFrame);
  };

  const stop = () => {
    runningRef.current = false;
    const video = videoRef.current;
    if (video && video.srcObject) {
      (video.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    }
  };

  // Parada explícita (botón o fin de vídeo): cierra la última rep pendiente.
  const finishAndStop = () => {
    runningRef.current = false;
    finalizeReps(peaksRef.current, true);
    stop();
  };

  const startWebcam = async () => {
    stop();
    resetState();
    const video = videoRef.current!;
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    video.srcObject = stream;
    video.src = "";
    await video.play();
    setStatus("Webcam en marcha. Haz sentadillas.");
    startLoop();
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stop();
    resetState();
    const video = videoRef.current!;
    video.srcObject = null;
    video.src = URL.createObjectURL(file);
    video.muted = true;
    await video.play();
    setStatus(`Reproduciendo ${file.name}`);
    startLoop();
  };

  return (
    <div>
      <div className="stage">
        <div className="frame">
          <video
            ref={videoRef}
            className="video"
            playsInline
            muted
            onEnded={finishAndStop}
          />
          <div className="count pop" key={count}>
            <span className="label">reps</span>
            <span className="n">{count}</span>
          </div>
          <div className="count noreps pop" key={`nr-${noReps}`}>
            <span className="label">no-reps</span>
            <span className="n">{noReps}</span>
          </div>
          {flash && (
            <div className={`flash ${flash.color}`}>
              <div className="icon">{flash.color === "green" ? "✓" : "✗"}</div>
              <div className="msg">{flash.text}</div>
            </div>
          )}
        </div>
      </div>

      <p className="status">
        {status}
        {lastVerdict && (
          <span className={`chip ${lastVerdict.ok ? "ok" : "bad"}`}>
            última: {lastVerdict.text}
          </span>
        )}
      </p>

      <div className="controls">
        <button className="btn" onClick={startWebcam} disabled={!ready}>
          ● Usar webcam
        </button>
        <label className="btn ghost" style={{ cursor: ready ? "pointer" : "default", opacity: ready ? 1 : 0.45 }}>
          Abrir vídeo
          <input type="file" accept="video/*" onChange={onFile} disabled={!ready} hidden />
        </label>
        <button className="btn ghost" onClick={finishAndStop}>
          Detener
        </button>
      </div>
    </div>
  );
}
