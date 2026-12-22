#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Puente Fase 1: guion.json alineado -> public/exp1.json.

Reutiliza el audio y los tiempos palabra a palabra que ya produjo alinear_voz.py,
para que guion, audio y escenas Exp1 compartan una única base de tiempos.
No sintetiza voz ni genera música.
"""
import argparse
import json
import os
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
PUBLIC = BASE / "public"
GUION = PUBLIC / "guion.json"
SALIDA = PUBLIC / "exp1.json"

sys.path.insert(0, str(Path(__file__).resolve().parent))
import exp_director as D

CAMPOS_VISUALES = ("etiqueta", "dato", "unidad", "items", "emojis", "tono")


def _num(valor, campo: str) -> float:
    try:
        return float(valor)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{campo} no es numérico: {valor!r}") from exc


def leer_oraciones(g: dict) -> tuple[list[dict], float]:
    if g.get("fase") != "sincronizado":
        raise ValueError("public/guion.json no está sincronizado (fase != 'sincronizado').")
    duracion = _num(g.get("duracionSeg"), "duracionSeg")
    if duracion <= 0:
        raise ValueError("duracionSeg debe ser mayor que 0.")
    escenas_g = g.get("escenas") or []
    if not isinstance(escenas_g, list) or not escenas_g:
        raise ValueError("public/guion.json no tiene escenas.")

    oraciones: list[dict] = []
    for ei, e in enumerate(escenas_g, start=1):
        eid = e.get("id", ei)
        esc_ini = _num(e.get("inicioSeg"), f"escena {eid} inicioSeg")
        esc_fin = _num(e.get("finSeg"), f"escena {eid} finSeg")
        if not (0.0 <= esc_ini < esc_fin <= duracion + 0.002):
            raise ValueError(f"Escena {eid}: límites inválidos ({esc_ini}–{esc_fin}).")
        palabras = [p for f in (e.get("subtitulosFrases") or []) for p in (f.get("palabras") or [])]
        ors = e.get("oraciones") or []
        if not ors:
            raise ValueError(f"Escena {eid}: faltan 'oraciones' alineadas.")
        esperadas = sum(len((o.get("texto") or "").split()) for o in ors)
        if len(palabras) != esperadas:
            raise ValueError(
                f"Escena {eid}: {len(palabras)} palabras en subtitulosFrases pero {esperadas} en oraciones."
            )
        primer = len(oraciones)
        pos = 0
        for o in ors:
            texto = " ".join((o.get("texto") or "").split())
            tokens = texto.split()
            if not tokens:
                raise ValueError(f"Escena {eid}: oración vacía.")
            desde = round(_num(o.get("inicioSeg"), f"escena {eid} inicioSeg"), 3)
            hasta = round(_num(o.get("finSeg"), f"escena {eid} finSeg"), 3)
            if hasta <= desde:
                raise ValueError(f"Escena {eid}: oración con fin <= inicio ({desde}–{hasta}).")
            ws = palabras[pos:pos + len(tokens)]
            pos += len(tokens)
            palabras_exp = []
            for tok, p in zip(tokens, ws):
                w = p.get("w") if p.get("w") is not None else p.get("t")
                if w != tok:
                    raise ValueError(
                        f"Escena {eid}: subtitulosFrases y oraciones no coinciden ({w!r} != {tok!r})."
                    )
                ini = _num(p.get("ini"), f"escena {eid} palabra {tok!r} ini")
                if not (0.0 <= ini <= duracion + 0.02):
                    raise ValueError(f"Escena {eid}: tiempo fuera de rango para {tok!r} ({ini}).")
                palabras_exp.append({"w": tok, "t": round(max(desde, min(hasta, ini)), 3)})
            oraciones.append({"texto": texto, "desde": desde, "hasta": hasta, "palabras": palabras_exp})
        if abs(oraciones[primer]["desde"] - round(esc_ini, 3)) > 0.01 or abs(oraciones[-1]["hasta"] - round(esc_fin, 3)) > 0.01:
            raise ValueError(f"Escena {eid}: las oraciones no cubren los límites de la escena.")

    for a, b in zip(oraciones, oraciones[1:]):
        if b["desde"] < a["hasta"] - 0.002:
            raise ValueError("Las oraciones se solapan o no están ordenadas.")
    if abs(oraciones[0]["desde"]) > 0.003 or abs(oraciones[-1]["hasta"] - duracion) > 0.003:
        raise ValueError("Las oraciones no cubren toda la duración del audio.")
    return oraciones, duracion


def visual_de_beat(b: dict) -> dict:
    esc = str(b.get("escena") or "general/emoji_pop").strip()
    if esc not in D.TODAS:
        esc = "general/emoji_pop"
    pack, nombre = esc.split("/", 1)
    vis = {"tipo": "mundo", "pack": pack, "escena": nombre}
    for k in CAMPOS_VISUALES:
        v = b.get(k)
        if v not in (None, "", []):
            vis[k] = v
    return vis


def construir(g: dict, usar_ia: bool = True) -> dict:
    oraciones, duracion = leer_oraciones(g)
    frases = [o["texto"] for o in oraciones]
    tema = str(g.get("tema") or g.get("titulo") or "").strip()
    ctx = D.contexto_tema(tema, frases)
    beats: list[dict] = []
    for s in range(0, len(frases), 8):
        beats += D.dirigir(tema, frases[s:s + 8], ctx, usar_ia=usar_ia)
    if len(beats) != len(oraciones):
        raise ValueError(f"El director devolvió {len(beats)} beats para {len(oraciones)} oraciones.")
    for i in range(1, len(beats)):
        if beats[i].get("escena") == beats[i - 1].get("escena"):
            beats[i] = D.beat_reglas(frases[i], i, len(frases), ctx, beats[i - 1].get("escena", ""))
    if beats and not beats[0].get("etiqueta"):
        beats[0]["etiqueta"] = D.cortar(str(g.get("titulo") or tema).upper(), 24)

    audio_rel = str(g.get("audioArchivo") or "assets/narracion_guion.wav").strip().replace("\\", "/").lstrip("/")
    if not audio_rel:
        raise ValueError("guion.json no indica audioArchivo.")
    public_dir = PUBLIC.resolve()
    audio_abs = (public_dir / audio_rel).resolve()
    if public_dir not in audio_abs.parents or not audio_abs.is_file():
        raise ValueError(f"Audio no encontrado en public/{audio_rel}")

    escenas_exp = [
        {
            "desde": o["desde"],
            "hasta": o["hasta"],
            "texto": o["texto"],
            "palabras": o["palabras"],
            "visual": visual_de_beat(b),
        }
        for o, b in zip(oraciones, beats)
    ]
    return {
        "titulo": g.get("titulo") or tema,
        "audio": audio_rel,
        "duracionSeg": duracion,
        "escenas": escenas_exp,
    }


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Construye public/exp1.json desde public/guion.json alineado.")
    ap.add_argument("--sin-ia-director", action="store_true", help="elige las escenas solo con reglas (sin Ollama)")
    a = ap.parse_args()

    g = json.loads(GUION.read_text(encoding="utf-8-sig"))
    salida = construir(g, usar_ia=not a.sin_ia_director)
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    tmp = SALIDA.with_suffix(".tmp")
    tmp.write_text(json.dumps(salida, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, SALIDA)
    print(
        f"OK Exp1: {len(salida['escenas'])} escenas · {salida['duracionSeg']}s · "
        f"audio={salida['audio']} · packs={sorted({e['visual']['pack'] for e in salida['escenas']})}"
    )


if __name__ == "__main__":
    main()
