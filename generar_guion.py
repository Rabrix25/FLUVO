import json
import re
import sys
import urllib.request
from pathlib import Path

tema = " ".join(sys.argv[1:]).strip() or "Cómo organizar tu espacio de trabajo en 3 pasos"
modelo = "llama3.2:3b"
base_dir = Path(__file__).resolve().parent
guion_path = base_dir / "public" / "guion.json"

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
    "pasos", "clave", "importante", "aprende", "asegúrate", "asegurate"
}

def limpiar_texto(valor, fallback=""):
    if not isinstance(valor, str):
        valor = "" if valor is None else str(valor)
    texto = re.sub(r"\s+", " ", valor).strip()
    texto = texto.strip('"').strip("'")
    if any(tok in texto for tok in ["escenas [(", "subtitulosFrases", '{"', "```"]):
        return fallback
    return texto or fallback

def extraer_conceptos(titulo: str, frases: list[str], cantidad: int = 3) -> list[str]:
    candidatos = []
    for f in frases:
        partes = re.split(r"[,.;:!?]+|\s+y\s+|\s+para\s+|\s+que\s+", f, flags=re.IGNORECASE)
        for p in partes:
            limpia = re.sub(r"\s+", " ", p).strip(" -–—")
            palabras = limpia.split()
            if 2 <= len(palabras) <= 5:
                candidatos.append(limpia)

    palabras_clave = []
    for w in re.findall(r"[A-Za-zÁÉÍÓÚÑáéíóúñ]{4,}", f"{titulo} {' '.join(frases)}"):
        wl = w.lower()
        if wl not in STOPWORDS and w.capitalize() not in palabras_clave:
            palabras_clave.append(w.capitalize())

    resultado = []
    for c in candidatos:
        if len(c) <= 32 and c not in resultado:
            resultado.append(c)
        if len(resultado) >= cantidad:
            break

    for pk in palabras_clave:
        if len(resultado) >= cantidad:
            break
        if pk not in resultado:
            resultado.append(pk)

    while len(resultado) < cantidad:
        resultado.append(f"Enfoque {len(resultado) + 1}")

    return resultado[:cantidad]

def estimar_segundos_frase(texto: str) -> float:
    palabras = len(texto.split())
    return round(max(2.0, min(4.5, palabras * 0.38 + 0.65)), 2)

prompt = (
    f"Crea un guion educativo claro y natural en español sobre: '{tema}'. "
    "Estructura el video con este orden narrativo: "
    "1) 'introduccion' (presenta el tema y el beneficio principal), "
    "2) 'situacion' (describe el problema o situación cotidiana cuando no se aplica), "
    "3) 'paso' (3 o 4 pasos prácticos, específicos y distintos entre sí), "
    "4) 'cierre' (resumen breve de cómo mantener el resultado). "
    "Evita repetir las mismas frases genéricas en todas las escenas. "
    "Devuelve SOLO un JSON válido con esta estructura: "
    '{"titulo":"...","escenas":[{"etiqueta":"INTRO","rol":"introduccion","tipoVisual":"flujo_pasos",'
    '"titulo":"...","subtitulo":"...","consultaPixabay":"...","frases":["frase 1","frase 2"],'
    '"nodos":["paso o idea concreta 1","paso o idea concreta 2","paso o idea concreta 3"],'
    '"metricas":[{"etiqueta":"Aspecto","valor":"Dato breve"},{"etiqueta":"Meta","valor":"Resultado breve"}]}]}. '
    "Genera entre 5 y 7 escenas en 'escenas'. Cada escena debe tener 2 frases cortas y naturales en 'frases', "
    "3 elementos cortos y específicos en 'nodos' (nunca 'Nodo A', 'Nodo B' o 'Nodo C') y 2 elementos en 'metricas' "
    "con etiquetas y valores cortos que no se corten. "
    "'tipoVisual' debe ser uno de: 'flujo_pasos', 'checklist_accion', 'comparativa_ui', 'stock_pix'."
)

payload = json.dumps({
    "model": modelo,
    "messages": [{"role": "user", "content": prompt}],
    "stream": False,
    "format": "json"
}).encode("utf-8")

req = urllib.request.Request(
    "http://localhost:11434/api/chat",
    data=payload,
    headers={"Content-Type": "application/json"},
    method="POST"
)

with urllib.request.urlopen(req, timeout=180) as resp:
    data = json.loads(resp.read().decode("utf-8"))

contenido = data.get("message", {}).get("content", "")
generado = json.loads(contenido)

raw_escenas = generado.get("escenas")
if not isinstance(raw_escenas, list) or len(raw_escenas) < 2:
    raise ValueError("Ollama no devolvió suficientes escenas válidas.")

tipos_validos = {"flujo_pasos", "checklist_accion", "comparativa_ui", "stock_pix"}
roles_validos = {"introduccion", "situacion", "paso", "cierre"}

escenas_limpias = []
cursor = 0.0
total_escenas = len(raw_escenas)

