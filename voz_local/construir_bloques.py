#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Motor Block Design: guion.json alineado -> public/bloques.json.

Reutiliza construir_exp1.construir() para las tomas, los tiempos y el saneo de
textos y emojis, y solo traduce qué escena de bloques representa cada toma.
No lee ni escribe public/exp1.json.
"""
import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import construir_exp1 as E  # noqa: E402

SALIDA = E.PUBLIC / "bloques.json"
CATALOGO = json.loads((E.BASE / "src" / "bloques" / "catalogo.json").read_text(encoding="utf-8"))
MAX_ITEMS = 4


def _items(escena_exp1: str, items: list[dict]) -> list[dict]:
    """Unifica los items de Exp1 (cada plantilla usa a/b a su manera) en {emoji, texto}."""
    out = []
    for it in items:
        a, b = str(it.get("a") or "").strip(), str(it.get("b") or "").strip()
        if escena_exp1 == "tarjeta":
            emoji, texto = b, a
        elif escena_exp1 == "titulo_cinetico":
            emoji, texto = "", a
        elif escena_exp1 == "linea_tiempo":
            emoji, texto = "", f"{a} · {b}" if b else a
        else:  # lista, iconos, versus
            emoji, texto = a, b
        if emoji or texto:
            out.append({"emoji": emoji, "texto": texto})
    con_texto = [x for x in out if x["texto"]]
    return (con_texto or out)[:MAX_ITEMS]  # sin filas de relleno con solo un emoji


def traducir(visual: dict) -> dict:
    origen = visual["escena"]
    escena = CATALOGO["desdeExp1"].get(origen, CATALOGO["porDefecto"])
    if escena == "cifra" and not visual.get("dato"):
        escena = CATALOGO["porDefecto"]
    return {
        "tipo": "bloques",
        "escena": escena,
        "tono": visual.get("tono") or "verde",
        "emojis": visual.get("emojis") or [],
        "items": _items(origen, visual.get("items") or []),
        "dato": str(visual.get("dato") or ""),
        "unidad": str(visual.get("unidad") or ""),
    }


def _dar_ritmo(escenas: list[dict]) -> None:
    """Evita tres letreros seguidos: el tercero pasa a presentador, salvo si es una lista real."""
    for k in range(2, len(escenas)):
        v = escenas[k]["visual"]
        if (v["emojis"] and len(v["items"]) < 3
                and all(escenas[j]["visual"]["escena"] == "cartel" for j in (k - 2, k - 1, k))):
            v["escena"], v["items"] = "presentador", []


def construir(g: dict, usar_ia: bool = True) -> dict:
    base = E.construir(g, usar_ia=usar_ia)
    escenas = [
        {"desde": e["desde"], "hasta": e["hasta"], "texto": e["texto"], "visual": traducir(e["visual"])}
        for e in base["escenas"]
    ]
    _dar_ritmo(escenas)
    for a, b in zip(escenas, escenas[1:]):
        if abs(a["hasta"] - b["desde"]) > 0.002:
            raise ValueError(f"Hueco o solape entre tomas: {a['hasta']} -> {b['desde']}.")
    return {**base, "motor": "bloques", "version": 1, "escenas": escenas}


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Construye public/bloques.json desde public/guion.json alineado.")
    ap.add_argument("--sin-ia-director", action="store_true", help="elige las escenas solo con reglas (sin LLM)")
    a = ap.parse_args()

    g = json.loads(E.GUION.read_text(encoding="utf-8-sig"))
    salida = construir(g, usar_ia=not a.sin_ia_director)
    tmp = SALIDA.with_suffix(".tmp")
    tmp.write_text(json.dumps(salida, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, SALIDA)
    usadas = sorted({e["visual"]["escena"] for e in salida["escenas"]})
    print(f"OK Bloques: {len(salida['escenas'])} tomas · {salida['duracionSeg']}s · audio={salida['audio']} · escenas={usadas}")


if __name__ == "__main__":
    main()
