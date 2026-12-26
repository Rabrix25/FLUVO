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
PPS = 3.1  # palabras por segundo de Edge TTS en español, sin contar pausas (medido en renders reales: de 2,6 a 3,6)
PAUSA = 0.34  # pausa media tras cada frase, ya recortada
COLA = 1.3  # segundos de imagen y música tras la última palabra
# Duración total del video. `meta` es lo que se pide al guionista; motor3 ajusta la voz si se sale del rango.
DURACIONES = {
    "corto": {"nombre": "Corto (20–30 s)", "min": 20, "max": 30, "meta": 26, "escenas": (2, 3), "overlays": (0, 1)},
    "medio": {"nombre": "Medio (50–70 s)", "min": 50, "max": 70, "meta": 60, "escenas": (4, 6), "overlays": (1, 3)},
    "largo": {"nombre": "Largo (90–120 s)", "min": 90, "max": 120, "meta": 105, "escenas": (6, 9), "overlays": (3, 5)},
}
CIERRES = ["conclusion", "reflexion", "pregunta", "invitacion"]
ESTILOS = ["editorial", "comico"]  # el primero es el estilo por defecto
MAX_MOMENTO = 9  # palabras; a partir de ahí el momento se parte en dos planos, con otra pose
CLICHES = ["alguna vez te has preguntado", "alguna vez te preguntaste", "sabias que", "hoy vamos a", "hoy te voy", "en este video", "bienvenid", "hola a todos"]
CJK = re.compile("[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]+")
S, ENT, BOOL = {"type": "string"}, {"type": "integer"}, {"type": "boolean"}


def _enum(v):
    return {"type": "string", "enum": list(v)}


def _lista(x):
    return {"type": "array", "items": x}


def _obj(**p):
    return {"type": "object", "properties": p, "required": list(p), "additionalProperties": False}


# Las listas largas (poses, props, objetos, iconos) van en el prompt y se validan en Traductor: como enum hacen que
# Gemini rechace el esquema por demasiado complejo.
ESQUEMA = _obj(
    titulo=S, estilo=_enum(ESTILOS), puesta=_enum(CAT["puestas"]),
    personajes=_lista(_obj(
        id=S, nombre=S, voz=_enum(["mujer", "hombre"]), especie=_enum(CAT["especies"]), emoji=S, piel=S, peinado=_enum(CAT["peinados"]), color_pelo=S, barba=BOOL, gafas=BOOL,
        prenda=_enum(CAT["prendas"]), color_prenda=S, color_pantalon=S, color_zapatos=S)),
    escenas=_lista(_obj(
        escenario=_enum(CAT["escenarios"]), momento_dia=_enum(CAT["momentos_dia"]), luz=_enum(CAT["luces"]),
        transicion=_enum(CAT["transiciones"]),
        props=_lista(_obj(tipo=S, nombre=S, emoji=S, posicion=_enum(CAT["posiciones"]))),
        momentos=_lista(_obj(
            habla=S, narracion=S, palabra_clave=S, plano=_enum(CAT["planos"]), encuadre=_enum(CAT["encuadres"]),
            movimiento=_enum(CAT["movimientos"]), foco=S,
            personajes=_lista(_obj(
                id=S, posicion=_enum(CAT["posiciones"]), mira=_enum(["izquierda", "derecha"]), pose=S,
                expresion=_enum(CAT["expresiones"]), sostiene=S, entra=BOOL)),
            elementos=_lista(_obj(
                tipo=_enum(CAT["elementos"]), texto=S, iconos=_lista(S), de=S, zona=_enum(CAT["zonas"]), hacia=S, valor=ENT,
                color=_enum(CAT["colores_badge"]), cuando=S)),
            overlays=_lista(_obj(
                tipo=_enum(CAT["overlays"]), titulo=S, cuando=S,
                items=_lista(_obj(texto=S, icono=S, valor=ENT, escenario=S, pose=S, especie=S)))),
        )),
    )),
    cierre=_obj(tipo=_enum(CIERRES), frase=S),
)

SISTEMA = (
    "Eres guionista y director de animación 2D plana para videos verticales en español. Escribes narración natural, para ser "
    "dicha en voz alta, y la acompañas con acciones concretas. Todos los personajes y diseños son originales: nada de marcas "
    "ni personajes existentes. Respondes solo JSON."
)


def palabras_objetivo(seg):
    """Palabras que caben en `seg` contando una pausa por frase de unas 11 palabras."""
    return round(seg / (1 / PPS + PAUSA / 11))


def pide_invitacion(tema):
    """El usuario quiere que el final invite a seguir, comentar, compartir..."""
    return bool(re.search(r"\b(seguir|sigan|siga|seguidor\w*|me gusta|like|likes|comenten?|comentar\w*|compart\w+|suscrib\w+|perfil)\b", norm(tema)))


def pide_dialogo(tema):
    return bool(re.search(r"\b(dialog\w*|conversan|conversacion entre|personaje 1|personaje 2|dos personajes|dos voces|le responde|entrevista)\b", norm(tema)))


FORMULA = r" (dale like|deja tu like|dale me gusta|sigueme|siguenos|suscribete) "

ESTRUCTURA = {
    "corto": "Gancho → una sola idea bien contada, con su ejemplo → cierre. No intentes abarcar más.",
    "medio": ("Gancho → contexto: por qué le pasa esto a quien mira → dos o tres ideas distintas, cada una con un ejemplo, dato o situación concreta → un giro "
              "que cambie lo que se creía → cierre."),
    "largo": ("Gancho → contexto y una promesa de lo que se va a descubrir → tres bloques, cada uno con una idea NUEVA y su ejemplo, escena o caso concreto → "
              "hacia la mitad, un segundo gancho (una pregunta o contradicción que reactive la atención) → un giro o un error común → síntesis breve → cierre."),
}


