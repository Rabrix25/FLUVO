import json
import re
import sys
import urllib.request
from pathlib import Path

tema = " ".join(sys.argv[1:]).strip() or "Cómo organizar tu espacio de trabajo en 3 pasos"
modelo = "qwen2.5:7b"
base_dir = Path(__file__).resolve().parent
guion_path = base_dir / "public" / "guion.json"
OLLAMA_URL = "http://localhost:11434/api/chat"

guion_actual = {}
if guion_path.exists():
    try:
        guion_actual = json.loads(guion_path.read_text(encoding="utf-8-sig"))
    except Exception:
        guion_actual = {}

STOPWORDS = {
    "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "al",
    "en", "por", "para", "con", "sin", "sobre", "entre", "que", "y", "o", "u",
    "a", "tu", "tus", "su", "sus", "mi", "mis", "te", "se", "es", "son", "ser",
    "estar", "tener", "hacer", "muy", "mas", "más", "como", "cómo", "este",
    "esta", "estos", "estas", "ese", "esa", "esos", "esas", "uno", "paso",
    "pasos", "clave", "importante", "aprende", "asegúrate", "asegurate",
}

PUNTO_ROTO_RE = re.compile(r"([A-Za-zÁÉÍÓÚÑáéíóúñ]{3,})\.\s+([a-záéíóúñ])")
ABREVIATURAS_VALIDAS = {"dr.", "dra.", "sr.", "sra.", "ee.", "uu.", "ej.", "vs.", "aprox."}


def llamar_ollama(messages, *, json_mode=False, temperature=0.88, repeat_penalty=1.22):
    payload = {
        "model": modelo,
        "messages": messages,
        "stream": False,
        "options": {
            "temperature": temperature,
            "repeat_penalty": repeat_penalty,
            "num_predict": 1400,
        },
    }
    if json_mode:
        payload["format"] = "json"
    req = urllib.request.Request(
        OLLAMA_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=300) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return (data.get("message") or {}).get("content", "")


def reparar_puntos_rotos(texto: str) -> str:
    def _repl(m):
        p, s = m.group(1), m.group(2)
        return m.group(0) if f"{p.lower()}." in ABREVIATURAS_VALIDAS else f"{p} {s}"
    return PUNTO_ROTO_RE.sub(_repl, texto)


def limpiar_texto(valor, fallback=""):
    if not isinstance(valor, str):
        valor = "" if valor is None else str(valor)
    texto = reparar_puntos_rotos(re.sub(r"\s+", " ", valor).strip().strip('"').strip("'"))
    if any(tok in texto for tok in ["escenas [(", "subtitulosFrases", '{"', "```"]):
        return fallback
    return texto or fallback


def extraer_json_robusto(texto: str) -> dict:
    limpio = re.sub(r"^```(?:json)?\s*|\s*```$", "", texto.strip())
    try:
        d = json.loads(limpio)
        return d if isinstance(d, dict) else {}
    except Exception:
        m = re.search(r"\{.*\}", limpio, flags=re.DOTALL)
        if m:
            try:
                d = json.loads(m.group(0))
                return d if isinstance(d, dict) else {}
            except Exception:
                pass
        return {}


