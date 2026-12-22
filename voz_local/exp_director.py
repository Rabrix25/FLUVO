# -*- coding: utf-8 -*-
"""FLUVO · Director de escenas: decide QUÉ SE VE en cada frase, para cualquier tema.

1) Intenta con la IA local (Ollama) eligiendo de un catálogo de animaciones.
2) Valida lo que contestó la IA y, si algo viene mal, lo repara con reglas.
3) Si la IA no responde, usa solo reglas (siempre funciona, sin internet).
"""
import json
import re
import unicodedata
import urllib.request

OLLAMA_URL = "http://localhost:11434/api/chat"

GENERALES = ["emoji_pop", "numero", "lista", "versus", "titulo_cinetico", "linea_tiempo"]
PACKS = {"futbol": ["estadio", "gol", "tactica"], "baloncesto": ["tiro", "cancha"],
         "oceano": ["ballenas", "profundidad", "cardumen"], "general": GENERALES}
TODAS = [f"{p}/{e}" for p, es in PACKS.items() for e in es]
TONOS = ["calido", "frio", "neon", "verde", "oscuro", "dorado", "rojo"]
EMOCIONES = ["neutro", "epico", "energia", "calma", "misterio", "pregunta"]


def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", str(s).lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]", " ", s)


def oraciones(texto: str) -> list:
    partes = re.split(r"(?<=[.!?…])\s+(?=[¿¡\"“A-ZÁÉÍÓÚÑ0-9])", texto.strip())
    return [p.strip() for p in partes if p.strip()]


# ---------------- diccionario palabra -> emoji (prefijo; "=" = palabra exacta) ----------------
_E = """futbol ⚽|balon ⚽|=gol ⚽|portero 🧤|estadio 🏟️|mundial 🏆|copa 🏆|trofeo 🏆|campeon 🏆|medalla 🏅|baloncesto 🏀|basquet 🏀|canasta 🏀|tenis 🎾|beisbol ⚾|natacion 🏊|ciclis 🚴|correr 🏃|atleta 🏃|boxeo 🥊|deporte 🏅
pizza 🍕|hamburguesa 🍔|pasta 🍝|queso 🧀|tomate 🍅|albahaca 🌿|=pan 🍞|=panes 🍞|arroz 🍚|carne 🥩|pollo 🍗|pescado 🐟|huevo 🥚|ensalada 🥗|fruta 🍎|manzana 🍎|platano 🍌|banano 🍌|naranja 🍊|limon 🍋|fresa 🍓|uva 🍇|chocolate 🍫|cafe ☕|helado 🍦|pastel 🍰|torta 🎂|galleta 🍪|dulce 🍬|azucar 🍬|=sal 🧂|aceite 🌿|vino 🍷|cerveza 🍺|=agua 💧|leche 🥛|sopa 🍲|taco 🌮|sushi 🍣|cocin 🍳|receta 📖|comida 🍽️|ingrediente 🥘|hambre 🍽️|rapid ⚡|barat 💰|delici 😋|sabros 😋|calient 🔥|frio 🥶
videojuego 🎮|consola 🎮|=juego 🎮|=juegos 🎮|arcade 🕹️|computador 💻|computadora 💻|ordenador 💻|internet 🌐|telefono 📱|celular 📱|robot 🤖|inteligencia 🧠|cerebro 🧠|codigo ⌨️|programa ⌨️|=datos 📊|nube ☁️|bateria 🔋|energia ⚡|electric ⚡|tecnolog 🔧|pantalla 🖥️
perro 🐶|gato 🐱|caballo 🐴|leon 🦁|tigre 🐯|elefante 🐘|aguila 🦅|=ave 🐦|pajaro 🐦|abeja 🐝|mariposa 🦋|serpiente 🐍|tiburon 🦈|ballena 🐋|delfin 🐬|pulpo 🐙|=pez 🐟|=peces 🐟|oceano 🌊|=mar 🌊|playa 🏖️|montana ⛰️|volcan 🌋|bosque 🌲|arbol 🌳|flor 🌸|planta 🌱|selva 🌴|desierto 🏜️|nieve ❄️|lluvia 🌧️|tormenta ⛈️|=sol ☀️|luna 🌙|estrella ⭐|cielo 🌤️|planeta 🪐|=tierra 🌍|espacio 🚀|cohete 🚀|galaxia 🌌|fuego 🔥|hielo 🧊|animal 🐾|naturaleza 🌿
corazon ❤️|=amor ❤️|familia 👨‍👩‍👧|=nino 🧒|=ninos 🧒|bebe 👶|medico 🩺|salud 💊|medicina 💊|hospital 🏥|=sueno 😴|dormir 😴|ejercicio 💪|musculo 💪|=ojo 👀|=ojos 👀
dinero 💰|millon 💰|precio 💵|banco 🏦|empresa 🏢|negocio 💼|trabajo 💼|=oro 💰|mercado 🛒|compra 🛒
historia 📜|antigu 🏛️|=roma 🏛️|romano 🏛️|griego 🏛️|=rey 👑|=reina 👑|imperio 👑|guerra ⚔️|batalla ⚔️|castillo 🏰|libro 📖|escuela 🏫|universidad 🎓|ciencia 🔬|experimento 🧪|quimic 🧪|laboratorio 🧪|=mapa 🗺️|viaje ✈️|avion ✈️|barco 🚢|=tren 🚆|=carro 🚗|=coche 🚗|=moto 🏍️|bicicleta 🚲|ciudad 🏙️|=casa 🏠|musica 🎵|cancion 🎵|guitarra 🎸|pelicula 🎬|=cine 🎬|=arte 🎨|pintura 🎨|foto 📷|reloj ⏰|=tiempo ⏳|=miedo 😱|fantasma 👻|terror 😱|misterio 🕵️|secreto 🤫|=idea 💡|=luz 💡|bomba 💣|=mundo 🌍|=pais 🗺️|bandera 🚩
italia 🗺️|espana 🗺️|mexico 🗺️|colombia 🗺️|brasil 🗺️|argentina 🗺️|uruguay 🗺️|inglaterra 🗺️|londres 🗺️|francia 🗺️|alemania 🗺️|japon 🗺️|china 🗺️"""
EMOJIS = []
for tok in re.split(r"[|\n]", _E):
    tok = tok.strip()
    if tok:
        k, e = tok.split(" ", 1)
        EMOJIS.append((k, e.strip()))