def prompt(tema, duracion="corto", estilo=ESTILOS[0], puestas=(), usado="", nota=""):
    dur = DURACIONES[duracion]
    seg = dur["meta"]
    n = palabras_objetivo(seg - COLA)
    est = ("editorial: sobrio y elegante, figuras sin rostro; la emoción va en la postura, la luz y los elementos" if estilo == "editorial"
           else "comico: caras muy expresivas, reacciones exageradas y humor")
    ops = "\n".join(f"- {p}: {CAT['puestas'][p]}" for p in (puestas or CAT["puestas"]))
    animal = animal_del_tema(tema)
    aviso = (f"\n- El tema trata de: {animal[1]}. Tiene que ser un personaje (especie={animal[0]}{', emoji=' + animal[2] if animal[2] else ''}) y el foco de la "
             "mayoría de los momentos. Si hay personas, son secundarias." if animal else "")
    invita = ("El TEMA pide invitar a seguir, comentar o reaccionar: cierre.tipo=invitacion. Hazlo sin fórmulas ('dale like', 'sígueme', 'suscríbete'): "
              "que nazca de lo que se acaba de contar y haga sentir que quien mira es parte de algo. Ejemplo de tono: 'Si esto te sonó a ti, quédate: "
              "mañana te cuento la otra mitad.'" if pide_invitacion(tema) else
              "Elige el tipo que pida el tema: conclusion (responde al gancho), reflexion, pregunta (concreta, que dé ganas de contestar) o invitacion (sutil, "
              "sin 'dale like' ni 'sígueme').")
    catalogo = lambda g: ", ".join(CAT[g])  # noqa: E731
    return (
        f"TEMA: {tema}\n\nCrea un video vertical de {seg} segundos (entre {dur['min']} y {dur['max']}) sobre ese tema, en el tono que mejor le vaya: educativo, "
        f"cotidiano, psicológico, humorístico o '¿qué pasaría si...?'.\nESTILO FIJADO: {est}. Devuelve estilo={estilo}.\n\n"
        "ESTRUCTURA DE RETENCIÓN (obligatoria)\n"
        f"{ESTRUCTURA[duracion]}\n"
        "1. Gancho: la primera frase tiene entre 4 y 10 palabras y va directa a lo más raro, incómodo o sorprendente. Prohibido empezar por "
        "'¿Alguna vez te has preguntado...?', '¿Sabías que...?', saludos o presentaciones. Su primer plano ya muestra acción, no a alguien quieto.\n"
        "2. Desarrollo: una sola línea que avanza; cada frase nace de la anterior y añade algo nuevo. Si una frase se puede borrar sin que se pierda nada, "
        "bórrala: nada de repetir la misma idea con otras palabras para llenar tiempo. Los datos deben ser ciertos.\n"
        "3. Cierre HABLADO: la última frase de la narración, de 6 a 16 palabras, la dice la voz y habla de tú a quien mira. No hay ningún texto final aparte. "
        f"{invita} cierre.frase es esa última frase, copiada exactamente. En su momento, el personaje hace el gesto que la acompaña (invitar, saludar, sostener un "
        "corazon, encogerse, escuchar, pensar...), no se queda quieto.\n\n"
        + ("DIÁLOGO: el tema pide que los personajes hablen entre ellos. En cada momento, habla=id de quien dice esa narracion, en primera persona. Mínimo 2 "
           "personajes hablando, con voz distinta (mujer u hombre) y ropa de colores claramente distintos. Los turnos se responden de verdad: pregunta, reacción, "
           "respuesta. Quien escucha reacciona con la pose y la expresión. Si el TEMA trae frases entre comillas, van tal cual en la boca de quien indica. La última "
           "frase se dice mirando a quien ve el video.\n\n" if pide_dialogo(tema) else
           "VOZ: narra una voz en off, así que habla va vacío en todos los momentos, salvo que un personaje diga una frase suya.\n\n") +
        "NARRACIÓN\n"
        f"- Unas {n} palabras en total (entre {round(n * .88)} y {round(n * 1.1)}). Es lo que fija la duración: cuéntalas.\n"
        "- Leída de corrido debe sonar como una persona contando algo: frases enlazadas de 8 a 16 palabras (salvo el gancho). Prohibido el "
        "estilo telegrama ('El piso colapsó. Mateo cayó.').\n"
        f"- De {dur['escenas'][0]} a {dur['escenas'][1]} escenas, cada una con 2 a 5 momentos. Un momento son 5 a 11 palabras (2 a 4 segundos); una frase larga se "
        "reparte en varios.\n\n"
        "PRIMERO, LO QUE SE VE ES EL TEMA\n"
        "- Lo que nombra la narración tiene que verse: si habla de un gato, se ve el gato; si habla de sus mejillas, plano detalle de sus mejillas."
        f"{aviso}\n"
        "- No pongas a una persona a explicar o señalar algo que podría verse directamente. Personas solo si el tema va de personas o si interactúan con el sujeto.\n"
        "- Sujetos sin dibujo propio (un pulpo, un virus, un planeta, un cerebro): especie=otro y su emoji.\n"
        "- Lo invisible se hace visible: olores, feromonas o aire = rastro; sonido o vibración = ondas; hormonas, virus, moléculas o energía = particulas; "
        "calor, calma o peligro = aura. Una parte concreta del cuerpo = resalte.\n"
        "- Los lugares y muebles salen del tema. Nada de oficinas ni salas si el tema no ocurre ahí.\n\n"
        "OVERLAYS (ejemplos animados superpuestos): "
        + ("como máximo 1 en todo el video" if dur["overlays"][1] == 1 else f"de {dur['overlays'][0]} a {dur['overlays'][1]} en todo el video, de tipos distintos")
        + ", justo donde la voz da un ejemplo, compara, enumera o habla de algo que se ve en una pantalla. En los demás momentos, overlays=[].\n"
        + "\n".join(f"- {k}: {v}." for k, v in CAT["overlays"].items()) +
        "\n- texto de cada item: 1 a 5 palabras. Los campos de item que no apliquen van vacíos y valor 0. titulo: 1 a 3 palabras o vacío. cuando: palabra de la "
        "narración en la que aparece. Un overlay necesita un momento de al menos 7 palabras.\n\n"
        f"PUESTA EN ESCENA: elige la que mejor le vaya al tema, y síguela de verdad:\n{ops}\n"
        + (f"Los videos anteriores ya usaron esto, no lo repitas: {usado}\n" if usado else "") +
        "- Varía de un momento a otro plano, encuadre y movimiento. Usa al menos 3 planos distintos en el video y algún primer_plano o detalle.\n"
        "- encuadre: dónde queda el foco en el cuadro. movimiento: seguir si camina o corre; sacudida solo en un golpe o susto.\n"
        "- transicion: cómo se entra a la escena. Distinta en cada una.\n"
        "- escenario=abstracto sirve para explicar mecanismos o conceptos. mar, espacio y cielo solo si el tema o una metáfora clara lo pide.\n\n"
        "PERSONAJES\n"
        "- 1 a 3, definidos una sola vez, con colores #rrggbb que contrasten entre sí. El primero es el protagonista.\n"
        "- En animales: piel = pelaje, plumas o escamas; color_pelo = manchas, rayas o alas; color_prenda = collar. El resto se ignora.\n"
        f"- pose, solo una de estas: {catalogo('poses')}.\n"
        "- frotar: un animal se restriega contra la otra figura. agachado: una persona se inclina a acariciar. Un animal no usa cama ni silla.\n"
        "- Dos personajes nunca comparten posicion, salvo si se abrazan. Se miran si interactúan. No dejes a todos siempre en el centro.\n"
        f"- sostiene, solo si se ve en la mano: {catalogo('objetos_mano')}.\n\n"
        f"PROPS (muebles y decorado): 0 a 3 por escena, solo si tienen que ver con el tema. tipo, uno de estos: {catalogo('props')}. Si no está, tipo=otro con "
        "nombre corto y un emoji. Si está en la lista, emoji va vacío.\n\n"
        "- entra=true solo en el momento en que alguien llega por una puerta (se añade sola); en los demás, false.\n"
        "- La escena avanza por lo que HACEN: que cambien de pose entre momentos, usen un prop, reaccionen al otro o a un overlay. No los muevas de sitio sin motivo.\n"
        "- meditar es sentarse con las piernas cruzadas; acostado necesita cama.\n\n"
        "ELEMENTOS: la mayoría de los momentos no llevan ninguno; como mucho 1. Aportan algo que la voz no dice, nunca adornan. particulas, ondas, aura, corazones, "
        "destello y confeti solo si la narración nombra justo eso.\n"
        "- particulas, rastro, resalte, aura, ondas, corazones: salen de la zona del personaje de=id. hacia=id del personaje al que llegan, o vacío. "
        "resalte admite texto de 1 a 3 palabras. corazones: cariño o un cierre cálido.\n"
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


VACIAS = set("de la el los las un una y o que en a tu te se es con por para lo no su sus al del como mas pero si ya le mi me son esta este eso esto cuando muy".split())


def repetidas(frases):
    """Parejas de frases que dicen casi lo mismo: el síntoma de un guion estirado."""
    bolsas = [{w[:6] for w in norm(f).split() if w not in VACIAS and len(w) > 2} for f in frases]
    return [(i, j) for i in range(len(bolsas)) for j in range(i + 1, len(bolsas))
            if min(len(bolsas[i]), len(bolsas[j])) > 2 and len(bolsas[i] & bolsas[j]) / min(len(bolsas[i]), len(bolsas[j])) >= 0.7]


def dicho(frase, texto):
    """La frase está en la narración, aunque cambie la puntuación o alguna palabra suelta."""
    f, t = norm(frase).split(), norm(texto).split()[-28:]
    return bool(f) and (" ".join(f) in " ".join(t) or sum(w in t for w in f) / len(f) >= 0.8)


def revisar(g, duracion="corto", tema=""):
    """Problemas que merecen pedir otra versión al LLM. Lo menor se arregla solo en traducir()."""
    ms, out = momentos(g), []
    if not ms or not g["personajes"]:
        return ["faltan momentos o personajes"]
    dur = DURACIONES[duracion]
    d = duracion_estimada(g) + COLA
    if not dur["min"] * 0.88 <= d <= dur["max"] * 1.1:  # el resto lo absorbe la velocidad de la voz
        n = len(" ".join(m["narracion"] for m in ms).split())
        out.append(f"la narración tiene {n} palabras y el video duraría unos {d:.0f} s; deben ser unas {palabras_objetivo(dur['meta'] - COLA)} palabras "
                   f"({dur['min']}–{dur['max']} s)" + (": añade contexto, ejemplos o un giro, sin repetir ideas" if d < dur["min"] else ""))
    if len(g["escenas"]) < dur["escenas"][0] - (1 if duracion != "corto" else 0):
        out.append(f"hay {len(g['escenas'])} escenas; para esta duración van de {dur['escenas'][0]} a {dur['escenas'][1]}")
    n_ov = sum(len(m.get("overlays", [])) for m in ms)
    if n_ov < dur["overlays"][0] - (1 if duracion == "largo" else 0):
        out.append(f"hay {n_ov} overlays; para esta duración van de {dur['overlays'][0]} a {dur['overlays'][1]}")
    frases = frases_de(g)
    media = sum(len(f.split()) for f in frases) / max(1, len(frases))
    if media < 6:
        out.append(f"las frases son telegráficas ({media:.0f} palabras de media): enlázalas en frases de 8 a 16 palabras")
    rep = repetidas(frases)
    if rep:
        out.append("hay relleno, estas frases dicen lo mismo: " + " / ".join(f"«{frases[i]}» y «{frases[j]}»" for i, j in rep[:2]))
    if frases:
        ini, fin = norm(frases[0]), frases[-1]
        textual = pide_dialogo(tema) and re.search(r"[\"“«*]", tema)  # el usuario trajo las frases escritas: mandan las suyas
        if len(ini.split()) > 11 and not textual:
            out.append(f"el gancho es largo ({len(ini.split())} palabras): la primera frase debe tener entre 4 y 10")
        if any(ini.startswith(c) for c in CLICHES):
            out.append("el gancho es un cliché: empieza por lo más sorprendente, sin '¿alguna vez...?' ni '¿sabías que...?'")
        if not 4 <= len(fin.split()) <= 20 and not textual:
            out.append(f"la última frase tiene {len(fin.split())} palabras: el cierre hablado debe tener entre 6 y 16")
        frase = limpio(g.get("cierre", {}).get("frase"))
        if not frase:
            out.append("falta cierre.frase, que es la última frase de la narración copiada igual")
        elif not dicho(frase, " ".join(frases)):
            out.append(f"cierre.frase («{frase}») no la dice la voz: tiene que ser la última frase de la narración")
        ultimas = f" {norm(' '.join(frases[-2:]))} "
        if pide_invitacion(tema) and not any(f" {r}" in ultimas for r in CAT["despedidas"]):
            out.append("el tema pide invitar a quien mira a seguir o reaccionar y el final no conecta con esa persona: que lo haga la última frase, de forma natural")
        if re.search(FORMULA, ultimas) and not re.search(FORMULA, f" {norm(tema)} "):
            out.append("el final usa una fórmula ('dale like', 'sígueme', 'suscríbete'): dilo de forma sutil, ligado a lo que se contó")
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
    if pide_dialogo(tema) and len({m.get("habla") for m in ms} & ids) < 2:
        out.append("el tema pide un diálogo: al menos 2 personajes deben hablar (campo habla con su id)")
    if not n_ov and not any(m["elementos"] for m in ms):
        out.append("no hay ningún elemento gráfico")
    return out


# ---------------- traducción ----------------
EFECTOS = ("particulas", "rastro", "resalte", "aura", "corazones")
# gestos que ya acompañan bien una despedida; si el final llega con otro, se cambia por uno de GESTOS
# cómo sigue una pose cuando el momento se parte en dos
SEGUNDA = {"de_pie": "hablar", "hablar": "invitar", "invitar": "hablar", "pensar": "encogerse", "encogerse": "hablar", "agobiado": "abatido", "abatido": "encogerse",
           "senalar": "hablar", "escuchar": "pensar", "saludar": "invitar", "celebrar": "aplaudir", "aplaudir": "hablar", "brazos_arriba": "invitar", "olfatear": "pensar"}
AMBIENTE = ("particulas", "aura", "ondas", "destello", "corazones", "confeti", "orbita", "gotas", "zzz")
ACTUADAS = {"saludar", "invitar", "aplaudir", "abrazar", "celebrar", "sostener", "encogerse", "escuchar", "senalar", "bailar", "agachado", "frotar", "brazos_arriba", "saltar"}
GESTOS = {"invitacion": [("sostener", "corazon"), ("invitar", "ninguno"), ("saludar", "ninguno")], "pregunta": [("invitar", "ninguno"), ("escuchar", "ninguno"), ("encogerse", "ninguno")],
          "reflexion": [("pensar", "ninguno"), ("invitar", "ninguno")], "conclusion": [("invitar", "ninguno"), ("aplaudir", "ninguno"), ("saludar", "ninguno")]}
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
        n = norm(valor or "").replace(" ", "_")
        if n in CAT[grupo]:
            return n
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
            "id": q, "voz": str(p.get("voz") or ""), "insignia": p.get("insignia") if p.get("insignia") in CAT["iconos"] else "",
            "nombre": limpio(p["nombre"], 24), "especie": especie, "emoji": emoji, "barba": bool(p.get("barba")), "gafas": bool(p.get("gafas")),
            "piel": self.color(p.get("piel"), "#f0b48c", q), "pelo": self.color(p.get("color_pelo"), "#3a241c", q),
            "peinado": self.elegir(p.get("peinado"), "peinados", "corto", q), "prenda": self.elegir(p.get("prenda"), "prendas", "sueter", q),
            "ropa": self.color(p.get("color_prenda"), a, q), "pantalon": self.color(p.get("color_pantalon"), b, q),
            "zapatos": self.color(p.get("color_zapatos"), "#2a2233", q),
        }

    def prop(self, o, donde):
        self.total["props"] += 1
        nombre = limpio(o.get("nombre") or o.get("tipo"), 18)
        pos = o.get("posicion") if o.get("posicion") in CAT["posiciones"] else "derecha"
        tipo = norm(o.get("tipo") or "").replace(" ", "_")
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
        iconos = [i for i in (self.icono(i, donde) for i in x.get("iconos", [])[:6]) if i]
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

    def icono(self, i, donde, defecto=""):
        n = norm(i or "").replace(" ", "_")
        cerca = n if n in CAT["iconos"] else next((k for k in CAT["iconos"] if len(n) > 3 and (n in k or k in n)), "")
        if not cerca and (n or defecto):
            self.nota("leve", "icono fuera del catálogo", donde, f"«{i}» → {defecto or 'se omite'}")
        return cerca or defecto

    def overlay(self, o, esc, donde, animal, i):
        """Ejemplo animado. Si no trae contenido suficiente se omite: un marco vacío es peor que nada."""
        self.total["overlays"] += 1
        items = [x for x in o.get("items", []) if limpio(x.get("texto")) or o.get("tipo") in ("telefono", "ventana")][:5]
        tipo = o.get("tipo")
        if tipo not in CAT["overlays"]:
            tipo = "pasos" if len(items) > 1 else "ventana"
            self.nota("leve", "overlay desconocido", donde, f"«{o.get('tipo')}» → {tipo}")
        if tipo == "grafica" and not any(int(x.get("valor") or 0) > 0 for x in items):
            tipo = "pasos"
            self.nota("leve", "gráfica sin cifras", donde, "se muestra como pasos")
        minimo, tope = {"telefono": (1, 4), "ventana": (1, 3), "interfaz": (1, 5), "comparacion": (2, 2), "pasos": (2, 4), "grafica": (2, 5), "chat": (2, 4)}[tipo]
        if len(items) < minimo:
            self.nota("leve", "overlay sin contenido", donde, f"{tipo} con {len(items)} items: se omite")
            return None
        out = []
        for k, x in enumerate(items[:tope]):
            y = {"texto": limpio(x.get("texto"), {"interfaz": 40 if k == 0 else 22, "chat": 34, "comparacion": 44, "pasos": 34}.get(tipo, 30))}
            if tipo in ("telefono", "ventana"):
                especie = self.elegir(x.get("especie") or (animal[0] if animal else "persona"), "especies", "persona", donde)
                y |= {"escenario": self.elegir(x.get("escenario") or esc, "escenarios", esc, donde, x.get("texto", "")), "especie": "persona" if especie == "otro" else especie,
                      "pose": self.elegir(x.get("pose") or "hablar", "poses", "hablar", donde, x.get("texto", "")), "expresion": ["feliz", "sorprendido", "risa", "hablando"][k % 4]}
            elif tipo == "grafica":
                y["valor"] = max(0, min(10**7, int(x.get("valor") or 0)))
            elif tipo != "chat" and not (tipo == "interfaz" and k < 2):
                y["icono"] = self.icono(x.get("icono"), donde, ["idea", "check", "estrella", "rayo"][k % 4])
            out.append(y)
        return {"tipo": tipo, "titulo": limpio(o.get("titulo"), 22), "items": out, "cuando": norm(o.get("cuando", "")), "acento": i}

    def overlay_auto(self, out):
        """Si la voz habla de videos o de una app y el guion no trajo ningún overlay, se arma uno con las propias escenas."""
        ms = [m for e in out["escenas"] for m in e["momentos"]]
        if any(m["overlays"] for m in ms):
            return
        for e in out["escenas"]:
            for m in e["momentos"]:
                hit = next(((t, norm(w)) for w in m["narracion"].split() for t, rs in CAT["overlays_auto"].items()
                            if any(norm(w) == r or (len(r) > 5 and norm(w).startswith(r)) for r in rs)), None)
                if not hit or m is ms[0] or m is ms[-1] or len(m["narracion"].split()) < 5:
                    continue
                if hit[0] == "telefono":
                    lugares = list(dict.fromkeys(x["escenario"] for x in out["escenas"]))
                    items = [{"texto": "", "escenario": lugares[k % len(lugares)], "especie": next(iter(self.pers.values()))["especie"].replace("otro", "persona"),
                              "pose": p, "expresion": x} for k, (p, x) in enumerate([("bailar", "risa"), ("grabar", "feliz"), ("hablar", "hablando")])]
                else:
                    items = [{"texto": limpio(out["titulo"], 34)}, {"texto": "Crear"}, {"texto": "Guion", "icono": "libro"}, {"texto": "Voz", "icono": "microfono"}, {"texto": "Video", "icono": "video"}]
                m["overlays"] = [{"tipo": hit[0], "titulo": "", "items": items, "cuando": hit[1], "acento": len(ms)}]
                self.nota("info", "overlay añadido por la narración", "todo", f"«{hit[1]}» → {hit[0]}")
                return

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

        entra = next((p["posicion"] for m in esc["momentos"] for p in m["personajes"] if p["entra"]), "")
        if entra and "puerta" not in tipos:
            poner("puerta", entra, "entrando")
        for pose, pos in usos:
            if pose == "acostado" and "cama" not in tipos:
                poner("cama", "centro", pose)
            if pose == "sentado" and not tipos & ASIENTOS:
                poner("banca" if esc["escenario"] in ("calle", "parque", "playa", "montana") else "sofa" if esc["escenario"] == "sala" else "silla", pos, pose)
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
            otros = sorted(m["personajes"], key=lambda p: p["id"] != m.get("habla"))[:1]  # quien habla se queda
            for o in otros:
                o.update(posicion="derecha", mira="izquierda")
            pose = poses[k % 5] if otros or poses[k % 5] != "frotar" else "sentado"
            m["personajes"] = [{"id": "sujeto", "posicion": "izquierda" if otros else "centro", "mira": "derecha", "pose": pose, "expresion": "neutro", "sostiene": "ninguno", "entra": False}, *otros]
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
        c = min(range(4, len(ps) - 3), key=lambda i: abs(i - mitad) - (3 if ps[i - 1][-1] in ",;:.?!" else 0))
        a, b = " ".join(ps[:c]), " ".join(ps[c:])
        en_b = [x for x in m["elementos"] if x["cuando"] and x["cuando"] in norm(b).split() and x["cuando"] not in norm(a).split()]
        orden = CAT["planos"]
        otro = orden[orden.index(m["plano"]) - 1] if m["plano"] in ("detalle", "primer_plano") else "primer_plano"
        self.nota("info", "momento largo partido", donde, f"{len(ps)} palabras → {c} + {len(ps) - c}")
        fijos = [x for x in m["elementos"] if x not in en_b]
        # la segunda mitad cambia de pose: el ritmo sale de lo que hace el personaje, no de adornos
        quienes = [dict(p, entra=False) for p in m["personajes"]]
        for p in quienes:
            if p["id"] == m["foco"] and self.pers[p["id"]]["especie"] == "persona" and (p["sostiene"] == "ninguno" or m["habla"]):
                p["pose"] = SEGUNDA.get(p["pose"], p["pose"])
        # un overlay sigue vivo durante las dos mitades, salvo que se nombre en la segunda
        ov_b = [o for o in m["overlays"] if o["cuando"] and o["cuando"] in norm(b).split() and o["cuando"] not in norm(a).split()]
        mitades = [{**m, "narracion": a, "elementos": fijos, "overlays": [o for o in m["overlays"] if o not in ov_b]},
                {**m, "narracion": b, "overlays": ov_b, "plano": otro, "movimiento": "acercar" if m["movimiento"] != "acercar" else "paneo", "personajes": quienes, "elementos": en_b}]
        return [x for y in mitades for x in self.partir(y, donde)]  # una frase muy larga puede necesitar más de un corte

    def turno(self, ps, habla):
        """Quien habla gesticula y mira al otro; quien escucha lo mira y no gesticula como si hablara. Devuelve el foco."""
        yo = next(p for p in ps if p["id"] == habla)
        otros = [p for p in ps if p is not yo]
        orden = CAT["posiciones"]
        for p in otros:
            p["mira"] = "derecha" if orden.index(yo["posicion"]) > orden.index(p["posicion"]) else "izquierda"
            if p["pose"] == "hablar":
                p["pose"] = "de_pie"
            if p["expresion"] == "hablando":
                p["expresion"] = "neutro"
        if otros:
            yo["mira"] = "derecha" if orden.index(otros[0]["posicion"]) > orden.index(yo["posicion"]) else "izquierda"
        if yo["pose"] == "de_pie" and self.pers[habla]["especie"] == "persona":
            yo["pose"] = "hablar"
        return habla

    def moderar(self, out):
        """Los efectos ambientales no son relleno: quedan los que la narración nombra y, como mucho, uno suelto cada siete momentos."""
        ms = [m for e in out["escenas"] for m in e["momentos"]]
        libres, ultimo, fuera = max(1, len(ms) // 7), -9, Counter()
        for i, m in enumerate(ms[:-1]):
            palabras = [norm(w) for w in m["narracion"].split()]
            poses = {p["pose"] for p in m["personajes"]}
            quedan = []
            for x in m["elementos"]:
                t = x["tipo"]
                if t in AMBIENTE:
                    dicho_ = any(w.startswith(r.strip()) for w in palabras for r in CAT["efectos_auto"].get(t, [])) or (t == "zzz" and "acostado" in poses) \
                        or (t == "corazones" and any(w.startswith(("amor", "quier", "carin", "enamor")) for w in palabras))
                    if any(q["tipo"] in AMBIENTE for q in quedan) or not (dicho_ or (libres and i - ultimo >= 4)):
                        fuera[t] += 1
                        continue
                    libres, ultimo = libres - (0 if dicho_ else 1), i
                quedan.append(x)
            m["elementos"] = quedan
            # si repite la pose del momento anterior en el mismo sitio, la cambia
            antes = {p["id"]: p for p in ms[i - 1]["personajes"]} if i else {}
            for p in m["personajes"]:
                if p["id"] == m["foco"] and self.pers[p["id"]]["especie"] == "persona" and p["id"] in antes and antes[p["id"]]["pose"] == p["pose"] and p["sostiene"] == "ninguno":
                    p["pose"] = SEGUNDA.get(p["pose"], p["pose"])
        if fuera:
            self.nota("info", "efectos de relleno retirados", "todo", ", ".join(f"{k} ×{v}" for k, v in fuera.items()))

    def dirigir(self, out, semilla, previo):
        """Anti-molde: ningún video repite por inercia la puesta en escena del anterior ni la suya propia."""
        rng = random.Random(semilla)
        ms = [m for e in out["escenas"] for m in e["momentos"]]
        usadas, fondos = [], previo.get("fondos", {})
        primera = previo.get("transiciones", [""])[0] if previo.get("transiciones") else ""
        for i, e in enumerate(out["escenas"]):
            t = e["transicion"]
            if i and (t in usadas or (i == 1 and t == primera)):
                e["transicion"] = rng.choice([x for x in CAT["transiciones"] if x not in usadas and x != t and not (i == 1 and x == primera)])
            if i:
                usadas = [*usadas, e["transicion"]][-6:]  # en videos largos una transición puede volver, pero lejos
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
        # quien presenta un overlay vertical lo mira y lo señala
        for m in ms:
            if any(o["tipo"] in ("telefono", "ventana") for o in m["overlays"]):
                for p in m["personajes"]:
                    if p["id"] == m["foco"]:
                        p["mira"] = "derecha"
                        if self.pers[p["id"]]["especie"] == "persona" and p["pose"] in ("de_pie", "hablar", "invitar", "caminar", "correr"):
                            p["pose"] = "senalar"
                        elif p["pose"] in ("caminar", "correr"):
                            p["pose"] = "sentado"
        for e in out["escenas"]:
            self.sostener_pareja(e)
        self.moderar(out)
        self.actuar_cierre(out, rng, previo)
        self.soltar_telefonos(out)
        for i, m in enumerate(ms[1:], 1):  # tras los ajustes, dos momentos seguidos nunca comparten plano y encuadre
            vecinos = {(n["plano"], n["encuadre"]) for n in ms[i - 1:i] + ms[i + 1:i + 2]}
            if (m["plano"], m["encuadre"]) == (ms[i - 1]["plano"], ms[i - 1]["encuadre"]):
                m["encuadre"] = next(x for x in CAT["encuadres"] if (m["plano"], x) not in vecinos)

    def sostener_pareja(self, e):
        """En un diálogo, un plano de uno solo no echa al otro de la habitación: sigue ahí, fuera de cuadro, y vuelve sin caminar."""
        ms = e["momentos"]
        for i, m in enumerate(ms):
            if not i or not m["habla"]:
                continue
            for p in ms[i - 1]["personajes"]:
                aqui = {x["id"] for x in m["personajes"]}
                vuelve = i == len(ms) - 1 or any(p["id"] == x["id"] for n in ms[i + 1:] for x in n["personajes"])
                if p["id"] in aqui or not vuelve or len(aqui) > 2 or self.pers[p["id"]]["especie"] != "persona" or p["posicion"] in {x["posicion"] for x in m["personajes"]}:
                    continue
                m["personajes"].append({**p, "pose": "escuchar", "sostiene": "ninguno", "entra": False})
                self.turno(m["personajes"], m["habla"])
                if m["plano"] in ("general", "medio"):
                    m["plano"] = "primer_plano"
                    vecinos = {(n["plano"], n["encuadre"]) for n in ms[max(0, i - 1):i] + ms[i + 1:i + 2]}
                    m["encuadre"] = next(x for x in [m["encuadre"], *CAT["encuadres"]] if ("primer_plano", x) not in vecinos)

    def soltar_telefonos(self, out):
        """Nadie termina el video con un teléfono en la mano, ni lo usa junto a un aro de luz, que además nunca queda entre dos personas."""
        ms = [m for e in out["escenas"] for m in e["momentos"]]
        for e in out["escenas"]:
            aro = any(o["tipo"] == "aro_luz" for o in e["props"])
            if aro and any({"izquierda", "derecha"} <= {p["posicion"] for p in m["personajes"]} for m in e["momentos"]):
                e["props"] = [o for o in e["props"] if o["tipo"] != "aro_luz"]
                self.nota("info", "aro de luz retirado", e["escenario"], "quedaba entre los dos personajes, pegado a sus manos")
            for m in e["momentos"]:
                if not (aro and len(m["personajes"]) > 1) and not any(m is x for x in ms[-2:]):
                    continue
                for p in m["personajes"]:
                    if p["sostiene"] == "telefono" or p["pose"] == "grabar":
                        p["sostiene"] = "ninguno"
                        if p["pose"] in ("grabar", "sostener"):
                            p["pose"] = "invitar" if p["id"] == m["foco"] else "escuchar"
                        self.nota("info", "teléfono retirado", "cierre" if any(m is x for x in ms[-2:]) else e["escenario"], f"{self.pers[p['id']]['nombre']} queda con las manos libres")

    def actuar_cierre(self, out, rng, previo):
        """La última frase se dice y se actúa: gesto hacia quien mira, plano cercano y un elemento que la acompaña."""
        m, tipo = out["escenas"][-1]["momentos"][-1], out["cierre"]["tipo"]
        yo = next((p for p in m["personajes"] if p["id"] == m["foco"]), m["personajes"][0])
        persona = self.pers[yo["id"]]["especie"] == "persona"
        gastada = yo["pose"] == previo.get("pose_final")
        if persona and (yo["pose"] not in ACTUADAS or gastada):
            pose, objeto = rng.choice([x for x in GESTOS[tipo] if x[0] != previo.get("pose_final")] or GESTOS[tipo])
            self.nota("info", "gesto de cierre", "cierre", f"{yo['pose']} → {pose}")
            yo.update(pose=pose, sostiene=objeto)
        elif not persona and yo["pose"] in ("acostado", "caido", "correr"):
            yo["pose"] = "sentado"
        if yo["expresion"] in ("neutro", "triste", "estresado", "cansado", "enojado", "dormido", "asustado"):
            yo["expresion"] = "hablando" if persona else "feliz"
        previos = [x for e in out["escenas"] for x in e["momentos"]][-2:-1]
        if m["plano"] == "detalle":
            m["plano"] = "medio" if previos and previos[0]["plano"] == "primer_plano" else "primer_plano"
        m["movimiento"] = "acercar"
        m["overlays"] = []
        sueltos = [x for x in m["elementos"] if x["tipo"] in AMBIENTE]
        m["elementos"] = [x for x in m["elementos"] if x not in sueltos[1:]]
        # si ya hubo un corazón en la mano al pedir el like, no se repite la idea con más corazones
        ya = any(p["sostiene"] == "corazon" for x in [m, *[y for e in out["escenas"] for y in e["momentos"]][-4:]] for p in x["personajes"])
        # un solo acento en la despedida: si la invitación ya trae su icono, no hacen falta corazones
        ya = ya or any(y["tipo"] == "icono" for x in [x for e in out["escenas"] for x in e["momentos"]][-3:] for y in x["elementos"])
        if ya:
            m["elementos"] = [x for x in m["elementos"] if x["tipo"] != "corazones"]
        if not any(x["tipo"] in ("corazones", "icono") for x in m["elementos"]) and not (ya and tipo == "invitacion"):
            base = {"texto": "", "de": yo["id"], "zona": "", "hacia": "", "valor": 0, "color": "coral", "iconos": [], "cuando": (norm(m["narracion"]).split() or [""])[len(norm(m["narracion"]).split()) // 2]}
            extra = {"invitacion": {**base, "tipo": "corazones", "zona": "mano" if persona else "cabeza"}, "pregunta": {**base, "tipo": "icono", "iconos": ["mensaje"]}}.get(tipo)
            if extra:
                m["elementos"] = [x for x in m["elementos"] if x["tipo"] not in ("confeti", "aura", "destello")][:1] + [extra]

    def cerrar(self, out, g, tema):
        """Garantiza que el video acabe en una frase dicha por la voz, aunque el LLM la haya dejado fuera de la narración."""
        c = g.get("cierre") or {}
        ms = [m for e in out["escenas"] for m in e["momentos"]]
        texto = " ".join(m["narracion"] for m in ms)
        frase = limpio(c.get("frase"), 140)
        if frase and not dicho(frase, texto):
            ultimo = ms[-1]
            nuevo = {**ultimo, "narracion": frase, "clave": norm(frase).split()[-1] if norm(frase) else "", "elementos": [], "overlays": [], "movimiento": "acercar",
                     "plano": "medio" if ultimo["plano"] != "medio" else "primer_plano", "personajes": [dict(p, entra=False) for p in ultimo["personajes"]]}
            out["escenas"][-1]["momentos"] += self.partir(nuevo, "cierre")
            self.nota("leve", "cierre añadido a la voz", "cierre", f"«{frase}» no estaba en la narración")
        ultimo = out["escenas"][-1]["momentos"][-1]
        if not re.search(r"[.!?…][\"»)]?$", ultimo["narracion"]):
            ultimo["narracion"] = ultimo["narracion"].rstrip(",;:—- ") + "."
        dicha = frases_de(out)[-1]
        tipo = "pregunta" if dicha.rstrip("\"») ").endswith("?") else "invitacion" if pide_invitacion(tema) else c.get("tipo") if c.get("tipo") in CIERRES else "conclusion"
        out["cierre"] = {"tipo": tipo, "frase": dicha}

    def podar(self, g, duracion):
        """Tope duro de 2 minutos: si el guion se pasa mucho, salen escenas centrales completas, nunca el gancho ni el cierre."""
        tope = DURACIONES[duracion]["max"] * 1.14 - COLA
        while duracion_estimada(g) > tope and len(g["escenas"]) > 3:
            k = min(range(1, len(g["escenas"]) - 1), key=lambda i: abs(duracion_estimada({"escenas": g["escenas"][:i] + g["escenas"][i + 1:]}) - tope))
            fuera = g["escenas"].pop(k)
            self.nota("grave", "guion demasiado largo", f"escena {k + 1}", "se quita: «" + " ".join(m["narracion"] for m in fuera["momentos"])[:70] + "…»")

    def traducir(self, g, tema="", estilo="", semilla=0, previo=None, duracion=""):
        g = copy.deepcopy(g)
        if duracion:
            self.podar(g, duracion)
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
                        "sostiene": self.elegir(p.get("sostiene") or "ninguno", "objetos_mano", "ninguno", dm), "entra": bool(p.get("entra"))})
                for p in ps:  # leer y grabar no se entienden con las manos vacías
                    if p["sostiene"] == "ninguno" and pers[p["id"]]["especie"] == "persona":
                        p["sostiene"] = {"leer": "libro", "grabar": "telefono"}.get(p["pose"], "ninguno")
                if not ps:  # nunca un escenario vacío: sigue quien estaba, o entra el protagonista
                    antes = esc["momentos"][-1]["personajes"] if esc["momentos"] else []
                    ps = [dict(p) for p in antes] or [{"id": next(iter(pers)), "posicion": "centro", "mira": "derecha", "pose": "de_pie",
                                                       "expresion": "neutro", "sostiene": "ninguno", "entra": False}]
                    self.nota("info", "momento sin personajes", dm, f"se muestra a {ps[0]['id']}")
                habla = m.get("habla") if m.get("habla") in pers else ""
                if m.get("habla") and not habla:
                    self.nota("leve", "habla alguien que no existe", dm, f"«{m['habla']}»: lo dice la voz en off")
                if habla and habla not in {p["id"] for p in ps}:  # quien habla siempre se ve
                    del ps[2:]
                    ps.append({"id": habla, "posicion": "derecha", "mira": "izquierda", "pose": "hablar", "expresion": "hablando", "sostiene": "ninguno", "entra": False})
                    self.nota("leve", "hablaba alguien que no estaba en escena", dm, f"se añade a {pers[habla]['nombre']}")
                previos = {p["id"] for p in esc["momentos"][-1]["personajes"]} if esc["momentos"] else set()
                for p in ps:  # solo entra quien no estaba
                    p["entra"] = p["entra"] and p["id"] not in previos and pers[p["id"]]["especie"] in ("persona", "perro", "gato")
                self.posiciones(ps, dm)
                plano = m["plano"] if m["plano"] in CAT["planos"] else "medio"
                els = [x for x in (self.elemento(x, {p["id"] for p in ps}, ps, dm) for x in m["elementos"][:3]) if x]
                foco = m.get("foco") if m.get("foco") in {p["id"] for p in ps} else (ps[0]["id"] if ps else "")
                if habla:
                    foco = self.turno(ps, habla)
                nuevo = {"habla": habla, "narracion": texto, "clave": norm(m.get("palabra_clave", "")), "plano": plano,
                         "encuadre": m.get("encuadre") if m.get("encuadre") in CAT["encuadres"] else "centrado",
                         "movimiento": m.get("movimiento") if m.get("movimiento") in CAT["movimientos"] else "fijo", "foco": foco, "personajes": ps, "elementos": els}
                nuevo["overlays"] = [o for o in (self.overlay(o, esc["escenario"], dm, animal, i * 3 + j) for o in m.get("overlays", [])[:1]) if o]
                self.efecto_del_tema(nuevo, dm)
                esc["momentos"] += self.partir(nuevo, dm)
            if esc["momentos"]:
                self.muebles(esc, d)
                escenas.append(esc)
        out = {"titulo": limpio(g["titulo"], 60), "estilo": estilo or (g["estilo"] if g["estilo"] in ESTILOS else ESTILOS[0]),
               "puesta": g.get("puesta", ""), "personajes": pers, "escenas": escenas}
        if escenas:
            self.overlay_auto(out)
            self.cerrar(out, g, tema)
            self.dirigir(out, semilla, previo or {})
        return out
