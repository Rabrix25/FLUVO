# -*- coding: utf-8 -*-
"""Contrato del Motor 3 (Vector2D): esquema, prompt, validación, dirección y traducción a la escena.

El LLM solo combina piezas de catalogo.json. Lo que no encaja se degrada a algo
visible y queda anotado: nunca desaparece en silencio ni rompe el render.
"""
import copy
import json
import random
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent.parent / "voz_local"))
from exp_director import es_emoji  # noqa: E402

CAT = json.loads((AQUI / "catalogo.json").read_text(encoding="utf-8"))
PPS = 2.55  # palabras por segundo de Edge TTS en español, sin contar pausas
PAUSA = 0.42  # pausa media tras cada frase
ESTILOS = ["editorial", "comico"]  # el primero es el estilo por defecto
MAX_MOMENTO = 11  # palabras; a partir de ahí el momento se parte en dos planos
CLICHES = ["alguna vez te has preguntado", "alguna vez te preguntaste", "sabias que", "hoy vamos a", "hoy te voy", "en este video", "bienvenid", "hola a todos"]
CJK = re.compile("[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]+")
S, ENT, BOOL = {"type": "string"}, {"type": "integer"}, {"type": "boolean"}


def _enum(v):
    return {"type": "string", "enum": list(v)}


def _lista(x):
    return {"type": "array", "items": x}


def _obj(**p):
    return {"type": "object", "properties": p, "required": list(p), "additionalProperties": False}


ESQUEMA = _obj(
    titulo=S, estilo=_enum(ESTILOS), puesta=_enum(CAT["puestas"]),
    personajes=_lista(_obj(
        id=S, nombre=S, especie=_enum(CAT["especies"]), emoji=S, piel=S, peinado=_enum(CAT["peinados"]), color_pelo=S, barba=BOOL, gafas=BOOL,
        prenda=_enum(CAT["prendas"]), color_prenda=S, color_pantalon=S, color_zapatos=S)),
    escenas=_lista(_obj(
        escenario=_enum(CAT["escenarios"]), momento_dia=_enum(CAT["momentos_dia"]), luz=_enum(CAT["luces"]),
        transicion=_enum(CAT["transiciones"]),
        props=_lista(_obj(tipo=_enum([*CAT["props"], "otro"]), nombre=S, emoji=S, posicion=_enum(CAT["posiciones"]))),
        momentos=_lista(_obj(
            narracion=S, palabra_clave=S, plano=_enum(CAT["planos"]), encuadre=_enum(CAT["encuadres"]),
            movimiento=_enum(CAT["movimientos"]), foco=S,
            personajes=_lista(_obj(
                id=S, posicion=_enum(CAT["posiciones"]), mira=_enum(["izquierda", "derecha"]), pose=_enum(CAT["poses"]),
                expresion=_enum(CAT["expresiones"]), sostiene=_enum(CAT["objetos_mano"]))),
            elementos=_lista(_obj(
                tipo=_enum(CAT["elementos"]), texto=S, iconos=_lista(S), de=S, zona=_enum(CAT["zonas"]), hacia=S, valor=ENT,
                color=_enum(CAT["colores_badge"]), cuando=S)),
        )),
    )),
    cierre=_obj(tipo=_enum(["pregunta", "conclusion"]), pantalla=S),
)

SISTEMA = (
    "Eres guionista y director de animación 2D plana para videos verticales en español. Escribes narración natural, para ser "
    "dicha en voz alta, y la acompañas con acciones concretas. Todos los personajes y diseños son originales: nada de marcas "
    "ni personajes existentes. Respondes solo JSON."
)


def palabras_objetivo(seg):
    """Palabras que caben en `seg` contando una pausa por frase de unas 11 palabras."""
    return round(seg / (1 / PPS + PAUSA / 11))


