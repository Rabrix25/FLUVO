#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Piloto guion -> 3D del Motor 2: premisa -> Biblia -> Tomas -> voz -> puente -> render.

Solo escribe en out/. No toca public/ ni los archivos de exp1 y clasico.
server.py lo lanza para el motor BlockAnimation (--trabajo, --mp4, --exigir-voz, --progreso).

  python herramientas/prueba_3d/piloto/piloto.py                      # todo, con la premisa de las palomas
  python herramientas/prueba_3d/piloto/piloto.py --guion out/piloto_3d/guion.json   # repite sin llamar al LLM

El puente apunta en informe.md cada cosa que el guion pide y la biblioteca 3D no tiene.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
import unicodedata
from collections import Counter
from pathlib import Path

AQUI = Path(__file__).resolve().parent
BASE = AQUI.parent.parent.parent
SALIDA = BASE / "out" / "piloto_3d"
PUBLICO = SALIDA / "publico"
sys.path[:0] = [str(BASE / "voz_local"), str(BASE / "herramientas")]
from narrador import proveedores as P  # noqa: E402
from prueba_ab_guiones import (  # noqa: E402
    CJK, EFECTOS, EXPRESIONES, FUNCIONES, MOVS, PALABRAS_POR_SEG, PLANOS, S, SISTEMA, _lista, _obj)

BIB = json.loads((AQUI / "biblioteca.json").read_text(encoding="utf-8"))
PREMISA = ("¿Qué pasaría si las palomas exigieran impuestos en pan de bono y montaran un puesto de control "
           "en cada semáforo?")
FPS = 30
FORMAS = ["caja", "cilindro", "esfera", "cono"]


PROGRESO = False


def avance(etapa, progreso, mensaje, tipo="etapa", **extra):
    """Con --progreso, una línea @@JSON que server.py reenvía a la interfaz; si no, texto normal."""
    if PROGRESO:
        print("@@" + json.dumps({"tipo": tipo, "etapa": etapa, "progreso": progreso, "mensaje": mensaje, "extra": extra},
                                ensure_ascii=False), flush=True)
    else:
        print(f"[{etapa}] {mensaje}", flush=True)


def _enum(valores):
    return {"type": "string", "enum": list(valores)}


ENT, NUM = {"type": "integer"}, {"type": "number"}
ESQ_BIBLIA = _obj(
    titulo=S, tono=S, regla_principal=S, reglas_mundo=_lista(S),
    elenco=_lista(_obj(
        id=S, nombre=S, rol=S, especie=_enum(BIB["especies"]), apariencia=S, gesto_tipico=S,
        color_piel=S, peinado=_enum(BIB["peinados"]), color_pelo=S, color_ropa_superior=S, color_ropa_inferior=S,
        accesorios=_lista(_enum(BIB["accesorios"])))),
    lugares=_lista(_obj(id=S, base=_enum(BIB["lugares"]), descripcion=S)),
    escalada=_lista(S),
    siembra=_obj(que=S, objeto=_enum([*BIB["objetos"], "otro"]), como_se_ve=S),
    giro_final=S, por_que_no_contradice=S,
)
ESQ_REVISION = _obj(contradice={"type": "boolean"}, regla_afectada=S, explicacion=S)
PIEZA = _obj(forma=_enum(FORMAS), x=NUM, y=NUM, z=NUM, ancho=NUM, alto=NUM, fondo=NUM, color=S)
ESQ_TOMAS = _obj(tomas=_lista(_obj(
    funcion=_enum(FUNCIONES), narracion=S, lugar=S,
    personajes=_lista(_obj(id=S, accion=S, pose=_enum(BIB["poses"]), expresion=_enum(EXPRESIONES),
                           sostiene=_enum(["ninguno", *BIB["objetos"]]), cantidad=ENT)),
    objetos=_lista(_obj(tipo=_enum([*BIB["objetos"], "otro"]), nombre=S, texto=S, cantidad=ENT,
                        posicion=_enum(BIB["posiciones"]), receta=_lista(PIEZA))),
    plano=_enum(PLANOS), camara=_enum(MOVS), efecto=_enum(EFECTOS),
    siembra={"type": "boolean"}, paga_siembra={"type": "boolean"},
)))