def buscar_emojis(texto: str, maximo: int = 6) -> list:
    out = []
    for w in norm(texto).split():
        for k, e in EMOJIS:
            ok = (w == k[1:]) if k.startswith("=") else w.startswith(k)
            if ok:
                if e not in out:
                    out.append(e)
                break
        if len(out) >= maximo:
            break
    return out


def es_emoji(s) -> bool:
    s = str(s).strip()
    return 0 < len(s) <= 12 and any(ord(c) >= 0x2190 for c in s) and not any(c.isalnum() and ord(c) < 0x250 for c in s)


# ---------------- tema -> pack de escenas y tono de color ----------------
PACK_KW = {
    "futbol": "futbol gol balon portero mundial estadio delantero fifa penal arbitro",
    "baloncesto": "baloncesto basquet nba canasta triple aro",
    "oceano": "oceano ballena tiburon delfin marino submarin profundidad orca pez peces mar coral",
}
TONO_KW = {
    "calido": "pizza comida cocina receta queso pan carne cafe pastel helado chocolate sabor",
    "neon": "videojuego juego consola arcade tecnolog internet robot inteligencia computador digital",
    "verde": "naturaleza planta bosque salud ejercicio animal selva ecolog verde",
    "dorado": "historia dinero rey imperio antigu oro riqueza roma griego",
    "oscuro": "espacio miedo misterio noche terror galaxia universo secreto",
    "rojo": "guerra sangre peligro volcan fuego",
    "frio": "ciencia hielo nieve agua invierno clima",
}


def _puntaje(texto: str, kw: str) -> int:
    ws = norm(texto).split()
    claves = kw.split()
    return sum(1 for w in ws if any(w.startswith(k) for k in claves))


def detectar_pack(texto: str):
    mejor, pts = None, 0
    for p, kw in PACK_KW.items():
        s = _puntaje(texto, kw)
        if s > pts:
            mejor, pts = p, s
    return mejor if pts >= 3 else None


def detectar_tono(texto: str):
    mejor, pts = None, 0
    for t, kw in TONO_KW.items():
        s = _puntaje(texto, kw)
        if s > pts:
            mejor, pts = t, s
    return mejor if pts >= 1 else None


TONO_EMO = {"epico": "dorado", "energia": "neon", "calma": "frio", "misterio": "oscuro", "pregunta": "verde", "neutro": "frio"}


