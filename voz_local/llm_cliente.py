# -*- coding: utf-8 -*-
"""Cliente LLM configurable: Ollama por defecto u API compatible con OpenAI."""
import json
import os
import re
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
MODELOS_POR_DEFECTO = {"ollama": "qwen2.5:7b", "openai": "gpt-4o-mini"}
_RE_OLLAMA = re.compile(r"^(qwen|llama|mistral|gemma|phi|deepseek)[\w.-]*:\w", re.I)


def modelo_por_defecto(proveedor: str) -> str:
    return MODELOS_POR_DEFECTO.get(proveedor, MODELOS_POR_DEFECTO["ollama"])


def cargar_env() -> None:
    ruta = BASE / ".env"
    if not ruta.exists():
        return
    for linea in ruta.read_text(encoding="utf-8-sig").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        k, v = linea.split("=", 1)
        k, v = k.strip(), v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v


def config() -> dict:
    cargar_env()
    prov = os.environ.get("FLUVO_LLM", "ollama").strip().lower()
    if prov not in ("ollama", "openai"):
        prov = "ollama"
    # FLUVO_LLM_PROVIDER / FLUVO_LLM_MODEL son solo del Motor 2 (narrador/proveedores.py)
    modelo = os.environ.get("FLUVO_LLM_MODELO") or modelo_por_defecto(prov)
    return {
        "proveedor": prov,
        "modelo": modelo,
        "ollama_url": os.environ.get("OLLAMA_URL", "http://localhost:11434/api/chat"),
        "api_url": os.environ.get("FLUVO_LLM_API_URL", "https://api.openai.com/v1").rstrip("/"),
        "api_key": os.environ.get("FLUVO_LLM_API_KEY", "").strip(),
    }


def validar_proveedor(proveedor: str, modelo: str = "") -> tuple[bool, str]:
    cargar_env()
    cfg = config()
    prov = proveedor if proveedor in ("ollama", "openai") else cfg["proveedor"]
    model = (modelo or (cfg["modelo"] if prov == cfg["proveedor"] else modelo_por_defecto(prov))).strip()
    if prov == "openai":
        if not cfg["api_key"]:
            return False, (
                "API OpenAI-compatible necesita FLUVO_LLM_API_KEY en .env. "
                "Añádela y reinicia el servidor, o vuelve a seleccionar Ollama (local)."
            )
        if not model or _RE_OLLAMA.match(model):
            return False, (
                f"El modelo '{model or '(vacío)'}' es de Ollama. Para API OpenAI-compatible "
                "escribe el modelo de tu proveedor (ej. gpt-4o-mini) o vuelve a Ollama (local)."
            )
    return True, ""


def _json_txt(txt: str):
    txt = re.sub(r"^```(?:json)?\s*|\s*```$", "", str(txt).strip(), flags=re.I)
    return json.loads(txt)


def chat(messages, schema=None, temperature=0.7, timeout=300, modelo=None):
    cfg = config()
    prov, model = cfg["proveedor"], modelo or cfg["modelo"]
    if prov == "ollama":
        payload = {"model": model, "messages": messages, "stream": False,
                   "options": {"temperature": temperature, "num_ctx": 8192, "repeat_penalty": 1.1}}
        if schema is not None:
            payload["format"] = schema
        req = urllib.request.Request(cfg["ollama_url"], data=json.dumps(payload).encode("utf-8"),
                                     headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = json.loads(r.read().decode("utf-8"))
        except Exception as ex:
            raise RuntimeError(f"No pude hablar con Ollama en {cfg['ollama_url']} ({ex}). ¿Está abierto? Prueba: ollama list") from ex
        content = data["message"]["content"]
    else:
        if not cfg["api_key"]:
            raise RuntimeError("Falta FLUVO_LLM_API_KEY en .env para el proveedor openai.")
        payload = {"model": model, "messages": messages, "temperature": temperature, "stream": False}
        if schema is not None:
            payload["response_format"] = {"type": "json_object"}
        req = urllib.request.Request(cfg["api_url"] + "/chat/completions", data=json.dumps(payload).encode("utf-8"),
                                     headers={"Content-Type": "application/json", "Authorization": f"Bearer {cfg['api_key']}"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = json.loads(r.read().decode("utf-8"))
        except Exception as ex:
            raise RuntimeError(f"Error del proveedor LLM '{prov}' en {cfg['api_url']}: {ex}") from ex
        content = data["choices"][0]["message"]["content"]
    return _json_txt(content) if schema is not None else content