def prompt(tema, seg, estilo=ESTILOS[0], puestas=(), usado="", nota=""):
    n = palabras_objetivo(seg)
    est = ("editorial: sobrio y elegante, figuras sin rostro; la emoción va en la postura, la luz y los elementos" if estilo == "editorial"
           else "comico: caras muy expresivas, reacciones exageradas y humor")
    ops = "\n".join(f"- {p}: {CAT['puestas'][p]}" for p in (puestas or CAT["puestas"]))
    animal = animal_del_tema(tema)
    aviso = (f"\n- El tema trata de: {animal[1]}. Tiene que ser un personaje (especie={animal[0]}{', emoji=' + animal[2] if animal[2] else ''}) y el foco de la "
             "mayoría de los momentos. Si hay personas, son secundarias." if animal else "")
    return (
        f"TEMA: {tema}\n\nCrea un video vertical de {seg} segundos sobre ese tema, en el tono que mejor le vaya: educativo, cotidiano, "
        f"psicológico, humorístico o '¿qué pasaría si...?'.\nESTILO FIJADO: {est}. Devuelve estilo={estilo}.\n\n"
        "ESTRUCTURA DE RETENCIÓN (obligatoria)\n"
        "1. Gancho: la primera frase tiene entre 4 y 10 palabras y va directa a lo más raro, incómodo o sorprendente. Prohibido empezar por "
        "'¿Alguna vez te has preguntado...?', '¿Sabías que...?', saludos o presentaciones. Su primer plano ya muestra acción, no a alguien quieto.\n"
        "2. Desarrollo: cada frase añade algo nuevo y deja ganas de la siguiente. Los datos deben ser ciertos.\n"
        "3. Cierre: la última frase, de 5 a 12 palabras, es una conclusión que responde al gancho o una pregunta concreta que dé ganas de comentar "
        "(no 'dale like' ni 'cuéntame qué opinas'). cierre.pantalla la resume en 3 a 8 palabras para la tarjeta final.\n\n"
        "NARRACIÓN\n"
        f"- Unas {n} palabras en total (entre {round(n * .85)} y {round(n * 1.12)}). Es lo que fija la duración.\n"
        "- Leída de corrido debe sonar como una persona contando algo: frases enlazadas de 8 a 16 palabras (salvo gancho y cierre). Prohibido el "
        "estilo telegrama ('El piso colapsó. Mateo cayó.').\n"
        "- 2 a 4 escenas, cada una con 2 a 5 momentos. Un momento son 5 a 11 palabras (2 a 4 segundos); una frase larga se reparte en varios.\n\n"
        "PRIMERO, LO QUE SE VE ES EL TEMA\n"
        "- Lo que nombra la narración tiene que verse: si habla de un gato, se ve el gato; si habla de sus mejillas, plano detalle de sus mejillas."
        f"{aviso}\n"
        "- No pongas a una persona a explicar o señalar algo que podría verse directamente. Personas solo si el tema va de personas o si interactúan con el sujeto.\n"
        "- Sujetos sin dibujo propio (un pulpo, un virus, un planeta, un cerebro): especie=otro y su emoji.\n"
        "- Lo invisible se hace visible: olores, feromonas o aire = rastro; sonido o vibración = ondas; hormonas, virus, moléculas o energía = particulas; "
        "calor, calma o peligro = aura. Una parte concreta del cuerpo = resalte.\n"
        "- Los lugares y muebles salen del tema. Nada de oficinas ni salas si el tema no ocurre ahí.\n\n"
        f"PUESTA EN ESCENA: elige la que mejor le vaya al tema, y síguela de verdad:\n{ops}\n"
        + (f"Los videos anteriores ya usaron esto, no lo repitas: {usado}\n" if usado else "") +
        "- Varía de un momento a otro plano, encuadre y movimiento. Usa al menos 3 planos distintos en el video y algún primer_plano o detalle.\n"
        "- encuadre: dónde queda el foco en el cuadro. movimiento: seguir si camina o corre; sacudida solo en un golpe o susto.\n"
        "- transicion: cómo se entra a la escena. Distinta en cada una.\n"
        "- escenario=abstracto sirve para explicar mecanismos o conceptos. mar, espacio y cielo solo si el tema o una metáfora clara lo pide.\n\n"
        "PERSONAJES\n"
        "- 1 a 3, definidos una sola vez, con colores #rrggbb que contrasten entre sí. El primero es el protagonista.\n"
        "- En animales: piel = pelaje, plumas o escamas; color_pelo = manchas, rayas o alas; color_prenda = collar. El resto se ignora.\n"
        "- frotar: un animal se restriega contra la otra figura. agachado: una persona se inclina a acariciar. Un animal no usa cama ni silla.\n"
        "- Dos personajes nunca comparten posicion, salvo si se abrazan. Se miran si interactúan. No dejes a todos siempre en el centro.\n"
        "- sostiene: solo si se ve en la mano; si no, 'ninguno'.\n\n"
        "PROPS (muebles y decorado): 0 a 3 por escena, solo si tienen que ver con el tema. Si algo no está en la lista usa tipo=otro, con nombre corto "
        "y un emoji. Si está en la lista, emoji va vacío.\n\n"
        "ELEMENTOS: 0 a 2 por momento. Aportan algo que la voz no dice.\n"
        "- particulas, rastro, resalte, aura, ondas: salen de la zona del personaje de=id. hacia=id del personaje al que llegan, o vacío. "
        "resalte admite texto de 1 a 3 palabras.\n"
        "- globo: lo que dice un personaje (de=id, máximo 4 palabras). pensamiento: lo que piensa (texto corto o un icono).\n"
        "- badge: concepto clave, 1 a 3 palabras. sello: remate gracioso, como un cartel ('100 % SANO').\n"
        "- icono: emoción junto a un personaje. orbita: 3 a 6 iconos girando alrededor de alguien saturado.\n"
        "- checklist: 3 a 6 iconos; valor = cuántos están ya marcados. Repítelo en momentos seguidos subiendo valor.\n"
        "- contador: valor = número final, texto = unidad. confeti, gotas (sudor), zzz (sueño), destello.\n"
        "- cuando: la palabra exacta de la narración en la que aparece. Vacío = al empezar el momento.\n"
        "- Campos que no apliquen: texto vacío, iconos [], de y hacia vacíos, valor 0, zona=cabeza.\n"
        f"- Iconos disponibles: {', '.join(CAT['iconos'])}.\n\n"
        "palabra_clave: la palabra más importante de la narración de ese momento, copiada igual. foco: id del personaje que se mira." + nota
    )