def detectar_emocion(frase: str, i: int, n: int) -> str:
    f = norm(frase)
    if "?" in frase or "¿" in frase:
        return "pregunta"
    if "!" in frase:
        return "energia"
    if i == 0:
        return "epico"
    if any(w in f.split() for w in ("secreto", "nadie", "nunca", "oscur", "misterio", "mister", "oculto", "desaparec")):
        return "misterio"
    if any(w.startswith(("increi", "record", "gigant", "explot", "millon", "mejor", "imposible", "enorme")) for w in f.split()):
        return "energia"
    if any(w.startswith(("hace", "siglo", "antes", "origen", "histor", "durante")) for w in f.split()):
        return "calma"
    return ["neutro", "calma", "epico", "energia"][i % 4]


# ---------------- reglas ----------------
RE_ANIO = re.compile(r"\b(1[0-9]{3}|20[0-9]{2})\b")
RE_NUM = re.compile(r"\b\d[\d.,]*\b")


def _unidad_tras(frase: str, num: str) -> str:
    m = re.search(re.escape(num) + r"\s*(%|[A-Za-zÁÉÍÓÚáéíóúñÑ]+(?:\s+de\s+[A-Za-zÁÉÍÓÚáéíóúñ]+)?)", frase)
    if not m:
        return ""
    u = m.group(1).strip()
    return u[:16]


def cortar(s: str, n: int) -> str:
    s = str(s).strip()
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0].rstrip(",;:.")


def beat_reglas(frase, i, n, ctx, prev):
    """Devuelve {'escena': 'pack/escena', ...} usando solo reglas."""
    pack, tono_g = ctx.get("pack"), ctx.get("tono")
    emo = detectar_emocion(frase, i, n)
    tono = tono_g if (tono_g and i % 3 != 2) else TONO_EMO[emo]
    años = [a for a in RE_ANIO.findall(frase)
            if not re.search(r"\b" + a + r"\s+(anos|años|siglos|meses|dias|días|metros|km|kilometros|kilómetros|millones|personas|veces|minutos|horas|segundos)\b", frase, re.I)]
    nums = [m for m in RE_NUM.findall(frase) if m not in años]
    palabras = [w for w in re.findall(r"[A-Za-zÁÉÍÓÚáéíóúñÑ]+", frase)]
    emo_f = buscar_emojis(frase) or ctx.get("emojis_tema", [])[:3] or ["✨", "💡"]
    b = {"escena": "general/emoji_pop", "emocion": emo, "tono": tono, "emojis": emo_f}

    # 1) escenas del pack del tema (hook, cierre y alternando)
    if pack and (i == 0 or i == n - 1 or i % 2 == 0):
        f = norm(frase)
        opciones = PACKS[pack]
        if pack == "futbol":
            esc = "gol" if re.search(r"\bgol|disparo|penal|remate", f) else "tactica" if re.search(r"tactic|estrateg|posicion|pase", f) else "estadio"
        elif pack == "baloncesto":
            esc = "tiro" if re.search(r"triple|canasta|encest|tiro|aro", f) else "cancha"
        else:
            esc = "profundidad" if re.search(r"profund|metros|abismo", f) else "cardumen" if re.search(r"grupo|cardumen|banco|manada|circul", f) else "ballenas"
        if f"{pack}/{esc}" == prev:
            esc = [o for o in opciones if o != esc][0]
        b["escena"] = f"{pack}/{esc}"
        if esc == "profundidad":
            b["dato"], b["unidad"] = (nums[0] if nums else "2000"), "m"
        return b

    # 2) años y cifras
    if len(años) >= 2:
        items = []
        for a in años[:4]:
            resto = cortar(re.sub(r"\b" + a + r"\b", "", frase).strip(" ,.;:"), 26)
            items.append({"a": a, "b": resto or "Hito"})
        b.update(escena="general/linea_tiempo", items=items)
    elif len(años) == 1:
        b.update(escena="general/numero", dato=años[0], unidad="")
    elif nums:
        b.update(escena="general/numero", dato=nums[0], unidad=_unidad_tras(frase, nums[0]))
    else:
        # 3) enumeraciones: "a, b y c"
        partes = [p.strip(" .;:") for p in re.split(r",| y | e ", frase) if p.strip(" .;:")]
        if partes and len(partes[0].split()) > 2:
            partes[0] = " ".join(partes[0].split()[-2:])
        cortas = [p for p in partes if 1 <= len(p.split()) <= 4]
        if len(partes) >= 3 and len(cortas) >= 3:
            items = []
            for p in cortas[-4:]:
                em = buscar_emojis(p, 1)
                items.append({"a": em[0] if em else "✅", "b": cortar(p[0].upper() + p[1:], 22)})
            b.update(escena="general/lista", items=items)
        # 4) comparación
        elif re.search(r"\b(vs|contra|frente a|mejor que|diferencia)\b", norm(frase)) and len(emo_f) >= 2:
            b.update(escena="general/versus", items=[{"a": emo_f[0], "b": ""}, {"a": emo_f[1], "b": ""}])
        # 5) frase corta de impacto
        elif len(palabras) <= 7 and emo in ("misterio", "epico", "energia"):
            claves = sorted(set(w for w in palabras if len(w) > 3), key=lambda w: -len(w))[:3] or palabras[:2]
            orden = [w for w in palabras if w in claves]
            b.update(escena="general/titulo_cinetico", items=[{"a": w.upper(), "b": ""} for w in orden[:3]])
    if b["escena"] == prev:  # no repetir la misma animación dos veces seguidas
        b.pop("dato", None); b.pop("unidad", None)
        b.update(escena="general/titulo_cinetico", items=[{"a": w.upper(), "b": ""} for w in
                 sorted(set(w for w in palabras if len(w) > 3), key=lambda w: -len(w))[:2] or ["¡MIRA!"]])
    return b


