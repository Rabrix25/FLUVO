# -*- coding: utf-8 -*-
"""Registro de motores TTS de FLUVO con imports perezosos y fallback claro.

Prioridad automática: ElevenLabs (si está configurado) > Edge TTS > Chatterbox > Kokoro.
Chatterbox solo usa una referencia si se pasa explícitamente: nunca clona
voz_local/referencia.wav por defecto.
"""
import asyncio
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
VOZ_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(VOZ_DIR))
try:
    import llm_cliente  # noqa: E402
    llm_cliente.cargar_env()
except Exception:
    pass

MOTORES = ("chatterbox", "edge", "kokoro", "elevenlabs")
VOCES_EDGE = [
    {"id": "es-CO-SalomeNeural", "nombre": "Edge Colombia · Salomé"},
    {"id": "es-CO-GonzaloNeural", "nombre": "Edge Colombia · Gonzalo"},
    {"id": "es-MX-DaliaNeural", "nombre": "Edge México · Dalia"},
    {"id": "es-MX-JorgeNeural", "nombre": "Edge México · Jorge"},
    {"id": "es-ES-ElviraNeural", "nombre": "Edge España · Elvira"},
    {"id": "es-ES-AlvaroNeural", "nombre": "Edge España · Álvaro"},
]
# Perfiles de locución: edge = (rate %, pitch Hz, volume %) · eleven = (stability, similarity, style, speed)
PERFILES = {
    "documental": {"edge": (-4, 4, 0), "eleven": (0.45, 0.78, 0.22, 1.0)},
    "misterio": {"edge": (-8, -2, -2), "eleven": (0.55, 0.80, 0.28, 0.96)},
    "energico": {"edge": (6, 5, 4), "eleven": (0.38, 0.75, 0.35, 1.06)},
    "neutro": {"edge": (0, 0, 0), "eleven": (0.50, 0.75, 0.15, 1.0)},
}


def _spec(nombre: str) -> bool:
    try:
        return importlib.util.find_spec(nombre) is not None
    except (ImportError, ValueError):
        return False


def _clamp(v, lo, hi):
    return max(lo, min(hi, v))


def _parse_num(raw: str) -> float | None:
    m = re.search(r"[-+]?\d+(?:\.\d+)?", str(raw or "").strip())
    if not m:
        return None
    try:
        return float(m.group(0))
    except ValueError:
        return None


def _env_int(nombre: str, defecto: int, lo: int, hi: int) -> int:
    raw = os.environ.get(nombre, "").strip()
    if not raw:
        return int(defecto)
    num = _parse_num(raw)
    if num is None:
        return int(defecto)
    return int(_clamp(round(num), lo, hi))


def _env_float(nombre: str, defecto: float, lo: float, hi: float) -> float:
    raw = os.environ.get(nombre, "").strip()
    if not raw:
        return float(defecto)
    num = _parse_num(raw)
    if num is None:
        return float(defecto)
    return float(_clamp(num, lo, hi))


def _env_bool(nombre: str, defecto: bool) -> bool:
    raw = os.environ.get(nombre, "").strip().lower()
    if not raw:
        return defecto
    if raw in ("1", "true", "si", "sí", "yes", "on"):
        return True
    if raw in ("0", "false", "no", "off"):
        return False
    return defecto


def perfil_actual() -> str:
    p = os.environ.get("FLUVO_TTS_PERFIL", "documental").strip().lower()
    return p if p in PERFILES else "documental"


def _resolver_int(explicito, env_nombre: str, perfil_val: int, lo: int, hi: int) -> int:
    if explicito is not None:
        return int(_clamp(round(float(explicito)), lo, hi))
    raw = os.environ.get(env_nombre, "").strip()
    if raw:
        num = _parse_num(raw)
        if num is not None:
            return int(_clamp(round(num), lo, hi))
    return int(_clamp(perfil_val, lo, hi))


def ajustes_edge(perfil: str = "", rate=None, pitch=None, volume=None) -> dict:
    p = (perfil or perfil_actual()).strip().lower()
    cfg = PERFILES.get(p, PERFILES["documental"])["edge"]
    return {
        "rate": _resolver_int(rate, "FLUVO_TTS_RATE", cfg[0], -30, 30),
        "pitch": _resolver_int(pitch, "FLUVO_TTS_PITCH", cfg[1], -20, 20),
        "volume": _resolver_int(volume, "FLUVO_TTS_VOLUME", cfg[2], -20, 20),
    }


def ajustes_elevenlabs(perfil: str = "") -> dict:
    p = (perfil or perfil_actual()).strip().lower()
    cfg = PERFILES.get(p, PERFILES["documental"])["eleven"]
    return {
        "stability": _env_float("ELEVENLABS_STABILITY", cfg[0], 0.0, 1.0),
        "similarity_boost": _env_float("ELEVENLABS_SIMILARITY_BOOST", cfg[1], 0.0, 1.0),
        "style": _env_float("ELEVENLABS_STYLE", cfg[2], 0.0, 1.0),
        "speed": _env_float("ELEVENLABS_SPEED", cfg[3], 0.7, 1.2),
        "use_speaker_boost": _env_bool("ELEVENLABS_SPEAKER_BOOST", True),
    }