# ---------------- guion ----------------
def prompt_biblia(premisa, seg, nota=""):
    return (
        f"PREMISA: {premisa}\nMODO: absurdo. Tómala en serio: consecuencias lógicas cada vez más ridículas.\n"
        f"DURACIÓN: {seg} segundos.\n\nCrea la biblia de la historia.\n"
        "- regla_principal: la regla absurda, en una frase. reglas_mundo: 2 o 3 más. Ninguna se rompe jamás.\n"
        "- elenco: 2 a 4. El primero es el protagonista, humano y con nombre. Son personajes ARTICULADOS, con cabeza, brazos, "
        "piernas (o alas), ropa y gestos. PROHIBIDO describirlos como cubos, bloques, cilindros o figuras geométricas.\n"
        "- colores en hexadecimal (#rrggbb). Que cada personaje se distinga de un vistazo.\n"
        "- lugares: 2 o 3, con base distinta. Deben servir a la historia, no de adorno.\n"
        "- siembra: un detalle visible desde el principio que nadie comenta y que explica el giro.\n"
        "- giro_final: sorprende, pero es consecuencia de la regla_principal. No la niega ni revela que era mentira, un sueño "
        "o un malentendido. por_que_no_contradice: explícalo citando la regla." + nota
    )


def prompt_revision(b):
    return ("Eres un revisor de continuidad estricto. ¿El giro final contradice, anula o reinterpreta como falsa alguna regla?\n"
            f"REGLAS: {json.dumps([b['regla_principal'], *b['reglas_mundo']], ensure_ascii=False)}\n"
            f"SIEMBRA: {b['siembra']['que']}\nGIRO: {b['giro_final']}")


def prompt_tomas(b, seg, nota=""):
    n, palabras = round(seg / 1.8), round(seg * PALABRAS_POR_SEG)
    prota = b["elenco"][0]["id"]
    return (
        "BIBLIA:\n" + json.dumps(b, ensure_ascii=False) + "\n\n"
        f"Escribe las tomas de un video de {seg} segundos: unas {n} tomas y {palabras} palabras en total, entre 2 y 8 por toma.\n"
        "- narracion: leída en orden es un texto continuo, para decirse en voz alta. La primera toma engancha sin saludos.\n"
        f"- '{prota}' (protagonista) aparece en al menos el 70 % de las tomas y en la primera y la última.\n"
        "- Usa al menos 2 lugares, con 3 tomas o más en cada uno. Cambia de lugar solo si la historia lo pide.\n"
        "- pose: la más parecida a la acción. cantidad: cuántos iguales se ven (1 normal; hasta 24 para una multitud).\n"
        "- objetos: 0 a 3 por toma. Si no está en la lista usa tipo=otro y describe receta con 2 a 10 piezas simples en unidades de "
        "bloque (una persona mide 4; y=0 es el suelo). Si está en la lista, receta va vacía. texto: solo para letrero, máximo 14 letras.\n"
        "- Cambia de plano a menudo: general para escala, primer_plano para reacciones, detalle para objetos.\n"
        "- siembra=true en el primer tercio, con el objeto sembrado a la vista y sin mencionarlo. paga_siembra=true en el giro.\n"
        "- Un gag que se repite y crece. Remate corto, sin explicar el chiste." + nota
    )


def revisar(b, tomas):
    """Reglas del piloto que se pueden comprobar sin leer. Devuelve problemas en texto para el LLM."""
    n, out = max(1, len(tomas)), []
    prota = b["elenco"][0]["id"]
    ids, lug = {c["id"] for c in b["elenco"]}, {x["id"] for x in b["lugares"]}
    por_lugar = Counter(t["lugar"] for t in tomas)
    if sum(c >= 3 for c in por_lugar.values()) < 2:
        out.append(f"hacen falta 2 lugares con 3 tomas o más (hay {dict(por_lugar)})")
    pres = sum(any(c["id"] == prota for c in t["personajes"]) for t in tomas) / n
    if pres < 0.6:
        out.append(f"el protagonista '{prota}' solo sale en el {pres:.0%} de las tomas")
    geo = re.compile(r"\b(cubos?|cilindr\w+|prisma|esferas?|bloques?|figura geom\w+)\b", re.I)
    out += [f"'{c['id']}' se describe como figura geométrica" for c in b["elenco"] if geo.search(c["apariencia"])]
    malos = {t["lugar"] for t in tomas} - lug | {c["id"] for t in tomas for c in t["personajes"]} - ids
    if malos:
        out.append(f"ids que no están en la biblia: {sorted(malos)}")
    s = [i for i, t in enumerate(tomas) if t["siembra"]]
    g = [i for i, t in enumerate(tomas) if t["paga_siembra"]]
    if not s or not g or s[0] > n / 3 or g[-1] <= s[0]:
        out.append("la siembra debe verse en el primer tercio y pagarse en el giro")
    if CJK.search(json.dumps([b, tomas], ensure_ascii=False)):
        out.append("hay caracteres chinos, japoneses o coreanos")
    return out