# ---------------- validación de lo que contesta la IA ----------------
def validar(b, frase, i, n, ctx, prev):
    """Convierte la respuesta de la IA en un beat válido; si algo falla, usa reglas."""
    if not isinstance(b, dict):
        return beat_reglas(frase, i, n, ctx, prev)
    esc = str(b.get("escena", "")).strip()
    if esc not in TODAS:
        return beat_reglas(frase, i, n, ctx, prev)
    pack = esc.split("/")[0]
    if pack != "general" and pack != ctx.get("pack"):
        return beat_reglas(frase, i, n, ctx, prev)
    if esc == prev:
        return beat_reglas(frase, i, n, ctx, prev)
    emo = b.get("emocion") if b.get("emocion") in EMOCIONES else detectar_emocion(frase, i, n)
    tono = b.get("tono") if b.get("tono") in TONOS else (ctx.get("tono") or TONO_EMO[emo])
    out = {"escena": esc, "emocion": emo, "tono": tono}
    et = str(b.get("etiqueta") or "").strip().upper()
    if et:
        out["etiqueta"] = cortar(et, 24)
    items = [x for x in (b.get("items") or []) if isinstance(x, dict) and str(x.get("a", "")).strip()]
    emos = [e for e in (b.get("emojis") or []) if es_emoji(e)]
    dato, unidad = str(b.get("dato") or "").strip(), str(b.get("unidad") or "").strip()
    nombre = esc.split("/")[1]
    if nombre == "emoji_pop":
        out["emojis"] = (emos or buscar_emojis(frase) or ["✨"])[:6]
    elif nombre == "numero":
        if not re.fullmatch(r"\d[\d.,]*", dato):
            return beat_reglas(frase, i, n, ctx, prev)
        out["dato"], out["unidad"] = dato, cortar(unidad, 16)
    elif nombre == "lista":
        if len(items) < 2:
            return beat_reglas(frase, i, n, ctx, prev)
        out["items"] = [{"a": x["a"] if es_emoji(x["a"]) else (buscar_emojis(str(x.get("b", "")), 1) or ["✅"])[0],
                         "b": cortar(str(x.get("b", x["a"])), 22)} for x in items[:5]]
    elif nombre == "versus":
        if len(items) < 2:
            return beat_reglas(frase, i, n, ctx, prev)
        out["items"] = [{"a": x["a"] if es_emoji(x["a"]) else (buscar_emojis(str(x.get("b", "")), 1) or ["❓"])[0],
                         "b": cortar(str(x.get("b", "")), 14)} for x in items[:2]]
    elif nombre == "titulo_cinetico":
        if not items:
            return beat_reglas(frase, i, n, ctx, prev)
        out["items"] = [{"a": cortar(str(x["a"]).upper(), 16), "b": ""} for x in items[:4]]
    elif nombre == "linea_tiempo":
        if len(items) < 2:
            return beat_reglas(frase, i, n, ctx, prev)
        out["items"] = [{"a": cortar(str(x["a"]), 6), "b": cortar(str(x.get("b", "")), 26)} for x in items[:4]]
    elif nombre == "profundidad":
        out["dato"], out["unidad"] = (dato if re.fullmatch(r"\d[\d.,]*", dato) else "2000"), "m"
    return out


