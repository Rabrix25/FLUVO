#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Fase A: guion escena por escena (fiable con modelos de 7B).
NO asigna tiempos: eso lo hace voz_local/alinear_voz.py con la duración real de la voz.
Uso: python generar_guion.py "tema" [--modo ia|propia] [--escenas 5]
"""
import argparse
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE / "voz_local"))
import llm_cliente  # noqa: E402

SALIDA = BASE / "public" / "guion.json"
DEBUG_LOG = BASE / "debug_guion.log"
UA = {"User-Agent": "FLUVO-Studio/1.0"}

PAL_OBJ = (28, 40)             # palabras objetivo por escena (se pide esto al modelo)
PAL_MIN, PAL_MAX = 20, 52      # rango que se acepta

ICONOS = ["orbita", "lab", "nano", "lightning", "safety"]  # los que ya usa tu MotorVisualGuion
LAYOUTS = ["hero_imagen", "comparativa", "lista_hitos", "curva_progreso", "resumen_metricas"]
ROLES = ["gancho", "contexto", "giro", "desarrollo", "climax", "cierre"]

MOJIBAKE = re.compile(r"Ã.|Â.|â€|�")
PLACEHOLDER = re.compile(r"\[[^\]]*\]|\{[^}]*\}|LÍNEA EN BLANCO|lorem ipsum|TODO", re.I)
MULETILLAS = re.compile(
    r"pero\s*¿?\s*cómo|es importante (destacar|mencionar)|cabe (destacar|mencionar)|"
    r"en resumen|sin duda alguna|en el mundo (de hoy|actual)|a lo largo de la historia", re.I)
PUNTO_ROTO = re.compile(r"[a-záéíóúñ]{3,}\.\s+[a-záéíóúñ]")
PALABRA_REPETIDA = re.compile(r"\b([a-záéíóúñ]{3,})\s+\1\b", re.I)
FUNCIONALES = {"de", "del", "la", "las", "el", "los", "un", "una", "unos", "unas", "que", "con",
               "por", "para", "y", "o", "a", "al", "en", "su", "sus", "se", "como", "sin", "e", "u", "ni", "lo"}

SISTEMA = (
    "Eres guionista de Reels y Shorts en español neutro. Escribes narración para ser DICHA en voz alta, "
    "con ritmo y personalidad. REGLAS OBLIGATORIAS: 1) La primera frase es un gancho inmediato que plantea "
    "una pregunta, contraste o dato sorprendente; nunca empieces con definiciones. 2) Usa frases cortas: "
    "máximo 14 palabras por frase, una idea por frase; alterna frases muy breves de 3-6 palabras. "
    "3) Cero tono enciclopédico: prohibido 'es importante destacar', 'cabe mencionar', 'en conclusión', "
    "'a lo largo de la historia', 'en el mundo actual' y similares. 4) No inventes cifras, fechas, unidades "
    "ni datos que no aparezcan en los HECHOS; si no hay cifras, no escribas números. 5) Cierra con una "
    "consecuencia o pregunta concreta, nunca con moraleja, resumen ni lista de checks. Usas solo los hechos "
    "que se te dan. Respondes únicamente con lo pedido, sin títulos, viñetas, comillas ni comentarios."
)

EJEMPLO_TONO = ('Ejemplo de TONO (de otro tema; no copies su contenido): "Imagina una ciudad entera apagándose '
                'en segundos. Nadie sabía por qué. Pero en una sala pequeña, un técnico acababa de notar algo '
                'que lo cambiaba todo."')

PATRON_PLAN = r"^\s*\d+\s*[|:.\-)]\s*([A-Za-záéíóúñ]+)\s*\|\s*([^|\n]+?)\s*\|\s*(.+)$"

SCHEMA_META = {
    "type": "object",
    "properties": {
        "varianteLayout": {"type": "string", "enum": LAYOUTS},
        "iconoClave": {"type": "string", "enum": ICONOS},
        "etiquetaCorta": {"type": "string"},
        "titulo": {"type": "string"},
        "subtitulo": {"type": "string"},
        "consultaPixabay": {"type": "string"},
        "palabrasClave": {"type": "array", "items": {"type": "string"}, "maxItems": 3},
        "nodos": {"type": "array", "items": {"type": "string"}, "maxItems": 3},
        "metricas": {"type": "array", "maxItems": 2, "items": {
            "type": "object",
            "properties": {"etiqueta": {"type": "string"}, "valor": {"type": "string"}},
            "required": ["etiqueta", "valor"]}}},
    "required": ["varianteLayout", "iconoClave", "etiquetaCorta", "titulo", "subtitulo",
                 "consultaPixabay", "palabrasClave", "nodos", "metricas"]}

DEBUG: list[str] = []


# ---------------- utilidades ----------------
def registrar_debug(titulo: str, texto: str) -> None:
    DEBUG.append(f"===== {titulo} =====\n{texto}")


def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", str(s).lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", s)


FUNC_N = {norm(x) for x in FUNCIONALES}


def solo_latino(s: str) -> str:
    """Quita caracteres fuera del alfabeto latino (chino, cirílico, símbolos rotos...)."""
    return "".join(c for c in s if ord(c) < 0x250 or 0x2010 <= ord(c) <= 0x2044 or c in "€×÷°")


def reparar_mojibake(s: str) -> str:
    s = str(s)
    if MOJIBAKE.search(s):
        try:
            s = s.encode("cp1252").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
    return unicodedata.normalize("NFC", re.sub(r"[ \t]+", " ", s)).strip()


def limpiar_narracion(s: str) -> str:
    s = solo_latino(reparar_mojibake(s))
    s = re.sub(r"[*_`#>]+", "", s)
    s = re.sub(r"^\s*(escena\s*\d+\s*[:.\-–]?|narraci[oó]n\s*[:.\-–]?)\s*", "", s, flags=re.I)
    s = re.sub(r"^\s*[-•]\s*", "", s)
    s = " ".join(s.split()).strip(" \"“”«»")
    if s and s[-1] not in ".!?…":
        s += "."
    return s


def oraciones(texto: str) -> list[str]:
    partes = re.split(r"(?<=[.!?…])\s+(?=[¿¡\"“A-ZÁÉÍÓÚÑ0-9])", texto.strip())
    return [p.strip() for p in partes if p.strip()]


def cortar(s: str, n: int) -> str:
    s = s.strip()
    if len(s) <= n:
        return s
    corte = s[:n].rsplit(" ", 1)[0]
    return corte if len(corte) >= 4 else s[:n]


def limpiar_consulta(q: str, fallback: str) -> str:
    q = unicodedata.normalize("NFD", str(q).lower()).encode("ascii", "ignore").decode()
    q = re.sub(r"[^a-z ]", " ", q)
    w = [x for x in q.split() if len(x) > 2][:3]
    return " ".join(w) if len(w) >= 2 else fallback


def post_json(url: str, payload: dict, timeout: int = 300) -> dict:
    req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"),
                                 headers={"Content-Type": "application/json", **UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def get_json(url: str, params: dict, timeout: int = 15) -> dict:
    req = urllib.request.Request(url + "?" + urllib.parse.urlencode(params), headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def hechos_wikipedia(tema: str) -> str:
    api = "https://es.wikipedia.org/w/api.php"
    try:
        r = get_json(api, {"action": "query", "list": "search", "srsearch": tema,
                           "format": "json", "srlimit": 1})
        res = r["query"]["search"]
        if not res:
            return ""
        e = get_json(api, {"action": "query", "prop": "extracts", "explaintext": 1, "exintro": 1,
                           "titles": res[0]["title"], "format": "json"})
        txt = next(iter(e["query"]["pages"].values())).get("extract", "")
        return re.sub(r"\s+", " ", txt).strip()[:1500]
    except Exception as ex:
        print(f"[hechos] sin Wikipedia ({ex}); sigo sin hechos de apoyo.", file=sys.stderr)
        return ""


def llamar(messages, schema=None, temperature=0.7):
    return llm_cliente.chat(messages, schema=schema, temperature=temperature)


def _nums_txt(s: str) -> set[str]:
    out = set()
    for m in re.findall(r"\d[\d.,]*", str(s)):
        out.add(re.sub(r"[.,](?=\d{3}(?:\D|$))", "", m).replace(",", ".").rstrip("."))
    return out


# ---------------- plan ----------------
def plan_defecto(n: int) -> list[dict]:
    ideas = {"gancho": "Presenta el dato o contraste más sorprendente del tema.",
             "contexto": "Explica de dónde viene todo, en pocas palabras.",
             "giro": "Cuenta el momento en que algo cambió o salió mal.",
             "desarrollo": "Muestra qué provocó ese cambio.",
             "climax": "Llega al punto más tenso o más impresionante.",
             "cierre": "Cierra con una idea que cambie cómo se entendió el inicio."}
    nombres = {"gancho": "EL GANCHO", "contexto": "EL CONTEXTO", "giro": "EL GIRO",
               "desarrollo": "LA CONSECUENCIA", "climax": "EL PUNTO CLAVE", "cierre": "EL CIERRE"}
    medios = ["contexto", "giro", "desarrollo", "climax"]
    roles = ["gancho"] + [medios[k % len(medios)] for k in range(max(0, n - 2))] + ["cierre"]
    return [{"rol": r, "etiqueta": nombres[r], "idea": ideas[r]} for r in roles[:n]]


def prompt_plan(tema: str, n: int, hechos: str) -> str:
    p = f"Tema: {tema}\n"
    if hechos:
        p += f"\nHECHOS (usa solo esto):\n{hechos}\n"
    p += (f"\nDiseña un video de {n} escenas. Responde EXACTAMENTE en este formato y nada más:\n"
          "TITULO: <título corto y atractivo>\n"
          "TEMA_INGLES: <2 o 3 palabras en inglés, concretas y fotografiables>\n"
          "1 | gancho | ETIQUETA CORTA | <idea de la escena en una frase>\n"
          "2 | contexto | ETIQUETA CORTA | <idea de la escena en una frase>\n"
          "(sigue hasta la escena " + str(n) + ")\n"
          "Roles permitidos: gancho, contexto, giro, desarrollo, climax, cierre. "
          "La primera es gancho y la última es cierre.")
    return p


def parsear_plan(txt: str, tema: str, n: int):
    txt = re.sub(r"[*_`#]+", "", txt)
    t = re.search(r"TITULO:\s*(.+)", txt, re.I)
    e = re.search(r"TEMA_INGLES:\s*(.+)", txt, re.I)
    filas = []
    for m in re.finditer(PATRON_PLAN, txt, re.M):
        rol = m.group(1).lower()
        filas.append({"rol": rol if rol in ROLES else "desarrollo",
                      "etiqueta": limpiar_narracion(m.group(2)).rstrip(".").upper()[:40] or "ESCENA",
                      "idea": limpiar_narracion(m.group(3))})
    plan = (filas + plan_defecto(n)[len(filas):])[:n]
    plan[0]["rol"] = "gancho"
    plan[-1]["rol"] = "cierre"
    titulo = limpiar_narracion(t.group(1)).rstrip(".") if t else tema
    ingles = limpiar_consulta(e.group(1), "") if e else ""
    return titulo, ingles, plan


# ---------------- escenas ----------------
def prompt_escena(tema, hechos, plan, i, previas):
    p = f"Tema del video: {tema}\n"
    if hechos:
        p += f"\nHECHOS (usa solo esto; no inventes cifras, nombres ni procesos):\n{hechos}\n"
    p += "\nPLAN COMPLETO DEL VIDEO:\n" + "\n".join(
        f"{k + 1}. [{x['rol']}] {x['idea']}" for k, x in enumerate(plan)) + "\n"
    if previas:
        p += "\nLO YA NARRADO (continúa desde aquí sin repetirlo):\n" + " ".join(previas) + "\n"
    p += (f"\nAhora escribe SOLO la narración de la escena {i + 1} ({plan[i]['rol']}): {plan[i]['idea']}\n"
          f"Entre 3 y 4 oraciones completas y entre {PAL_OBJ[0]} y {PAL_OBJ[1]} palabras. "
          "Mezcla oraciones cortas (3 a 7 palabras) con otras largas (12 a 22). ")
    p += ("Empieza con un dato o contraste concreto, nunca con una pregunta. " if i == 0
          else "Conecta con la escena anterior con una causa o una consecuencia. ")
    if i == len(plan) - 1:
        p += "Termina con una idea que cambie cómo se entendió el inicio. "
    p += "Evita las preguntas. No uses 'Pero ¿cómo...?' ni 'en resumen'.\n" + EJEMPLO_TONO
    return p


def validar_escena(texto: str, i: int) -> list[str]:
    err, n = [], len(texto.split())
    if n < PAL_MIN:
        err.append(f"tiene {n} palabras y necesito entre {PAL_OBJ[0]} y {PAL_OBJ[1]}; desarróllala con "
                   "un hecho concreto o una consecuencia")
    if n > PAL_MAX:
        err.append(f"tiene {n} palabras; acórtala a un máximo de {PAL_OBJ[1]}")
    if MOJIBAKE.search(texto):
        err.append("tiene caracteres corruptos")
    if PLACEHOLDER.search(texto):
        err.append("tiene marcadores o notas entre corchetes")
    if MULETILLAS.search(texto):
        err.append("usa una muletilla prohibida")
    if PALABRA_REPETIDA.search(texto):
        err.append("repite una palabra seguida")
    for m in PUNTO_ROTO.finditer(texto):
        if not m.group(0).lower().startswith("etc"):
            err.append(f"tiene un punto roto dentro de una oración ('{m.group(0)}')")
            break
    for o in oraciones(texto):
        if len(o.split()) > 30:
            err.append("tiene una oración de más de 30 palabras; divídela")
            break
    if texto.count("?") > 1:
        err.append("tiene más de una pregunta")
    if i == 0 and texto.lstrip().startswith("¿"):
        err.append("el gancho no puede empezar con una pregunta")
    return err


def generar_escena(tema, hechos, plan, i, previas, intentos=4) -> str:
    base = [{"role": "system", "content": SISTEMA},
            {"role": "user", "content": prompt_escena(tema, hechos, plan, i, previas)}]
    msgs = list(base)
    mejor = None
    for k in range(1, intentos + 1):
        raw = llamar(msgs, None, temperature=0.75 if k == 1 else 0.65)
        txt = limpiar_narracion(raw)
        err = validar_escena(txt, i)
        print(f"  escena {i + 1} intento {k}/{intentos}: {len(txt.split())} palabras · "
              f"{'OK' if not err else str(len(err)) + ' problema(s)'}", file=sys.stderr)
        registrar_debug(f"escena {i + 1} intento {k}", f"RAW: {raw}\nLIMPIO: {txt}\nERRORES: {err}")
        if mejor is None or len(err) < len(mejor[1]) or (
                len(err) == len(mejor[1]) and len(txt.split()) > len(mejor[0].split())):
            mejor = (txt, err)
        if not err:
            return txt
        msgs = base + [{"role": "assistant", "content": raw},
                       {"role": "user", "content": "Reescribe la narración de esta escena corrigiendo: "
                        + "; ".join(err) + ". Responde solo con la narración."}]
    txt, err = mejor
    if len(txt.split()) >= 12:
        print(f"  AVISO escena {i + 1}: la acepto con observaciones: {err}", file=sys.stderr)
        return txt
    raise RuntimeError(f"La escena {i + 1} salió vacía o demasiado corta tras {intentos} intentos "
                       f"(mira {DEBUG_LOG.name}).")


def generar_narracion(tema: str, n: int, hechos: str) -> dict:
    plan_txt = llamar([{"role": "system", "content": SISTEMA},
                       {"role": "user", "content": prompt_plan(tema, n, hechos)}], None, 0.6)
    registrar_debug("PLAN", plan_txt)
    titulo, ingles, plan = parsear_plan(plan_txt, tema, n)
    print(f"Plan: {titulo} · " + " / ".join(p["etiqueta"] for p in plan), file=sys.stderr)

    escenas, previas = [], []
    for i in range(n):
        txt = generar_escena(tema, hechos, plan, i, previas)
        escenas.append({"rol": plan[i]["rol"], "etiqueta": plan[i]["etiqueta"], "texto": txt})
        previas.append(txt)

    total = sum(len(e["texto"].split()) for e in escenas)
    preguntas = sum(e["texto"].count("?") for e in escenas)
    print(f"Guion completo: {total} palabras · {preguntas} pregunta(s)", file=sys.stderr)
    return {"titulo": titulo, "temaIngles": ingles, "escenas": escenas}


# ---------------- metadatos visuales ----------------
def metadatos(esc: dict, i: int, tema_en: str) -> dict:
    texto = esc["texto"]
    toks_n = {norm(w) for w in texto.split()}
    m: dict = {}
    try:
        m = llamar([
            {"role": "system", "content": "Eres director de arte de videos verticales. Responde solo JSON."},
            {"role": "user", "content":
             f"Tema del video (inglés): {tema_en}\nTexto de la escena: {texto}\n"
             "consultaPixabay: 2 a 3 palabras en inglés, concretas y fotografiables (objeto o lugar real, "
             "no conceptos abstractos). "
             "palabrasClave: 1 a 3 palabras SUELTAS copiadas tal cual del texto (sustantivos o términos técnicos). "
             "titulo: máx 6 palabras. subtitulo: máx 10 palabras. nodos: 3 palabras clave. "
             "metricas: solo si el texto trae una cifra; si no, lista vacía."}],
            SCHEMA_META, 0.4)
    except Exception as ex:
        print(f"[meta escena {i + 1}] usando valores por defecto: {ex}", file=sys.stderr)

    layout = m.get("varianteLayout") if m.get("varianteLayout") in LAYOUTS else LAYOUTS[i % len(LAYOUTS)]
    icono = m.get("iconoClave") if m.get("iconoClave") in ICONOS else ICONOS[i % len(ICONOS)]
    etiqueta = esc["etiqueta"].strip()

    claves = []
    for x in (m.get("palabrasClave") or []):
        for w in str(x).split():
            w = w.strip(".,;:!?¿¡\"“”()")
            if (norm(w) in toks_n and norm(w) not in FUNC_N and len(norm(w)) >= 4
                    and w.lower() not in [c.lower() for c in claves]):
                claves.append(w)
    claves = claves[:3]

    nodos = [reparar_mojibake(x) for x in (m.get("nodos") or []) if str(x).strip()][:3]
    for c in claves + [w.strip(".,;:") for w in etiqueta.split() if len(w) > 3]:
        if len(nodos) >= 3:
            break
        if c.lower() not in [x.lower() for x in nodos]:
            nodos.append(c.capitalize())

    nums_texto = _nums_txt(esc["texto"])
    metricas = []
    for x in (m.get("metricas") or []):
        if not isinstance(x, dict):
            continue
        valor = reparar_mojibake(x.get("valor", ""))
        nums_val = _nums_txt(valor)
        if valor.strip() and nums_val and nums_val <= nums_texto:
            metricas.append({"etiqueta": reparar_mojibake(x.get("etiqueta", "")), "valor": valor})
    metricas = metricas[:2]
    if layout == "resumen_metricas" and not metricas:
        layout = "hero_imagen"
    if layout in ("comparativa", "lista_hitos") and len(nodos) < 2:
        layout = "hero_imagen"

    corta = reparar_mojibake(m.get("etiquetaCorta") or (nodos[0] if nodos else etiqueta))
    return {
        "varianteLayout": layout,
        "iconoClave": icono,
        "etiquetaCorta": cortar(corta, 24),
        "titulo": reparar_mojibake(m.get("titulo") or etiqueta.title()),
        "subtitulo": reparar_mojibake(m.get("subtitulo") or ""),
        "consultaPixabay": limpiar_consulta(m.get("consultaPixabay", ""), tema_en),
        "palabrasClave": claves,
        "nodos": nodos,
        "metricas": metricas,
    }


def rol_ui(rol: str) -> str:
    return {"gancho": "introducción", "cierre": "conclusión"}.get(rol, "proceso")


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("tema")
    ap.add_argument("--modo", choices=["ia", "propia"], default="propia")
    ap.add_argument("--escenas", type=int, default=5)
    a = ap.parse_args()

    hechos = hechos_wikipedia(a.tema)
    print(f"Hechos de apoyo: {len(hechos)} caracteres")
    nar = generar_narracion(a.tema, a.escenas, hechos)
    tema_en = limpiar_consulta(nar.get("temaIngles", ""), "science technology")

    escenas = []
    for i, e in enumerate(nar["escenas"]):
        meta = metadatos(e, i, tema_en)
        escenas.append({
            "id": i + 1,
            "etiqueta": e["etiqueta"].upper(),
            "rol": rol_ui(e["rol"]),
            "ritmo": "medio",
            "pausaSeg": 0.4,
            "tipoVisual": "stock_pix",
            **meta,
            "inicioSeg": None,
            "finSeg": None,
            "imagenArchivo": "",
            "texto": e["texto"],
            "subtitulosFrases": [{"texto": e["texto"], "inicioSeg": None, "finSeg": None}],
        })

    guion = {
        "version": 2,
        "fase": "borrador",
        "modoVoz": a.modo,
        "tema": a.tema,
        "temaIngles": tema_en,
        "titulo": nar["titulo"],
        "audioArchivo": "assets/narracion_guion.wav",
        "duracionSeg": None,
        "estimacionPrevia": True,
        "fps": 30,
        "escenas": escenas,
    }
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text(json.dumps(guion, ensure_ascii=False, indent=2), encoding="utf-8")
    palabras = sum(len(e["texto"].split()) for e in escenas)
    cfg = llm_cliente.config()
    print(f"Guion OK ({cfg['proveedor']}/{cfg['modelo']}): {len(escenas)} actos | {palabras} palabras | media: {tema_en}")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        DEBUG_LOG.write_text("\n\n".join(DEBUG), encoding="utf-8")
        print(f"\nDetalle de lo que respondió el modelo: {DEBUG_LOG}", file=sys.stderr)
        raise