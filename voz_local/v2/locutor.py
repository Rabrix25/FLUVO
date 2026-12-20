#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Locutor (motor2): voz con emoción + tiempos de palabra + efectos de sonido.

Lee public/motor2_guion.json (lo crea director.py) y genera:
  public/assets/motor2_voz.wav   (voz + sonidos de transición)
  public/motor2.json             (lo que lee Remotion: escenas, tiempos, visuales)

Cómo logra más emoción con Edge TTS (colombiano):
  - Cada ORACIÓN se lee por separado con su propia velocidad, tono y volumen.
  - La emoción de la escena (asombro, intriga, energía...) fija la base.
  - ¿Preguntas? suben el tono. ¡Exclamaciones! suben energía. Frases cortas se dicen más lentas y firmes.
  - En los diálogos, cada personaje usa una voz distinta (Salomé y Gonzalo).
"""
import argparse
import asyncio
import json
import re
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
import edge_tts

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "voz_local"))
from generar_reel import cargar, recortar, tiempos_palabras, SR  # noqa: E402  (tu script; solo se lee)

GUION = RAIZ / "public" / "motor2_guion.json"
SALIDA_JSON = RAIZ / "public" / "motor2.json"
SALIDA_WAV = RAIZ / "public" / "assets" / "motor2_voz.wav"

SALOME = "es-CO-SalomeNeural"
GONZALO = "es-CO-GonzaloNeural"
VOZ_POR_MUNDO = {"futbol": GONZALO, "baloncesto": GONZALO, "tecnologia": GONZALO, "dinero": GONZALO, "ciudad": GONZALO}

# (velocidad %, tono Hz, volumen %)
BASE = {
    "asombro": (4, 5, 5), "intriga": (-10, -5, -3), "energia": (14, 6, 10), "calma": (-8, -2, -5),
    "humor": (8, 9, 5), "serio": (-4, -5, 0), "emocion": (8, 4, 8),
}


def limitar(x, a, b):
    return max(a, min(b, x))


def prosodia(emocion, frase, k, total, primera_escena, extra_rate):
    r, p, v = BASE.get(emocion, (0, 0, 0))
    f = frase.strip()
    n = len(f.split())
    if f.endswith("?"):
        p += 5
        r += 2
    if f.endswith("!"):
        r += 6
        p += 5
        v += 8
    if n <= 5:        # frase corta = golpe dramático
        r -= 8
        p -= 2
        v += 4
    if total > 1 and k == total - 1:   # cierre de escena: baja y frena un poco
        r -= 6
        p -= 3
    if primera_escena and k == 0:      # gancho: arranca con fuerza
        r += 3
        v += 5
    r = limitar(r + extra_rate, -30, 30)
    p = limitar(p, -20, 20)
    v = limitar(v, -20, 20)
    return f"{r:+d}%", f"{p:+d}Hz", f"{v:+d}%"


async def _edge(texto, voz, rate, pitch, volume, ruta):
    try:
        com = edge_tts.Communicate(texto, voz, rate=rate, volume=volume, pitch=pitch, boundary="WordBoundary")
    except TypeError:   # versión antigua de edge-tts
        com = edge_tts.Communicate(texto, voz, rate=rate, volume=volume, pitch=pitch)
    audio, marcas = bytearray(), []
    async for ch in com.stream():
        if ch["type"] == "audio":
            audio.extend(ch["data"])
        elif ch["type"] == "WordBoundary":
            marcas.append(ch["offset"] / 1e7)
    ruta.write_bytes(bytes(audio))
    return marcas


def sintetizar(texto, voz, rate, pitch, volume):
    ultimo = None
    for _ in range(3):
        try:
            with tempfile.TemporaryDirectory() as d:
                mp3 = Path(d) / "x.mp3"
                marcas = asyncio.run(_edge(texto, voz, rate, pitch, volume, mp3))
                if mp3.stat().st_size == 0:
                    raise RuntimeError("Edge TTS no devolvió audio")
                return cargar(mp3), marcas
        except Exception as ex:   # internet intermitente
            ultimo = ex
    raise RuntimeError(f"Edge TTS falló 3 veces ({ultimo}). ¿Hay internet?")


def oraciones(texto):
    return [p.strip() for p in re.split(r"(?<=[.!?…])\s+", texto.strip()) if p.strip()]


# ───────────── efectos de sonido (hechos con código, sin descargar nada) ─────────────
def whoosh(dur=0.5):
    n = int(SR * dur)
    ruido = np.random.default_rng(7).standard_normal(n).astype(np.float32)
    out = np.zeros(n, dtype=np.float32)
    y = 0.0
    for i in range(n):
        a = 0.02 + 0.5 * (i / n)    # el filtro se abre: barrido de agudos
        y += a * (float(ruido[i]) - y)
        out[i] = y
    out *= np.sin(np.pi * np.linspace(0, 1, n, dtype=np.float32)) ** 2
    return out / max(1e-6, float(np.max(np.abs(out))))


def impacto(dur=0.6):
    t = np.arange(int(SR * dur)) / SR
    fase = 2 * np.pi * (45 * t + 75 * (1 - np.exp(-18 * t)) / 18)
    s = np.sin(fase) * np.exp(-t * 7)
    return (s / max(1e-6, float(np.max(np.abs(s))))).astype(np.float32)


def mezclar(pista, efecto, t, ganancia):
    i = max(0, int(t * SR))
    if i >= len(pista):
        return
    seg = efecto[: len(pista) - i] * ganancia
    pista[i:i + len(seg)] += seg


# ───────────── principal ─────────────
def producir(voz_forzada="", extra_rate=0, sfx=True):
    if not GUION.exists():
        sys.exit("ERROR: no existe public/motor2_guion.json. Crea el guion primero (crear_video.py o director.py).")
    g = json.loads(GUION.read_text(encoding="utf-8-sig"))
    mundo = g.get("mundo", "abstracto")
    principal = voz_forzada or VOZ_POR_MUNDO.get(mundo, SALOME)
    otra = GONZALO if principal == SALOME else SALOME
    n = len(g["escenas"])

    audio, escenas, t0 = [], [], 0.0
    for i, e in enumerate(g["escenas"]):
        v = json.loads(json.dumps(e["visual"]))   # copia
        items = []   # (frase, voz, índice de línea de diálogo)
        if v.get("tipo") == "dialogo":
            for li, l in enumerate(v["lineas"]):
                voz = principal if l.get("quien", "A") == "A" else otra
                items += [(fr, voz, li if j == 0 else None) for j, fr in enumerate(oraciones(l["texto"]))]
        else:
            items = [(fr, principal, None) for fr in oraciones(e["texto"])]
        if not items:
            continue
        print(f"Escena {i + 1}/{n} [{e.get('emocion', '-')}]: {e['texto'][:60]}…")

        t = t0
        palabras, textos = [], []
        for k, (frase, voz, li) in enumerate(items):
            rate, pitch, vol = prosodia(e.get("emocion", ""), frase, k, len(items), i == 0, extra_rate)
            x, marcas = sintetizar(frase, voz, rate, pitch, vol)
            x, lead = recortar(x)
            dur = len(x) / SR
            ws = frase.split()
            ts = tiempos_palabras(ws, marcas, lead, dur)
            if li is not None and ts:
                v["lineas"][li]["t"] = round(t + ts[0], 3)
            palabras += [{"w": w, "t": round(t + tt, 3)} for w, tt in zip(ws, ts)]
            textos.append(frase)
            ultima = k == len(items) - 1
            pausa = (0.9 if i == n - 1 else 0.35) if ultima else (0.3 if frase.endswith("?") else 0.16)
            audio += [x, np.zeros(int(SR * pausa), dtype=np.float32)]
            t += dur + pausa
        escenas.append({
            "desde": round(t0, 3), "hasta": round(t, 3), "texto": " ".join(textos), "palabras": palabras,
            "emocion": e.get("emocion"), "etiqueta": e.get("etiqueta"), "camara": e.get("camara"),
            "fx": e.get("fx"), "visual": v,
            **({"ambiente": e["ambiente"]} if "ambiente" in e else {}),
        })
        t0 = t

    voz_pista = np.concatenate(audio)
    pista = np.zeros(len(voz_pista), dtype=np.float32)
    if sfx:
        ww, im = whoosh(), impacto()
        for i, e in enumerate(escenas):
            if i > 0:
                mezclar(pista, ww, e["desde"] - 0.12, 0.17)
            if i == 0 or e.get("fx") in ("destello", "confeti") or e["visual"].get("tipo") in ("dato", "lluvia"):
                mezclar(pista, im, e["desde"] + 0.05, 0.30)
    total = voz_pista + pista
    pico = float(np.max(np.abs(total)))
    if pico > 0.97:
        total = total / pico * 0.95
    SALIDA_WAV.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(SALIDA_WAV), total, SR)
    SALIDA_JSON.write_text(json.dumps(
        {"version": 2, "titulo": g.get("titulo", ""), "mundo": mundo, "audio": "assets/motor2_voz.wav",
         "duracionSeg": round(t0, 3), "escenas": escenas}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nListo: {t0:.1f} s · mundo {mundo} · voz {principal.split('-')[-1].replace('Neural', '')}")
    print(f"  voz  -> {SALIDA_WAV}\n  json -> {SALIDA_JSON}")


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("--voz", default="", help="es-CO-SalomeNeural o es-CO-GonzaloNeural (si no, elige según el tema)")
    ap.add_argument("--rate", type=int, default=0, help="ajuste global de velocidad en %, ej: 5 o -5")
    ap.add_argument("--sin-sfx", action="store_true", help="sin sonidos de transición")
    a = ap.parse_args()
    producir(a.voz, a.rate, not a.sin_sfx)


if __name__ == "__main__":
    main()
