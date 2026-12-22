#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Reel: voz + tiempos de palabras + escenas visuales, todo en un solo paso.

Lee public/guion.json y crea:
  public/assets/narracion_reel.wav   (la voz de todo el video)
  public/reel.json                   (escenas, tiempos y tipo de animación para Remotion)

Uso (desde la carpeta del proyecto, con el venv de voz activo):
  python voz_local/generar_reel.py
  python voz_local/generar_reel.py --voz es-CO-GonzaloNeural
  python voz_local/generar_reel.py --rate +8%
"""
import argparse
import asyncio
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
import edge_tts

BASE = Path(__file__).resolve().parent.parent
GUION = BASE / "public" / "guion.json"
SALIDA_WAV = BASE / "public" / "assets" / "narracion_reel.wav"
SALIDA_JSON = BASE / "public" / "reel.json"
SR = 24000
ICONOS = {"orbita": "chispa", "lab": "engranaje", "nano": "engranaje", "lightning": "chispa", "safety": "play"}


# ---------------- audio ----------------
def cargar(ruta: Path):
    ff = shutil.which("ffmpeg")
    if ff:
        with tempfile.TemporaryDirectory() as d:
            tmp = Path(d) / "a.wav"
            subprocess.run([ff, "-y", "-i", str(ruta), "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", str(tmp)],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            x, sr = sf.read(str(tmp), dtype="float32")
    else:
        x, sr = sf.read(str(ruta), dtype="float32")
        if x.ndim > 1:
            x = x.mean(axis=1)
        if sr != SR:
            n = int(len(x) * SR / sr)
            x = np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)
    return x.astype(np.float32)


def recortar(x: np.ndarray, margen_ms: float = 60.0):
    """Quita silencio de los extremos. Devuelve (audio, segundos_recortados_al_inicio)."""
    if x.size == 0:
        return x, 0.0
    umbral = max(0.003, 0.02 * float(np.max(np.abs(x))))
    idx = np.flatnonzero(np.abs(x) > umbral)
    if idx.size == 0:
        return x, 0.0
    m = int(SR * margen_ms / 1000)
    a, b = max(0, idx[0] - m), min(len(x), idx[-1] + m)
    y = x[a:b].copy()
    f = min(len(y) // 2, int(SR * 0.008))
    if f > 0:
        y[:f] *= np.linspace(0, 1, f, dtype=np.float32)
        y[-f:] *= np.linspace(1, 0, f, dtype=np.float32)
    return y, a / SR


async def _edge(texto, voz, rate, pitch, ruta):
    try:
        com = edge_tts.Communicate(texto, voz, rate=rate, pitch=pitch, boundary="WordBoundary")
    except TypeError:                       # versión antigua de edge-tts
        com = edge_tts.Communicate(texto, voz, rate=rate, pitch=pitch)
    audio, marcas = bytearray(), []
    async for ch in com.stream():
        if ch["type"] == "audio":
            audio.extend(ch["data"])
        elif ch["type"] == "WordBoundary":
            marcas.append(ch["offset"] / 1e7)
    ruta.write_bytes(bytes(audio))
    return marcas


def sintetizar(texto, a):
    with tempfile.TemporaryDirectory() as d:
        mp3 = Path(d) / "x.mp3"
        marcas = asyncio.run(_edge(texto, a.voz, a.rate, a.pitch, mp3))
        if mp3.stat().st_size == 0:
            raise RuntimeError("Edge TTS no devolvió audio. ¿Hay internet?")
        x = cargar(mp3)
    return x, marcas


# ---------------- tiempos de palabras ----------------
def tiempos_palabras(ws, marcas, lead, dur):
    """Tiempo (seg, relativo al audio recortado) en que empieza cada palabra del guion."""
    ns, nb = len(ws), len(marcas)
    if nb == 0:
        pesos = [max(2, len(w)) + (3 if re.search(r"[.,;:?!]$", w) else 0) for w in ws]
        total, acc, ts = sum(pesos), 0, []
        for p in pesos:
            ts.append(dur * 0.95 * acc / total)
            acc += p
        return ts
    ts = []
    for i in range(ns):
        j = i if nb == ns else min(nb - 1, round(i * nb / ns))
        ts.append(min(max(0.0, marcas[j] - lead), max(0.0, dur - 0.05)))
    for i in range(1, ns):
        ts[i] = max(ts[i], ts[i - 1])
    return ts


# ---------------- escenas visuales ----------------
def cortar(s, n):
    s = str(s).strip()
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0].rstrip(",;:.") + "…"


def numero_de(valor):
    m = re.match(r"^\s*(\d[\d.,]*)\s*(.*)$", str(valor))
    if not m:
        return None
    n, resto = m.group(1), m.group(2).strip()
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", n):
        n = n.replace(".", "")
    try:
        num = float(n.replace(",", "."))
    except ValueError:
        return None
    return (int(num) if num == int(num) else num), (" " + resto[:14] if resto else "")


def construir_visual(i, n, e, tema, texto):
    titulo = cortar(str(e.get("titulo") or e.get("etiqueta") or tema).upper(), 30)
    nodos = [str(x).strip() for x in (e.get("nodos") or []) if str(x).strip()]
    frases = [f for f in re.split(r"(?<=[.!?…])\s+", texto) if f]
    hook = None
    for m in (e.get("metricas") or []):
        if isinstance(m, dict) and numero_de(m.get("valor", "")):
            num, suf = numero_de(m["valor"])
            hook = {"tipo": "hook", "numero": num, "sufijo": suf,
                    "etiqueta": cortar(m.get("etiqueta") or titulo, 40)}
            break
    if i == 0:
        return hook or {"tipo": "concepto", "icono": "chispa", "titulo": titulo}
    if i == n - 1:
        return {"tipo": "cta", "texto": "¿Lo sabías?", "boton": "Seguir"}
    if i == 1 and n >= 4:
        return {"tipo": "chat", "prompt": cortar(f"Cuéntame algo increíble sobre {tema}.", 90),
                "respuesta": cortar(frases[0] if frases else texto, 120)}
    if hook:
        return hook
    layout = e.get("varianteLayout")
    if len(nodos) >= 2 and (layout in ("lista_hitos", "comparativa") or i % 2 == 0):
        items = [{"titulo": f"{k + 1} · {cortar(nd.capitalize(), 26)}",
                  "detalle": cortar(frases[k], 60) if k < len(frases) else ""}
                 for k, nd in enumerate(nodos[:3])]
        return {"tipo": "tarjetas", "items": items}
    return {"tipo": "concepto", "icono": ICONOS.get(e.get("iconoClave"), "chispa"), "titulo": titulo}


# ---------------- principal ----------------
def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("--voz", default="es-CO-SalomeNeural")
    ap.add_argument("--rate", default="+0%")
    ap.add_argument("--pitch", default="+0Hz")
    ap.add_argument("--pausa-escena", type=float, default=0.5)
    a = ap.parse_args()

    guion = json.loads(GUION.read_text(encoding="utf-8-sig"))
    escenas_g = guion.get("escenas") or []
    if not escenas_g:
        sys.exit("ERROR: public/guion.json no tiene escenas. Genera el guion primero con generar_guion.py")
    tema = str(guion.get("tema") or guion.get("titulo") or "este tema")
    n = len(escenas_g)

    audio_total, escenas, t0 = [], [], 0.0
    for i, e in enumerate(escenas_g):
        texto = (e.get("texto") or " ".join(f.get("texto", "") for f in e.get("subtitulosFrases", []))).strip()
        texto = " ".join(re.sub(r"[*_`#>]+", "", texto).split())
        print(f"Escena {i + 1}/{n}: {texto[:70]}…")
        x, marcas = sintetizar(texto, a)
        x, lead = recortar(x)
        dur = len(x) / SR
        pausa = a.pausa_escena if i < n - 1 else 0.9
        ws = texto.split()
        ts = tiempos_palabras(ws, marcas, lead, dur)
        escenas.append({
            "desde": round(t0, 3),
            "hasta": round(t0 + dur + pausa, 3),
            "texto": texto,
            "palabras": [{"w": w, "t": round(t0 + t, 3)} for w, t in zip(ws, ts)],
            "visual": construir_visual(i, n, e, tema, texto),
        })
        audio_total += [x, np.zeros(int(SR * pausa), dtype=np.float32)]
        t0 += dur + pausa

    audio = np.concatenate(audio_total)
    pico = float(np.max(np.abs(audio)))
    if pico > 0.99:
        audio = audio / pico * 0.95
    SALIDA_WAV.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(SALIDA_WAV), audio, SR)
    SALIDA_JSON.write_text(json.dumps(
        {"version": 1, "titulo": guion.get("titulo", tema), "audio": "assets/narracion_reel.wav",
         "duracionSeg": round(t0, 3), "escenas": escenas}, ensure_ascii=False, indent=2), encoding="utf-8")
    tipos = ", ".join(e["visual"]["tipo"] for e in escenas)
    print(f"\nListo: {t0:.1f} s · escenas: {tipos}")
    print(f"  voz  -> {SALIDA_WAV}\n  json -> {SALIDA_JSON}")


if __name__ == "__main__":
    main()