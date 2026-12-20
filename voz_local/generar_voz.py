#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Voz IA en español (sin clonación), oración por oración.

Lee el campo "texto" de cada escena en public/guion.json, lo sintetiza ORACIÓN POR ORACIÓN
(no por fragmentos de subtítulo) y escribe public/assets/narracion_guion.wav.
Después hay que correr:  python voz_local/alinear_voz.py   (saca los tiempos reales con Whisper)

Uso (desde la carpeta del proyecto, con el venv de voz activo):
  python voz_local/generar_voz.py --probar                 # 4 variantes de 1 frase para comparar
  python voz_local/generar_voz.py                          # Chatterbox multilingüe (local, GPU)
  python voz_local/generar_voz.py --motor edge             # Edge TTS (en línea) es-CO-SalomeNeural
  python voz_local/generar_voz.py --motor edge --voz es-CO-GonzaloNeural --velocidad 1.05

Dependencias:  pip install -U chatterbox-tts num2words edge-tts
"""
import argparse
import asyncio
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

import numpy as np
import soundfile as sf

try:
    from num2words import num2words
except ImportError:
    num2words = None

AQUI = Path(__file__).resolve().parent
BASE = AQUI.parent
GUION = BASE / "public" / "guion.json"
SALIDA = BASE / "public" / "assets" / "narracion_guion.wav"
ORIGINAL = AQUI / "narracion_ia_original.wav"   # copia SIN recortar: alinear_voz.py parte de aquí
PRUEBAS = AQUI / "pruebas"

NUM = r"\d+(?:[.,]\d+)*"


# ---------------- texto: lo que la voz debe leer ----------------
def _num_es(s: str) -> str:
    """'1969' -> 'mil novecientos sesenta y nueve' · '1.000' -> 'mil' · '3,05' -> 'tres coma cero cinco'."""
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", s):
        return num2words(int(s.replace(".", "")), lang="es")
    if "," in s:
        ent, dec = s.split(",", 1)
        dec = dec.replace(".", "")
        ceros = len(dec) - len(dec.lstrip("0"))
        resto = dec.lstrip("0")
        dec_txt = "cero " * ceros + (num2words(int(resto), lang="es") if resto else "")
        return f"{num2words(int(ent.replace('.', '')), lang='es')} coma {dec_txt}".strip()
    return num2words(int(s.replace(".", "")), lang="es")


def normalizar(texto: str) -> str:
    """Convierte cifras, %, M, km/h, horas... en palabras para que la voz no tropiece."""
    t = re.sub(r"[*_`#>]+", "", texto)
    if num2words is None:
        print("AVISO: falta num2words (pip install num2words); las cifras se leerán mal.", file=sys.stderr)
        return " ".join(t.split())
    t = re.sub(r"\b(\d{1,2}):(\d{2})\b", lambda m: f"{_num_es(m.group(1))} y {_num_es(m.group(2))}", t)
    t = re.sub(rf"({NUM})\s*%", lambda m: f"{_num_es(m.group(1))} por ciento", t)
    t = re.sub(rf"({NUM})\s*M\b",
               lambda m: "un millón" if m.group(1) == "1" else f"{_num_es(m.group(1))} millones", t)
    t = re.sub(rf"({NUM})\s*km/h", lambda m: f"{_num_es(m.group(1))} kilómetros por hora", t)
    t = re.sub(rf"({NUM})\s*km\b", lambda m: f"{_num_es(m.group(1))} kilómetros", t)
    t = re.sub(rf"({NUM})\s*°\s*C\b", lambda m: f"{_num_es(m.group(1))} grados", t)
    t = re.sub(NUM, lambda m: _num_es(m.group(0)), t)
    return " ".join(t.split())


def oraciones(texto: str) -> list[str]:
    partes = re.split(r"(?<=[.!?…])\s+(?=[¿¡\"“A-ZÁÉÍÓÚÑ0-9])", texto.strip())
    return [p.strip() for p in partes if p.strip()]


def partir_larga(o: str, max_pal: int = 26) -> list[str]:
    """Una oración muy larga se parte en la coma más cercana al centro (el modelo se desvía menos)."""
    ws = o.split()
    if len(ws) <= max_pal:
        return [o]
    idx = [i for i, w in enumerate(ws[:-1]) if w.endswith((",", ";", ":"))]
    if not idx:
        return [o]
    c = min(idx, key=lambda i: abs(i - len(ws) / 2))
    a, b = " ".join(ws[:c + 1]), " ".join(ws[c + 1:])
    return [a.rstrip(",;:") + ",", b[:1].upper() + b[1:]]


# ---------------- audio ----------------
def cargar(ruta: Path, sr_obj: int = 24000):
    ff = shutil.which("ffmpeg")
    if ff:
        with tempfile.TemporaryDirectory() as d:
            tmp = Path(d) / "a.wav"
            subprocess.run([ff, "-y", "-i", str(ruta), "-ac", "1", "-ar", str(sr_obj), "-c:a", "pcm_s16le", str(tmp)],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            x, sr = sf.read(str(tmp), dtype="float32")
    else:
        x, sr = sf.read(str(ruta), dtype="float32")
        if x.ndim > 1:
            x = x.mean(axis=1)
    return x.astype(np.float32), sr


def recortar(x: np.ndarray, sr: int, margen_ms: float = 60.0) -> np.ndarray:
    """Quita silencio de los extremos (umbral relativo al pico) y suaviza los bordes."""
    if x.size == 0:
        return x
    umbral = max(0.003, 0.02 * float(np.max(np.abs(x))))
    idx = np.flatnonzero(np.abs(x) > umbral)
    if idx.size == 0:
        return x
    m = int(sr * margen_ms / 1000)
    y = x[max(0, idx[0] - m): min(len(x), idx[-1] + m)].copy()
    f = min(len(y) // 2, int(sr * 0.008))
    if f > 0:
        y[:f] *= np.linspace(0, 1, f, dtype=np.float32)
        y[-f:] *= np.linspace(1, 0, f, dtype=np.float32)
    return y


def postprocesar(crudo: Path, destino: Path, velocidad: float) -> None:
    """Velocidad suave + volumen de narración estándar (-16 LUFS). Sin ffmpeg, copia tal cual."""
    ff = shutil.which("ffmpeg")
    if not ff:
        print("AVISO: no hay ffmpeg; dejo el audio sin normalizar ni acelerar.", file=sys.stderr)
        shutil.copy(crudo, destino)
        return
    filtros = []
    if abs(velocidad - 1.0) > 0.005:
        filtros.append(f"atempo={velocidad:.3f}")
    filtros.append("loudnorm=I=-16:TP=-1.5:LRA=11")
    subprocess.run([ff, "-y", "-i", str(crudo), "-af", ",".join(filtros), "-ar", "44100", "-ac", "1",
                    "-c:a", "pcm_s24le", str(destino)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


# ---------------- motores ----------------
def motor_chatterbox(a):
    import torch
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS   # el ChatterboxTTS normal es SOLO inglés

    dev = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Chatterbox multilingüe en {dev}…")
    try:
        modelo = ChatterboxMultilingualTTS.from_pretrained(device=dev, t3_model=a.t3)
    except TypeError:                                          # versión antigua sin t3_model
        modelo = ChatterboxMultilingualTTS.from_pretrained(device=dev)
    ref = a.referencia if a.referencia and Path(a.referencia).exists() else None
    if a.referencia and not ref:
        print(f"AVISO: no existe {a.referencia}; uso la voz por defecto.", file=sys.stderr)

    def sintetizar(txt, exag=None, cfg=None, **_):
        wav = modelo.generate(txt, language_id="es", audio_prompt_path=ref,
                              exaggeration=a.exageracion if exag is None else exag,
                              cfg_weight=a.cfg if cfg is None else cfg)
        return wav.squeeze(0).detach().cpu().numpy().astype(np.float32), modelo.sr

    return sintetizar


def motor_edge(a):
    import edge_tts

    def sintetizar(txt, voz=None, **_):
        with tempfile.TemporaryDirectory() as d:
            mp3 = Path(d) / "x.mp3"
            asyncio.run(edge_tts.Communicate(txt, voz or a.voz, rate=a.rate, pitch=a.pitch).save(str(mp3)))
            return cargar(mp3)

    return sintetizar


# ---------------- verificación: ¿la voz dijo lo que debía? ----------------
def _palabras(t: str) -> list[str]:
    t = unicodedata.normalize("NFD", t.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]", " ", t).split()


def parecido(esperado: str, oido: str) -> float:
    return SequenceMatcher(None, _palabras(esperado), _palabras(oido), autojunk=False).ratio()


def a16k(x: np.ndarray, sr: int) -> np.ndarray:
    if sr == 16000:
        return x
    try:
        from math import gcd
        from scipy.signal import resample_poly
        g = gcd(16000, sr)
        return resample_poly(x, 16000 // g, sr // g).astype(np.float32)
    except ImportError:
        n = int(len(x) * 16000 / sr)
        return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def crear_verificador():
    """Whisper (CPU) que transcribe cada trozo para comprobar que la voz dijo el texto."""
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("AVISO: sin faster-whisper no puedo verificar la voz (pip install faster-whisper).", file=sys.stderr)
        return None
    modelo = WhisperModel("small", device="cpu", compute_type="int8")

    def oir(x, sr):
        segs, _ = modelo.transcribe(a16k(x, sr), language="es", beam_size=5)
        return " ".join(s.text.strip() for s in segs)

    return oir


def sintetizar_verificado(sint, trozo, verificar, intentos, umbral):
    """Sintetiza; si Whisper no reconoce el texto, vuelve a intentarlo y se queda con el mejor."""
    mejor = None
    for k in range(1, intentos + 1):
        x, sr = sint(trozo)
        if verificar is None:
            return x, sr, None, ""
        oido = verificar(x, sr)
        p = parecido(trozo, oido)
        if mejor is None or p > mejor[2]:
            mejor = (x, sr, p, oido)
        if p >= umbral:
            break
        print(f"    intento {k}/{intentos}: parecido {p:.0%} · Whisper oyó: {oido}")
    return mejor


# ---------------- principal ----------------
def texto_escena(e: dict) -> str:
    t = (e.get("texto") or "").strip()
    if not t:
        t = " ".join((f.get("texto") or "").strip() for f in e.get("subtitulosFrases", []))
    return " ".join(t.split())


def probar(a, sint, guion):
    PRUEBAS.mkdir(exist_ok=True)
    frase = normalizar(oraciones(texto_escena(guion["escenas"][0]))[0])
    print(f"Frase de prueba: {frase}")
    if a.motor == "chatterbox":
        variantes = {"a_exag0.5_cfg0.5": dict(exag=0.5, cfg=0.5), "b_exag0.5_cfg0.0": dict(exag=0.5, cfg=0.0),
                     "c_exag0.35_cfg0.0": dict(exag=0.35, cfg=0.0), "d_exag0.7_cfg0.2": dict(exag=0.7, cfg=0.2)}
    else:
        variantes = {v: dict(voz=v) for v in ("es-CO-SalomeNeural", "es-CO-GonzaloNeural", "es-MX-DaliaNeural",
                                              "es-MX-JorgeNeural", "es-ES-ElviraNeural", "es-ES-AlvaroNeural")}
    for nombre, kw in variantes.items():
        x, sr = sint(frase, **kw)
        ruta = PRUEBAS / f"{a.motor}_{nombre}.wav"
        sf.write(str(ruta), recortar(x, sr), sr)
        print("  ->", ruta)
    print("Escucha las pruebas y repite con los valores que más te gusten (--exageracion/--cfg o --voz).")


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("--motor", choices=["chatterbox", "edge"], default="chatterbox")
    ap.add_argument("--probar", action="store_true")
    ap.add_argument("--referencia", help="(opcional) wav limpio EN ESPAÑOL; sin esto usa la voz por defecto")
    ap.add_argument("--exageracion", type=float, default=0.5)
    ap.add_argument("--cfg", type=float, default=0.0, help="0 reduce el acento heredado de la referencia")
    ap.add_argument("--t3", default="v3")
    ap.add_argument("--voz", default="es-CO-SalomeNeural")
    ap.add_argument("--rate", default="+0%")
    ap.add_argument("--pitch", default="+0Hz")
    ap.add_argument("--velocidad", type=float, default=1.0, help="1.05–1.12 suele sonar más natural en reels")
    ap.add_argument("--pausa", type=float, default=0.30, help="segundos tras cada oración")
    ap.add_argument("--sin-verificar", action="store_true", help="no comprobar con Whisper (más rápido)")
    ap.add_argument("--intentos", type=int, default=4, help="reintentos por oración si no se entiende")
    ap.add_argument("--umbral", type=float, default=0.85, help="parecido mínimo (0–1) con el texto")
    ap.add_argument("--pausa-escena", type=float, default=0.55, help="segundos al final de cada escena")
    a = ap.parse_args()

    guion = json.loads(GUION.read_text(encoding="utf-8-sig"))
    sint = motor_chatterbox(a) if a.motor == "chatterbox" else motor_edge(a)

    if a.probar:
        probar(a, sint, guion)
        return

    for p in (AQUI / "narracion_usuario.wav", AQUI / "narracion_usuario.mp3"):
        if p.exists():
            print(f"AVISO: existe {p.name}. alinear_voz.py le da prioridad sobre esta voz IA; "
                  "muévelo o bórralo si quieres usar la voz generada.", file=sys.stderr)

    verificar = crear_verificador() if (a.motor == "chatterbox" and not a.sin_verificar) else None
    dudosos = []
    partes, sr_final = [], None
    for e in guion["escenas"]:
        oras = oraciones(texto_escena(e))
        for oi, o in enumerate(oras):
            trozos = partir_larga(normalizar(o))
            for ti, trozo in enumerate(trozos):
                print(f"  escena {e.get('id')} · {trozo}")
                x, sr, p, oido = sintetizar_verificado(sint, trozo, verificar, a.intentos, a.umbral)
                sr_final = sr_final or sr
                if p is not None:
                    print(f"    parecido {p:.0%}")
                    if p < a.umbral:
                        dudosos.append((e.get("id"), trozo, p, oido))
                partes.append(recortar(x, sr))
                ultimo_trozo = ti == len(trozos) - 1
                ultima_ora = oi == len(oras) - 1
                pausa = (a.pausa_escena if ultima_ora else a.pausa) if ultimo_trozo else 0.12
                partes.append(np.zeros(int(sr * pausa), dtype=np.float32))

    audio = np.concatenate(partes)
    pico = float(np.max(np.abs(audio)))
    if pico > 0.99:
        audio = audio / pico * 0.95
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        crudo = Path(d) / "crudo.wav"
        sf.write(str(crudo), audio, sr_final)
        postprocesar(crudo, SALIDA, a.velocidad)
    shutil.copy(SALIDA, ORIGINAL)
    info = sf.info(str(SALIDA))
    print(f"\nListo: {SALIDA} · {info.duration:.1f} s · {sum(len(e['texto'].split()) for e in guion['escenas'])} palabras")
    if dudosos:
        print(f"\nOJO: {len(dudosos)} oración(es) no se entendieron bien ni tras {a.intentos} intentos:")
        for eid, trozo, p, oido in dudosos:
            print(f"  escena {eid} ({p:.0%}): esperado «{trozo}»\n      Whisper oyó «{oido}»")
        print("  Prueba bajar --exageracion (p. ej. 0.55) o reescribir esas frases más simples.")
    print("Siguiente paso:  python voz_local/alinear_voz.py   (debe decir metodo=whisper)")


if __name__ == "__main__":
    main()
