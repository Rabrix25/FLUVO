#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Director (motor2).

Convierte un TEMA en un guion con "dirección de arte": para cada escena decide qué se dice,
con qué emoción, qué plantilla visual usar, qué dibujo protagoniza, cómo se mueve la cámara
y qué efecto lleva. También elige el "mundo" visual del video (fútbol, océano, espacio...).

Usa tu Ollama local (qwen2.5) y reutiliza funciones de generar_guion.py SIN modificarlo.
Resultado: public/motor2_guion.json

Uso suelto:  python voz_local/v2/director.py "por qué el cielo es azul" --escenas 10
Normal:      python voz_local/v2/crear_video.py "tema"   (hace todo)
"""
import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ))
import generar_guion as gg  # noqa: E402  (tu script de guion; solo se lee, no se cambia)


def _extraer_json_de_texto(texto: str) -> dict:
    """Intenta parsear JSON directo o extraer el primer bloque {...} si viene con texto extra."""
    s = texto.strip()
    if s.startswith("```"):
        s = re.sub(r"^```(?:json)?\s*|\s*```$", "", s, flags=re.IGNORECASE | re.DOTALL).strip()
    try:
        data = json.loads(s)
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    if hasattr(gg, "extraer_json_robusto"):
        try:
            data = gg.extraer_json_robusto(s)
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    m = re.search(r"\{.*\}", s, flags=re.DOTALL)
    if m:
        data = json.loads(m.group(0))
        if isinstance(data, dict):
            return data
    raise ValueError("La respuesta de Ollama no contiene un objeto JSON válido.")


def _llamar_adapter(msgs, schema=None, temp=0.7):
    es_json = schema is not None
    try:
        resp = gg.llamar_ollama(msgs, json_mode=es_json, temperature=temp)
    except TypeError:
        try:
            resp = gg.llamar_ollama(msgs, json_mode=es_json)
        except TypeError:
            resp = gg.llamar_ollama(msgs)

    if not es_json:
        return resp if isinstance(resp, str) else json.dumps(resp, ensure_ascii=False)

    if isinstance(resp, dict):
        return resp
    if isinstance(resp, str):
        try:
            return _extraer_json_de_texto(resp)
        except Exception as exc:
            raise ValueError(f"JSON inválido desde Ollama: {exc}") from exc
    raise ValueError(f"Respuesta inesperada de Ollama: {type(resp).__name__}")


gg.llamar = _llamar_adapter

SALIDA = RAIZ / "public" / "motor2_guion.json"

MUNDOS = ["futbol", "baloncesto", "oceano", "espacio", "cielo", "tecnologia", "naturaleza",
          "ciudad", "ciencia", "dinero", "cocina", "musica", "abstracto"]
PLANTILLAS = ["heroe", "dato", "versus", "lista", "proceso", "orbita", "lluvia", "pregunta", "dialogo", "cta"]
CAMARAS = ["empujar", "alejar", "izquierda", "derecha", "subir", "bajar", "sacudir", "giro", "quieta"]
FX = ["ninguno", "particulas", "destello", "ondas", "rayos", "confeti"]
EMOCIONES = ["asombro", "intriga", "energia", "calma", "humor", "serio", "emocion"]
SVG = {"balon_futbol", "balon_basket", "sol", "nube", "moneda", "aro"}

# Palabras que delatan el mundo (se mira primero esto; si no hay pista, decide la IA)
CLAVES = [
    ("futbol", r"futbol|\bgol(es)?\b|messi|mundial|portero|seleccion|balompie|champions|cristiano ronaldo"),
    ("baloncesto", r"basquet|baloncesto|\bnba\b|canasta|lebron|jordan"),
    ("oceano", r"oceano|\bmar\b|ballena|tiburon|delfin|\bpez\b|peces|submarin|coral|pulpo|medusa|naufrag|cachalote"),
    ("espacio", r"espacio|planeta|galaxia|estrella|cohete|\bluna\b|marte|astronaut|nasa|universo|agujero negro|sistema solar"),
    ("cielo", r"cielo|nube|clima|lluvia|arco ?iris|atmosfera|tormenta|viento|atardecer|amanecer|aurora|rayo"),
    ("tecnologia", r"inteligencia artificial|programa|computador|internet|robot|celular|software|\bia\b|codigo|tecnolog|chatgpt|app\b"),
    ("naturaleza", r"animal|bosque|selva|planta|arbol|volcan|montana|\brio\b|desierto|dinosaurio|insecto|\bave\b|aves|naturaleza"),
    ("ciudad", r"ciudad|historia|imperio|guerra|roma\b|egipto|antigu|edificio|puente|arquitect|medieval|revolucion"),
    ("ciencia", r"cuerpo|cerebro|celula|atomo|quimic|fisica|biolog|salud|enfermedad|virus|medicina|\badn\b|energia|ciencia"),
    ("dinero", r"dinero|econom|inversi|bolsa|banco|riqueza|millonario|cripto|bitcoin|negocio|ahorr"),
    ("cocina", r"comida|receta|cocin|pizza|\bcafe\b|chocolate|fruta|dulce|restaurante|sabor"),
    ("musica", r"musica|cancion|guitarra|piano|concierto|banda|cantante|\brock\b|reggaeton|baile"),
]

# Personalidad de la narración según el mundo
TONOS = {
    "futbol": "Narra como un comentarista deportivo apasionado: frases cortas, potentes, con energía.",
    "baloncesto": "Narra como un comentarista deportivo apasionado: frases cortas, potentes, con energía.",
    "oceano": "Narra como un documental de naturaleza: asombro, misterio, imágenes que se pueden ver.",
    "espacio": "Narra con asombro cósmico: escalas enormes, silencios dramáticos, curiosidad.",
    "cielo": "Narra con curiosidad cercana, como quien le revela un secreto a un amigo.",
    "tecnologia": "Narra directo y moderno, como un creador tecnológico que enseña un truco.",
    "naturaleza": "Narra con asombro por lo vivo: detalles curiosos, tono de documental cercano.",
    "ciudad": "Narra como un cuentero de historia: intriga, giros, ritmo de relato.",
    "ciencia": "Narra con claridad y asombro: explica como si fuera un descubrimiento.",
    "dinero": "Narra directo y con urgencia útil, sin tecnicismos, como un consejo valioso.",
    "cocina": "Narra con antojo y calidez, describiendo sabores y texturas.",
    "musica": "Narra con ritmo y emoción, como quien comparte su canción favorita.",
    "abstracto": "Narra con claridad, ritmo y un toque de humor.",
}

EMOJIS_MUNDO = {
    "futbol": ["⚽", "🏟️", "🥅", "👟", "🏆"], "baloncesto": ["🏀", "🏆", "⏱️", "👟", "💪"],
    "oceano": ["🐋", "🐙", "🐠", "🌊", "🦈"], "espacio": ["🪐", "🚀", "🌙", "⭐", "☄️"],
    "cielo": ["☁️", "🌤️", "🌈", "🌅", "💨"], "tecnologia": ["🤖", "💻", "📱", "⚙️", "🔌"],
    "naturaleza": ["🌳", "🦋", "🌿", "🦊", "🌋"], "ciudad": ["🏛️", "🏙️", "📜", "⚔️", "🗺️"],
    "ciencia": ["🧪", "🧠", "🔬", "🧬", "⚛️"], "dinero": ["💰", "📈", "🏦", "💳", "🪙"],
    "cocina": ["🍕", "🍳", "☕", "🍫", "🥑"], "musica": ["🎵", "🎸", "🎹", "🎤", "🥁"],
    "abstracto": ["💡", "✨", "🎯", "🔍", "🧩"],
}

SCHEMA_MUNDO = {"type": "object", "properties": {"mundo": {"type": "string", "enum": MUNDOS}}, "required": ["mundo"]}
SCHEMA_ARTICULOS = {"type": "object", "properties": {"articulos": {"type": "array", "items": {"type": "string"}, "maxItems": 2}},
                    "required": ["articulos"]}
_ITEM = {"type": "object", "properties": {"sujeto": {"type": "string"}, "texto": {"type": "string"}}, "required": ["sujeto", "texto"]}
SCHEMA_ESCENA = {
    "type": "object",
    "properties": {
        "texto": {"type": "string"},
        "emocion": {"type": "string", "enum": EMOCIONES},
        "plantilla": {"type": "string", "enum": PLANTILLAS},
        "sujeto": {"type": "string"},
        "titulo": {"type": "string"},
        "etiqueta": {"type": "string"},
        "camara": {"type": "string", "enum": CAMARAS},
        "fx": {"type": "string", "enum": FX},
        "numero": {"type": "number"},
        "prefijo": {"type": "string"},
        "sufijo": {"type": "string"},
        "items": {"type": "array", "items": _ITEM, "maxItems": 4},
        "satelites": {"type": "array", "items": {"type": "string"}, "maxItems": 6},
        "personajes": {"type": "array", "items": {"type": "string"}, "maxItems": 2},
        "lineas": {"type": "array", "maxItems": 4, "items": {
            "type": "object",
            "properties": {"quien": {"type": "string", "enum": ["A", "B"]}, "texto": {"type": "string"}},
            "required": ["quien", "texto"]}},
    },
    "required": ["texto", "emocion", "plantilla", "sujeto", "titulo", "etiqueta", "camara", "fx"],
}


# ───────────────────────── utilidades ─────────────────────────
def sin_acentos(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", str(s).lower()) if unicodedata.category(c) != "Mn")


def es_emoji(s: str) -> bool:
    s = str(s or "").strip()
    return 0 < len(s) <= 12 and not any(c.isalnum() for c in s) and any(ord(c) >= 0x2190 for c in s)


def sujeto_ok(s, mundo: str, i: int) -> str:
    s = str(s or "").strip()
    if s in SVG or es_emoji(s):
        return s
    lista = EMOJIS_MUNDO.get(mundo, EMOJIS_MUNDO["abstracto"])
    return lista[i % len(lista)]


def corto(s, n: int) -> str:
    s = gg.reparar_mojibake(str(s or "")).strip().strip("\"“”«»")
    s = " ".join(s.split())
    if len(s) <= n:
        return s
    c = s[:n].rsplit(" ", 1)[0]
    return c if len(c) >= 3 else s[:n]


def a_numero(x):
    if isinstance(x, bool):
        return None
    if isinstance(x, (int, float)):
        return int(x) if float(x) == int(x) else float(x)
    m = re.search(r"-?\d[\d.,]*", str(x or ""))
    if not m:
        return None
    n = m.group(0).rstrip(".,")
    if re.fullmatch(r"-?\d{1,3}(\.\d{3})+", n):
        n = n.replace(".", "")
    try:
        v = float(n.replace(",", "."))
    except ValueError:
        return None
    return int(v) if v == int(v) else v


def llamar_json(msgs, schema, temp):
    """Llama a Ollama; si el JSON sale roto devuelve None (el que llama reintenta)."""
    try:
        return gg.llamar(msgs, schema, temp)
    except ValueError:
        return None


# ───────────────────────── mundo y hechos ─────────────────────────
def elegir_mundo(tema: str) -> str:
    t = sin_acentos(tema)
    for mundo, patron in CLAVES:
        if re.search(patron, t):
            return mundo
    r = llamar_json([{"role": "system", "content": "Eres director de arte. Responde solo JSON."},
                     {"role": "user", "content": f"Tema de un video: {tema}\nElige el mundo visual que mejor lo representa: "
                      + ", ".join(MUNDOS) + ". Si ninguno encaja, abstracto."}], SCHEMA_MUNDO, 0.2)
    m = (r or {}).get("mundo")
    return m if m in MUNDOS else "abstracto"


def buscar_hechos(tema: str) -> str:
    """Hechos de Wikipedia: pide a la IA los artículos más útiles y suma el del tema."""
    consultas = []
    r = llamar_json([{"role": "system", "content": "Responde solo JSON."},
                     {"role": "user", "content": f"Tema de un video: {tema}\nDa 2 títulos reales de artículos de Wikipedia "
                      "en español que expliquen mejor ese tema (concretos, por ejemplo 'Dispersión de Rayleigh')."}],
                    SCHEMA_ARTICULOS, 0.2)
    if r:
        consultas = [str(x).strip() for x in r.get("articulos", []) if str(x).strip()][:2]
    partes, vistos = [], set()
    for q in consultas + [tema]:
        t = gg.hechos_wikipedia(q)
        if t and t[:80] not in vistos:
            vistos.add(t[:80])
            partes.append(t)
    return "\n\n".join(partes)[:3600]


# ───────────────────────── escenas ─────────────────────────
def prompt_escena(tema, hechos, plan, i, previas, usadas, mundo, n):
    p = f"Tema del video: {tema}\nMundo visual: {mundo}\n"
    if hechos:
        p += f"\nHECHOS (usa SOLO esto; no inventes cifras, nombres ni procesos):\n{hechos}\n"
    p += "\nPLAN DEL VIDEO:\n" + "\n".join(f"{k + 1}. [{x['rol']}] {x['idea']}" for k, x in enumerate(plan)) + "\n"
    if previas:
        p += "\nLO YA NARRADO (continúa sin repetir):\n" + " ".join(previas) + "\n"
    ultima = i == n - 1
    p += f"\nEscribe la escena {i + 1} de {n} ({plan[i]['rol']}): {plan[i]['idea']}\n\nREGLAS:\n"
    p += ("- texto: la narración, 1 o 2 oraciones habladas, entre 9 y 22 palabras, con ritmo. "
          "Escribe los números con letras ('seis', 'tres metros con cinco centímetros'), sin dígitos. "
          "Sin 'Pero ¿cómo...?' ni 'en resumen'.\n")
    p += ("- emocion: cómo debe leerse (asombro, intriga, energia, calma, humor, serio, emocion).\n"
          "- plantilla: la que mejor ILUSTRE esta escena: dato (hay una cifra), versus (contraste de dos cosas), "
          "lista (3 o 4 elementos), proceso (pasos o causa y efecto), orbita (un concepto con partes alrededor), "
          "lluvia (muchos elementos o celebración), pregunta (gancho con pregunta), dialogo (dos voces conversando; "
          "úsalo máximo una vez y solo si encaja), heroe (un solo objeto protagonista), cta (solo la última).\n"
          "- sujeto: UN emoji que represente lo que se dice (🐋 para una ballena). También valen: "
          "balon_futbol, balon_basket, aro, sol, nube, moneda.\n"
          "- titulo: texto grande en pantalla, máximo 4 palabras (para cta: frase de cierre).\n"
          "- etiqueta: 1 a 3 palabras en MAYÚSCULAS, como un letrero ('EL DATO').\n"
          "- camara y fx: elige lo que dé más fuerza a la escena.\n"
          "- numero, prefijo, sufijo: solo en dato (número real, prefijo '×' o sufijo ' km', '%').\n"
          "- items: en lista y proceso 3 o 4 elementos; en versus EXACTAMENTE 2; cada uno con sujeto (emoji) y texto de 1 a 3 palabras.\n"
          "- satelites: en orbita, 4 a 6 emojis.\n"
          "- personajes y lineas: en dialogo, 2 emojis y 2 a 4 líneas alternando A y B, cortas.\n")
    if usadas:
        p += f"- Plantillas ya usadas: {', '.join(usadas)}. No repitas la última ({usadas[-1]}) y busca variedad.\n"
    if i == 0:
        p += "- Es el GANCHO: abre con un dato o contraste fuerte. Plantilla recomendada: dato, pregunta o heroe.\n"
    if ultima:
        p += "- Es la ÚLTIMA: plantilla cta; texto cierra la idea y titulo es una invitación corta.\n"
    return p


def validar(texto: str) -> list:
    err, n = [], len(texto.split())
    if n < 7:
        err.append(f"tiene {n} palabras y necesito entre 9 y 22")
    if n > 28:
        err.append(f"tiene {n} palabras; acórtala a 22 como máximo")
    if gg.MOJIBAKE.search(texto):
        err.append("tiene caracteres corruptos")
    if gg.PLACEHOLDER.search(texto):
        err.append("tiene marcadores o notas entre corchetes")
    if gg.MULETILLAS.search(texto):
        err.append("usa una muletilla prohibida")
    if gg.PALABRA_REPETIDA.search(texto):
        err.append("repite una palabra seguida")
    if re.search(r"\d", texto):
        err.append("tiene dígitos; escribe los números con letras")
    return err


def texto_de(r: dict) -> str:
    if r.get("plantilla") == "dialogo":
        ls = [str(l.get("texto", "")) for l in (r.get("lineas") or []) if isinstance(l, dict)]
        if len(ls) >= 2:
            return gg.limpiar_narracion(" ".join(x.strip() for x in ls if x.strip()))
    return gg.limpiar_narracion(str(r.get("texto", "")))


def generar_escena(tema, hechos, plan, i, previas, usadas, mundo, n, sistema, intentos=4):
    base = [{"role": "system", "content": sistema},
            {"role": "user", "content": prompt_escena(tema, hechos, plan, i, previas, usadas, mundo, n)}]
    msgs, mejor = list(base), None
    for k in range(1, intentos + 1):
        r = llamar_json(msgs, SCHEMA_ESCENA, 0.8 if k == 1 else 0.6)
        if not r:
            print(f"  escena {i + 1} intento {k}/{intentos}: respuesta vacía o rota", file=sys.stderr)
            continue
        txt = texto_de(r)
        err = validar(txt)
        print(f"  escena {i + 1} intento {k}/{intentos}: {len(txt.split())} palabras · {r.get('plantilla')} · "
              f"{'OK' if not err else str(len(err)) + ' problema(s)'}", file=sys.stderr)
        gg.registrar_debug(f"escena {i + 1} intento {k}", f"{json.dumps(r, ensure_ascii=False)}\nERRORES: {err}")
        if mejor is None or len(err) < len(mejor[2]):
            mejor = (r, txt, err)
        if not err:
            break
        msgs = base + [{"role": "assistant", "content": json.dumps(r, ensure_ascii=False)},
                       {"role": "user", "content": "Corrige la narración: " + "; ".join(err) + ". Devuelve el JSON completo."}]
    if not mejor or len(mejor[1].split()) < 6:
        raise RuntimeError(f"La escena {i + 1} salió vacía tras {intentos} intentos (mira {gg.DEBUG_LOG.name}).")
    return mejor[0], mejor[1]


def items_ok(lista, mundo, i, minimo, maximo):
    out = []
    for k, it in enumerate(lista or []):
        if isinstance(it, dict) and str(it.get("texto", "")).strip():
            out.append({"sujeto": sujeto_ok(it.get("sujeto"), mundo, i + k), "texto": corto(it["texto"], 22)})
    return out[:maximo] if len(out) >= minimo else []


def movimiento(sujeto: str, emocion: str, i: int) -> str:
    if sujeto in ("balon_futbol", "balon_basket", "⚽", "🏀"):
        return ["cruzar", "rebotar", "caer"][i % 3]
    return {"asombro": "latir", "energia": "rebotar", "emocion": "rebotar", "calma": "flotar",
            "intriga": "girar", "humor": "rebotar", "serio": "flotar"}.get(emocion, "flotar")


def armar_visual(r, plantilla, texto, mundo, i, emocion):
    suj = sujeto_ok(r.get("sujeto"), mundo, i)
    titulo = corto(r.get("titulo"), 28)
    if plantilla == "cta":
        return {"tipo": "cta", "texto": titulo or "¡Sígueme!", "boton": "Seguir", "sujeto": suj}
    if plantilla == "dato":
        num = a_numero(r.get("numero"))
        if num is not None:
            suf = corto(r.get("sufijo"), 8)
            if suf and suf[0].isalpha():
                suf = " " + suf
            return {"tipo": "dato", "numero": num, "prefijo": corto(r.get("prefijo"), 3), "sufijo": suf,
                    "etiqueta": titulo or corto(texto, 30), "sujeto": suj}
        plantilla = "heroe"
    if plantilla == "versus":
        it = items_ok(r.get("items"), mundo, i, 2, 2)
        if it:
            return {"tipo": "versus", "izq": it[0], "der": it[1]}
        plantilla = "heroe"
    if plantilla in ("lista", "proceso"):
        it = items_ok(r.get("items"), mundo, i, 2, 4)
        if it:
            return {"tipo": "lista", "items": it} if plantilla == "lista" else {"tipo": "proceso", "pasos": it}
        plantilla = "heroe"
    if plantilla == "orbita":
        sats = [s.strip() for s in (r.get("satelites") or []) if es_emoji(s)][:6]
        for e in EMOJIS_MUNDO.get(mundo, EMOJIS_MUNDO["abstracto"]):
            if len(sats) >= 4:
                break
            if e not in sats and e != suj:
                sats.append(e)
        return {"tipo": "orbita", "centro": suj, "satelites": sats, "titulo": titulo}
    if plantilla == "lluvia":
        return {"tipo": "lluvia", "sujeto": suj, "titulo": titulo or "¡WOW!", "cantidad": 24}
    if plantilla == "pregunta":
        primera = next((o for o in re.split(r"(?<=[.!?…])\s+", texto) if "?" in o), "")
        return {"tipo": "pregunta", "texto": corto(titulo if "?" in titulo else (primera or titulo or texto), 48), "sujeto": suj}
    if plantilla == "dialogo":
        ls = [{"quien": l["quien"] if l.get("quien") in ("A", "B") else ("A" if k % 2 == 0 else "B"), "texto": corto(l["texto"], 60)}
              for k, l in enumerate(r.get("lineas") or []) if isinstance(l, dict) and str(l.get("texto", "")).strip()][:4]
        pers = [p.strip() for p in (r.get("personajes") or []) if es_emoji(p)][:2]
        while len(pers) < 2:
            pers.append(["🧑", "👩"][len(pers)])
        if len(ls) >= 2:
            return {"tipo": "dialogo", "personajes": pers, "lineas": ls}
    v = {"tipo": "heroe", "sujeto": suj, "movimiento": movimiento(suj, emocion, i)}
    if titulo:
        v["titulo"] = titulo
    return v


def crear_guion(tema: str, n: int = 10, hechos_manual: str = "", modelo: str = "") -> dict:
    if modelo:
        gg.MODELO = modelo
    mundo = elegir_mundo(tema)
    print(f"Mundo visual: {mundo}", file=sys.stderr)
    hechos = hechos_manual.strip() or buscar_hechos(tema)
    print(f"Hechos de apoyo: {len(hechos)} caracteres", file=sys.stderr)
    sistema = gg.SISTEMA + " " + TONOS.get(mundo, TONOS["abstracto"])

    plan_txt = gg.llamar([{"role": "system", "content": sistema},
                          {"role": "user", "content": gg.prompt_plan(tema, n, hechos)}], None, 0.6)
    gg.registrar_debug("PLAN", plan_txt)
    titulo, _ingles, plan = gg.parsear_plan(plan_txt, tema, n)

    escenas, previas, usadas, cam_prev = [], [], [], ""
    for i in range(n):
        r, txt = generar_escena(tema, hechos, plan, i, previas, usadas, mundo, n, sistema)
        plantilla = "cta" if i == n - 1 else r.get("plantilla", "heroe")
        if plantilla == "cta" and i != n - 1:
            plantilla = "heroe"
        if plantilla == "dialogo" and "dialogo" in usadas:
            plantilla = "heroe"
        emocion = r.get("emocion") if r.get("emocion") in EMOCIONES else "serio"
        visual = armar_visual(r, plantilla, txt, mundo, i, emocion)
        camara = r.get("camara") if r.get("camara") in CAMARAS else CAMARAS[i % 5]
        if camara == cam_prev:
            camara = CAMARAS[(CAMARAS.index(camara) + 1) % len(CAMARAS)]
        cam_prev = camara
        etiqueta = corto(r.get("etiqueta"), 22).upper() or corto(plan[i]["etiqueta"], 22)
        escenas.append({
            "texto": txt, "emocion": emocion, "etiqueta": etiqueta, "camara": camara,
            "fx": r.get("fx") if r.get("fx") in FX else "ninguno", "visual": visual,
        })
        usadas.append(visual["tipo"])
        previas.append(txt)
    guion = {"version": 2, "tema": tema, "titulo": titulo, "mundo": mundo, "escenas": escenas}
    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text(json.dumps(guion, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Guion OK: {len(escenas)} escenas · mundo {mundo} · plantillas: {', '.join(usadas)}")
    return guion


def leer_hechos(arg: str) -> str:
    if not arg:
        return ""
    p = Path(arg)
    return p.read_text(encoding="utf-8") if p.exists() else arg


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("tema")
    ap.add_argument("--escenas", type=int, default=10)
    ap.add_argument("--hechos", default="", help="texto o ruta de un .txt con hechos verificados del tema")
    ap.add_argument("--modelo", default="")
    a = ap.parse_args()
    try:
        crear_guion(a.tema, a.escenas, leer_hechos(a.hechos), a.modelo)
    except Exception:
        gg.DEBUG_LOG.write_text("\n\n".join(gg.DEBUG), encoding="utf-8")
        print(f"\nDetalle de lo que respondió el modelo: {gg.DEBUG_LOG}", file=sys.stderr)
        raise


if __name__ == "__main__":
    main()