def escribir_guion(premisa, seg, notas):
    paso = iter(range(8, 40, 5))

    def pedir(prompt, esq, que):
        avance("guion", next(paso), f"{que} con {P.config()[1]}...")
        r = P.pedir_json(prompt, esq, SISTEMA)
        notas["llm"].append(f"{que}: {r.proveedor} / {r.modelo}, {r.segundos:.0f} s, {r.entrada} + {r.salida} tokens"
                            + (f", {r.reintentos_json} reintento de JSON" if r.reintentos_json else ""))
        notas["respaldos"] += r.avisos
        return r.datos

    b = pedir(prompt_biblia(premisa, seg), ESQ_BIBLIA, "Biblia")
    rev = pedir(prompt_revision(b), ESQ_REVISION, "Revisión del giro")
    if rev["contradice"]:
        notas["guion"].append(f"El primer giro contradecía una regla y se rehízo: {rev['explicacion']}")
        b = pedir(prompt_biblia(premisa, seg, f"\n\nTu versión anterior falló: el giro «{b['giro_final']}» contradice la regla. "
                                f"{rev['explicacion']} Propón otro giro."), ESQ_BIBLIA, "Biblia corregida")
        rev = pedir(prompt_revision(b), ESQ_REVISION, "Segunda revisión del giro")
        if rev["contradice"]:
            notas["guion"].append(f"SIN RESOLVER: el giro aún contradice una regla: {rev['explicacion']}")
    tomas = pedir(prompt_tomas(b, seg), ESQ_TOMAS, "Tomas")["tomas"]
    fallos = revisar(b, tomas)
    if fallos:
        notas["guion"].append("Las primeras tomas incumplían: " + "; ".join(fallos))
        tomas = pedir(prompt_tomas(b, seg, "\n\nTu versión anterior incumplía: " + "; ".join(fallos) + ". Corrígelo."),
                      ESQ_TOMAS, "Tomas corregidas")["tomas"]
        notas["guion"] += [f"SIN RESOLVER: {x}" for x in revisar(b, tomas)]
    return {"premisa": premisa, "biblia": b, "tomas": tomas}


# ---------------- puente guion -> biblioteca 3D ----------------
def norm(s):
    s = unicodedata.normalize("NFD", str(s).lower())
    return re.sub(r"[^a-z0-9 ]", " ", "".join(c for c in s if unicodedata.category(c) != "Mn"))


def parecido(texto, grupo):
    """Mejor coincidencia por palabra clave (la más larga gana). Cadena vacía si no hay."""
    t = f" {norm(texto)} "
    hits = [(len(k), ident) for ident, claves in BIB[grupo].items() for k in claves
            if re.search(rf"\b{re.escape(k)}{'' if grupo == 'lugares' else 's?'}\b", t)]
    return max(hits)[1] if hits else ""


