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
    return " ".join(palabras[:3]) or "desk workspace"

def limpiar_consulta(texto: str) -> str:
    sin_urls = re.sub(r"https?://\S+", " ", str(texto or ""))
    limpio = re.sub(r"[^\w\sáéíóúñÁÉÍÓÚÑ]", " ", sin_urls, flags=re.UNICODE)
    palabras = [
        p for p in limpio.split()
        if len(p) > 2 and p.lower() not in STOPWORDS_URL
    ]
    return " ".join(palabras[:4]) or limpiar_consulta_fallback()

archivos_activos = set()

for idx, escena in enumerate(escenas, start=1):
    base_consulta = escena.get("consultaPixabay") or f"{escena.get('titulo', '')} {tema_general}"
    consulta = limpiar_consulta(base_consulta)
    params = urllib.parse.urlencode({
        "key": api_key,
        "q": consulta,
        "lang": "es",
        "image_type": "photo",
        "per_page": 5,
        "safesearch": "true",
    })
    url = f"https://pixabay.com/api/?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": "MiEditorAutomatico/1.0"})

    imagen_relativa = escena.get("imagenArchivo", "")
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        hits = data.get("hits") or []
        if not hits and consulta != limpiar_consulta_fallback():
            params_fb = urllib.parse.urlencode({
                "key": api_key,
                "q": limpiar_consulta_fallback(),
                "image_type": "photo",
                "per_page": 5,
                "safesearch": "true",
            })
            with urllib.request.urlopen(f"https://pixabay.com/api/?{params_fb}", timeout=20) as resp_fb:
                hits = (json.loads(resp_fb.read().decode("utf-8")).get("hits") or [])

        if hits:
            img_url = str(hits[0].get("largeImageURL") or hits[0].get("webformatURL") or "").strip()
            if img_url.startswith("http://") or img_url.startswith("https://"):
                ext = Path(urllib.parse.urlparse(img_url).path).suffix.lower()
                if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
                    ext = ".jpg"
                nombre_archivo = f"escena_{idx}{ext}"
                destino = media_dir / nombre_archivo
                img_req = urllib.request.Request(img_url, headers={"User-Agent": "MiEditorAutomatico/1.0"})
                with urllib.request.urlopen(img_req, timeout=30) as img_resp:
                    destino.write_bytes(img_resp.read())
                imagen_relativa = f"assets/media/{nombre_archivo}"
                print(f"Escena {idx}: descargada '{imagen_relativa}' para '{consulta}'")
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