def motor_por_defecto() -> str:
    forzado = os.environ.get("FLUVO_TTS", "").strip().lower()
    if forzado in MOTORES:
        return forzado
    for m in ("elevenlabs", "edge", "chatterbox", "kokoro"):
        if disponible(m)[0]:
            return m
    return "edge"


def disponible(motor: str, voz: str = "") -> tuple[bool, str]:
    if motor == "chatterbox":
        ok = _spec("chatterbox") and _spec("torch")
        return ok, "chatterbox-tts + torch" if ok else "falta chatterbox-tts/torch (pip install chatterbox-tts)"
    if motor == "edge":
        ok = _spec("edge_tts")
        return ok, "edge-tts instalado" if ok else "falta edge-tts (pip install edge-tts)"
    if motor == "kokoro":
        ok = _spec("kokoro")
        return ok, "kokoro instalado" if ok else "falta kokoro (pip install kokoro)"
    if motor == "elevenlabs":
        falta = []
        if not os.environ.get("ELEVENLABS_API_KEY", "").strip():
            falta.append("ELEVENLABS_API_KEY")
        if not (str(voz or "").strip() or os.environ.get("ELEVENLABS_VOICE_ID", "").strip()):
            falta.append("ELEVENLABS_VOICE_ID")
        if not falta:
            modelo = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2")
            return True, f"listo (modelo {modelo})"
        return False, "faltan " + ", ".join(falta) + " en .env; usa Edge TTS en español como alternativa"
    return False, "motor desconocido"


def listar() -> list[dict]:
    out = []
    for m in MOTORES:
        ok, det = disponible(m)
        out.append({"id": m, "nombre": m.capitalize(), "disponible": ok, "detalle": det})
    return out


def _ffmpeg() -> str | None:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    cand = BASE / "node_modules" / "@remotion" / "compositor-win32-x64-msvc" / "ffmpeg.exe"
    return str(cand) if cand.is_file() else None


def _leer_audio(ruta: Path, sr_obj: int = 24000):
    import soundfile as sf
    if ruta.suffix.lower() in (".mp3", ".m4a", ".webm", ".ogg"):
        ff = _ffmpeg()
        if not ff:
            raise RuntimeError("Falta ffmpeg para decodificar el audio TTS en MP3.")
        with tempfile.TemporaryDirectory() as td:
            wav = Path(td) / "a.wav"
            r = subprocess.run([ff, "-y", "-i", str(ruta), "-ac", "1", "-ar", str(sr_obj), str(wav)], capture_output=True)
            if r.returncode != 0 or not wav.exists():
                raise RuntimeError(f"ffmpeg no pudo decodificar {ruta.name}.")
            x, sr = sf.read(str(wav), dtype="float32")
            return x, sr
    x, sr = sf.read(str(ruta), dtype="float32")
    return x, sr


def _unir(partes, sr: int, pausa: float):
    import numpy as np
    out = []
    for p in partes:
        out.append(np.asarray(p, dtype="float32").reshape(-1))
        out.append(np.zeros(int(sr * pausa), dtype="float32"))
    return np.concatenate(out)


def _edge_comunicar(edge_tts, txt: str, voz: str, rate: int, pitch: int, volume: int):
    kw = dict(rate=f"{rate:+d}%", pitch=f"{pitch:+d}Hz", volume=f"{volume:+d}%")
    try:
        return edge_tts.Communicate(txt, voz, **kw)
    except TypeError:
        try:
            return edge_tts.Communicate(txt, voz, rate=kw["rate"], pitch=kw["pitch"])
        except TypeError:
            return edge_tts.Communicate(txt, voz)


def _edge(frases, voz, pausa, rate: int, pitch: int, volume: int):
    import edge_tts
    voz = voz or os.environ.get("FLUVO_TTS_VOZ", "es-CO-SalomeNeural")
    partes, sr = [], 24000
    for i, txt in enumerate(frases, 1):
        print(f"[edge {i}/{len(frases)}] rate={rate:+d}% pitch={pitch:+d}Hz vol={volume:+d}% · {txt}")
        with tempfile.TemporaryDirectory() as td:
            mp3 = Path(td) / "f.mp3"
            try:
                asyncio.run(_edge_comunicar(edge_tts, txt, voz, rate, pitch, volume).save(str(mp3)))
            except Exception as ex:
                raise RuntimeError(
                    f"Edge TTS falló con la voz '{voz}' ({ex}). Prueba otra voz en español o revisa la conexión."
                ) from ex
            x, sr = _leer_audio(mp3, 24000)
        partes.append(x)
    return _unir(partes, sr, pausa), sr