# ---------------- utilidades ----------------
def norm(s):
    s = unicodedata.normalize("NFD", str(s).lower())
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", "".join(c for c in s if unicodedata.category(c) != "Mn")).split())


def limpio(s, tope=0):
    s = " ".join(CJK.sub(" ", str(s or "")).split())
    return s if not tope or len(s) <= tope else s[: tope - 1].rstrip() + "…"


def parecido(texto, grupo):
    """Mejor pieza por palabra clave (gana la más larga). Vacío si no hay."""
    t = f" {norm(texto)} "
    hits = [(len(k), i) for i, claves in CAT[grupo].items() for k in [i.replace("_", " "), *claves] if re.search(rf"\b{re.escape(k)}s?\b", t)]
    return max(hits)[1] if hits else ""


def animal_del_tema(tema):
    """(especie, nombre, emoji) del animal del que trata el tema, o None."""
    t = f" {norm(tema)} "
    for esp, claves in CAT["especies"].items():
        if esp != "persona":
            for k in claves:
                if re.search(rf" {k}(s|es)? ", t):
                    return esp, k, ""
    for k, emoji in CAT["animales_emoji"].items():
        if re.search(rf" {k}(s|es)? ", t):
            return "otro", k, emoji
    return None


def hay_animal(g, animal):
    return any(p.get("especie") == animal[0] and (animal[0] != "otro" or animal[1] in norm(p["nombre"]) or p.get("emoji", "").strip() == animal[2])
               for p in g["personajes"])


def frases_de(g):
    return [f.strip() for f in re.split(r"(?<=[.!?…])\s+", " ".join(m["narracion"].strip() for m in momentos(g))) if f.strip()]


def momentos(g):
    return [m for e in g["escenas"] for m in e["momentos"]]


def duracion_estimada(g):
    txt = " ".join(m["narracion"] for m in momentos(g))
    return len(txt.split()) / PPS + PAUSA * max(1, len(re.findall(r"[.!?…]+", txt)))