class Puente:
    def __init__(self):
        self.casos = []  # (gravedad, tipo, toma, detalle)
        self.total = Counter()

    def apuntar(self, gravedad, tipo, toma, detalle):
        self.casos.append((gravedad, tipo, toma, detalle))

    def elegir(self, valor, texto, grupo, defecto, toma):
        """valor exacto -> parecido por texto -> defecto, anotando cada degradación."""
        self.total[grupo] += 1
        if valor in BIB[grupo]:
            return valor
        cerca = parecido(texto, grupo)
        if cerca:
            self.apuntar("leve", f"{grupo}: deducido del texto", toma, f"«{texto}» → {cerca}")
            return cerca
        self.apuntar("grave", f"{grupo}: sin equivalente", toma, f"«{texto}» → {defecto or 'se omite'}")
        return defecto

    def color(self, v, defecto, quien):
        self.total["colores"] += 1
        if re.fullmatch(r"#[0-9a-fA-F]{6}", str(v or "")):
            return v
        self.apuntar("leve", "color no válido", 0, f"{quien}: {v!r} → {defecto}")
        return defecto

    def personaje(self, c, i):
        esp = c.get("especie")
        if esp not in BIB["especies"]:
            esp = "paloma" if "paloma" in norm(c.get("apariencia", "") + c.get("rol", "")) else "humano"
            self.apuntar("grave", "personaje sin ficha visual", 0, f"{c['id']} → {esp} genérico")
        pal = [("#8b5cf6", "#2c2f56"), ("#14b8a6", "#5a3b2e"), ("#ff8a4c", "#37415a"), ("#4dabf7", "#3b2a4a")][i % 4]
        return {
            "id": c["id"], "nombre": c["nombre"], "especie": esp,
            "piel": self.color(c.get("color_piel"), "#d9a27a" if esp == "humano" else "#8f9bb3", c["id"]),
            "pelo": self.color(c.get("color_pelo"), "#2b1b17", c["id"]),
            "arriba": self.color(c.get("color_ropa_superior"), pal[0], c["id"]),
            "abajo": self.color(c.get("color_ropa_inferior"), pal[1], c["id"]),
            "peinado": c.get("peinado") if c.get("peinado") in BIB["peinados"] else "corto",
            "accesorios": [a for a in c.get("accesorios", []) if a in BIB["accesorios"] and a != "ninguno"],
        }

    def objeto(self, o, n):
        if isinstance(o, str):  # contrato antiguo: solo un nombre
            o = {"tipo": "", "nombre": o}
        texto = o.get("nombre") or o.get("tipo", "")
        receta = [p for p in o.get("receta", []) if p.get("forma") in FORMAS and min(p["ancho"], p["alto"], p["fondo"]) > 0]
        base = {"posicion": o.get("posicion", "derecha"), "cantidad": max(1, min(400, int(o.get("cantidad") or 1))),
                "texto": str(o.get("texto") or "")[:18], "nombre": texto}
        if o.get("tipo") not in BIB["objetos"] and receta:
            self.total["objetos"] += 1
            self.apuntar("info", "objeto por receta", n, f"«{texto}» con {len(receta)} piezas")
            return {**base, "tipo": "receta", "receta": self.encajar(receta, texto, n)}
        tipo = self.elegir(o.get("tipo"), texto, "objetos", "", n)
        return {**base, "tipo": tipo} if tipo else None

    def encajar(self, receta, nombre, n):
        """Apoya la receta en el suelo y la limita a 5 bloques: el LLM no siempre respeta la escala."""
        alto = max(p["y"] + p["alto"] / 2 for p in receta) - min(p["y"] - p["alto"] / 2 for p in receta)
        ancho = max(p["x"] + p["ancho"] / 2 for p in receta) - min(p["x"] - p["ancho"] / 2 for p in receta)
        k = min(1.0, 5 / max(alto, ancho, 0.1))
        if k < 1:
            self.apuntar("leve", "receta fuera de escala", n, f"«{nombre}» reducida al {k:.0%}")
        y0 = min(p["y"] - p["alto"] / 2 for p in receta)
        return [{**p, "x": p["x"] * k, "y": (p["y"] - y0) * k, "z": p["z"] * k, "ancho": p["ancho"] * k, "alto": p["alto"] * k,
                 "fondo": p["fondo"] * k, "color": self.color(p.get("color"), "#c9a26b", nombre)} for p in receta]

    def traducir(self, g):
        b = g["biblia"]
        elenco = {c["id"]: self.personaje(c, i) for i, c in enumerate(b["elenco"])}
        lugares = {}
        for x in b["lugares"]:  # el id nombra el lugar; la descripción puede mencionar otros de pasada
            ident = x["id"].replace("_", " ")
            lugares[x["id"]] = self.elegir(x.get("base"), ident if parecido(ident, "lugares") else x["descripcion"], "lugares", "plaza", 0)
        tomas = []
        for n, t in enumerate(g["tomas"], 1):
            pers = []
            for c in t["personajes"]:
                if c["id"] not in elenco:
                    self.apuntar("grave", "personaje inexistente", n, c["id"])
                    continue
                s = c.get("sostiene", "ninguno")
                pers.append({"id": c["id"], "pose": self.elegir(c.get("pose"), c["accion"], "poses", "quieto", n),
                             "expresion": c["expresion"], "cantidad": max(1, min(24, int(c.get("cantidad") or 1))),
                             "sostiene": s if s in BIB["objetos"] else ""})
            if len(pers) > 4:
                self.apuntar("leve", "demasiados personajes", n, f"{len(pers)} → 4")
            objs = [o for o in (self.objeto(o, n) for o in t.get("objetos", t.get("props", []))) if o]
            if not pers and not objs:
                self.apuntar("grave", "toma vacía", n, "solo se verá el lugar")
            if t["plano"] == "detalle" and not objs and not any(p["sostiene"] for p in pers):
                self.apuntar("leve", "detalle sin objeto", n, "se encuadra la cara")
            tomas.append({"lugar": lugares.get(t["lugar"], "plaza"), "personajes": pers[:4], "objetos": objs[:4],
                          **{k: t[k] for k in ("narracion", "plano", "camara", "efecto", "siembra", "paga_siembra")}})
        return {"titulo": b["titulo"], "elenco": elenco, "tomas": tomas}