def _chatterbox(frases, voz, pausa):
    import torch
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    ref = None
    if voz:
        candidato = Path(voz)
        if not candidato.is_file():
            raise RuntimeError(f"Referencia de Chatterbox no encontrada: {voz}")
        ref = candidato
    else:
        ref_env = os.environ.get("FLUVO_CHATTERBOX_REFERENCIA", "").strip()
        if ref_env:
            candidato = Path(ref_env)
            if not candidato.is_file():
                raise RuntimeError(f"FLUVO_CHATTERBOX_REFERENCIA no existe: {ref_env}")
            ref = candidato
    model = ChatterboxMultilingualTTS.from_pretrained(device="cuda" if torch.cuda.is_available() else "cpu")
    partes = []
    for i, txt in enumerate(frases, 1):
        print(f"[chatterbox {i}/{len(frases)}] {'con referencia explícita' if ref else 'sin clonación'} · {txt}")
        wav = model.generate(txt, language_id="es", audio_prompt_path=str(ref) if ref else None,
                             exaggeration=0.5, cfg_weight=0.0)
        partes.append(wav.squeeze(0).detach().cpu().numpy().astype("float32"))
    return _unir(partes, model.sr, pausa), model.sr


def _kokoro(frases, voz, pausa):
    import numpy as np
    from kokoro import KPipeline
    pipe = KPipeline(lang_code=os.environ.get("FLUVO_KOKORO_LANG", "e"))
    voz = voz or os.environ.get("FLUVO_KOKORO_VOZ", "ef_dora")
    partes = []
    for i, txt in enumerate(frases, 1):
        print(f"[kokoro {i}/{len(frases)}] {txt}")
        for _, _, audio in pipe(txt, voice=voz):
            partes.append(np.asarray(audio, dtype="float32").reshape(-1))
    return _unir(partes, 24000, pausa), 24000


def _elevenlabs(frases, voz, pausa, perfil: str = ""):
    key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    vid = (voz or os.environ.get("ELEVENLABS_VOICE_ID", "")).strip()
    model = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2").strip() or "eleven_multilingual_v2"
    ajustes = ajustes_elevenlabs(perfil)
    partes, sr = [], 24000
    for i, txt in enumerate(frases, 1):
        print(f"[elevenlabs {i}/{len(frases)}] modelo={model} · {txt}")
        payload = {
            "text": txt,
            "model_id": model,
            "voice_settings": ajustes,
        }
        req = urllib.request.Request(
            f"https://api.elevenlabs.io/v1/text-to-speech/{vid}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
        )
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                raw = r.read()
        except Exception as ex:
            raise RuntimeError(
                f"ElevenLabs no respondió ({ex}). Revisa ELEVENLABS_API_KEY/ELEVENLABS_VOICE_ID en .env o usa Edge TTS."
            ) from ex
        with tempfile.TemporaryDirectory() as td:
            mp3 = Path(td) / "f.mp3"
            mp3.write_bytes(raw)
            x, sr = _leer_audio(mp3, 24000)
        partes.append(x)
    return _unir(partes, sr, pausa), sr


def sintetizar(frases, motor=None, voz="", salida=None, pausa=0.25, perfil="", rate=None, pitch=None, volume=None):
    import numpy as np
    import soundfile as sf
    motor = (motor or motor_por_defecto()).strip().lower()
    if motor not in MOTORES:
        raise RuntimeError(f"Motor TTS desconocido: {motor}. Usa: {', '.join(MOTORES)}.")
    ok, detalle = disponible(motor, voz)
    if not ok:
        raise RuntimeError(f"Motor TTS '{motor}' no disponible: {detalle}.")
    if motor == "edge":
        ajustes = ajustes_edge(perfil, rate=rate, pitch=pitch, volume=volume)
        audio, sr = _edge(frases, (voz or "").strip(), pausa, ajustes["rate"], ajustes["pitch"], ajustes["volume"])
    elif motor == "elevenlabs":
        audio, sr = _elevenlabs(frases, (voz or "").strip(), pausa, perfil)
    elif motor == "chatterbox":
        audio, sr = _chatterbox(frases, (voz or "").strip(), pausa)
    else:
        audio, sr = _kokoro(frases, (voz or "").strip(), pausa)
    audio = np.asarray(audio, dtype="float32").reshape(-1)
    pico = float(np.max(np.abs(audio))) if audio.size else 0.0
    if pico > 0:
        audio = audio * (0.89 / pico)
    salida = Path(salida or (VOZ_DIR / "narracion_ia_actual.wav"))
    tmp = salida.with_suffix(".tmp.wav")
    sf.write(str(tmp), audio, sr)
    os.replace(tmp, salida)
    return salida, len(audio) / sr