for idx, item in enumerate(raw_escenas, start=1):
    if not isinstance(item, dict):
        continue

    if idx == 1:
        rol_defecto = "introduccion"
        etiqueta_defecto = "INTRO"
    elif idx == 2:
        rol_defecto = "situacion"
        etiqueta_defecto = "SITUACIÓN"
    elif idx == total_escenas:
        rol_defecto = "cierre"
        etiqueta_defecto = "CIERRE"
    else:
        rol_defecto = "paso"
        etiqueta_defecto = f"PASO {idx - 2}"

    rol = str(item.get("rol") or rol_defecto).strip().lower()
    if rol not in roles_validos:
        rol = rol_defecto

    etiqueta = limpiar_texto(item.get("etiqueta"), etiqueta_defecto).upper()
    titulo_esc = limpiar_texto(item.get("titulo"), f"{etiqueta}: {tema[:45]}")

    frases_raw = item.get("frases")
    if not isinstance(frases_raw, list) or not frases_raw:
        sub_raw = item.get("subtitulosFrases") or []
        frases_raw = [
            (f.get("texto") if isinstance(f, dict) else f)
            for f in sub_raw
        ]

    frases_texto = []
    for f in frases_raw:
        limpia = limpiar_texto(f, "")
        if limpia:
            frases_texto.append(limpia)

    if not frases_texto:
        frases_texto = [titulo_esc, limpiar_texto(item.get("subtitulo"), tema)]

    sub_esc = limpiar_texto(item.get("subtitulo"), frases_texto[-1])

    if rol == "situacion":
        tipo_visual = "comparativa_ui"
    elif rol == "paso":
        orden_pasos = ["checklist_accion", "flujo_pasos", "stock_pix"]
        tipo_visual = orden_pasos[(idx - 3) % len(orden_pasos)]
    elif rol == "cierre":
        tipo_visual = "flujo_pasos"
    else:
        tipo_visual = str(item.get("tipoVisual") or "stock_pix").strip()
        if tipo_visual not in tipos_validos:
            tipo_visual = "stock_pix"

    consulta_pix = limpiar_texto(item.get("consultaPixabay"), "")
    if not consulta_pix:
        palabras = [
            p for p in re.sub(r"[^\w\sáéíóúñÁÉÍÓÚÑ]", " ", f"{titulo_esc} {tema}", flags=re.UNICODE).split()
            if len(p) > 2
        ]
        consulta_pix = " ".join(palabras[:3]) or "organized workspace desk"

    nodos_raw = item.get("nodos")
    nodos = []
    if isinstance(nodos_raw, list):
        for n in nodos_raw[:3]:
            nl = limpiar_texto(n, "")
            if nl and not re.match(r"^nodo\s*[a-z0-9]$", nl.strip().lower()):
                nodos.append(nl[:28])

    if len(nodos) < 3:
        extraidos = extraer_conceptos(titulo_esc, frases_texto, cantidad=3)
        for ex in extraidos:
            if ex not in nodos:
                nodos.append(ex[:28])
            if len(nodos) >= 3:
                break

    metricas_raw = item.get("metricas")
    metricas = []
    if isinstance(metricas_raw, list):
        for m in metricas_raw[:2]:
            if isinstance(m, dict):
                etq = limpiar_texto(m.get("etiqueta"), "Clave")[:18]
                val = limpiar_texto(m.get("valor"), "Listo")[:18]
                metricas.append({"etiqueta": etq, "valor": val})
    if len(metricas) < 2:
        metricas = [
            {"etiqueta": "Etapa", "valor": etiqueta[:16]},
            {"etiqueta": "Enfoque", "valor": (nodos[0][:16] if nodos else "Claro")},
        ]

    subtitulos_frases = []
    for texto_frase in frases_texto:
        dur_f = estimar_segundos_frase(texto_frase)
        ini_f = round(cursor, 2)
        fin_f = round(cursor + dur_f, 2)
        subtitulos_frases.append({
            "texto": texto_frase,
            "inicioSeg": ini_f,
            "finSeg": fin_f,
        })
        cursor = fin_f

    escena_previa = {}
    if idx - 1 < len(guion_actual.get("escenas", [])):
        escena_previa = guion_actual["escenas"][idx - 1]

    escenas_limpias.append({
        "id": idx,
        "etiqueta": etiqueta,
        "rol": rol,
        "tipoVisual": tipo_visual,
        "titulo": titulo_esc,
        "subtitulo": sub_esc,
        "consultaPixabay": consulta_pix,
        "inicioSeg": subtitulos_frases[0]["inicioSeg"],
        "finSeg": subtitulos_frases[-1]["finSeg"],
        "imagenArchivo": escena_previa.get("imagenArchivo", ""),
        "nodos": nodos,
        "metricas": metricas,
        "subtitulosFrases": subtitulos_frases,
    })

nuevo_guion = {
    "titulo": limpiar_texto(generado.get("titulo"), tema),
    "audioArchivo": guion_actual.get("audioArchivo", "assets/narracion_guion.wav"),
    "duracionSeg": escenas_limpias[-1]["finSeg"],
    "escenas": escenas_limpias,
}

guion_path.write_text(json.dumps(nuevo_guion, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Guion generado con Ollama ({modelo}): {len(escenas_limpias)} escenas | Duracion estimada: {nuevo_guion['duracionSeg']}s | Tema: {nuevo_guion['titulo']}")