# ---------------- voz y tiempos ----------------
def poner_tiempos(esc, notas, con_voz, exigir=False):
    """Voz real + Whisper. Si algo falla, tiempos estimados: el piloto no se detiene por el audio."""
    import numpy as np
    import soundfile as sf
    toks, de_toma = [], []
    for i, t in enumerate(esc["tomas"]):
        ps = t["narracion"].split()
        toks += ps
        de_toma += [i] * len(ps)
    voz, tiempos = PUBLICO / "voz.wav", None
    x, sr = None, 44100
    if con_voz:
        try:
            import alinear_voz as A
            import motores_voz as M
            motor = M.motor_por_defecto()
            avance("voz", 52, f"Grabando la narración con {motor}...")
            _, dur = M.sintetizar(A.oraciones(" ".join(toks)), motor=motor, voz=os.environ.get("FLUVO_TTS_VOZ", ""), salida=voz)
            x, sr = sf.read(str(voz), dtype="float32")
            x = x.mean(axis=1) if x.ndim > 1 else x
            notas["audio"].append(f"Voz: {motor}, {dur:.1f} s")
            avance("sync", 62, "Sincronizando cada palabra con la voz...")
            asr = A.palabras_whisper(voz, "")
            tiempos = A.alinear(toks, asr) if asr else [None] * len(toks)
            ok = sum(v is not None for v in tiempos) / max(1, len(toks))
            notas["audio"].append(f"Whisper reconoció el {ok:.0%} de las palabras; el resto se interpola")
            if ok < 0.7:
                notas["respaldos"].append(f"Sincronía baja ({ok:.0%}): los cortes pueden ir desfasados")
            A.rellenar(tiempos, [len(w) + 2 for w in toks], 0.0, dur)
            tiempos = A.monotonizar(tiempos)
        except Exception as ex:
            if x is None and exigir:
                raise SystemExit(f"Error de voz: {ex}") from ex
            tiempos = None
            notas["respaldos"].append(f"Voz o sincronía no disponible ({type(ex).__name__}: {ex}). Tiempos estimados")
    if tiempos is None:
        t, tiempos = 0.15, []
        for w in toks:
            d = (len(w) + 2) / 17 + (0.22 if re.search(r"[.!?…]$", w) else 0)
            tiempos.append((t, t + d))
            t += d
        if x is not None:  # hay voz pero no sincronía: se reparte en su duración real
            k = (len(x) / sr) / (t + 0.1)
            tiempos = [(a * k, b * k) for a, b in tiempos]
    if x is None:
        x = np.zeros(int((tiempos[-1][1] + 0.6) * sr), dtype="float32")
    total = max(len(x) / sr, tiempos[-1][1] + 0.6)
    x = np.pad(x, (0, max(0, int(total * sr) - len(x))))
    try:
        import exp_musica as X
        if sr != X.SR:
            x = np.interp(np.arange(int(len(x) * X.SR / sr)) / X.SR, np.arange(len(x)) / sr, x).astype("float32")
            sr = X.SR
        x = X.mezclar(x, X.generar("energica", total), 0.8, sr)
    except Exception as ex:
        notas["respaldos"].append(f"Sin música ({type(ex).__name__}: {ex})")
    sf.write(str(PUBLICO / "mezcla.wav"), x, sr)
    esc["palabras"] = [{"w": w, "t": round(a, 3)} for w, (a, _) in zip(toks, tiempos)]
    ini = [next((tiempos[k][0] for k, d in enumerate(de_toma) if d == i), None) for i in range(len(esc["tomas"]))]
    vivas = [(t, v) for t, v in zip(esc["tomas"], ini) if v is not None]
    if len(vivas) < len(esc["tomas"]):
        notas["respaldos"].append(f"{len(esc['tomas']) - len(vivas)} tomas sin narración: se omiten")
    cortes = [0] + [round(v * FPS) for _, v in vivas[1:]] + [round(total * FPS)]
    for (t, _), a, z in zip(vivas, cortes, cortes[1:]):
        t["desde"], t["hasta"] = a, max(a + 1, z)
        if (z - a) / FPS < 0.5:
            notas["audio"].append(f"Toma de {(z - a) / FPS:.2f} s, casi imperceptible: «{t['narracion']}»")
    esc["tomas"] = [t for t, _ in vivas]
    esc["frames"], esc["audio"] = cortes[-1], "mezcla.wav"