def generar_bloques_guion(tema_str: str, cantidad: int = 5) -> list[dict]:
    system_msg = (
        "Eres director y guionista de documentales cortos para redes verticales. "
        "Escribes guiones con escena, tensión, detalles concretos y respiración para locución humana. "
        "PROHIBIDO entregar resúmenes telegráficos o frases sueltas sin desarrollo."
    )
    user_msg = (
        f"Escribe un guion completo de locución sobre: '{tema_str}'.\n"
        f"Devuelve EXACTAMENTE {cantidad} bloques separados por una línea en blanco.\n"
        "Cada bloque debe tener este formato exacto de 2 líneas:\n"
        "[RITMO: intención corta | PAUSA: 0.4s]\n"
        "Texto hablado de 55 a 85 palabras (2 a 4 oraciones conectadas, con ejemplos, contrastes y causa-efecto).\n\n"
        "Arco dramático obligatorio:\n"
        "1. Apertura: una imagen o pregunta incómoda que te meta de golpe en el problema.\n"
        "2. Escalada: por qué lo que parecía imposible empezó a cobrar sentido y qué costó.\n"
        "3. Quiebre: el muro técnico o humano donde casi todo falla (energía, calor, tiempo, margen de error).\n"
        "4. Giro: cómo se resolvió con una idea distinta y qué cambió en la práctica.\n"
        "5. Remate: cierre con peso, sin moraleja cursi ni cliché vacío.\n"
        "No uses listas con viñetas ni repitas 'Pero ¿cómo...?'."
    )
    raw = llamar_ollama(
        [{"role": "system", "content": system_msg}, {"role": "user", "content": user_msg}],
        json_mode=False,
        temperature=0.9,
        repeat_penalty=1.22,
    )

    bloques = []
    for chunk in re.split(r"\n\s*\n+", raw.strip()):
        lineas = [l.strip() for l in chunk.splitlines() if l.strip()]
        if not lineas:
            continue
        ritmo = "directo"
        pausa = 0.4
        texto_lineas = lineas
        m_meta = re.match(r"^\[?RITMO:\s*([^|\]]+?)(?:\|\s*PAUSA:\s*([0-9.]+)s?)?\]?$", lineas[0], re.IGNORECASE)
        if m_meta:
            ritmo = limpiar_texto(m_meta.group(1), "directo")
            if m_meta.group(2):
                try:
                    pausa = float(m_meta.group(2))
                except ValueError:
                    pausa = 0.4
            texto_lineas = lineas[1:]

        guion_texto = limpiar_texto(" ".join(texto_lineas), "")
        guion_texto = re.sub(r"^(?:bloque|escena|acto)\s*\d+[:.-]?\s*", "", guion_texto, flags=re.IGNORECASE)
        if guion_texto:
            if guion_texto[-1] not in ".!?":
                guion_texto += "."
            bloques.append({"ritmo": ritmo, "pausaSeg": pausa, "texto": guion_texto})

    if len(bloques) < 2:
        raise ValueError("Ollama no devolvió un guion con bloques desarrollados.")
    return bloques[:6]


def extraer_conceptos(titulo: str, texto: str, cantidad: int = 3) -> list[str]:
    palabras = [
        w.capitalize() for w in re.findall(r"[A-Za-zÁÉÍÓÚÑáéíóúñ]{4,}", f"{titulo} {texto}")
        if w.lower() not in STOPWORDS
    ]
    out = []
    for p in palabras:
        if p not in out:
            out.append(p)
        if len(out) >= cantidad:
            break
    while len(out) < cantidad:
        out.append(f"Clave {len(out) + 1}")
    return out[:cantidad]


def estimar_segundos(texto: str, pausa: float = 0.4) -> float:
    return round(max(6.0, len(texto.split()) * 0.44 + pausa + 0.8), 2)


bloques = generar_bloques_guion(tema, cantidad=5)

meta_prompt = (
    f"Tema: '{tema}'. Asigna metadatos visuales a cada bloque SIN alterar su texto:\n"
    '{"titulo":"...","escenas":[{"etiqueta":"...","rol":"...","tipoVisual":"stock_pix",'
    '"varianteLayout":"hero_imagen","iconoClave":"orbita","etiquetaCorta":"...",'
    '"titulo":"...","consultaPixabay":"space launch","nodos":["a","b","c"],'
    '"metricas":[{"etiqueta":"Eje","valor":"Dato"},{"etiqueta":"Matiz","valor":"Idea"}]}]}\n'
    f"Exactamente {len(bloques)} escenas.\n"
    + "\n".join(f"{i}. {b['texto'][:140]}" for i, b in enumerate(bloques, start=1))
)

meta_data = {}
try:
    meta_data = extraer_json_robusto(
        llamar_ollama([{"role": "user", "content": meta_prompt}], json_mode=True, temperature=0.4, repeat_penalty=1.08)
    )
except Exception:
    meta_data = {}

