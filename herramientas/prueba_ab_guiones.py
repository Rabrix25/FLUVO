#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Prueba A/B de guionistas para el Motor 2 (Biblia -> Tomas).

No forma parte del pipeline: no lee ni escribe public/. Usa los mismos
proveedores que usará el motor (voz_local/narrador/proveedores.py), sin respaldo.

  python herramientas/prueba_ab_guiones.py                              # los que tengan clave, más Ollama
  python herramientas/prueba_ab_guiones.py --proveedores gemini
  python herramientas/prueba_ab_guiones.py --modelo gemini=gemini-3.5-flash-lite

Resultados en out/ab_guiones/<fecha>/:
  lectura_ciega.md   guiones sin decir quién los escribió: puntúa ahí primero
  resultados.md      métricas automáticas, coste y la clave de quién es quién
"""
import argparse
import datetime as dt
import json
import random
import re
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE / "voz_local"))
from narrador import proveedores as P  # noqa: E402

PALABRAS_POR_SEG = 2.6  # ritmo aproximado de locución en español
HOY = dt.date.today()

# USD por millón de tokens (entrada, salida), consultado el 23-dic-2026
_GEMINI_FLASH = (1.50, 7.50) if HOY >= dt.date(2027, 1, 1) else (0.75, 3.75)
PRECIOS = {
    "gemini-3.8-flash": _GEMINI_FLASH, "gemini-3.6-flash": _GEMINI_FLASH, "gemini-3.5-flash-lite": (0.30, 2.50),
    "claude-sonnet-5-6": (2.0, 10.0), "gpt-6-luna": (0.10, 0.50),
}

PREMISAS = {
    "absurda": {"modo": "absurdo", "duracion": 60, "premisa": "¿Qué pasaría si cada vez que parpadeas generaras dinero?"},
    "educativa": {"modo": "educativo", "duracion": 60, "premisa": "Por qué existe la inflación, contada como la historia de un "
                  "pueblo que encuentra una máquina de imprimir billetes. Datos correctos, con progresión y remate."},
}

# ---------------- contrato ----------------
PLANOS = ["general", "medio", "primer_plano", "detalle", "contrapicado", "cenital"]
MOVS = ["fija", "acercar", "alejar", "paneo", "seguimiento", "temblor"]
EXPRESIONES = ["neutral", "feliz", "sorpresa", "enfado", "miedo", "cansancio", "picaro"]
EFECTOS = ["ninguno", "chispas", "impacto", "lluvia_objetos", "brillo", "humo", "crece", "se_reduce"]
FUNCIONES = ["gancho", "regla", "escalada", "gag", "consecuencia", "crisis", "giro", "remate"]
S = {"type": "string"}


def _obj(**props):  # todo obligatorio y sin extras: lo exigen los modos de JSON estricto
    return {"type": "object", "properties": props, "required": list(props), "additionalProperties": False}


def _lista(item):
    return {"type": "array", "items": item}


ESQ_BIBLIA = _obj(
    titulo=S, premisa=S, tono=S,
    reglas_mundo=_lista(S),
    elenco=_lista(_obj(id=S, nombre=S, rol=S, apariencia=S, rasgo_comico=S)),
    lugares=_lista(_obj(id=S, descripcion=S, elementos_fijos=_lista(S))),
    escalada=_lista(S),
    siembra=_obj(que=S, como_se_ve=S),
    giro_final=S,
)
ESQ_TOMAS = _obj(tomas=_lista(_obj(
    n={"type": "integer"},
    funcion={"type": "string", "enum": FUNCIONES},
    narracion=S,
    lugar=S,
    continuidad={"type": "string", "enum": ["mismo_lugar", "cambio_lugar"]},
    personajes=_lista(_obj(id=S, accion=S, expresion={"type": "string", "enum": EXPRESIONES})),
    props=_lista(S),
    plano={"type": "string", "enum": PLANOS},
    camara={"type": "string", "enum": MOVS},
    efecto={"type": "string", "enum": EFECTOS},
    siembra={"type": "boolean"},
    paga_siembra={"type": "boolean"},
)))

SISTEMA = (
    "Eres guionista y director de videos verticales animados con personajes de bloques originales. Escribes en español "
    "neutro para ser dicho en voz alta: frases cortas, concretas y con humor visual. Construyes un mundo con reglas "
    "claras y las respetas hasta el final. Nunca uses marcas, personajes ni juegos existentes. Respondes solo JSON."
)


def prompt_biblia(p):
    extra = {
        "absurdo": "Toma la premisa en serio: una regla absurda, consecuencias lógicas cada vez más ridículas y un giro final.",
        "educativo": "Enseña con una historia. Todo dato debe ser correcto; cada escalón de la historia explica una idea nueva.",
        "realista": "Historia cotidiana con continuidad temporal y emocional, sin elementos imposibles.",
    }[p["modo"]]
    return (
        f"PREMISA: {p['premisa']}\nMODO: {p['modo']}. {extra}\nDURACIÓN: {p['duracion']} segundos.\n\n"
        "Crea la biblia de la historia.\n"
        "- reglas_mundo: 2 a 4 reglas que no se pueden romper.\n"
        "- elenco: 2 a 5 personajes; el primero es el protagonista. id corto en minúsculas. Apariencia reconocible de un vistazo.\n"
        "- lugares: 1 a 4, con un lugar principal que evolucione durante el video.\n"
        "- escalada: 4 a 6 pasos, cada uno más grande que el anterior.\n"
        "- siembra: un detalle visible desde el inicio que nadie comenta y que explica el giro final.\n"
        "- giro_final: una frase. Debe sorprender y a la vez ser inevitable según las reglas."
    )


def prompt_tomas(p, biblia):
    palabras = round(p["duracion"] * PALABRAS_POR_SEG)
    n = round(p["duracion"] / 1.8)
    return (
        "BIBLIA:\n" + json.dumps(biblia, ensure_ascii=False) + "\n\n"
        f"Escribe la lista de tomas de un video de {p['duracion']} segundos.\n"
        f"- Unas {n} tomas y unas {palabras} palabras de narración en total ({palabras // n} por toma, entre 2 y 9).\n"
        "- narracion: lo que dice la voz en esa toma. Leídas en orden forman un texto continuo. Una frase puede repartirse en varias tomas.\n"
        "- La primera toma engancha en menos de 2 segundos: nada de saludos ni definiciones.\n"
        "- lugar y personajes[].id deben existir en la biblia. continuidad es mismo_lugar si el lugar coincide con el de la toma anterior.\n"
        "- La imagen muestra una acción concreta que añade algo a la voz: contradice, exagera o adelanta un gag. No la ilustres palabra por palabra.\n"
        "- Cambia de plano a menudo: general para escala, primer_plano para reacciones, detalle para objetos.\n"
        "- siembra=true en una toma del primer tercio donde se vea el detalle, sin mencionarlo. paga_siembra=true en la toma del giro.\n"
        "- Incluye al menos un gag que se repita y crezca. Termina con un remate corto; no expliques el chiste."
    )


# ---------------- medición ----------------
CJK = re.compile("[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]")


def medir(p, biblia, tomas):
    ids, lugares = {c["id"] for c in biblia["elenco"]}, {x["id"] for x in biblia["lugares"]}
    n = max(1, len(tomas))
    palabras = [len(t["narracion"].split()) for t in tomas]
    refs = sum(t["lugar"] not in lugares for t in tomas) + sum(c["id"] not in ids for t in tomas for c in t["personajes"])
    cont = sum((a["lugar"] == b["lugar"]) != (b["continuidad"] == "mismo_lugar") for a, b in zip(tomas, tomas[1:]))
    planos = [t["plano"] for t in tomas]
    repes = sum(a == b == c for a, b, c in zip(planos, planos[1:], planos[2:]))
    siembra = [i for i, t in enumerate(tomas) if t["siembra"]]
    pago = [i for i, t in enumerate(tomas) if t["paga_siembra"]]
    prota = biblia["elenco"][0]["id"] if biblia["elenco"] else ""
    texto = json.dumps([biblia, tomas], ensure_ascii=False)
    dur = sum(palabras) / PALABRAS_POR_SEG
    return {
        "tomas": len(tomas),
        "duración estimada (s)": round(dur),
        "desvío de duración": f"{(dur / p['duracion'] - 1):+.0%}",
        "segundos por toma": round(dur / n, 1),
        "tomas de 2 a 9 palabras": f"{sum(2 <= w <= 9 for w in palabras) / n:.0%}",
        "referencias a personajes o lugares inexistentes": refs,
        "fallos de continuidad": cont,
        "planos distintos": len(set(planos)),
        "tres planos iguales seguidos": repes,
        "protagonista en pantalla": f"{sum(any(c['id'] == prota for c in t['personajes']) for t in tomas) / n:.0%}",
        "siembra antes del giro": "sí" if siembra and pago and siembra[0] <= n / 3 and pago[-1] > siembra[0] and pago[-1] >= n * 0.6 else "no",
        "caracteres CJK": len(CJK.findall(texto)),
    }


# ---------------- informe ----------------
CRITERIOS = ["Coherencia con las reglas", "Continuidad de lugares y personajes", "Ritmo", "Humor / interés", "Giro final", "¿Lo publicarías?"]


def legible(letra, r):
    b = r["biblia"]
    out = [f"### Guion {letra}: {b['titulo']}", "", "**Reglas:** " + " · ".join(b["reglas_mundo"]),
           "**Elenco:** " + " · ".join(f"{c['nombre']} ({c['apariencia']})" for c in b["elenco"]), "",
           "> " + " ".join(t["narracion"].strip() for t in r["tomas"]), "",
           "| # | Narración | Plano | Qué se ve |", "|---|---|---|---|"]
    for i, t in enumerate(r["tomas"], 1):
        que = "; ".join(f"{c['id']} {c['accion']} ({c['expresion']})" for c in t["personajes"]) or ", ".join(t["props"])
        out.append("| " + " | ".join(str(x).replace("|", "/").replace("\n", " ") for x in (i, t["narracion"], t["plano"], f"[{t['lugar']}] {que}")) + " |")
    return out + ["", "| Criterio | Nota 1-5 |", "|---|---|"] + [f"| {c} |  |" for c in CRITERIOS] + [""]


def pedir(prov, modelo, prompt, esquema, reg):
    r = P.pedir_a(prov, modelo, prompt, esquema, SISTEMA, silencio=120, total=900)
    reg["seg"] += r.segundos
    reg["entrada"] += r.entrada
    reg["salida"] += r.salida
    reg["reintentos"] += r.reintentos_json
    return r.datos


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Compara guionistas LLM con las mismas premisas y el mismo contrato.")
    ap.add_argument("--proveedores", nargs="+", choices=list(P.MODELOS))
    ap.add_argument("--modelo", action="append", default=[], metavar="PROVEEDOR=MODELO")
    ap.add_argument("--salida", type=Path, default=BASE / "out" / "ab_guiones")
    a = ap.parse_args()
    modelos = {**P.MODELOS, "ollama": P.modelo_ollama(), **dict(m.split("=", 1) for m in a.modelo)}
    provs = a.proveedores or [p for p in P.MODELOS if not P.falta_clave(p) or p == P.POR_DEFECTO]
    for p in list(provs):
        if P.falta_clave(p):
            print(f"Omito {p}: falta {P.falta_clave(p)} en .env")
            provs.remove(p)
    if not provs:
        raise SystemExit("No hay ningún proveedor que probar.")

    carpeta = a.salida / dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    carpeta.mkdir(parents=True)
    ciega = ["# Lectura ciega", "", "Puntúa cada guion antes de abrir `resultados.md`.", ""]
    informe = ["# Resultados", ""]
    for nombre, p in PREMISAS.items():
        filas = []
        for prov in provs:
            modelo = modelos[prov]
            print(f"[{nombre}] {prov} / {modelo}...", flush=True)
            r = {"prov": prov, "modelo": modelo, "seg": 0.0, "entrada": 0, "salida": 0, "reintentos": 0}
            try:
                try:
                    r["biblia"] = pedir(prov, modelo, prompt_biblia(p), ESQ_BIBLIA, r)
                except P.ErrorProveedor as ex:
                    otro = P.ALTERNATIVO.get(prov, modelo)
                    if not ex.temporal or otro == modelo:
                        raise
                    print(f"   {ex}\n   Sigo con {otro}.", flush=True)
                    r["modelo"] = modelo = modelos[prov] = otro  # también para la segunda premisa
                    r["biblia"] = pedir(prov, modelo, prompt_biblia(p), ESQ_BIBLIA, r)
                r["tomas"] = pedir(prov, modelo, prompt_tomas(p, r["biblia"]), ESQ_TOMAS, r)["tomas"]
                r["metricas"] = medir(p, r["biblia"], r["tomas"])
            except Exception as ex:  # un proveedor caído no detiene la comparación
                r["error"] = str(ex)
                print(f"   falló: {ex}")
            (carpeta / f"{nombre}_{prov}.json").write_text(json.dumps(r, ensure_ascii=False, indent=2), encoding="utf-8")
            filas.append(r)
        random.shuffle(filas)
        ciega += [f"## Premisa {nombre}", "", p["premisa"], ""]
        informe += [f"## Premisa {nombre}", ""]
        validas = [r for r in filas if "error" not in r]
        letras = {id(r): chr(65 + i) for i, r in enumerate(validas)}
        for r in validas:
            ciega += legible(letras[id(r)], r)
        if validas:
            informe += ["| Métrica | " + " | ".join(f"{letras[id(r)]}: {r['modelo']}" for r in validas) + " |", "|---" * (len(validas) + 1) + "|"]
            informe += [f"| {k} | " + " | ".join(str(r["metricas"][k]) for r in validas) + " |" for k in validas[0]["metricas"]]
            coste = []
            for r in validas:
                pr = PRECIOS.get(r["modelo"])
                coste.append("local" if r["prov"] == "ollama" else f"{(r['entrada'] * pr[0] + r['salida'] * pr[1]) / 1e6:.4f}" if pr else "?")
            informe += ["| reintentos por JSON | " + " | ".join(str(r["reintentos"]) for r in validas) + " |",
                        "| tiempo (s) | " + " | ".join(f"{r['seg']:.0f}" for r in validas) + " |",
                        "| tokens entrada / salida | " + " | ".join(f"{r['entrada']} / {r['salida']}" for r in validas) + " |",
                        "| coste de lista (USD) | " + " | ".join(coste) + " |", ""]
        informe += [f"- **{r['modelo']} falló:** {r['error']}" for r in filas if "error" in r] + [""]
    (carpeta / "lectura_ciega.md").write_text("\n".join(ciega), encoding="utf-8")
    (carpeta / "resultados.md").write_text("\n".join(informe), encoding="utf-8")
    print(f"\nListo: {carpeta}\n1) Lee y puntúa lectura_ciega.md\n2) Después abre resultados.md")


if __name__ == "__main__":
    main()