# ---------------- render e informe ----------------
def remotion(a, *args):
    cmd = [shutil.which("node") or "node", str(BASE / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"), *args,
           f"--gl={a.gl}", f"--public-dir={PUBLICO}", f"--props={SALIDA / 'escena.json'}", "--log=verbose"]
    if a.navegador:
        cmd.append(f"--browser-executable={a.navegador}")
    if a.escala != 1:
        cmd.append(f"--scale={a.escala}")
    p = subprocess.Popen(cmd, cwd=BASE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
    lineas, decima = [], 0
    for linea in p.stdout:
        lineas.append(linea)
        m = re.search(r"Rendered (\d+)/(\d+)", linea)
        if m and int(m[1]) * 10 // max(1, int(m[2])) > decima:
            decima = int(m[1]) * 10 // int(m[2])
            avance("render", 72 + int(decima * 2.7), f"Renderizando video 3D: {decima * 10} %")
    return p.wait(), "".join(lineas)


def informe(g, esc, puente, notas, seg_render, log):
    b, n = g["biblia"], len(esc["tomas"])
    prota = b["elenco"][0]["id"]
    limpio = re.sub(r"\x1b\[[0-9;]*m", "", log)
    gpu = re.search(r"GPU_USADA=(.+)", limpio)
    avisos_js = sorted(set(re.findall(r"PUENTE_JS=(.+)", limpio)))
    graves = [c for c in puente.casos if c[0] == "grave"]
    leves = [c for c in puente.casos if c[0] == "leve"]
    L = [f"# Piloto guion → 3D: {b['titulo']}", "", f"**Premisa:** {g['premisa']}", "",
         f"- Resultado: {'video creado' if seg_render else 'EL RENDER FALLÓ (ver render.log)'}",
         f"- {n} tomas · {esc['frames'] / FPS:.1f} s · {esc['frames'] / FPS / n:.1f} s por toma",
         f"- Lugares: {dict(Counter(t['lugar'] for t in esc['tomas']))}",
         f"- Protagonista ({prota}) en el {sum(any(c['id'] == prota for c in t['personajes']) for t in esc['tomas']) / n:.0%} de las tomas"]
    if seg_render:
        L.append(f"- Render: {seg_render:.0f} s ({esc['frames'] / seg_render:.1f} fotogramas/s) · GPU: {gpu.group(1).strip() if gpu else '?'}")
    L += ["", f"**Regla:** {b.get('regla_principal') or b['reglas_mundo'][0]}", f"**Giro:** {b['giro_final']}", "",
          "> " + " ".join(t["narracion"] for t in esc["tomas"]), "", "## Respaldos que saltaron", ""]
    L += [f"- {x}" for x in notas["respaldos"] + avisos_js] or ["- Ninguno"]
    L += ["", "## Puente guion → biblioteca", "",
          f"{len(graves)} graves (se pierde lo que pedía el guion) y {len(leves)} leves, sobre {sum(puente.total.values())} elementos.", "",
          "| Gravedad | Qué | Toma | Detalle |", "|---|---|---|---|"]
    L += [f"| {a} | {t} | {k or 'elenco'} | {d.replace('|', '/')} |" for a, t, k, d in sorted(puente.casos, key=lambda c: "gli".index(c[0][0]))]
    for tit, k in (("Guion", "guion"), ("LLM", "llm"), ("Audio", "audio")):
        L += ["", f"## {tit}", ""] + ([f"- {x}" for x in notas[k]] or ["- Sin incidencias"])
    (SALIDA / "informe.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    return "\n".join(L)


def main():
    global SALIDA, PUBLICO, PROGRESO
    for f in (sys.stdout, sys.stderr):
        f.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Piloto guion -> 3D del Motor 2.")
    ap.add_argument("--premisa", default=PREMISA)
    ap.add_argument("--segundos", type=int, default=30)
    ap.add_argument("--guion", type=Path, help="usa un guion ya escrito y no llama al LLM")
    ap.add_argument("--concurrencia", type=int, default=4)
    ap.add_argument("--gl", default="angle")
    ap.add_argument("--escala", type=float, default=1)
    ap.add_argument("--navegador", default="")
    ap.add_argument("--sin-voz", action="store_true")
    ap.add_argument("--sin-render", action="store_true")
    ap.add_argument("--trabajo", type=Path, default=SALIDA, help="carpeta de guion, audio, informe y registros")
    ap.add_argument("--mp4", type=Path, help="ruta del video final (por defecto, piloto.mp4 en la carpeta de trabajo)")
    ap.add_argument("--exigir-voz", action="store_true", help="falla si no hay narración, en vez de hacer un video mudo")
    ap.add_argument("--progreso", action="store_true", help="emite líneas @@JSON para server.py")
    a = ap.parse_args()
    if not (AQUI.parent / "node_modules" / "three").is_dir():
        raise SystemExit("Falta three: npm install --prefix herramientas/prueba_3d --legacy-peer-deps --no-package-lock")
    a.guion = a.guion and a.guion.resolve()
    SALIDA, PROGRESO = a.trabajo.resolve(), a.progreso
    PUBLICO, mp4 = SALIDA / "publico", (a.mp4 or SALIDA / "piloto.mp4").resolve()
    os.chdir(BASE)
    PUBLICO.mkdir(parents=True, exist_ok=True)
    mp4.unlink(missing_ok=True)
    notas = {k: [] for k in ("llm", "guion", "audio", "respaldos")}

    if a.guion:
        g = json.loads(a.guion.read_text(encoding="utf-8-sig"))
        g.setdefault("premisa", g["biblia"].get("premisa", ""))
        notas["llm"].append(f"Guion leído de {a.guion}: no se llamó a ningún modelo")
    else:
        try:
            g = escribir_guion(a.premisa, a.segundos, notas)
        except P.ErrorProveedor as ex:
            raise SystemExit(f"Error al escribir el guion: {ex}")
        (SALIDA / "guion.json").write_text(json.dumps(g, ensure_ascii=False, indent=2), encoding="utf-8")
    puente = Puente()
    esc = puente.traducir(g)
    pals = sum(len(t["narracion"].split()) for t in g["tomas"])
    avance("guion", 42, f"Guion listo: {len(g['tomas'])} tomas", "guion_listo",
           guion={"titulo": g["biblia"]["titulo"], "numEscenas": len(g["tomas"]), "duracionSeg": round(pals / PALABRAS_POR_SEG)},
           guion_texto=" ".join(t["narracion"] for t in g["tomas"]),
           log="\n".join(notas["llm"] + notas["respaldos"] + notas["guion"]))
    avance("media", 46, "Preparando personajes, lugares y objetos 3D...")
    poner_tiempos(esc, notas, not a.sin_voz, a.exigir_voz)
    (SALIDA / "escena.json").write_text(json.dumps(esc, ensure_ascii=False), encoding="utf-8")
    seg, log = 0.0, ""
    if not a.sin_render:
        avance("render", 72, f"Renderizando {esc['frames'] / FPS:.0f} s de video 3D ({esc['frames']} fotogramas)...")
        t0 = time.time()
        cod, log = remotion(a, "render", "herramientas/prueba_3d/piloto/escena.jsx", "Piloto", str(mp4),
                            f"--concurrency={a.concurrencia}")
        (SALIDA / "render.log").write_text(log, encoding="utf-8")
        seg = time.time() - t0 if cod == 0 else 0.0
    print("\n" + informe(g, esc, puente, notas, seg, log))
    if not seg and not a.sin_render:
        errores = [x.strip() for x in re.sub(r"\x1b\[[0-9;]*m", "", log).splitlines() if re.search(r"\bError\b", x)]
        raise SystemExit(f"Error de render: {errores[0][:300] if errores else 'sin detalle'} (ver {SALIDA / 'render.log'})")
    print(f"\nVideo: {mp4 if seg else 'omitido'}\nInforme: {SALIDA / 'informe.md'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