raw_meta = meta_data.get("escenas") if isinstance(meta_data.get("escenas"), list) else []
tipos_validos = {"flujo_pasos", "checklist_accion", "comparativa_ui", "stock_pix"}
layouts_orden = ["hero_imagen", "comparativa", "lista_hitos", "curva_progreso", "resumen_metricas"]

escenas_limpias = []
cursor = 0.0
prev_escenas = guion_actual.get("escenas", []) if isinstance(guion_actual.get("escenas"), list) else []

for idx, bloque in enumerate(bloques, start=1):
    parrafo = bloque["texto"]
    item = raw_meta[idx - 1] if idx - 1 < len(raw_meta) and isinstance(raw_meta[idx - 1], dict) else {}
    dur = estimar_segundos(parrafo, bloque["pausaSeg"])
    ini = round(cursor, 2)
    fin = round(cursor + dur, 2)
    cursor = fin

    etiqueta = limpiar_texto(item.get("etiqueta"), "APERTURA" if idx == 1 else ("REMATE" if idx == len(bloques) else f"ACTO {idx}")).upper()
    rol = re.sub(r"[^a-záéíóúñ0-9_-]+", "", str(item.get("rol") or "desarrollo").lower()) or "desarrollo"
    titulo_esc = limpiar_texto(item.get("titulo"), etiqueta.title())
    tipo_visual = item.get("tipoVisual") if item.get("tipoVisual") in tipos_validos else "stock_pix"
    layout = item.get("varianteLayout") if item.get("varianteLayout") in layouts_orden else layouts_orden[(idx - 1) % len(layouts_orden)]
    if escenas_limpias and escenas_limpias[-1]["varianteLayout"] == layout:
        layout = layouts_orden[(layouts_orden.index(layout) + 1) % len(layouts_orden)]

    nodos = [limpiar_texto(n, "")[:28] for n in (item.get("nodos") or [])[:3] if limpiar_texto(n, "")]
    if len(nodos) < 3:
        for c in extraer_conceptos(titulo_esc, parrafo, 3):
            if c not in nodos:
                nodos.append(c)
            if len(nodos) == 3:
                break

    metricas = item.get("metricas") if isinstance(item.get("metricas"), list) and len(item.get("metricas")) >= 2 else [
        {"etiqueta": "Ritmo", "valor": bloque["ritmo"][:16]},
        {"etiqueta": "Pausa", "valor": f"{bloque['pausaSeg']}s"},
    ]
    prev = prev_escenas[idx - 1] if idx - 1 < len(prev_escenas) and isinstance(prev_escenas[idx - 1], dict) else {}

    escenas_limpias.append({
        "id": idx,
        "etiqueta": etiqueta,
        "rol": rol,
        "ritmo": bloque["ritmo"],
        "pausaSeg": bloque["pausaSeg"],
        "tipoVisual": tipo_visual,
        "varianteLayout": layout,
        "iconoClave": re.sub(r"[^a-záéíóúñ0-9_]+", "", str(item.get("iconoClave") or "orbita").lower()) or "orbita",
        "etiquetaCorta": limpiar_texto(item.get("etiquetaCorta"), nodos[0])[:24],
        "titulo": titulo_esc,
        "subtitulo": parrafo,
        "consultaPixabay": limpiar_texto(item.get("consultaPixabay"), "space launch"),
        "inicioSeg": ini,
        "finSeg": fin,
        "imagenArchivo": prev.get("imagenArchivo", ""),
        "nodos": nodos,
        "metricas": metricas[:2],
        "subtitulosFrases": [{"texto": parrafo, "inicioSeg": ini, "finSeg": fin}],
    })

nuevo_guion = {
    "titulo": limpiar_texto(meta_data.get("titulo"), tema),
    "audioArchivo": guion_actual.get("audioArchivo", "assets/narracion_guion.wav"),
    "duracionSeg": escenas_limpias[-1]["finSeg"],
    "estimacionPrevia": True,
    "escenas": escenas_limpias,
}
guion_path.write_text(json.dumps(nuevo_guion, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Guion OK ({modelo}): {len(escenas_limpias)} actos | {nuevo_guion['duracionSeg']}s (estimacion previa)")