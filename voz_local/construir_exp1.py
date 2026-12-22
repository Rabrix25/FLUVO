#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Puente Fase 2: guion.json alineado -> public/exp1.json.

Crea micro-tomas por pausa/conector con los tiempos reales de alinear_voz.py.
Los subtítulos van una sola vez en `subtitulos` (tiempo absoluto) y no se trocean
por escena, para que ningún micro-corte pueda desfasarlos del audio.
"""
import argparse
import json
import os
import re
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
PUBLIC = BASE / "public"
GUION = PUBLIC / "guion.json"
SALIDA = PUBLIC / "exp1.json"

sys.path.insert(0, str(Path(__file__).resolve().parent))
import exp_director as D  # noqa: E402

CAMPOS_VISUALES = ("dato", "unidad", "items", "emojis", "tono")
TRANSICIONES = ("zoom", "deslizar", "flash", "giro")
CONECTORES_CORTE = {"pero", "aunque", "porque", "cuando", "mientras", "entonces", "ademas", "tambien", "sino"}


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


def _sanear_visual(vis: dict) -> dict:
    if "emojis" in vis:
        vis["emojis"] = [e for e in (vis.get("emojis") or []) if D.es_emoji(e)][:6]
    nombre = vis.get("escena")
    for it in vis.get("items") or []:
        if not isinstance(it, dict):
            continue
        if nombre in ("iconos", "lista", "versus") and not D.es_emoji(it.get("a")):
            it["a"] = "✨"
        if nombre == "tarjeta" and not D.es_emoji(it.get("b")):
            it["b"] = "✨"
    return vis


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
    return _sanear_visual(vis)


def _cortes(ws: list[dict], desde: float, hasta: float) -> list[int]:
    """Hasta 2 puntos de corte en pausas, conectores o bloques de 8 palabras."""
    n, out, ini, t_ini = len(ws), [], 0, desde
    for k in range(1, n):
        w, prev, t = ws[k]["w"], ws[k - 1]["w"], ws[k]["t"]
        pausa = bool(re.search(r"[,;:—–]$", prev))
        conector = D.norm(w.strip(".,;:¡!¿?\"“”")) in CONECTORES_CORTE
        largo = k - ini
        if ((pausa or conector or largo >= 8) and largo >= 3 and (n - k) >= 2
                and (t - t_ini) >= 0.55 and (hasta - t) >= 0.55):
            out.append(k)
            ini, t_ini = k, t
        if len(out) == 2:
            break
    return out


def _evitar_emoji_repetido(vis: dict, prev_emo: str) -> dict:
    emos = [e for e in (vis.get("emojis") or []) if e]
    if not prev_emo or not emos or emos[0] != prev_emo:
        return vis
    nombre = vis["escena"]
    if nombre == "tarjeta":
        items = vis.get("items") or []
        if items:
            nuevo = next((e for e in ("✨", "💡", "🔎", "🎯") if e != prev_emo), "✨")
            primero = dict(items[0])
            primero["b"] = nuevo
            vis["items"], vis["emojis"] = [primero, *items[1:]], [nuevo]
    elif nombre == "iconos":
        items = [dict(x) for x in (vis.get("items") or [])]
        for k in range(1, len(items)):
            if items[k].get("a") and items[k]["a"] != prev_emo:
                items[0], items[k] = items[k], items[0]
                vis["items"] = items
                vis["emojis"] = [x["a"] for x in items if x.get("a")]
                break
    else:
        resto = [e for e in emos[1:] if e != prev_emo]
        extra = [e for e in ("✨", "💡", "🎯", "🔎", "🧩", "🌍") if e != prev_emo and e not in resto]
        vis["emojis"] = resto + extra
    return vis


def _siguiente_visual(texto, base, ctx, idx, total, prev_esc, prev_emo, evitar=None, uso=None) -> dict:
    c = {**ctx, "ultimo_emoji": prev_emo or ""}
    evitar = list(evitar or [])
    uso = uso or {}
    if base is not None:
        b = D.validar(base, texto, idx, total, c, prev_esc or "")
    else:
        b = D.beat_reglas(texto, idx, total, c, prev_esc or "", evitar=evitar)
    vis = visual_de_beat(b)
    clave = f'{vis["pack"]}/{vis["escena"]}'
    prohibidos = set(evitar)
    if prev_esc:
        prohibidos.add(prev_esc)
    tope = max(2, (total + 2) // 3)
    if clave in prohibidos or (base is not None and uso.get(clave, 0) >= tope):
        b = D.beat_reglas(texto, idx, total, c, prev_esc or "", evitar=list(prohibidos | {clave}))
        vis = visual_de_beat(b)
        clave = f'{vis["pack"]}/{vis["escena"]}'
        if clave in prohibidos:
            b = D.beat_reglas(texto, idx + 1, total, c, prev_esc or "", evitar=list(prohibidos | {clave}))
            vis = visual_de_beat(b)
    vis = _sanear_visual(_evitar_emoji_repetido(vis, prev_emo or ""))
    vis["transicion"] = TRANSICIONES[idx % len(TRANSICIONES)]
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

    audio_rel = str(g.get("audioArchivo") or "assets/narracion_guion.wav").strip().replace("\\", "/").lstrip("/")
    if not audio_rel:
        raise ValueError("guion.json no indica audioArchivo.")
    public_dir = PUBLIC.resolve()
    audio_abs = (public_dir / audio_rel).resolve()
    if public_dir not in audio_abs.parents or not audio_abs.is_file():
        raise ValueError(f"Audio no encontrado en public/{audio_rel}")

    ctx["ultimo_emoji"] = ""
    escenas_exp, subtitulos, prev_esc, prev_emo = [], [], "", ""
    historial: list[str] = []
    uso: dict[str, int] = {}
    total = max(9, len(oraciones) * 2)
    for o, b in zip(oraciones, beats):
        subtitulos.extend({"w": p["w"], "t": p["t"]} for p in o["palabras"])
        ws = o["palabras"]
        bordes = [0] + _cortes(ws, o["desde"], o["hasta"]) + [len(ws)]
        tomas = []
        for k in range(len(bordes) - 1):
            i0, i1 = bordes[k], bordes[k + 1]
            ini = o["desde"] if k == 0 else round(ws[i0]["t"], 3)
            fin = o["hasta"] if k == len(bordes) - 2 else round(ws[i1]["t"], 3)
            texto = " ".join(p["w"] for p in ws[i0:i1]).strip()
            if texto and fin > ini + 0.02:
                tomas.append({"desde": ini, "hasta": fin, "texto": texto})
        if not tomas:
            tomas = [{"desde": o["desde"], "hasta": o["hasta"], "texto": o["texto"]}]
        for k, t in enumerate(tomas):
            idx = len(escenas_exp)
            vis = _siguiente_visual(
                t["texto"], b if k == 0 else None, ctx, idx, total, prev_esc, prev_emo,
                evitar=historial[-2:], uso=uso,
            )
            escenas_exp.append({**t, "visual": vis})
            clave = f'{vis["pack"]}/{vis["escena"]}'
            historial.append(clave)
            uso[clave] = uso.get(clave, 0) + 1
            prev_esc = clave
            em = vis.get("emojis") or []
            prev_emo = em[0] if em else ""
            ctx["ultimo_emoji"] = prev_emo

    if len(subtitulos) != sum(len(o["palabras"]) for o in oraciones):
        raise ValueError("Los subtítulos no cubren todas las palabras alineadas.")
    if any("etiqueta" in e["visual"] for e in escenas_exp):
        raise ValueError("El visual no puede llevar etiqueta interna.")
    return {
        "titulo": g.get("titulo") or tema,
        "audio": audio_rel,
        "duracionSeg": duracion,
        "subtitulos": subtitulos,
        "escenas": escenas_exp,
    }


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Construye public/exp1.json desde public/guion.json alineado.")
    ap.add_argument("--sin-ia-director", action="store_true", help="elige las escenas solo con reglas (sin LLM)")
    a = ap.parse_args()

    g = json.loads(GUION.read_text(encoding="utf-8-sig"))
    salida = construir(g, usar_ia=not a.sin_ia_director)
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    tmp = SALIDA.with_suffix(".tmp")
    tmp.write_text(json.dumps(salida, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, SALIDA)
    print(
        f"OK Exp1: {len(salida['escenas'])} tomas · {len(salida['subtitulos'])} palabras · "
        f"{salida['duracionSeg']}s · audio={salida['audio']} · "
        f"plantillas={sorted({e['visual']['pack'] + '/' + e['visual']['escena'] for e in salida['escenas']})}"
    )


if __name__ == "__main__":
    main()