# ---------------- IA (Ollama) ----------------
def _schema(n):
    return {"type": "object", "properties": {"beats": {"type": "array", "minItems": n, "maxItems": n, "items": {
        "type": "object", "properties": {
            "escena": {"type": "string", "enum": TODAS}, "emocion": {"type": "string", "enum": EMOCIONES},
            "tono": {"type": "string", "enum": TONOS}, "etiqueta": {"type": "string"},
            "dato": {"type": "string"}, "unidad": {"type": "string"},
            "emojis": {"type": "array", "items": {"type": "string"}, "maxItems": 6},
            "items": {"type": "array", "maxItems": 5, "items": {"type": "object", "properties": {
                "a": {"type": "string"}, "b": {"type": "string"}}, "required": ["a", "b"]}}},
        "required": ["escena", "emocion", "tono", "etiqueta", "dato", "unidad", "emojis", "items"]}}},
        "required": ["beats"]}


SISTEMA = ("Eres director de arte de videos verticales virales. Para CADA frase del guion eliges la animación "
           "que mejor la ilustra. Responde solo JSON.")


def _prompt(tema, frases, pack):
    catalogo = ("general/emoji_pop: una idea u objeto (emojis = 1 a 6 emojis relacionados con la frase; el primero es el protagonista).\n"
                "general/numero: hay una cifra o un año (dato = la cifra tal cual, unidad = qué mide, ej. 'años', 'millones').\n"
                "general/lista: se enumeran 2 a 5 cosas (items: a = un emoji, b = palabra corta).\n"
                "general/versus: se comparan dos cosas (items: 2, a = emoji, b = nombre corto).\n"
                "general/titulo_cinetico: frase corta de impacto (items: a = palabra clave en mayúsculas, 1 a 3).\n"
                "general/linea_tiempo: varias fechas en una frase (items: a = año, b = hecho corto).\n")
    if pack:
        catalogo += f"{pack}/...: animaciones propias del tema, opciones: {', '.join(PACKS[pack])}.\n"
    num = "\n".join(f"{k + 1}. {f}" for k, f in enumerate(frases))
    return (f"Tema del video: {tema}\n\nANIMACIONES DISPONIBLES:\n{catalogo}\n"
            "REGLAS: no repitas la misma animación dos frases seguidas; varía; usa 'numero' cuando haya cifras; "
            "emojis siempre relacionados con la frase; etiqueta = 2 a 4 palabras en mayúsculas o vacía; "
            "campos que no uses van vacíos (\"\" o []). tono: calido, frio, neon, verde, oscuro, dorado o rojo según el tema.\n\n"
            f"FRASES (devuelve exactamente {len(frases)} beats, en orden):\n{num}")


def beats_ia(tema, frases, ctx, modelo="qwen2.5:7b", timeout=240):
    """Pide a Ollama una lista de beats (uno por frase). Devuelve lista o None si falla."""
    payload = {"model": modelo, "stream": False, "format": _schema(len(frases)),
               "options": {"temperature": 0.4, "num_ctx": 8192},
               "messages": [{"role": "system", "content": SISTEMA},
                            {"role": "user", "content": _prompt(tema, frases, ctx.get("pack"))}]}
    try:
        req = urllib.request.Request(OLLAMA_URL, data=json.dumps(payload).encode("utf-8"),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.loads(json.loads(r.read().decode("utf-8"))["message"]["content"])
        beats = data.get("beats")
        return beats if isinstance(beats, list) else None
    except Exception as ex:
        print(f"   [director] la IA no respondió ({type(ex).__name__}); uso reglas.")
        return None


def dirigir(tema, frases, ctx, usar_ia=True, modelo="qwen2.5:7b", crudo=None):
    """frases -> lista de beats válidos. `crudo` permite inyectar la respuesta de la IA (pruebas)."""
    crudo = crudo if crudo is not None else (beats_ia(tema, frases, ctx, modelo) if usar_ia else None)
    n, out, prev = len(frases), [], ""
    for i, fr in enumerate(frases):
        raw = crudo[i] if crudo and i < len(crudo) else None
        b = validar(raw, fr, i, n, ctx, prev) if raw is not None else beat_reglas(fr, i, n, ctx, prev)
        out.append(b)
        prev = b["escena"]
    return out


def contexto_tema(tema, textos):
    todo = tema + " " + " ".join(textos)
    return {"pack": detectar_pack(todo), "tono": detectar_tono(todo), "emojis_tema": buscar_emojis(tema + " " + todo, 6)}
