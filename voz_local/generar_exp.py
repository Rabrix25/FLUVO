#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · GENERADOR AUTOMÁTICO (cualquier tema)

  tema -> guion -> director de escenas -> voz con emoción -> música -> public/exp1.json + public/assets/exp1.wav

Uso (desde la carpeta del proyecto, con el venv de voz activo y Ollama abierto):
  python voz_local/generar_exp.py "la historia de la pizza"
  python voz_local/generar_exp.py "por qué el cielo es azul" --escenas 6 --voz es-CO-SalomeNeural
  python voz_local/generar_exp.py "tema" --guion-existente        (usa el public/guion.json que ya tengas)
  python voz_local/generar_exp.py "tema" --musica epica           (ambiental · epica · energica · misterio · auto · ninguna)
  python voz_local/generar_exp.py "tema" --motor chatterbox --referencia voz_local/referencia.wav

También se puede llamar desde Python:  from generar_exp import generar ; generar("tema")
"""
import argparse
import asyncio
import json
import random
import re
import shutil
import subprocess
import sys
import tempfile
import zlib
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import exp_director as D  # noqa: E402
import exp_musica as M  # noqa: E402

BASE = Path(__file__).resolve().parent.parent
GUION = BASE / "public" / "guion.json"
SALIDA_WAV = BASE / "public" / "assets" / "exp1.wav"
SALIDA_JSON = BASE / "public" / "exp1.json"
SR = 24000
LEAD = 0.45  # silencio inicial: la música entra un instante antes que la voz

# emoción -> (velocidad %, tono Hz, volumen %)  [Edge TTS]
EMO_EDGE = {"neutro": (0, 0, 0), "epico": (3, 3, 12), "energia": (12, 5, 10),
            "calma": (-6, -2, 0), "misterio": (-12, -6, -4), "pregunta": (0, 7, 4)}
# emoción -> (exageración, cfg)  [Chatterbox]
EMO_CB = {"neutro": (0.5, 0.35), "epico": (0.75, 0.3), "energia": (0.85, 0.3),
          "calma": (0.4, 0.45), "misterio": (0.4, 0.4), "pregunta": (0.6, 0.3)}
PAUSA = {"pregunta": 0.36, "misterio": 0.42, "calma": 0.30, "epico": 0.26, "neutro": 0.24, "energia": 0.16}


# ======================= audio básico =======================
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
    return remuestrear(x, sr)


def remuestrear(x, sr):
    x = np.asarray(x, dtype=np.float32)
    if sr == SR:
        return x
    n = int(len(x) * SR / sr)
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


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


def tiempos_palabras(ws, marcas, lead, dur):
    """Segundo (relativo al audio recortado) en que empieza cada palabra."""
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


# ======================= voz: Edge TTS con prosodia por frase =======================
async def _edge(texto, voz, rate, pitch, volume, ruta):
    import edge_tts
    kw = dict(rate=f"{rate:+d}%", pitch=f"{pitch:+d}Hz", volume=f"{volume:+d}%")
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


def sint_edge(texto, voz, rate, pitch, volume):
    with tempfile.TemporaryDirectory() as d:
        mp3 = Path(d) / "x.mp3"
        marcas = asyncio.run(_edge(texto, voz, rate, pitch, volume, mp3))
        if mp3.stat().st_size == 0:
            raise RuntimeError("Edge TTS no devolvió audio. ¿Hay internet?")
        return cargar(mp3), marcas


def dividir(frase):
    """Parte una frase en grupos de aliento (en comas, punto y coma, dos puntos)."""
    partes = [p for p in re.split(r"(?<=[,;:])\s+", frase.strip()) if p]
    out = []
    for p in partes:
        if out and len(out[-1].split()) < 3:
            out[-1] += " " + p
        else:
            out.append(p)
    if len(out) > 1 and len(out[-1].split()) < 2:
        out[-2] += " " + out.pop()
    return out or [frase]


def frase_edge(frase, emo, voz, rate_g):
    """Cada grupo de aliento con su propia entonación: arranca arriba, cae al final (o sube si pregunta)."""
    r0, p0, v0 = EMO_EDGE.get(emo, EMO_EDGE["neutro"])
    rng = random.Random(zlib.crc32(frase.encode("utf-8")))
    partes = dividir(frase)
    xs, ts_all, t = [], [], 0.0
    for k, p in enumerate(partes):
        primero, ultimo = k == 0, k == len(partes) - 1
        rate = int(round(r0 + rate_g + (2 if primero else 0) - (4 if ultimo else 0) + rng.uniform(-2.5, 2.5)))
        pitch = int(round(p0 + (3 if primero else 0) - (3 if ultimo else 0) + rng.uniform(-2.5, 2.5)))
        vol = v0 + (4 if frase.rstrip().endswith("!") and ultimo else 0)
        if ultimo and frase.rstrip().endswith("?"):
            pitch += 8
        x, marcas = sint_edge(p, voz, max(-40, min(60, rate)), max(-30, min(30, pitch)), vol)
        x, lead = recortar(x)
        dur = len(x) / SR
        ws = p.split()
        ts_all += [t + a for a in tiempos_palabras(ws, marcas, lead, dur)]
        xs.append(x)
        t += dur
        if not ultimo:
            gap = 0.15 if p.rstrip().endswith(",") else 0.2
            xs.append(np.zeros(int(SR * gap), dtype=np.float32))
            t += gap
    return np.concatenate(xs), ts_all


# ======================= voz: Chatterbox (opcional) =======================
_whisper = None


def alinear_whisper(x, ws):
    """Tiempos reales de cada palabra con faster-whisper; None si no está disponible."""
    global _whisper
    try:
        from faster_whisper import WhisperModel
        if _whisper is None:
            _whisper = WhisperModel("small", device="cpu", compute_type="int8")
        y = x[:: SR // 16000] if SR % 16000 == 0 else np.interp(np.linspace(0, len(x) - 1, int(len(x) * 16000 / SR)), np.arange(len(x)), x)
        segs, _ = _whisper.transcribe(np.asarray(y, dtype=np.float32), language="es", word_timestamps=True)
        W = [(D.norm(w.word).strip(), w.start) for s in segs for w in (s.words or []) if D.norm(w.word).strip()]
        S = [D.norm(w).strip() for w in ws]
        sm = SequenceMatcher(None, S, [w for w, _ in W], autojunk=False)
        ts = [None] * len(ws)
        for a, b, n in sm.get_matching_blocks():
            for k in range(n):
                ts[a + k] = W[b + k][1]
        if sum(t is not None for t in ts) < 0.5 * len(ws):
            return None
        known = [(i, t) for i, t in enumerate(ts) if t is not None]
        idx = np.array([i for i, _ in known], dtype=float)
        val = np.array([t for _, t in known], dtype=float)
        return list(np.interp(np.arange(len(ws)), idx, val))
    except Exception:
        return None


def crear_chatterbox(a):
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from generar_voz import motor_chatterbox, normalizar  # tu archivo de siempre
    ns = argparse.Namespace(referencia=a.referencia, exageracion=0.5, cfg=0.35, t3="v3")
    sint = motor_chatterbox(ns)

    def f(frase, emo):
        ex, cfg = EMO_CB.get(emo, EMO_CB["neutro"])
        x, sr = sint(normalizar(frase), exag=ex, cfg=cfg)
        x, lead = recortar(remuestrear(x, sr))
        ws = frase.split()
        ts = alinear_whisper(x, ws) or tiempos_palabras(ws, [], 0, len(x) / SR)
        return x, ts
    return f


# ======================= efectos de voz =======================
def _mm(a, w):
    w = max(1, int(w))
    c = np.cumsum(np.pad(a, (w, 0)))
    return (c[w:] - c[:-w]) / w


def _lp(x, fc):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X / (1 + (f / fc) ** 4), len(x))


def voz_fx(x):
    """Calidez + compresión suave + un toque de sala: la voz suena menos 'digital'."""
    x = x.astype(np.float64)
    y = x + 0.28 * _lp(x, 220) + 0.10 * (_lp(x, 4500) - _lp(x, 2000))
    env = _mm(np.abs(y), 0.04 * SR) + 1e-6
    th = 0.12
    g = np.where(env > th, (th / env) ** 0.55, 1.0)
    y = y * _mm(g, 0.02 * SR)
    rng = np.random.default_rng(5)
    t = np.arange(int(0.32 * SR)) / SR
    ir = rng.standard_normal(len(t)) * np.exp(-t / 0.07)
    ir[0] = 0
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    wet = M._fft_conv(y, ir)
    y = y * 0.93 + wet * 0.07 * (np.std(y) / (np.std(wet) + 1e-9))
    y *= 0.11 / (np.sqrt(np.mean(y ** 2)) + 1e-9)  # nivel de narración
    return np.clip(y, -0.98, 0.98).astype(np.float32)


# ======================= guion y frases =======================
def leer_guion():
    g = json.loads(GUION.read_text(encoding="utf-8-sig"))
    escenas = g.get("escenas") or []
    if not escenas:
        raise RuntimeError("public/guion.json no tiene escenas.")
    return g, [(e.get("texto") or " ".join(f.get("texto", "") for f in e.get("subtitulosFrases", []))).strip() for e in escenas]


def crear_guion(tema, n, modelo):
    cmd = [sys.executable, str(BASE / "generar_guion.py"), tema, "--escenas", str(n)]
    print("1/4 Escribiendo el guion con la IA…")
    subprocess.run(cmd, cwd=str(BASE), check=True)


# ======================= principal =======================
def generar(tema, escenas=6, voz="es-CO-GonzaloNeural", rate=0, motor="edge", referencia=None,
            musica="auto", vol_musica=1.0, guion_existente=False, usar_ia=True, modelo="qwen2.5:7b"):
    if not guion_existente:
        crear_guion(tema, escenas, modelo)
    g, textos = leer_guion()
    titulo = g.get("titulo") or tema
    frases = [f for t in textos for f in D.oraciones(" ".join(t.split()))]
    ctx = D.contexto_tema(tema, textos)
    print(f"   {len(frases)} frases · pack: {ctx['pack'] or 'ninguno (escenas generales)'} · tono: {ctx['tono'] or 'según emoción'}")

    print("2/4 Eligiendo qué se ve en cada frase…")
    beats = []
    for s in range(0, len(frases), 8):           # la IA decide de a 8 frases (más fiable)
        trozo = frases[s:s + 8]
        sub = D.dirigir(tema, trozo, ctx, usar_ia=usar_ia, modelo=modelo)
        beats += sub
    # evitar repetir la misma escena justo en el empalme de tandas
    for i in range(1, len(beats)):
        if beats[i]["escena"] == beats[i - 1]["escena"]:
            beats[i] = D.beat_reglas(frases[i], i, len(frases), ctx, beats[i - 1]["escena"])
    if beats and "etiqueta" not in beats[0]:
        beats[0]["etiqueta"] = D.cortar(titulo.upper(), 24)

    print("3/4 Grabando la voz con emoción…")
    sint_cb = crear_chatterbox(argparse.Namespace(referencia=referencia)) if motor == "chatterbox" else None
    audio, escenas_out, t0 = [np.zeros(int(SR * LEAD), dtype=np.float32)], [], LEAD
    n = len(frases)
    for i, (fr, b) in enumerate(zip(frases, beats)):
        emo = b.get("emocion", "neutro")
        print(f"   [{emo:8s}] {fr[:62]}")
        x, ts = sint_cb(fr, emo) if sint_cb else frase_edge(fr, emo, voz, rate)
        ws = fr.split()
        pausa = 1.3 if i == n - 1 else PAUSA.get(emo, 0.24)
        desde = 0.0 if i == 0 else t0
        vis = {"tipo": "mundo", "pack": b["escena"].split("/")[0], "escena": b["escena"].split("/")[1]}
        for k in ("etiqueta", "dato", "unidad", "items", "emojis", "tono"):
            if b.get(k):
                vis[k] = b[k]
        escenas_out.append({"desde": round(desde, 3), "hasta": round(t0 + len(x) / SR + pausa, 3), "texto": fr,
                            "palabras": [{"w": w, "t": round(t0 + t, 3)} for w, t in zip(ws, ts)], "visual": vis,
                            "emocion": emo})
        audio += [x, np.zeros(int(SR * pausa), dtype=np.float32)]
        t0 += len(x) / SR + pausa

    voz_pista = voz_fx(np.concatenate(audio))
    total = len(voz_pista) / SR
    print("4/4 Componiendo la música y mezclando…")
    estilo = M.elegir_estilo([e["emocion"] for e in escenas_out]) if musica == "auto" else musica
    if estilo == "ninguna":
        final = voz_pista
    else:
        final = M.mezclar(voz_pista, M.generar(estilo, total), vol_musica)
        print(f"   música: {estilo}")
    SALIDA_WAV.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(SALIDA_WAV), final, SR)
    for e in escenas_out:
        e.pop("emocion", None)
    SALIDA_JSON.write_text(json.dumps({"titulo": titulo, "audio": "assets/exp1.wav", "duracionSeg": round(total, 3),
                                       "escenas": escenas_out}, ensure_ascii=False, indent=2), encoding="utf-8")
    tipos = [e["visual"]["escena"] for e in escenas_out]
    print(f"\nListo: {total:.1f} s · {len(escenas_out)} cambios de escena\n   {', '.join(tipos)}")
    return {"duracion": total, "escenas": len(escenas_out), "json": str(SALIDA_JSON), "audio": str(SALIDA_WAV)}


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("tema")
    ap.add_argument("--escenas", type=int, default=6)
    ap.add_argument("--voz", default="es-CO-GonzaloNeural")
    ap.add_argument("--rate", type=int, default=0, help="velocidad general en %% (ej. 5 = 5%% más rápido)")
    ap.add_argument("--motor", choices=["edge", "chatterbox"], default="edge")
    ap.add_argument("--referencia", default=None, help="(chatterbox) wav limpio en español con la voz a imitar")
    ap.add_argument("--musica", default="auto", choices=["auto", "ambiental", "epica", "energica", "misterio", "ninguna"])
    ap.add_argument("--vol-musica", type=float, default=1.0)
    ap.add_argument("--guion-existente", action="store_true")
    ap.add_argument("--sin-ia-director", action="store_true", help="elige las escenas solo con reglas")
    ap.add_argument("--modelo", default="qwen2.5:7b")
    a = ap.parse_args()
    generar(a.tema, a.escenas, a.voz, a.rate, a.motor, a.referencia, a.musica, a.vol_musica,
            a.guion_existente, not a.sin_ia_director, a.modelo)


if __name__ == "__main__":
    main()
