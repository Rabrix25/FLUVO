#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Mezcla final: voz + música de fondo con ducking + SFX sutiles.

Toma la narración ya alineada (public/assets/narracion_guion.wav), genera una
música de fondo propia del tono del video, la baja mientras habla la voz y
añade efectos muy suaves en los micro-cortes. Conserva intacta la voz original
y actualiza las referencias de audio en guion.json / exp1.json.
"""
import argparse
import json
import os
import sys
from pathlib import Path

import numpy as np

BASE = Path(__file__).resolve().parent.parent
PUBLIC = BASE / "public"
sys.path.insert(0, str(Path(__file__).resolve().parent))
import exp_musica as M  # noqa: E402

PLANTILLAS_POP = {"lista", "iconos", "titulo_cinetico", "tarjeta", "numero"}


def _leer_json(ruta: Path) -> dict:
    if not ruta.is_file():
        return {}
    try:
        data = json.loads(ruta.read_text(encoding="utf-8-sig"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _guardar_json(ruta: Path, data: dict) -> None:
    tmp = ruta.with_name(ruta.stem + ".tmp" + ruta.suffix)
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, ruta)


def _env_nivel(nombre: str, defecto: float) -> float:
    try:
        valor = float(os.environ.get(nombre, defecto))
    except (TypeError, ValueError):
        valor = defecto
    return max(0.0, min(3.0, valor))


def _elegir_estilo(guion: dict, exp1: dict) -> str:
    emociones: list[str] = []
    tonos: list[str] = []
    for e in exp1.get("escenas") or []:
        v = e.get("visual") or {}
        if v.get("emocion"):
            emociones.append(str(v["emocion"]))
        if v.get("tono"):
            tonos.append(str(v["tono"]))
    for e in guion.get("escenas") or []:
        if e.get("emocion"):
            emociones.append(str(e["emocion"]))
        if e.get("tono"):
            tonos.append(str(e["tono"]))
    if emociones:
        return M.elegir_estilo(emociones)
    grupos = {"misterio": 0, "epica": 0, "energica": 0}
    for t in tonos:
        if t in ("oscuro", "frio"):
            grupos["misterio"] += 1
        elif t in ("rojo", "dorado", "calido"):
            grupos["epica"] += 1
        elif t in ("neon", "verde"):
            grupos["energica"] += 1
    mejor = max(("misterio", "epica", "energica"), key=lambda k: grupos[k])
    return mejor if grupos[mejor] > 0 else "ambiental"


def _remuestrear(x: np.ndarray, sr_origen: int, sr_destino: int, n_destino: int) -> np.ndarray:
    if len(x) == 0 or n_destino <= 0:
        return np.zeros(max(0, n_destino), dtype=np.float32)
    if sr_origen == sr_destino:
        y = np.asarray(x, dtype=np.float64)
    else:
        pos = np.arange(n_destino, dtype=np.float64) * (sr_origen / sr_destino)
        y = np.interp(pos, np.arange(len(x), dtype=np.float64), np.asarray(x, dtype=np.float64))
    if len(y) < n_destino:
        y = np.pad(y, (0, n_destino - len(y)))
    return y[:n_destino].astype(np.float32)


def _fades(x: np.ndarray, sr: int, entrada: float = 0.35, salida: float = 0.9) -> np.ndarray:
    y = np.asarray(x, dtype=np.float32).copy()
    n = len(y)
    ni, no = min(n, int(entrada * sr)), min(n, int(salida * sr))
    if ni > 1:
        y[:ni] *= np.linspace(0.0, 1.0, ni, dtype=np.float32)
    if no > 1:
        y[-no:] *= np.linspace(1.0, 0.0, no, dtype=np.float32)
    return y


def _whoosh(sr: int, dur: float = 0.26, semilla: int = 11) -> np.ndarray:
    n = max(1, int(sr * dur))
    t = np.arange(n) / sr
    rng = np.random.default_rng(semilla)
    ruido = rng.standard_normal(n).astype(np.float32)
    w = max(1, int(sr * 0.05))
    lento = np.convolve(ruido, np.ones(w, dtype=np.float32) / w, mode="same")
    aire = ruido - lento
    env = np.sin(np.pi * t / max(dur, 1e-3)) ** 2
    y = aire * env
    return (y / (float(np.max(np.abs(y))) + 1e-9)).astype(np.float32)


def _pop(sr: int, dur: float = 0.12) -> np.ndarray:
    n = max(1, int(sr * dur))
    t = np.arange(n) / sr
    f = 420.0 + 180.0 * np.exp(-t * 14.0)
    fase = 2 * np.pi * np.cumsum(f) / sr
    y = np.sin(fase) * np.exp(-t * 30.0) * np.minimum(1.0, t / 0.004)
    return (y / (float(np.max(np.abs(y))) + 1e-9)).astype(np.float32)


def _impacto(sr: int, dur: float = 0.40, semilla: int = 5) -> np.ndarray:
    n = max(1, int(sr * dur))
    t = np.arange(n) / sr
    rng = np.random.default_rng(semilla)
    f = 45.0 + 55.0 * np.exp(-t * 18.0)
    fase = 2 * np.pi * np.cumsum(f) / sr
    cuerpo = np.sin(fase) * np.exp(-t * 9.0)
    golpe = rng.standard_normal(n) * np.exp(-t * 35.0) * 0.22
    y = (cuerpo + golpe) * np.minimum(1.0, t / 0.003)
    return (y / (float(np.max(np.abs(y))) + 1e-9)).astype(np.float32)


def _sumar(dst: np.ndarray, src: np.ndarray, t: float, sr: int, ganancia: float) -> None:
    pos = int(round(t * sr))
    if pos < 0:
        src = src[-pos:]
        pos = 0
    if pos >= len(dst) or not len(src):
        return
    fin = min(len(dst), pos + len(src))
    dst[pos:fin] += src[: fin - pos] * ganancia


def _escenas_para_sfx(guion: dict, exp1: dict) -> list[dict]:
    escenas = exp1.get("escenas")
    if isinstance(escenas, list) and escenas:
        return [e for e in escenas if isinstance(e, dict)]
    salida = []
    for e in guion.get("escenas") or []:
        if not isinstance(e, dict):
            continue
        try:
            ini = float(e.get("inicioSeg", 0.0) or 0.0)
        except (TypeError, ValueError):
            ini = 0.0
        salida.append({"desde": ini, "visual": {}})
    return salida


def mezclar_todo(
    voz: np.ndarray,
    sr: int,
    guion: dict,
    exp1: dict,
    estilo: str,
    musica_nivel: float,
    sfx_nivel: float,
    con_sfx: bool,
) -> tuple[np.ndarray, str]:
    duracion = len(voz) / float(sr)
    estilo_final = estilo if estilo in M.ESTILOS else _elegir_estilo(guion, exp1)
    musica = M.generar(estilo_final, duracion, semilla=7)
    musica_sr = _remuestrear(np.asarray(musica, dtype=np.float64), M.SR, sr, len(voz))
    musica_sr = _fades(musica_sr, sr)
    out = M.mezclar(voz.astype(np.float32), musica_sr, nivel=musica_nivel, sr=sr, limitar=False)

    if con_sfx and sfx_nivel > 0:
        escenas = _escenas_para_sfx(guion, exp1)
        sfx = np.zeros_like(out)
        for i, e in enumerate(escenas):
            try:
                ini = float(e.get("desde", 0.0) or 0.0)
            except (TypeError, ValueError):
                ini = 0.0
            if i == 0:
                _sumar(sfx, _impacto(sr), 0.02, sr, 0.18 * sfx_nivel)
            else:
                _sumar(sfx, _whoosh(sr), max(0.0, ini - 0.06), sr, 0.10 * sfx_nivel)
            nombre = str((e.get("visual") or {}).get("escena") or "")
            if nombre in PLANTILLAS_POP:
                _sumar(sfx, _pop(sr), max(0.0, ini + 0.04), sr, 0.07 * sfx_nivel)
        out = out + sfx

    pico = float(np.max(np.abs(out))) if out.size else 0.0
    if pico > 0.98:
        out = out * (0.96 / pico)
    return out.astype(np.float32), estilo_final


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Mezcla voz + música con ducking + SFX sutiles.")
    ap.add_argument("--voz", default=str(PUBLIC / "assets" / "narracion_guion.wav"))
    ap.add_argument("--salida", default=str(PUBLIC / "assets" / "narracion_guion_mix.wav"))
    ap.add_argument("--guion", default=str(PUBLIC / "guion.json"))
    ap.add_argument("--exp1", default=str(PUBLIC / "exp1.json"))
    ap.add_argument("--estilo", default="auto", choices=["auto", *M.ESTILOS.keys()])
    ap.add_argument("--musica-nivel", type=float, default=None)
    ap.add_argument("--sfx-nivel", type=float, default=None)
    ap.add_argument("--sin-sfx", action="store_true")
    a = ap.parse_args()

    import soundfile as sf

    voz_path = Path(a.voz)
    if not voz_path.is_file():
        raise SystemExit(f"No se encontró la voz para mezclar: {voz_path}")
    voz, sr = sf.read(str(voz_path), dtype="float32", always_2d=False)
    voz = np.asarray(voz, dtype=np.float32)
    if voz.ndim > 1:
        voz = voz.mean(axis=1)
    if voz.size == 0:
        raise SystemExit("La voz para mezclar está vacía.")

    public_dir = PUBLIC.resolve()
    salida = Path(a.salida).resolve()
    try:
        audio_rel = salida.relative_to(public_dir).as_posix()
    except ValueError as exc:
        raise SystemExit("La salida de la mezcla debe quedar dentro de public/ para Remotion.") from exc

    guion_path, exp1_path = Path(a.guion), Path(a.exp1)
    guion, exp1 = _leer_json(guion_path), _leer_json(exp1_path)
    musica_nivel = _env_nivel("FLUVO_MUSICA_NIVEL", 1.0) if a.musica_nivel is None else max(0.0, min(3.0, a.musica_nivel))
    sfx_nivel = _env_nivel("FLUVO_SFX_NIVEL", 1.0) if a.sfx_nivel is None else max(0.0, min(3.0, a.sfx_nivel))
    out, usado = mezclar_todo(voz, sr, guion, exp1, a.estilo, musica_nivel, sfx_nivel, not a.sin_sfx)

    salida.parent.mkdir(parents=True, exist_ok=True)
    tmp = salida.with_name(salida.stem + ".tmp" + salida.suffix)
    sf.write(str(tmp), out, sr, subtype="PCM_24", format="WAV")
    os.replace(tmp, salida)

    if guion and guion_path.is_file():
        guion["audioArchivo"] = audio_rel
        _guardar_json(guion_path, guion)
    if exp1 and exp1_path.is_file():
        exp1["audio"] = audio_rel
        _guardar_json(exp1_path, exp1)

    pico = float(np.max(np.abs(out))) if out.size else 0.0
    rms = float(np.sqrt(np.mean(out ** 2))) if out.size else 0.0
    print(
        f"OK mezcla: {salida.name} · estilo={usado} · {len(out) / sr:.2f}s · "
        f"pico={pico:.3f} · RMS={20 * np.log10(rms + 1e-9):.1f} dBFS · audio={audio_rel}"
    )


if __name__ == "__main__":
    main()
