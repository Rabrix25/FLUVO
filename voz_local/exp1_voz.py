#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · EXPERIMENTO 1 (independiente de tu flujo actual).

Storyboard de ejemplo "La historia del fútbol" -> voz con emoción por frase + tiempos de cada palabra.
Crea:  public/exp1.json   y   public/assets/exp1.wav

Uso (desde la carpeta del proyecto, con el venv de voz activo):
  python voz_local/exp1_voz.py
  python voz_local/exp1_voz.py --voz es-CO-SalomeNeural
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
SALIDA_WAV = BASE / "public" / "assets" / "exp1.wav"
SALIDA_JSON = BASE / "public" / "exp1.json"
SR = 24000

# ------------------------------------------------------------------
# STORYBOARD: cada escena = frases (con emoción) + qué animación se ve
#   packs/escenas disponibles:
#     futbol: gol, estadio, tactica | baloncesto: tiro, cancha
#     oceano: ballenas, profundidad, cardumen | general: linea_tiempo
# ------------------------------------------------------------------
STORYBOARD = [
    {"frases": [("Es el deporte más popular del planeta.", "epico"),
                ("Pero hace menos de doscientos años, ni siquiera tenía reglas.", "misterio")],
     "visual": {"pack": "futbol", "escena": "estadio", "etiqueta": "HISTORIA DEL FÚTBOL"}},

    {"frases": [("En 1863, en Londres, nació la Asociación de Fútbol y por fin se escribieron las primeras reglas.", "calma"),
                ("Años después llegó la FIFA, y el fútbol se volvió mundial.", "energia"),
                ("Y en 1930, llegó el primer Mundial.", "epico")],
     "visual": {"pack": "general", "escena": "linea_tiempo",
                "items": [{"a": "1863", "b": "Primeras reglas · Londres"},
                          {"a": "1904", "b": "Nace la FIFA"},
                          {"a": "1930", "b": "Primer Mundial"}]}},

    {"frases": [("Con el tiempo, el juego dejó de ser solo correr detrás de una pelota.", "calma"),
                ("Aparecieron las posiciones, los pases y las estrategias.", "neutro"),
                ("Hoy, cada jugada se piensa como una partida de ajedrez.", "epico")],
     "visual": {"pack": "futbol", "escena": "tactica", "etiqueta": "LA TÁCTICA"}},

    {"frases": [("Y entonces llega ese instante.", "misterio"),
                ("Un solo gol, y un estadio entero explota.", "energia")],
     "visual": {"pack": "futbol", "escena": "gol", "etiqueta": "UN GOL LO CAMBIA TODO"}},

    {"frases": [("Todo empezó con una pelota y una idea.", "calma"),
                ("¿Cuál es tu momento favorito de la historia del fútbol?", "pregunta")],
     "visual": {"pack": "futbol", "escena": "estadio", "etiqueta": "¿CUÁL ES EL TUYO?"}},
]

# emoción -> (velocidad, tono, volumen)  [relativo a la voz base]
EMOCIONES = {
    "neutro":   ("+0%", "+0Hz", "+0%"),
    "epico":    ("+3%", "+3Hz", "+12%"),
    "energia":  ("+12%", "+5Hz", "+10%"),
    "calma":    ("-6%", "-2Hz", "+0%"),
    "misterio": ("-12%", "-6Hz", "-4%"),
    "pregunta": ("+0%", "+7Hz", "+4%"),
}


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


def recortar(x, margen_ms=50.0):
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


async def _edge(texto, voz, rate, pitch, volume, ruta):
    kw = dict(rate=rate, pitch=pitch, volume=volume)
    try:
        com = edge_tts.Communicate(texto, voz, boundary="WordBoundary", **kw)
    except TypeError:
        com = edge_tts.Communicate(texto, voz, **kw)
    audio, marcas = bytearray(), []
    async for ch in com.stream():
        if ch["type"] == "audio":
            audio.extend(ch["data"])
        elif ch["type"] == "WordBoundary":
            marcas.append(ch["offset"] / 1e7)
    ruta.write_bytes(bytes(audio))
    return marcas


def sintetizar(texto, voz, emocion):
    rate, pitch, volume = EMOCIONES.get(emocion, EMOCIONES["neutro"])
    with tempfile.TemporaryDirectory() as d:
        mp3 = Path(d) / "x.mp3"
        marcas = asyncio.run(_edge(texto, voz, rate, pitch, volume, mp3))
        if mp3.stat().st_size == 0:
            raise RuntimeError("Edge TTS no devolvió audio. ¿Hay internet?")
        return cargar(mp3), marcas


def tiempos_palabras(ws, marcas, lead, dur):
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


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("--voz", default="es-CO-GonzaloNeural")
    ap.add_argument("--pausa-frase", type=float, default=0.22)
    ap.add_argument("--pausa-escena", type=float, default=0.5)
    a = ap.parse_args()

    audio_total, escenas, t0 = [], [], 0.0
    n = len(STORYBOARD)
    for si, esc in enumerate(STORYBOARD):
        print(f"Escena {si + 1}/{n}: {esc['visual']['pack']}/{esc['visual']['escena']}")
        ini = t0
        palabras, textos = [], []
        for fi, (frase, emo) in enumerate(esc["frases"]):
            print(f"   [{emo}] {frase[:60]}")
            x, marcas = sintetizar(frase, a.voz, emo)
            x, lead = recortar(x)
            dur = len(x) / SR
            ws = frase.split()
            ts = tiempos_palabras(ws, marcas, lead, dur)
            palabras += [{"w": w, "t": round(t0 + t, 3)} for w, t in zip(ws, ts)]
            textos.append(frase)
            ultima = fi == len(esc["frases"]) - 1
            pausa = (a.pausa_escena if si < n - 1 else 0.9) if ultima else a.pausa_frase
            audio_total += [x, np.zeros(int(SR * pausa), dtype=np.float32)]
            t0 += dur + pausa
        escenas.append({"desde": round(ini, 3), "hasta": round(t0, 3), "texto": " ".join(textos),
                        "palabras": palabras, "visual": {"tipo": "mundo", **esc["visual"]}})

    audio = np.concatenate(audio_total)
    pico = float(np.max(np.abs(audio)))
    if pico > 0.99:
        audio = audio / pico * 0.95
    SALIDA_WAV.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(SALIDA_WAV), audio, SR)
    SALIDA_JSON.write_text(json.dumps({"audio": "assets/exp1.wav", "duracionSeg": round(t0, 3), "escenas": escenas},
                                      ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nListo: {t0:.1f} s\n  voz  -> {SALIDA_WAV}\n  json -> {SALIDA_JSON}")


if __name__ == "__main__":
    main()
