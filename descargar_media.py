import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

base_dir = Path(__file__).resolve().parent
env_path = base_dir / ".env"
if env_path.exists():
    for linea in env_path.read_text(encoding="utf-8-sig").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        k, v = linea.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v

guion_path = base_dir / "public" / "guion.json"
media_dir = base_dir / "public" / "assets" / "media"
media_dir.mkdir(parents=True, exist_ok=True)

api_key = os.environ.get("PIXABAY_API_KEY", "").strip()
if not api_key:
    raise RuntimeError("Falta la variable de entorno PIXABAY_API_KEY o la entrada en .env.")

guion = json.loads(guion_path.read_text(encoding="utf-8-sig"))
escenas = guion.get("escenas", [])
tema_general = str(guion.get("titulo", "workspace"))
tema_ingles = str(guion.get("temaIngles", "")).strip()

STOPWORDS_URL = {
    "http", "https", "www", "com", "org", "net", "pixabay", "pexels",
    "photo", "photos", "image", "images", "url", "href", "src"
}


def limpiar_consulta_fallback() -> str:
    if tema_ingles:
        return tema_ingles
    palabras = [
        p for p in re.sub(r"[^\w\sáéíóúñÁÉÍÓÚÑ]", " ", tema_general, flags=re.UNICODE).split()
        if len(p) > 2 and p.lower() not in STOPWORDS_URL
    ]
    return " ".join(palabras[:3]) or "space galaxy"


consulta_fb = limpiar_consulta_fallback()


def limpiar_consulta(texto: str) -> str:
    sin_urls = re.sub(r"https?://\S+", " ", str(texto or ""))
    limpio = re.sub(r"[^\w\sáéíóúñÁÉÍÓÚÑ]", " ", sin_urls, flags=re.UNICODE)
    palabras = [
        p for p in limpio.split()
        if len(p) > 2 and p.lower() not in STOPWORDS_URL
    ][:4]
    # Una sola palabra es ambigua ("safe" -> beisbol): se completa con el tema general
    if len(palabras) < 2:
        palabras += [p for p in consulta_fb.split() if p.lower() not in [x.lower() for x in palabras]][:2]
    return " ".join(palabras[:4]) or consulta_fb


def buscar_hits_pixabay(query: str, lang: str = "en", per_page: int = 40, orientacion: str = "vertical") -> list[dict]:
    params_dict = {
        "key": api_key,
        "q": query,
        "image_type": "photo",
        "orientation": orientacion,
        "min_width": 720 if orientacion == "vertical" else 1000,
        "per_page": per_page,
        "safesearch": "true",
        "order": "popular",
    }
    if lang:
        params_dict["lang"] = lang
    url = f"https://pixabay.com/api/?{urllib.parse.urlencode(params_dict)}"
    req = urllib.request.Request(url, headers={"User-Agent": "FLUVO-Studio/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return data.get("hits") or []


def puntaje_hit(hit: dict, consulta: str) -> int:
    q = {w.lower() for w in consulta.split()}
    tags = {w for t in str(hit.get("tags", "")).lower().split(",") for w in t.strip().split()}
    return len(q & tags)


def elegir_hit_nuevo(hits: list[dict], ids_usados: set, urls_usadas: set, consulta: str = "", minimo: int = 1) -> dict | None:
    for hit in sorted(hits, key=lambda h: puntaje_hit(h, consulta), reverse=True):
        hit_id = hit.get("id")
        img_url = str(hit.get("largeImageURL") or hit.get("webformatURL") or "").strip()
        if not img_url.startswith(("http://", "https://")):
            continue
        if (hit_id is not None and hit_id in ids_usados) or img_url in urls_usadas:
            continue
        if consulta and puntaje_hit(hit, consulta) < minimo:
            continue
        return hit
    return None


archivos_activos = set()
ids_usados = set()
urls_usadas = set()

for idx, escena in enumerate(escenas, start=1):
    base_consulta = escena.get("consultaPixabay") or f"{escena.get('titulo', '')} {tema_general}"
    consulta = limpiar_consulta(base_consulta)

    imagen_relativa = escena.get("imagenArchivo") or ""
    hit_elegido = None

    try:
        intentos = [
            (consulta, "en", "vertical", 1),       # 1) consulta de la escena, fotos verticales, tags coinciden
            (consulta, "en", "all", 1),            # 2) misma consulta, cualquier orientación
            (consulta_fb, "en", "vertical", 1),    # 3) tema general vertical
            (consulta_fb, "en", "all", 1),         # 4) tema general, cualquier orientación
            (consulta_fb, "en", "all", 0),         # 5) último recurso: sin exigir tags
        ]
        vistos = set()
        for q, lang, orient, minimo in intentos:
            clave = (q, lang, orient, minimo)
            if clave in vistos:
                continue
            vistos.add(clave)
            hits = buscar_hits_pixabay(q, lang=lang, orientacion=orient)
            hit_elegido = elegir_hit_nuevo(hits, ids_usados, urls_usadas, q, minimo)
            if hit_elegido:
                consulta_usada = q
                break

        if hit_elegido:
            img_url = str(hit_elegido.get("largeImageURL") or hit_elegido.get("webformatURL") or "").strip()
            hit_id = hit_elegido.get("id")
            if hit_id is not None:
                ids_usados.add(hit_id)
            urls_usadas.add(img_url)

            ext = Path(urllib.parse.urlparse(img_url).path).suffix.lower()
            if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
                ext = ".jpg"
            nombre_archivo = f"escena_{idx}{ext}"
            destino = media_dir / nombre_archivo
            img_req = urllib.request.Request(img_url, headers={"User-Agent": "FLUVO-Studio/1.0"})
            with urllib.request.urlopen(img_req, timeout=30) as img_resp:
                destino.write_bytes(img_resp.read())
            imagen_relativa = f"assets/media/{nombre_archivo}"
            print(f"Escena {idx}: descargada '{imagen_relativa}' (id={hit_id}) para '{consulta_usada}'")
        else:
            print(f"Escena {idx}: sin foto nueva disponible para '{consulta}'")
    except Exception as exc:
        print(f"Escena {idx}: aviso al descargar para '{consulta}': {exc}")

    if imagen_relativa:
        escena["imagenArchivo"] = imagen_relativa
        archivos_activos.add(Path(imagen_relativa).name)

for archivo in media_dir.iterdir():
    if archivo.is_file() and archivo.name.startswith("escena_") and archivo.name not in archivos_activos:
        try:
            archivo.unlink()
        except Exception:
            pass

guion_path.write_text(json.dumps(guion, ensure_ascii=False, indent=2), encoding="utf-8")