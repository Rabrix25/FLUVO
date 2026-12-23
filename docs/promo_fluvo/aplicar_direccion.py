# -*- coding: utf-8 -*-
"""Aplica dirección de arte curada al exp1.json del promo FLUVO.

Uso: .venv-voz\\Scripts\\python.exe -X utf8 docs\\promo_fluvo\\aplicar_direccion.py
Requiere que public/exp1.json ya exista (generado por voz_local/construir_exp1.py).
Cada item usa palabras literales de su micro-toma y emojis válidos según exp_director.
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(BASE / "voz_local"))
import exp_director as D  # noqa: E402

RUTA = BASE / "public" / "exp1.json"

PLANES = [
    # 0 · "¿Tienes la idea," → idea protagonista con satélites de video/tiempo/celular
    {"escena": "emoji_pop", "tono": "neon", "emojis": ["💡", "🎬", "⏳", "📱"]},
    # 1 · "pero te frena la edición?" → impacto visual de la traba
    {"escena": "titulo_cinetico", "tono": "rojo", "items": [
        {"a": "FRENA", "b": ""}, {"a": "EDICIÓN", "b": ""},
    ]},
    # 2 · "No es falta de creatividad:" → palabra clave con bombilla
    {"escena": "tarjeta", "tono": "dorado", "items": [{"a": "CREATIVIDAD", "b": "💡"}], "emojis": ["💡"]},
    # 3 · "es tiempo." → reloj protagonista
    {"escena": "emoji_pop", "tono": "frio", "emojis": ["⏳", "✨", "💡"]},
    # 4 · "Escribir, grabar, cortar," → checklist de 3 verbos dichos
    {"escena": "lista", "tono": "oscuro", "items": [
        {"a": "🔹", "b": "Escribir"}, {"a": "🔹", "b": "Grabar"}, {"a": "🔹", "b": "Cortar"},
    ]},
    # 5 · "subtitular y añadir efectos." → dos conceptos con iconos
    {"escena": "iconos", "tono": "neon", "emojis": ["💬", "✨"], "items": [
        {"a": "💬", "b": "SUBTITULAR"}, {"a": "✨", "b": "EFECTOS"},
    ]},
    # 6 · "Así se van las horas." → tarjeta de tiempo
    {"escena": "tarjeta", "tono": "dorado", "items": [{"a": "HORAS", "b": "⏳"}], "emojis": ["⏳"]},
    # 7 · "FLUVO es un editor automático de video vertical." → título cinético de marca
    {"escena": "titulo_cinetico", "tono": "oscuro", "items": [
        {"a": "FLUVO", "b": ""}, {"a": "AUTOMÁTICO", "b": ""}, {"a": "VIDEO VERTICAL", "b": ""},
    ]},
    # 8 · "Convierte un tema o guion en un video" → entrada / proceso / salida
    {"escena": "iconos", "tono": "frio", "emojis": ["💡", "📝", "🎬"], "items": [
        {"a": "💡", "b": "TEMA"}, {"a": "📝", "b": "GUION"}, {"a": "🎬", "b": "VIDEO"},
    ]},
    # 9 · "listo para Reels," → celular protagonista
    {"escena": "emoji_pop", "tono": "verde", "emojis": ["📱", "🎬", "✨", "🚀"]},
    # 10 · "TikTok y Shorts." → destinos en cápsulas
    {"escena": "titulo_cinetico", "tono": "dorado", "items": [
        {"a": "TIKTOK", "b": ""}, {"a": "SHORTS", "b": ""},
    ]},
    # 11 · "Escribes el tema o pegas el guion." → tarjeta de entrada
    {"escena": "tarjeta", "tono": "frio", "items": [{"a": "TEMA O GUION", "b": "📝"}], "emojis": ["📝"]},
    # 12 · "FLUVO pone voz," → micrófono protagonista
    {"escena": "emoji_pop", "tono": "neon", "emojis": ["🎙️", "🗣️", "🔊", "🎵"]},
    # 13 · "subtítulos y animaciones." → dos salidas de FLUVO
    {"escena": "iconos", "tono": "frio", "emojis": ["💬", "🎬"], "items": [
        {"a": "💬", "b": "SUBTÍTULOS"}, {"a": "🎬", "b": "ANIMACIONES"},
    ]},
    # 14 · "La música baja" → nota protagonista
    {"escena": "emoji_pop", "tono": "oscuro", "emojis": ["🎵", "🔊", "🔉", "🎧"]},
    # 15 · "cuando habla la voz y los efectos marcan" → voz + efectos
    {"escena": "iconos", "tono": "neon", "emojis": ["🗣️", "✨"], "items": [
        {"a": "🗣️", "b": "VOZ"}, {"a": "✨", "b": "EFECTOS"},
    ]},
    # 16 · "cada cambio." → tarjeta de cambio
    {"escena": "tarjeta", "tono": "dorado", "items": [{"a": "CAMBIO", "b": "🔄"}], "emojis": ["🔄"]},
    # 17 · "Se entiende bien en el celular." → celular protagonista
    {"escena": "emoji_pop", "tono": "frio", "emojis": ["📱", "🎧", "🔊", "✨"]},
    # 18 · "Revisa, ajusta y exporta." → checklist de cierre
    {"escena": "lista", "tono": "oscuro", "items": [
        {"a": "🔹", "b": "Revisa"}, {"a": "🔹", "b": "Ajusta"}, {"a": "🔹", "b": "Exporta"},
    ]},
    # 19 · "De idea a video," → idea → video
    {"escena": "titulo_cinetico", "tono": "neon", "items": [
        {"a": "IDEA", "b": ""}, {"a": "VIDEO", "b": ""},
    ]},
    # 20 · "sin fricción." → tarjeta de cierre
    {"escena": "tarjeta", "tono": "dorado", "items": [{"a": "SIN FRICCIÓN", "b": "✨"}], "emojis": ["✨"]},
    # 21 · "Prueba FLUVO." → CTA final
    {"escena": "titulo_cinetico", "tono": "oscuro", "items": [
        {"a": "PRUEBA", "b": ""}, {"a": "FLUVO", "b": ""},
    ]},
]


def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", str(s).lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", s)).strip()


def texto_en_frase(txt: str, frase: str) -> bool:
    toks = [norm(w) for w in str(txt).split() if norm(w)]
    disponibles = {norm(w) for w in frase.split()}
    return bool(toks) and all(t in disponibles for t in toks)


def validar_plan(i: int, plan: dict, texto: str) -> list[str]:
    errs: list[str] = []
    esc = plan.get("escena")
    if esc not in D.GENERALES:
        errs.append(f"escena desconocida: {esc}")
        return errs
    if plan.get("tono") not in D.TONOS:
        errs.append(f"tono inválido: {plan.get('tono')}")
    for e in plan.get("emojis") or []:
        if not D.es_emoji(e):
            errs.append(f"emoji inválido: {e!r}")
    items = plan.get("items") or []
    if esc == "emoji_pop":
        if not (1 <= len(plan.get("emojis") or []) <= 6):
            errs.append("emoji_pop requiere 1-6 emojis")
    elif esc == "tarjeta":
        if len(items) != 1:
            errs.append("tarjeta requiere exactamente 1 item")
        else:
            a, b = items[0].get("a", ""), items[0].get("b", "")
            if not a or not texto_en_frase(a, texto):
                errs.append(f"tarjeta.a no literal en la toma: {a!r}")
            if not D.es_emoji(b):
                errs.append(f"tarjeta.b no es emoji: {b!r}")
    elif esc == "iconos":
        if not (2 <= len(items) <= 4):
            errs.append("iconos requiere 2-4 items")
        for it in items:
            if not D.es_emoji(it.get("a", "")):
                errs.append(f"iconos.a no es emoji: {it.get('a')!r}")
            b = (it.get("b") or "").strip()
            if b and (not texto_en_frase(b, texto) or len(b) > 14):
                errs.append(f"iconos.b inválido ({b!r}) para la toma {texto!r}")
    elif esc == "lista":
        if not (3 <= len(items) <= 4):
            errs.append("lista requiere 3-4 items")
        for it in items:
            b = (it.get("b") or "").strip()
            if not b or not texto_en_frase(b, texto) or len(b) > 22:
                errs.append(f"lista.b inválido ({b!r}) para la toma {texto!r}")
            if it.get("a") and not D.es_emoji(it["a"]):
                errs.append(f"lista.a no es emoji: {it['a']!r}")
    elif esc == "titulo_cinetico":
        if not (1 <= len(items) <= 3):
            errs.append("titulo_cinetico requiere 1-3 items")
        for it in items:
            a = (it.get("a") or "").strip()
            if not a or not texto_en_frase(a, texto) or len(a) > 16:
                errs.append(f"titulo_cinetico.a inválido ({a!r}) para la toma {texto!r}")
    return errs


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    e = json.loads(RUTA.read_text(encoding="utf-8-sig"))
    escenas = e.get("escenas") or []
    if len(escenas) != len(PLANES):
        raise SystemExit(f"Se esperaban {len(PLANES)} tomas y hay {len(escenas)}. Regenera exp1.json antes.")
    errores = []
    for i, (esc, plan) in enumerate(zip(escenas, PLANES)):
        errores += [f"toma {i}: {m}" for m in validar_plan(i, plan, esc["texto"])]
    if errores:
        raise SystemExit("Plan visual inválido:\n  " + "\n  ".join(errores))

    prev = ""
    for esc, plan in zip(escenas, PLANES):
        vis = {"tipo": "mundo", "pack": "general", **plan, "transicion": esc["visual"].get("transicion", "zoom")}
        if vis["escena"] == prev:
            raise SystemExit("Dos tomas seguidas con la misma plantilla.")
        prev = vis["escena"]
        esc["visual"] = vis

    tmp = RUTA.with_suffix(".tmp")
    tmp.write_text(json.dumps(e, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(RUTA)
    for i, esc in enumerate(escenas):
        v = esc["visual"]
        print(f"{i:02d} {esc['desde']:.2f}-{esc['hasta']:.2f} {v['escena']:<15} {v['tono']:<7} {esc['texto']}")
    print(f"OK dirección visual aplicada a {len(PLANES)} tomas → {RUTA}")


if __name__ == "__main__":
    main()
