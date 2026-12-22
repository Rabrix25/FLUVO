# -*- coding: utf-8 -*-
"""FLUVO · Director de escenas: decide QUÉ SE VE en cada frase, para cualquier tema.

1) Intenta con el proveedor LLM configurado (Ollama por defecto) eligiendo del catálogo.
2) Valida lo que contestó la IA (incluidas cifras y textos) y repara con reglas.
3) Si la IA no responde, usa reglas locales (siempre funciona, sin internet).
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import llm_cliente  # noqa: E402

GENERALES = ["emoji_pop", "tarjeta", "iconos", "numero", "lista", "versus", "titulo_cinetico", "linea_tiempo"]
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
_E2 = """craneo 🦴|hueso 🦴|corteza 🧠|lobulo 🧠|frontal 🧠|neurona ⚡|nervio ⚡|sinapsis ⚡|conexion 🔗|conexiones 🔗|pulso 💓|latido 💓|respiracion 💨|pulmon 🫁|recuerdo 💭|recuerdos 💭|memoria 🧩|conciencia 💡|experiencia 🌱|crecimiento 📈|crecer 🌱|adulto 🧑|proteger 🛡️|protege 🛡️|piel 🩹|coleccionista 🗃️|habitacion 🚪|funcion ⚙️|funciones ⚙️|vital ❤️|vitales ❤️|planificar 🗺️|planifica 🗺️|controlar 🎛️|controlas 🎛️|evolucionar 🔄|evoluciona 🔄|cambiar 🔄|cambia 🔄|estable ⚖️|lenguaje 💬|atencion 🎯|atención 🎯|hablar 🗣️|escuchar 👂|oir 👂|oír 👂|mirar 👀|aprender 📚|estudiar 📚|crear 🎨|construir 🏗️|romper 💥|caer 🍂|subir ⬆️|bajar ⬇️|fuerte 💪|debil 🍃|débil 🍃"""
EMOJIS = []
for tok in re.split(r"[|\n]", _E + "\n" + _E2):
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


_RE_EMOJI = re.compile(
    r"^(?:[\U0001F000-\U0001FAFF\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF\u2190-\u21FF]"
    r"|[\uFE0F\u200D\u20E3\U0001F3FB-\U0001F3FF])+$"
)


def es_emoji(s) -> bool:
    s = str(s).strip()
    return (
        0 < len(s) <= 16
        and bool(_RE_EMOJI.fullmatch(s))
        and any(ord(c) >= 0x2300 for c in s)
        and not any(
            0x2E80 <= ord(c) <= 0x9FFF
            or 0xAC00 <= ord(c) <= 0xD7AF
            or 0x3040 <= ord(c) <= 0x30FF
            for c in s
        )
    )


FUNC = set((
    "de del la las el los un una unos unas que con por para y o a al en su sus se como sin e u ni lo "
    "es son era fueron fue ser esta este esto ese esa eso alla alli donde cuando mientras porque aunque pero "
    "si no te tu tus mi mis muy mas ya todo toda todos todas hay ha han sera seria"
).split())
CONECTORES = ("así que", "aunque", "pero", "porque", "cuando", "mientras", "entonces", "además", "también", "como", "si ")
ARTICULOS = ("el ", "la ", "los ", "las ", "un ", "una ", "unos ", "unas ")
RE_ANIO = re.compile(r"\b(1[0-9]{3}|20[0-9]{2})\b")
RE_NUM = re.compile(r"\b\d[\d.,]*\b")
UNIDADES_ANIO = r"anos|años|siglos|meses|dias|días|metros|km|kilometros|kilómetros|millones|personas|veces|minutos|horas|segundos|gramos|g|kg"


def palabras_clave(frase: str, maximo: int = 3) -> list:
    out, vistos = [], set()
    for w in re.findall(r"[A-Za-zÁÉÍÓÚÜáéíóúüñÑ0-9]+", frase):
        n = norm(w)
        if len(n) < 4 or n in FUNC or n in vistos:
            continue
        vistos.add(n)
        out.append(w)
    return out[:maximo]


def _canon_num(s: str) -> str:
    return re.sub(r"(?<=\d)[.,](?=\d{3}(?:\D|$))", "", str(s)).strip(".,")


def dato_en_frase(dato: str, frase: str) -> bool:
    if not re.fullmatch(r"\d[\d.,]*", str(dato)):
        return False
    return any(_canon_num(dato) == _canon_num(n) for n in RE_NUM.findall(frase))


def datos_numericos(frase: str):
    anios = [a for a in RE_ANIO.findall(frase)
             if not re.search(r"\b" + a + r"\s+(" + UNIDADES_ANIO + r")\b", frase, re.I)]
    nums = [m.strip(".,") for m in RE_NUM.findall(frase) if m.strip(".,") not in anios]
    return anios, nums


def _limpiar_item(s: str) -> str:
    s = " ".join(str(s).strip(" .;:¡!¿?\"“”").split())
    cambio = True
    while cambio and s:
        cambio = False
        low = s.lower()
        for c in CONECTORES:
            if low.startswith(c + " "):
                s = s[len(c):].strip(" .;:¡!¿?")
                cambio = True
                break
        if cambio:
            continue
        for a in ARTICULOS:
            if low.startswith(a):
                s = s[len(a):].strip(" .;:¡!¿?")
                cambio = True
                break
    ws = s.split()
    if not (1 <= len(ws) <= 3):
        return ""
    toks = [norm(w) for w in ws]
    if not toks[0] or toks[0] in FUNC or toks[-1] in FUNC or toks[0] in ("y", "e", "o", "u"):
        return ""
    if any(t in ("que", "como", "aunque", "porque", "cuando", "mientras", "donde", "cual") for t in toks):
        return ""
    return s


def item_en_frase(txt: str, frase: str) -> str:
    limpio = _limpiar_item(txt)
    if not limpio:
        return ""
    tf = {norm(w) for w in frase.split()}
    return limpio if all(norm(w) in tf for w in limpio.split()) else ""


def items_lista(frase: str) -> list:
    cola = frase.split(":", 1)[1] if ":" in frase else frase
    partes = re.split(r"[,;]|\s+y\s+|\s+e\s+", cola)
    out, vistos = [], set()
    for p in partes:
        if len(p.split()) > 4:
            continue
        it = _limpiar_item(p)
        n = norm(it)
        if it and n not in vistos:
            vistos.add(n)
            out.append(it)
    return out if len(out) >= 3 else []


def _elegir_emojis(frase: str, ctx: dict, emoji_prev: str = "", maximo: int = 6) -> list:
    pool, vistos = [], set()
    propios = buscar_emojis(frase, maximo)
    base = propios if propios else ["✨", "💡", "🎯", "🔎", "🧩", "🌍"]
    tema = [e for e in (ctx.get("emojis_tema") or []) if es_emoji(e)]
    for e in base + tema:
        if e and es_emoji(e) and e not in vistos:
            vistos.add(e)
            pool.append(e)
    if not pool:
        pool = ["✨", "💡", "🎯", "🔎", "🧩", "🌍"]
    if emoji_prev and pool and pool[0] == emoji_prev:
        resto = [e for e in pool[1:] if e != emoji_prev]
        pool = resto + [e for e in ("✨", "💡", "🎯", "🔎", "🧩", "🌍") if e not in resto and e != emoji_prev]
    return pool[:maximo]


def _emoji_tarjeta(texto: str, frase: str, emoji_prev: str = "") -> str:
    candidatos = buscar_emojis(texto, 3) + [e for e in buscar_emojis(frase, 3) if e not in buscar_emojis(texto, 3)]
    candidatos += [e for e in ("✨", "💡", "🔎") if e not in candidatos]
    for e in candidatos:
        if e != emoji_prev:
            return e
    return candidatos[0] if candidatos else "✨"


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
def _unidad_tras(frase: str, num: str) -> str:
    m = re.search(re.escape(num) + r"\s*(%|[A-Za-zÁÉÍÓÚáéíóúñÑ]+(?:\s+de\s+[A-Za-zÁÉÍÓÚáéíóúñ]+)?)", frase)
    if not m:
        return ""
    u = m.group(1).strip()
    if u and norm(u).split()[0] in ("y", "o", "e", "u", "a", "al", "en", "con", "por", "para", "que", "como", "pero"):
        return ""
    return u[:16]


def cortar(s: str, n: int) -> str:
    s = str(s).strip()
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0].rstrip(",;:.")


def beat_reglas(frase, i, n, ctx, prev, evitar=None):
    """Devuelve {'escena': 'pack/escena', ...} usando solo reglas y texto literal."""
    evitar = set(evitar or [])
    pack, tono_g = ctx.get("pack"), ctx.get("tono")
    emo = detectar_emocion(frase, i, n)
    tono = tono_g if (tono_g and i % 3 != 2) else TONO_EMO[emo]
    anios, nums = datos_numericos(frase)
    claves = palabras_clave(frase, 3)
    emo_f = _elegir_emojis(frase, ctx, ctx.get("ultimo_emoji", ""))
    b = {"escena": "general/emoji_pop", "emocion": emo, "tono": tono, "emojis": emo_f}

    if pack and (i == 0 or i == n - 1 or i % 3 == 0):
        f, opciones = norm(frase), PACKS[pack]
        if pack == "futbol":
            esc = "gol" if re.search(r"\bgol|disparo|penal|remate", f) else "tactica" if re.search(r"tactic|estrateg|posicion|pase", f) else "estadio"
        elif pack == "baloncesto":
            esc = "tiro" if re.search(r"triple|canasta|encest|tiro|aro", f) else "cancha"
        else:
            esc = "profundidad" if re.search(r"profund|metros|abismo", f) else "cardumen" if re.search(r"grupo|cardumen|banco|manada|circul", f) else "ballenas"
        if f"{pack}/{esc}" == prev:
            esc = next((o for o in opciones if f"{pack}/{o}" != prev), esc)
        b["escena"] = f"{pack}/{esc}"
        if esc == "profundidad" and nums:
            b["dato"], b["unidad"] = nums[0], "m"
        return b

    if len(anios) >= 2:
        items = []
        for a in anios[:4]:
            resto = re.sub(r"\b" + re.escape(a) + r"\b", "", frase)
            items.append({"a": a, "b": cortar(" ".join(palabras_clave(resto, 2)), 26)})
        b.update(escena="general/linea_tiempo", items=items)
    elif len(anios) == 1:
        b.update(escena="general/numero", dato=anios[0], unidad="")
    elif nums:
        b.update(escena="general/numero", dato=nums[0], unidad=_unidad_tras(frase, nums[0]))
    else:
        items = items_lista(frase)
        if len(items) >= 3:
            b.update(escena="general/lista", items=[
                {"a": (buscar_emojis(it, 1) or ["🔹"])[0], "b": cortar(it, 22)} for it in items[:4]
            ])
        elif re.search(r"\b(vs|contra|frente a|mejor que|diferencia)\b", norm(frase)) and len(emo_f) >= 2:
            b.update(escena="general/versus", items=[{"a": emo_f[0], "b": ""}, {"a": emo_f[1], "b": ""}])
        elif len(frase.split()) <= 7 and emo in ("misterio", "epico", "energia") and claves:
            b.update(escena="general/titulo_cinetico", items=[{"a": w.upper(), "b": ""} for w in claves])
        elif i % 3 == 1 and claves:
            b.update(escena="general/tarjeta", items=[{"a": claves[0].upper(), "b": _emoji_tarjeta(claves[0], frase, ctx.get("ultimo_emoji", ""))}])
        elif i % 3 == 2 and len(emo_f) >= 2:
            b.update(escena="general/iconos", items=[
                {"a": e, "b": (claves[k].upper() if k < len(claves) else "")} for k, e in enumerate(emo_f[:4])
            ])
    prohibidos = set(evitar)
    if prev:
        prohibidos.add(prev)
    if b["escena"] in prohibidos:
        orden = ("general/emoji_pop", "general/tarjeta", "general/iconos", "general/titulo_cinetico")
        inicio = i % len(orden)
        for alt in orden[inicio:] + orden[:inicio]:
            if alt in prohibidos:
                continue
            if alt == "general/tarjeta" and not claves:
                continue
            if alt == "general/iconos" and len(emo_f) < 2:
                continue
            candidato = {"escena": alt, "emocion": emo, "tono": tono, "emojis": emo_f}
            if alt == "general/tarjeta":
                candidato["items"] = [{"a": claves[0].upper(), "b": _emoji_tarjeta(claves[0], frase, ctx.get("ultimo_emoji", ""))}]
                candidato["emojis"] = [candidato["items"][0]["b"]]
            elif alt == "general/iconos":
                candidato["items"] = [{"a": e, "b": (claves[k].upper() if k < len(claves) else "")} for k, e in enumerate(emo_f[:4])]
            elif alt == "general/titulo_cinetico":
                candidato["items"] = [{"a": w.upper(), "b": ""} for w in (claves or [cortar(frase, 16)])[:3]]
            b = candidato
            break
    return b


def _texto_en_frase(txt, frase):
    ts = [norm(w) for w in str(txt).split() if norm(w)]
    tf = {norm(w) for w in frase.split()}
    return bool(ts) and all(t in tf for t in ts)


def _items_validos(nombre, items, frase, emos):
    out = []
    if nombre == "lista":
        reales = {norm(x) for x in items_lista(frase)}
        for x in items:
            b = _limpiar_item(str(x.get("b", "")))
            if not b or norm(b) not in reales or not _texto_en_frase(b, frase):
                continue
            a = x.get("a") if es_emoji(x.get("a")) else (buscar_emojis(b, 1) or ["🔹"])[0]
            out.append({"a": a, "b": cortar(b, 22)})
        return out[:4] if len(out) >= 3 else []
    if nombre == "versus":
        for x in items[:2]:
            b = _limpiar_item(str(x.get("b", "")))
            if b and not _texto_en_frase(b, frase):
                continue
            a = x.get("a") if es_emoji(x.get("a")) else (buscar_emojis(b or frase, 1) or ["🔸"])[0]
            out.append({"a": a, "b": cortar(b, 14)})
        return out if len(out) >= 2 else []
    if nombre == "titulo_cinetico":
        for x in items[:4]:
            t = str(x.get("a", "")).strip()
            if _texto_en_frase(t, frase):
                out.append({"a": cortar(t.upper(), 16), "b": ""})
        return out
    if nombre == "tarjeta":
        for x in items[:1]:
            t = _limpiar_item(str(x.get("a", "")))
            if not t or not _texto_en_frase(t, frase):
                continue
            e = x.get("b") if es_emoji(x.get("b")) else (buscar_emojis(t, 1) or (emos or ["✨"]))[0]
            out.append({"a": cortar(t.upper(), 22), "b": e})
        return out
    if nombre == "iconos":
        for x in items[:4]:
            t = _limpiar_item(str(x.get("b", "")))
            if t and not _texto_en_frase(t, frase):
                continue
            a = x.get("a") if es_emoji(x.get("a")) else (buscar_emojis(t or frase, 1) or ["✨"])[0]
            out.append({"a": a, "b": cortar(t.upper(), 14) if t else ""})
        return out if len(out) >= 2 else []
    return out


def validar(b, frase, i, n, ctx, prev):
    """Convierte la respuesta de la IA en un beat válido; si algo falla, usa reglas."""
    if not isinstance(b, dict):
        return beat_reglas(frase, i, n, ctx, prev)
    esc = str(b.get("escena", "")).strip()
    if esc not in TODAS or (esc.split("/")[0] != "general" and esc.split("/")[0] != ctx.get("pack")):
        return beat_reglas(frase, i, n, ctx, prev)
    if esc == prev:
        return beat_reglas(frase, i, n, ctx, prev)
    emo = b.get("emocion") if b.get("emocion") in EMOCIONES else detectar_emocion(frase, i, n)
    tono = b.get("tono") if b.get("tono") in TONOS else (ctx.get("tono") or TONO_EMO[emo])
    out = {"escena": esc, "emocion": emo, "tono": tono}
    items = [x for x in (b.get("items") or []) if isinstance(x, dict) and str(x.get("a", "")).strip()]
    emos = [e for e in (b.get("emojis") or []) if es_emoji(e)]
    dato = str(b.get("dato") or "").strip()
    nombre = esc.split("/")[1]
    if nombre == "emoji_pop":
        out["emojis"] = _elegir_emojis(frase, {**ctx, "emojis_tema": emos + list(ctx.get("emojis_tema") or [])}, ctx.get("ultimo_emoji", ""))
    elif nombre == "tarjeta":
        validos = _items_validos(nombre, items, frase, emos)
        if not validos:
            return beat_reglas(frase, i, n, ctx, prev)
        validos[0]["b"] = _emoji_tarjeta(validos[0]["a"], frase, ctx.get("ultimo_emoji", ""))
        out["items"], out["emojis"] = validos, [validos[0]["b"]]
    elif nombre == "numero":
        if not dato_en_frase(dato, frase):
            return beat_reglas(frase, i, n, ctx, prev)
        out["dato"], out["unidad"] = dato, _unidad_tras(frase, dato)
    elif nombre in ("lista", "versus", "titulo_cinetico", "iconos"):
        minimo = {"lista": 3, "versus": 2, "titulo_cinetico": 1, "iconos": 2}[nombre]
        validos = _items_validos(nombre, items, frase, emos)
        if len(validos) < minimo:
            return beat_reglas(frase, i, n, ctx, prev)
        out["items"] = validos
        if nombre == "iconos":
            out["emojis"] = [x["a"] for x in validos]
    elif nombre == "linea_tiempo":
        anios, _ = datos_numericos(frase)
        out_items = []
        for x in items[:4]:
            a, btxt = str(x.get("a", "")).strip(" .,"), _limpiar_item(str(x.get("b", "")))
            if a in anios and (not btxt or _texto_en_frase(btxt, frase)):
                out_items.append({"a": cortar(a, 6), "b": cortar(btxt, 26)})
        if len(out_items) < 2:
            return beat_reglas(frase, i, n, ctx, prev)
        out["items"] = out_items
    elif nombre == "profundidad":
        if not dato_en_frase(dato, frase):
            return beat_reglas(frase, i, n, ctx, prev)
        out["dato"], out["unidad"] = dato, "m"
    return out


def _schema(n):
    return {"type": "object", "properties": {"beats": {"type": "array", "minItems": n, "maxItems": n, "items": {
        "type": "object", "properties": {
            "escena": {"type": "string", "enum": TODAS}, "emocion": {"type": "string", "enum": EMOCIONES},
            "tono": {"type": "string", "enum": TONOS}, "dato": {"type": "string"}, "unidad": {"type": "string"},
            "emojis": {"type": "array", "items": {"type": "string"}, "maxItems": 6},
            "items": {"type": "array", "maxItems": 5, "items": {"type": "object", "properties": {
                "a": {"type": "string"}, "b": {"type": "string"}}, "required": ["a", "b"]}}},
        "required": ["escena", "emocion", "tono", "dato", "unidad", "emojis", "items"]}}},
        "required": ["beats"]}


SISTEMA = ("Eres director de arte de videos verticales virales. Para CADA frase eliges una animación distinta "
           "que ilustre literalmente lo que se dice. No inventes cifras, fechas, unidades ni textos que no "
           "estén en la frase. No uses etiquetas ni títulos internos. Responde solo JSON.")


def _prompt(tema, frases, pack):
    catalogo = ("general/emoji_pop: idea u objeto (emojis: 1-6 pictogramas emoji reales relacionados; nunca palabras ni caracteres de otros alfabetos; el primero protagonista).\n"
                "general/tarjeta: una palabra clave de la frase (items: 1, a = palabra literal, b = emoji).\n"
                "general/iconos: 2-4 conceptos (items: a = emoji, b = palabra literal opcional).\n"
                "general/numero: SOLO si la frase contiene la cifra (dato = cifra literal; unidad = la que aparece).\n"
                "general/lista: SOLO enumeración real de 3-4 cosas dichas (items: a = emoji sin ✅, b = texto literal).\n"
                "general/versus: comparación de dos cosas dichas (items: 2, a = emoji, b = nombre literal).\n"
                "general/titulo_cinetico: frase corta de impacto (items: 1-3 palabras literales en mayúsculas).\n"
                "general/linea_tiempo: SOLO varios años dichos (items: a = año literal, b = hecho con palabras de la frase).\n")
    if pack:
        catalogo += f"{pack}/...: animaciones del tema, opciones: {', '.join(PACKS[pack])}.\n"
    num = "\n".join(f"{k + 1}. {f}" for k, f in enumerate(frases))
    return (f"Tema del video: {tema}\n\nANIMACIONES DISPONIBLES:\n{catalogo}\n"
            "REGLAS ESTRICTAS: no repitas animación ni emoji protagonista dos frases seguidas; alterna plantillas; "
            "todo dato, año, ítem y palabra de items debe aparecer literalmente en SU frase; si no hay cifra, no uses "
            "'numero'; no inventes unidades ni rellenos; no hay campo etiqueta; campos sin usar van vacíos (\"\" o []). "
            "tono: calido, frio, neon, verde, oscuro, dorado o rojo.\n\n"
            f"FRASES (devuelve exactamente {len(frases)} beats, en orden):\n{num}")


def beats_ia(tema, frases, ctx, modelo=None, timeout=240):
    """Pide beats al proveedor LLM configurado. Devuelve lista o None si falla."""
    try:
        data = llm_cliente.chat(
            [{"role": "system", "content": SISTEMA},
             {"role": "user", "content": _prompt(tema, frases, ctx.get("pack"))}],
            schema=_schema(len(frases)), temperature=0.4, timeout=timeout, modelo=modelo,
        )
        beats = data.get("beats") if isinstance(data, dict) else None
        return beats if isinstance(beats, list) else None
    except Exception as ex:
        print(f"   [director] la IA no respondió ({ex}); uso reglas.")
        return None


def dirigir(tema, frases, ctx, usar_ia=True, modelo=None, crudo=None):
    """frases -> lista de beats válidos. `crudo` permite inyectar la respuesta de la IA (pruebas)."""
    crudo = crudo if crudo is not None else (beats_ia(tema, frases, ctx, modelo) if usar_ia else None)
    n, out, prev = len(frases), [], ""
    ctx.setdefault("ultimo_emoji", "")
    for i, fr in enumerate(frases):
        raw = crudo[i] if crudo and i < len(crudo) else None
        b = validar(raw, fr, i, n, ctx, prev) if raw is not None else beat_reglas(fr, i, n, ctx, prev)
        out.append(b)
        prev = b["escena"]
        if b.get("emojis"):
            ctx["ultimo_emoji"] = b["emojis"][0]
    return out


def contexto_tema(tema, textos):
    todo = tema + " " + " ".join(textos)
    return {"pack": detectar_pack(todo), "tono": detectar_tono(todo),
            "emojis_tema": buscar_emojis(tema + " " + todo, 6), "ultimo_emoji": ""}
