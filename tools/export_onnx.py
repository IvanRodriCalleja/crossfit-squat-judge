"""Exporta el TCN entrenado (tcn_counter.pt de juez-crossfit) a ONNX para la app
web, en un único archivo, y escribe meta.json (mean/std, configuración, umbrales).
Verifica que el conteo por ONNX coincide con el de PyTorch sobre una grabación real.

Uso:  python tools/export_onnx.py   (desde la raíz de juez-crossfit-demo)
"""
import json
import os
import sys

import numpy as np
import torch

REPO = os.environ.get("JUEZ_CROSSFIT_PATH") or os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "juez-crossfit"))
sys.path.insert(0, REPO)

from squat.application.density import count_peaks           # noqa: E402
from squat.infrastructure.model.tcn import TCN               # noqa: E402

CKPT = os.path.join(REPO, "squat", "checkpoints", "squat", "tcn_counter.pt")
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "model")


def main():
    ck = torch.load(CKPT, weights_only=False)
    model = TCN(n_features=ck["n_features"], channels=ck["channels"], n_blocks=ck["n_blocks"])
    model.load_state_dict(ck["state_dict"])
    model.eval()

    onnx_path = os.path.join(OUT, "tcn.onnx")
    dummy = torch.zeros(1, ck["n_features"], 256)
    # dynamo=False -> exportador clásico: un solo archivo .onnx (sin datos externos).
    torch.onnx.export(
        model, dummy, onnx_path,
        input_names=["features"], output_names=["density_logits"],
        dynamic_axes={"features": {0: "batch", 2: "time"},
                      "density_logits": {0: "batch", 1: "time"}},
        opset_version=17, dynamo=False,
    )
    meta = {
        "n_features": ck["n_features"], "channels": ck["channels"], "n_blocks": ck["n_blocks"],
        "mean": np.asarray(ck["mean"]).tolist(), "std": np.asarray(ck["std"]).tolist(),
        "peak_height": 0.5, "peak_min_distance": 20,
        "feature_names": ["knee_l", "knee_r", "hip_l", "hip_r", "hip_knee_depth", "visibility"],
        # Umbrales del juez por reglas (calibrados en vista lateral; ver memoria).
        "depth_threshold": -0.18, "lockout_threshold": 165.0, "standing_knee": 150.0,
    }
    json.dump(meta, open(os.path.join(OUT, "meta.json"), "w"), indent=2)
    print("exportado tcn.onnx + meta.json")

    # Verificación de paridad contra la grabación lateral, toma 2 (real = 20).
    import onnxruntime as ort
    cache = os.path.join(REPO, "squat", "data", "cache", "grabaciones")
    man = json.load(open(os.path.join(cache, "manifest.json")))["items"]
    it = next(x for x in man if x["perspective"] == "lateral" and x["take"] == "2")
    feats = np.load(os.path.join(cache, it["key"] + ".npz"))["features"]
    mean, std = np.asarray(ck["mean"]), np.asarray(ck["std"])
    x = ((feats - mean) / std).T[None].astype(np.float32)
    with torch.no_grad():
        d_pt = torch.sigmoid(model(torch.from_numpy(x))).squeeze(0).numpy()
    logits = ort.InferenceSession(onnx_path).run(None, {"features": x})[0][0]
    d_ort = 1.0 / (1.0 + np.exp(-logits))
    print(f"conteo PyTorch={count_peaks(d_pt)}  ONNX={count_peaks(d_ort)}  (real=20)")
    print(f"max |dif densidad| = {np.abs(d_pt - d_ort).max():.2e}")


if __name__ == "__main__":
    main()
