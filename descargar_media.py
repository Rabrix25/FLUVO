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

STOPWORDS_URL = {
    "http", "https", "www", "com", "org", "net", "pixabay", "pexels",
    "photo", "photos", "image", "images", "url", "href", "src"
}

def limpiar_consulta_fallback() -> str:
    palabras = [
        p for p in re.sub(r"[^\w\sáéíóúñÁÉÍÓÚÑ]", " ", tema_general, flags=re.UNICODE).split()
        if len(p) > 2 and p.lower() not in STOPWORDS_URL
    ]
    return " ".join(palabras[:3]) or "space galaxy"

def limpiar_consulta(texto: str) -> str:
    sin_urls = re.sub(r"https?://\S+", " ", str(texto or ""))
    limpio = re.sub(r"[^\w\sáéíóúñÁÉÍÓÚÑ]", " ", sin_urls, flags=re.UNICODE)
    palabras = [
        p for p in limpio.split()
        if len(p) > 2 and p.lower() not in STOPWORDS_URL
    ]
    return " ".join(palabras[:4]) or limpiar_consulta_fallback()

def buscar_hits_pixabay(query: str, lang: str = "es", per_page: int = 15) -> list[dict]:
    params_dict = {
        "key": api_key,
        "q": query,
        "image_type": "photo",
        "per_page": per_page,
        "safesearch": "true",
    }
    if lang:
        params_dict["lang"] = lang
    url = f"https://pixabay.com/api/?{urllib.parse.urlencode(params_dict)}"
    req = urllib.request.Request(url, headers={"User-Agent": "FLUVO-Studio/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return data.get("hits") or []

def elegir_hit_nuevo(hits: list[dict], ids_usados: set, urls_usadas: set) -> dict | None:
    for hit in hits:
        hit_id = hit.get("id")
        img_url = str(hit.get("largeImageURL") or hit.get("webformatURL") or "").strip()
        if not img_url.startswith(("http://", "https://")):
            continue
        if (hit_id is not None and hit_id in ids_usados) or img_url in urls_usadas:
            continue
        return hit
    return None

archivos_activos = set()
ids_usados = set()
urls_usadas = set()
consulta_fb = limpiar_consulta_fallback()

for idx, escena in enumerate(escenas, start=1):
    base_consulta = escena.get("consultaPixabay") or f"{escena.get('titulo', '')} {tema_general}"
    consulta = limpiar_consulta(base_consulta)

    imagen_relativa = escena.get("imagenArchivo", "")
    hit_elegido = None

    try:
        # 1) Intento principal en español
        hits = buscar_hits_pixabay(consulta, lang="es", per_page=15)
        hit_elegido = elegir_hit_nuevo(hits, ids_usados, urls_usadas)

        # 2) Si no hay hits nuevos, intenta misma consulta sin restringir idioma
        if not hit_elegido:
            hits_intl = buscar_hits_pixabay(consulta, lang="", per_page=15)
            hit_elegido = elegir_hit_nuevo(hits_intl, ids_usados, urls_usadas)

        # 3) Fallback al tema general en español
        if not hit_elegido and consulta != consulta_fb:
            hits_fb = buscar_hits_pixabay(consulta_fb, lang="es", per_page=15)
            hit_elegido = elegir_hit_nuevo(hits_fb, ids_usados, urls_usadas)

        # 4) Último fallback: tema general sin filtro de idioma
        if not hit_elegido and consulta != consulta_fb:
            hits_fb_intl = buscar_hits_pixabay(consulta_fb, lang="", per_page=15)
            hit_elegido = elegir_hit_nuevo(hits_fb_intl, ids_usados, urls_usadas)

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
            print(f"Escena {idx}: descargada '{imagen_relativa}' (id={hit_id}) para '{consulta}'")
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