def revisar(g, seg, tema=""):
    """Problemas que merecen pedir otra versión al LLM. Lo menor se arregla solo en traducir()."""
    ms, out = momentos(g), []
    if not ms or not g["personajes"]:
        return ["faltan momentos o personajes"]
    d = duracion_estimada(g)
    if not 0.72 * seg <= d <= 1.35 * seg:
        n = len(" ".join(m["narracion"] for m in ms).split())
        out.append(f"la narración tiene {n} palabras y dura unos {d:.0f} s; deben ser unas {palabras_objetivo(seg)} palabras para {seg} s")
    frases = frases_de(g)
    media = sum(len(f.split()) for f in frases) / max(1, len(frases))
    if media < 6:
        out.append(f"las frases son telegráficas ({media:.0f} palabras de media): enlázalas en frases de 8 a 16 palabras")
    if frases:
        ini = norm(frases[0])
        if len(ini.split()) > 11:
            out.append(f"el gancho es largo ({len(ini.split())} palabras): la primera frase debe tener entre 4 y 10")
        if any(ini.startswith(c) for c in CLICHES):
            out.append("el gancho es un cliché: empieza por lo más sorprendente, sin '¿alguna vez...?' ni '¿sabías que...?'")
        if len(frases[-1].split()) > 16:
            out.append("el cierre es largo: la última frase debe ser una conclusión o una pregunta de 5 a 12 palabras")
    if not limpio(g.get("cierre", {}).get("pantalla")):
        out.append("falta cierre.pantalla: la conclusión o pregunta final en 3 a 8 palabras")
    animal = animal_del_tema(tema)
    if animal:
        ids = {p["id"] for p in g["personajes"] if p.get("especie") == animal[0]}
        visto = sum(any(p["id"] in ids for p in m["personajes"]) for m in ms)
        if not hay_animal(g, animal) or visto < 0.5 * len(ms):
            out.append(f"el tema trata de {animal[1]} y casi no se ve: debe ser un personaje con especie={animal[0]} en la mayoría de los momentos")
    ids = {p["id"] for p in g["personajes"]}
    malos = {p["id"] for m in ms for p in m["personajes"]} - ids
    if malos:
        out.append(f"personajes sin definir: {sorted(malos)}")
    if not any(m["elementos"] for m in ms):
        out.append("no hay ningún elemento gráfico")
    return out


# ---------------- traducción ----------------
EFECTOS = ("particulas", "rastro", "resalte", "aura")
ASIENTOS = {"sofa", "silla", "cama", "banca"}
PALETA = [("#ff6b3d", "#2f4f9a"), ("#6fbf8b", "#34344f"), ("#8b7cf6", "#3b3358"), ("#f2b84b", "#40516b")]


class Traductor:
    def __init__(self):
        self.casos, self.total = [], Counter()

    def nota(self, gravedad, que, donde, detalle):
        self.casos.append((gravedad, que, donde, detalle))

    def elegir(self, valor, grupo, defecto, donde, texto=""):
        """valor exacto -> parecido por texto -> defecto."""
        self.total[grupo] += 1
        if valor in CAT[grupo]:
            return valor
        cerca = parecido(f"{valor} {texto}", grupo) if isinstance(CAT[grupo], dict) else ""
        self.nota("leve" if cerca else "grave", f"{grupo}: no está en el catálogo", donde, f"«{valor or texto}» → {cerca or defecto}")
        return cerca or defecto

    def color(self, v, defecto, quien):
        if re.fullmatch(r"#[0-9a-fA-F]{6}", str(v or "")):
            return v
        self.nota("leve", "color no válido", quien, f"{v!r} → {defecto}")
        return defecto

    def personaje(self, p, i):
        a, b = PALETA[i % 4]
        q = p["id"]
        especie = self.elegir(p.get("especie") or "persona", "especies", "persona", q, "" if p.get("especie") else p["nombre"])
        emoji = (p.get("emoji") or "").strip()
        emoji = emoji if especie == "otro" and es_emoji(emoji) else ""
        if especie == "otro" and not emoji:
            emoji = next((e for k, e in CAT["animales_emoji"].items() if re.search(rf"\b{k}s?\b", norm(p["nombre"]))), "")
            self.nota("info", "sujeto sin emoji válido", q, f"«{limpio(p['nombre'], 24)}» → {emoji or 'figura simple'}")
        return {
            "id": q, "nombre": limpio(p["nombre"], 24), "especie": especie, "emoji": emoji, "barba": bool(p.get("barba")), "gafas": bool(p.get("gafas")),
            "piel": self.color(p.get("piel"), "#f0b48c", q), "pelo": self.color(p.get("color_pelo"), "#3a241c", q),
            "peinado": self.elegir(p.get("peinado"), "peinados", "corto", q), "prenda": self.elegir(p.get("prenda"), "prendas", "sueter", q),
            "ropa": self.color(p.get("color_prenda"), a, q), "pantalon": self.color(p.get("color_pantalon"), b, q),
            "zapatos": self.color(p.get("color_zapatos"), "#2a2233", q),
        }

    def prop(self, o, donde):
        self.total["props"] += 1
        nombre = limpio(o.get("nombre") or o.get("tipo"), 18)
        pos = o.get("posicion") if o.get("posicion") in CAT["posiciones"] else "derecha"
        tipo = o.get("tipo")
        if tipo not in CAT["props"]:
            tipo = parecido(nombre, "props")
            if tipo:
                self.nota("leve", "prop deducido del nombre", donde, f"«{nombre}» → {tipo}")
        if tipo:
            return {"tipo": tipo, "posicion": pos}
        emoji = o.get("emoji", "").strip()
        emoji = emoji if es_emoji(emoji) else ""
        self.nota("info", "prop en tarjeta (fallback)", donde, f"«{nombre}» {emoji or 'con silueta genérica'}")
        return {"tipo": "tarjeta", "posicion": pos, "nombre": nombre, "emoji": emoji}

    def elemento(self, x, ids, pers, donde):
        self.total["elementos"] += 1
        t = x.get("tipo")
        if t not in CAT["elementos"]:
            self.nota("grave", "elemento desconocido", donde, f"«{t}» → badge")
            t = "badge"
        iconos = []
        for i in x.get("iconos", [])[:6]:
            n = norm(i).replace(" ", "_")
            cerca = n if n in CAT["iconos"] else next((k for k in CAT["iconos"] if len(n) > 3 and (n in k or k in n)), "")
            if cerca:
                iconos.append(cerca)
            else:
                self.nota("leve", "icono fuera del catálogo", donde, f"«{i}»: se omite")
        texto = limpio(x.get("texto"), {"globo": 30, "pensamiento": 26, "badge": 24, "sello": 22, "contador": 14, "resalte": 22}.get(t, 20))
        vacio = (t in ("globo", "badge", "sello") and not texto) or (t in ("icono", "orbita", "checklist") and not iconos) \
            or (t == "pensamiento" and not texto and not iconos)
        if vacio:
            self.nota("leve", "elemento vacío", donde, f"{t} sin contenido: se omite")
            return None
        de = x.get("de") if x.get("de") in ids else ""
        fx = t in EFECTOS or (t == "ondas" and bool(de))
        if not de and (fx or t in ("globo", "pensamiento", "icono", "orbita", "gotas", "zzz")):
            de = pers[0]["id"] if pers else ""
        if not de and t in ("globo", "pensamiento", "orbita", "gotas", "zzz", *EFECTOS):
            self.nota("leve", "elemento sin personaje", donde, f"{t} → {'badge' if texto else 'se omite'}")
            if not texto:
                return None
            t = "badge"
        color = x.get("color") if x.get("color") in CAT["colores_badge"] else "violeta"
        zona = x.get("zona") if x.get("zona") in CAT["zonas"] else "cabeza"
        return {"tipo": t, "texto": texto, "iconos": iconos, "de": de, "zona": zona if fx else "", "hacia": x.get("hacia") if x.get("hacia") in ids else "", "valor": max(0, min(10**9, int(x.get("valor") or 0))),
                "color": color, "cuando": norm(x.get("cuando", ""))}

    def posiciones(self, pers, donde):
        """Dos personajes no se pisan, salvo en un abrazo."""
        if len(pers) == 2 and all(p["pose"] == "abrazar" for p in pers):
            pers[0].update(posicion="izquierda", mira="derecha")
            pers[1].update(posicion="derecha", mira="izquierda")
            return
        libres = [p for p in ("centro", "izquierda", "derecha") if p not in {x["posicion"] for x in pers}]
        vistas = set()
        for p in pers:
            if p["posicion"] in vistas and libres:
                nueva = libres.pop(0)
                self.nota("leve", "dos personajes en el mismo sitio", donde, f"{p['id']} → {nueva}")
                p["posicion"] = nueva
            vistas.add(p["posicion"])

    def muebles(self, esc, donde):
        tipos = {o["tipo"] for o in esc["props"]}
        usos = [(p["pose"], p["posicion"]) for m in esc["momentos"] for p in m["personajes"] if self.pers[p["id"]]["especie"] == "persona"]

        def poner(tipo, pos, por):
            esc["props"].insert(0, {"tipo": tipo, "posicion": pos})
            tipos.add(tipo)
            self.nota("info", "mueble añadido", donde, f"{tipo}, porque alguien está {por}")

        for pose, pos in usos:
            if pose == "acostado" and "cama" not in tipos:
                poner("cama", "centro", pose)
            if pose == "sentado" and not tipos & ASIENTOS:
                poner("banca" if esc["escenario"] in ("calle", "parque") else "sofa" if esc["escenario"] == "sala" else "silla", pos, pose)
            if pose == "teclear" and not tipos & {"escritorio", "mesa"}:
                poner("escritorio", pos, pose)

    def meter_animal(self, g, animal):
        """Último recurso si el LLM ignoró al animal del que trata el video: entra como protagonista."""
        esp, nombre, emoji = animal
        colores = {"gato": ("#e8924a", "#b8622a"), "perro": ("#c99a62", "#7a4f2c"), "conejo": ("#d9d2cc", "#9a8f88"), "raton": ("#9aa0b0", "#6a7080"),
                   "vaca": ("#f4efe8", "#3b3440"), "pajaro": ("#4a9be8", "#2a5fa8"), "pez": ("#ff8a3d", "#ffffff")}.get(esp, ("#8b7cf6", "#5a4fb0"))
        g["personajes"].insert(0, {"id": "sujeto", "nombre": nombre, "especie": esp, "emoji": emoji, "piel": colores[0], "color_pelo": colores[1],
                                   "peinado": "calvo", "prenda": "sueter", "color_prenda": "#e0405a", "color_pantalon": "#34344f", "color_zapatos": "#2a2233"})
        poses = ["caminar", "sentado", "frotar", "olfatear", "de_pie"]
        for k, m in enumerate(momentos(g)):
            otros = m["personajes"][:1]
            for o in otros:
                o.update(posicion="derecha", mira="izquierda")
            pose = poses[k % 5] if otros or poses[k % 5] != "frotar" else "sentado"
            m["personajes"] = [{"id": "sujeto", "posicion": "izquierda" if otros else "centro", "mira": "derecha", "pose": pose, "expresion": "neutro", "sostiene": "ninguno"}, *otros]
            m["foco"] = "sujeto"
        self.nota("grave", "el guion olvidó el tema", "todo", f"se añadió «{nombre}» como protagonista")

    def efecto_del_tema(self, m, donde):
        """Si la narración nombra algo invisible y nadie lo dibujó, se añade su efecto."""
        if not m["personajes"] or any(x["zona"] for x in m["elementos"]):
            return
        for w in m["narracion"].split():
            n = norm(w)
            for tipo, raices in CAT["efectos_auto"].items():
                if any(n.startswith(r.strip()) for r in raices):
                    de = m["foco"]
                    otro = next((p["id"] for p in m["personajes"] if p["id"] != de), "")
                    m["elementos"] = [x for x in m["elementos"] if x["tipo"] not in ("destello", "icono")][:1] + [
                        {"tipo": tipo, "texto": "", "iconos": [], "de": de, "zona": "mejilla" if tipo != "particulas" else "cabeza", "hacia": otro,
                         "valor": 0, "color": "violeta" if tipo == "rastro" else "amarillo", "cuando": n}]
                    self.nota("info", "efecto añadido por la narración", donde, f"«{n}» → {tipo}")
                    return

    def partir(self, m, donde):
        """Un momento largo se divide en dos planos por la coma o la palabra central."""
        ps = m["narracion"].split()
        if len(ps) <= MAX_MOMENTO:
            return [m]
        mitad = len(ps) / 2
        c = min(range(3, len(ps) - 2), key=lambda i: abs(i - mitad) - (3 if ps[i - 1][-1] in ",;:.?!" else 0))
        a, b = " ".join(ps[:c]), " ".join(ps[c:])
        en_b = [x for x in m["elementos"] if x["cuando"] and x["cuando"] in norm(b).split() and x["cuando"] not in norm(a).split()]
        orden = CAT["planos"]
        otro = orden[orden.index(m["plano"]) - 1] if m["plano"] in ("detalle", "primer_plano") else "primer_plano"
        self.nota("info", "momento largo partido", donde, f"{len(ps)} palabras → {c} + {len(ps) - c}")
        fijos = [x for x in m["elementos"] if x not in en_b]
        return [{**m, "narracion": a, "elementos": fijos},
                {**m, "narracion": b, "plano": otro, "movimiento": "acercar" if m["movimiento"] != "acercar" else "paneo", "personajes": [dict(p) for p in m["personajes"]],
                 "elementos": en_b + [dict(x) for x in fijos if x["zona"]][: 2 - min(2, len(en_b))]}]

    def dirigir(self, out, semilla, previo):
        """Anti-molde: ningún video repite por inercia la puesta en escena del anterior ni la suya propia."""
        rng = random.Random(semilla)
        ms = [m for e in out["escenas"] for m in e["momentos"]]
        usadas, fondos = [], previo.get("fondos", {})
        primera = previo.get("transiciones", [""])[0] if previo.get("transiciones") else ""
        for i, e in enumerate(out["escenas"]):
            t = e["transicion"]
            if i and (t in usadas or (i == 1 and t == primera)):
                libres = [x for x in CAT["transiciones"] if x not in usadas and x != t and not (i == 1 and x == primera)]
                e["transicion"] = rng.choice(libres)
            if i:
                usadas.append(e["transicion"])
            v = rng.randrange(60)
            while v % 3 == fondos.get(e["escenario"], -1):
                v = rng.randrange(60)
            iguales = [x for x in out["escenas"][:i] if x["escenario"] == e["escenario"]]
            e["variante"] = iguales[0]["variante"] if iguales else v  # el mismo lugar se reconoce dentro del video
            e["primer_termino"] = rng.choice([0, 0, 1, -1])
        # protagonista siempre en el centro -> cada escena se compone hacia un lado distinto
        if all(p["posicion"] == "centro" for m in ms for p in m["personajes"]) and len(ms) > 2:
            lados = rng.sample(["izquierda", "derecha", "centro"], 3)
            for i, e in enumerate(out["escenas"]):
                nuevo = lados[i % 3]
                for x in [*e["props"], *(p for m in e["momentos"] for p in m["personajes"])]:
                    if x["posicion"] == "centro":
                        x["posicion"] = nuevo
                    elif x["posicion"] == nuevo:
                        x["posicion"] = "centro"
            self.nota("info", "composición variada", "todo", "el protagonista estaba siempre en el centro")
        if len(ms) > 4 and len({m["plano"] for m in ms}) < 3:
            ciclo = rng.choice([["primer_plano", "general", "medio"], ["general", "detalle", "medio"], ["medio", "primer_plano", "general", "detalle"]])
            for i, m in enumerate(ms):
                m["plano"] = ciclo[i % len(ciclo)]
            self.nota("info", "planos variados", "todo", "había menos de 3 distintos")
        if len({m["encuadre"] for m in ms}) == 1:
            giro = rng.sample(CAT["encuadres"], 3)
            for i, m in enumerate(ms):
                m["encuadre"] = giro[i % 3]
        for i, m in enumerate(ms):
            anda = any(p["id"] == m["foco"] and p["pose"] in ("caminar", "correr") for p in m["personajes"])
            if anda:
                m["movimiento"] = "seguir"
            elif i and m["movimiento"] == ms[i - 1]["movimiento"]:
                m["movimiento"] = rng.choice([x for x in ("acercar", "alejar", "paneo") if x != ms[i - 1]["movimiento"]])
            if i and (m["plano"], m["encuadre"]) == (ms[i - 1]["plano"], ms[i - 1]["encuadre"]):
                m["plano"] = {"general": "medio", "medio": "primer_plano", "primer_plano": "medio", "detalle": "primer_plano"}[m["plano"]]
        # el final de brazos arriba solo vale si no fue también el del video anterior
        for p in ms[-1]["personajes"]:
            if p["pose"] == previo.get("pose_final") and p["pose"] in ("celebrar", "brazos_arriba", "saltar"):
                p["pose"] = rng.choice(["sentado", "hablar", "caminar"]) if self.pers[p["id"]]["especie"] == "persona" else "sentado"

    def cerrar(self, out, g):
        """Garantiza que el final sea una idea o una pregunta, aunque el LLM no lo haya hecho."""
        c = g.get("cierre") or {}
        ultimo = out["escenas"][-1]["momentos"][-1]
        frase = re.split(r"(?<=[.!?…])\s+", ultimo["narracion"])[-1]
        pantalla = limpio(c.get("pantalla"), 60) or limpio(frase, 60)
        tipo = "pregunta" if "?" in pantalla else "conclusion"
        if tipo == "pregunta" and c.get("tipo") == "pregunta" and "?" not in ultimo["narracion"]:
            # la pregunta solo estaba en pantalla: también se dice
            out["escenas"][-1]["momentos"].append({**ultimo, "narracion": pantalla, "clave": norm(pantalla.split()[-1]), "elementos": [], "movimiento": "acercar",
                                                   "plano": "medio" if ultimo["plano"] != "medio" else "primer_plano", "personajes": [dict(p) for p in ultimo["personajes"]]})
            self.nota("info", "pregunta final añadida a la voz", "cierre", pantalla)
        out["cierre"] = {"tipo": tipo, "pantalla": pantalla}

    def traducir(self, g, tema="", estilo="", semilla=0, previo=None):
        g = copy.deepcopy(g)
        animal = animal_del_tema(tema)
        if animal and not hay_animal(g, animal):
            self.meter_animal(g, animal)
        self.pers = pers = {p["id"]: self.personaje(p, i) for i, p in enumerate(g["personajes"][:4])}
        escenas = []
        for i, e in enumerate(g["escenas"], 1):
            d = f"escena {i}"
            esc = {
                "escenario": self.elegir(e.get("escenario"), "escenarios", "sala", d),
                "momento_dia": self.elegir(e.get("momento_dia"), "momentos_dia", "dia", d),
                "luz": self.elegir(e.get("luz"), "luces", "neutra", d),
                "transicion": e.get("transicion") if e.get("transicion") in CAT["transiciones"] else "deslizar",
                "props": [self.prop(o, d) for o in e.get("props", [])[:4]], "momentos": [],
            }
            for j, m in enumerate(e["momentos"], 1):
                texto = limpio(m["narracion"])
                if not texto:
                    self.nota("leve", "momento sin narración", f"{i}.{j}", "se omite")
                    continue
                dm, ps = f"{i}.{j}", []
                for p in m["personajes"][:3]:
                    if p["id"] not in pers:
                        self.nota("grave", "personaje inexistente", dm, p["id"])
                        continue
                    if p["id"] in {x["id"] for x in ps}:
                        continue
                    ps.append({
                        "id": p["id"], "posicion": p["posicion"] if p["posicion"] in CAT["posiciones"] else "centro",
                        "mira": "izquierda" if p.get("mira") == "izquierda" else "derecha",
                        "pose": self.elegir(p.get("pose"), "poses", "de_pie", dm), "expresion": self.elegir(p.get("expresion"), "expresiones", "neutro", dm),
                        "sostiene": self.elegir(p.get("sostiene") or "ninguno", "objetos_mano", "ninguno", dm)})
                if not ps:  # nunca un escenario vacío: sigue quien estaba, o entra el protagonista
                    antes = esc["momentos"][-1]["personajes"] if esc["momentos"] else []
                    ps = [dict(p) for p in antes] or [{"id": next(iter(pers)), "posicion": "centro", "mira": "derecha", "pose": "de_pie",
                                                       "expresion": "neutro", "sostiene": "ninguno"}]
                    self.nota("info", "momento sin personajes", dm, f"se muestra a {ps[0]['id']}")
                self.posiciones(ps, dm)
                plano = m["plano"] if m["plano"] in CAT["planos"] else "medio"
                els = [x for x in (self.elemento(x, {p["id"] for p in ps}, ps, dm) for x in m["elementos"][:3]) if x]
                foco = m.get("foco") if m.get("foco") in {p["id"] for p in ps} else (ps[0]["id"] if ps else "")
                nuevo = {"narracion": texto, "clave": norm(m.get("palabra_clave", "")), "plano": plano,
                         "encuadre": m.get("encuadre") if m.get("encuadre") in CAT["encuadres"] else "centrado",
                         "movimiento": m.get("movimiento") if m.get("movimiento") in CAT["movimientos"] else "fijo", "foco": foco, "personajes": ps, "elementos": els}
                self.efecto_del_tema(nuevo, dm)
                esc["momentos"] += self.partir(nuevo, dm)
            if esc["momentos"]:
                self.muebles(esc, d)
                escenas.append(esc)
        out = {"titulo": limpio(g["titulo"], 60), "estilo": estilo or (g["estilo"] if g["estilo"] in ESTILOS else ESTILOS[0]),
               "puesta": g.get("puesta", ""), "personajes": pers, "escenas": escenas}
        if escenas:
            self.cerrar(out, g)
            self.dirigir(out, semilla, previo or {})
        return out
