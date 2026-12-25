#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Proveedores LLM del narrador del Motor 2 (Block Design), con respuesta en JSON estricto.

Se configura con FLUVO_LLM_PROVIDER y FLUVO_LLM_MODEL. Es independiente de
FLUVO_LLM / FLUVO_LLM_MODELO, que siguen siendo las del guion de exp1 y clasico.

Uso normal:
    from narrador import proveedores
    r = proveedores.pedir_json(prompt, esquema, sistema)   # r.datos, r.proveedor, r.modelo, r.avisos

Probar la configuración, o ver código HTTP y respuesta de cada paso si falla:
    python voz_local/narrador/proveedores.py
    python voz_local/narrador/proveedores.py --diagnostico
"""
import argparse
import http.client
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import llm_cliente  # noqa: E402

MODELOS = {
    "gemini": "gemini-3.8-flash",
    "claude": "claude-sonnet-5-6",
    "openai": "gpt-6-luna",
    "ollama": llm_cliente.MODELOS_POR_DEFECTO["ollama"],
}
CLAVES = {"gemini": "GEMINI_API_KEY", "claude": "ANTHROPIC_API_KEY", "openai": "OPENAI_API_KEY"}
POR_DEFECTO = "gemini"
RESPALDO = "ollama"
# Si el modelo configurado se queda mudo o saturado, se prueba este antes de caer a Ollama
ALTERNATIVO = {"gemini": "gemini-3.6-flash"}
SILENCIO = 75  # segundos sin recibir un solo byte antes de abandonar
TOTAL = 300  # segundos máximos por petición
TOTAL_RESPALDO = 180  # Ollama es solo para emergencias: no debe retener el trabajo
INTENTOS_RED = 2
ESPERA_MAX = 65  # segundos; el nivel gratuito limita por minuto


class ErrorProveedor(RuntimeError):
    """Fallo al hablar con un proveedor. `temporal` = puede funcionar más tarde; `mudo` = agotó el tiempo."""

    def __init__(self, mensaje: str, temporal: bool = False, espera: float | None = None, mudo: bool = False):
        super().__init__(mensaje)
        self.temporal = temporal
        self.mudo = mudo
        self.espera = espera


@dataclass
class Respuesta:
    datos: dict
    proveedor: str
    modelo: str
    entrada: int = 0  # tokens
    salida: int = 0  # tokens, incluido el razonamiento
    segundos: float = 0.0
    reintentos_json: int = 0
    avisos: list[str] = field(default_factory=list)


# ---------------- configuración ----------------
def modelo_ollama() -> str:
    """El modelo local que ya usa el proyecto, para no exigir otra descarga."""
    c = llm_cliente.config()
    return c["modelo"] if c["proveedor"] == "ollama" else MODELOS["ollama"]


def config() -> tuple[str, str]:
    """(proveedor, modelo) del narrador según el entorno."""
    llm_cliente.cargar_env()
    prov = os.environ.get("FLUVO_LLM_PROVIDER", "").strip().lower() or POR_DEFECTO
    if prov not in MODELOS:
        raise ErrorProveedor(f"FLUVO_LLM_PROVIDER={prov!r} no existe. Usa: {', '.join(MODELOS)}.")
    return prov, os.environ.get("FLUVO_LLM_MODEL", "").strip() or (modelo_ollama() if prov == "ollama" else MODELOS[prov])


def falta_clave(prov: str) -> str:
    """Nombre de la variable que falta, o cadena vacía si está todo listo."""
    llm_cliente.cargar_env()
    var = CLAVES.get(prov, "")
    return var if var and not os.environ.get(var, "").strip() else ""


# ---------------- HTTP ----------------
def _espera_sugerida(ex: urllib.error.HTTPError, cuerpo: str) -> float | None:
    cab = ex.headers.get("Retry-After", "") if ex.headers else ""
    m = re.fullmatch(r"\d+(?:\.\d+)?", cab.strip()) or re.search(r'"retryDelay":\s*"(\d+(?:\.\d+)?)s"', cuerpo)
    return float(m.group(m.lastindex or 0)) if m else None


def _leer_sse(r, limite: float) -> list[dict]:
    """Lee un flujo SSE completo. El silencio lo corta el timeout del socket; `limite`, la duración total."""
    eventos = []
    for linea in r:
        if time.monotonic() > limite:
            raise TimeoutError("límite total agotado")
        if linea.startswith(b"data:"):
            dato = linea[5:].strip()
            if dato and dato != b"[DONE]":
                eventos.append(json.loads(dato))
    return eventos


def _post(prov: str, url: str, cuerpo: dict, cabeceras: dict, timeout: float, limite: float | None = None):
    """POST con JSON. Con `limite` (reloj monotónico) lee la respuesta como SSE y devuelve la lista de eventos."""
    req = urllib.request.Request(url, data=json.dumps(cuerpo).encode("utf-8"),
                                 headers={"Content-Type": "application/json", **cabeceras})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return _leer_sse(r, limite) if limite else json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as ex:
        texto = ex.read().decode("utf-8", "replace")
        try:
            detalle = json.loads(texto)["error"]
            detalle = detalle["message"] if isinstance(detalle, dict) else str(detalle)
        except (ValueError, KeyError, TypeError):
            detalle = texto
        ayuda = f" Revisa {CLAVES[prov]} en .env." if prov in CLAVES and (ex.code in (401, 403) or "api key" in detalle.lower()) else ""
        raise ErrorProveedor(f"{prov} respondió HTTP {ex.code}: {' '.join(detalle.split())[:300]}{ayuda}",
                             temporal=ex.code == 429 or ex.code >= 500, espera=_espera_sugerida(ex, texto)) from ex
    except (OSError, http.client.HTTPException) as ex:  # incluye URLError, timeouts y cortes de conexión
        causa = getattr(ex, "reason", ex)
        if isinstance(causa, TimeoutError):
            raise ErrorProveedor(f"{prov} aceptó la petición pero no respondió a tiempo ({causa}).", temporal=True, mudo=True) from ex
        ayuda = " ¿Está abierto Ollama? Prueba: ollama list" if prov == "ollama" else ""
        raise ErrorProveedor(f"No pude conectar con {prov}: {causa}.{ayuda}", temporal=True) from ex
    except ValueError as ex:
        raise ErrorProveedor(f"{prov} devolvió una respuesta ilegible.", temporal=True) from ex


def _url(prov: str, defecto: str) -> str:
    # FLUVO_LLM__url_gemini, etc.: para usar un proxy o un servidor simulado en pruebas
    return (os.environ.get(f"FLUVO_LLM_URL_{prov.upper()}", "").strip() or defecto).rstrip("/")


def _url_gemini() -> str:
    return _url("gemini", "https://generativelanguage.googleapis.com/v1beta")


# ---------------- adaptadores: (texto, tokens de entrada, tokens de salida) ----------------
def _cuerpo_gemini(prompt: str, esquema: dict, sistema: str = "", formato_nuevo: bool = False) -> dict:
    """Petición de JSON a Gemini. La usan _gemini() y el diagnóstico, para que prueben exactamente lo mismo.

    Por defecto, responseMimeType + responseJsonSchema. Google los marca como antiguos en favor de
    responseFormat, donde el tipo es un enum (APPLICATION_JSON) y no un texto MIME.
    """
    if formato_nuevo:
        salida = {"responseFormat": {"text": {"mimeType": "APPLICATION_JSON", "schema": esquema}}}
    else:
        salida = {"responseMimeType": "application/json", "responseJsonSchema": esquema}
    cuerpo = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {**salida, "thinkingConfig": {"includeThoughts": True}},
    }
    if sistema:
        cuerpo["systemInstruction"] = {"parts": [{"text": sistema}]}
    return cuerpo


def _gemini(modelo, prompt, esquema, sistema, silencio, total):
    # En streaming y con resumen del razonamiento llegan datos mientras piensa: así se
    # distingue un modelo que trabaja de uno que se ha quedado mudo.
    url = f"{_url_gemini()}/models/{modelo}:streamGenerateContent?alt=sse"
    cab = {"x-goog-api-key": os.environ[CLAVES["gemini"]].strip()}
    limite = time.monotonic() + total
    try:
        eventos = _post("gemini", url, _cuerpo_gemini(prompt, esquema, sistema), cab, silencio, limite)
    except ErrorProveedor as ex:
        # Si Google retira los campos antiguos, se usa el formato nuevo sin intervención
        if "HTTP 400" not in str(ex) or not re.search(r"response_?(mime|json|schema)", str(ex), re.I):
            raise
        eventos = _post("gemini", url, _cuerpo_gemini(prompt, esquema, sistema, formato_nuevo=True), cab, silencio, limite)
    texto, motivo, uso = "", "", {}
    for ev in eventos:
        if "error" in ev:  # el fallo puede llegar con el flujo ya abierto
            cod = ev["error"].get("code", 500)
            raise ErrorProveedor(f"gemini respondió HTTP {cod}: {ev['error'].get('message', '')[:300]}",
                                 temporal=cod == 429 or cod >= 500)
        cand = (ev.get("candidates") or [{}])[0]
        texto += "".join(p.get("text", "") for p in (cand.get("content") or {}).get("parts") or [] if not p.get("thought"))
        motivo = (ev.get("promptFeedback") or {}).get("blockReason") or cand.get("finishReason") or motivo
        uso = ev.get("usageMetadata") or uso
    if not texto:
        raise ErrorProveedor(f"gemini no devolvió texto ({motivo or 'sin contenido'}). Prueba a reformular la premisa.")
    return texto, uso.get("promptTokenCount", 0), uso.get("candidatesTokenCount", 0) + uso.get("thoughtsTokenCount", 0)


def _claude(modelo, prompt, esquema, sistema, silencio, total):
    r = _post("claude", _url("claude", "https://api.anthropic.com/v1/messages"), {
        "model": modelo, "max_tokens": 32000, "system": sistema,
        "messages": [{"role": "user", "content": prompt}],
        "output_config": {"format": {"type": "json_schema", "schema": esquema}},
    }, {"x-api-key": os.environ[CLAVES["claude"]].strip(), "anthropic-version": "2026-10-21"}, total)
    texto = "".join(b.get("text", "") for b in r.get("content", []) if b.get("type") == "text")
    if not texto:
        raise ErrorProveedor(f"claude no devolvió texto ({r.get('stop_reason', 'sin contenido')}).")
    return texto, r["usage"]["input_tokens"], r["usage"]["output_tokens"]


def _openai(modelo, prompt, esquema, sistema, silencio, total):
    r = _post("openai", _url("openai", "https://api.openai.com/v1/chat/completions"), {
        "model": modelo,
        "messages": [{"role": "system", "content": sistema}, {"role": "user", "content": prompt}],
        "response_format": {"type": "json_schema", "json_schema": {"name": "fluvo", "strict": True, "schema": esquema}},
    }, {"Authorization": f"Bearer {os.environ[CLAVES['openai']].strip()}"}, total)
    msg = r["choices"][0]["message"]
    if not msg.get("content"):
        raise ErrorProveedor(f"openai no devolvió texto ({msg.get('refusal') or 'sin contenido'}).")
    return msg["content"], r["usage"]["prompt_tokens"], r["usage"]["completion_tokens"]


def _ollama(modelo, prompt, esquema, sistema, silencio, total):
    r = _post("ollama", _url("ollama", os.environ.get("OLLAMA_URL", "").strip() or "http://localhost:11434/api/chat"), {
        "model": modelo, "stream": False, "format": esquema,
        "options": {"temperature": 0.8, "num_ctx": 16384},
        "messages": [{"role": "system", "content": sistema}, {"role": "user", "content": prompt}],
    }, {}, total)
    return r["message"]["content"], r.get("prompt_eval_count", 0), r.get("eval_count", 0)


ADAPTADORES = {"gemini": _gemini, "claude": _claude, "openai": _openai, "ollama": _ollama}


# ---------------- esquema ----------------
def errores_esquema(v, e: dict, ruta: str = "$") -> list[str]:
    """Comprueba tipos, campos obligatorios y enums. Ningún proveedor garantiza el contrato al 100 %."""
    tipo = e["type"]
    ok = {"object": isinstance(v, dict), "array": isinstance(v, list), "string": isinstance(v, str),
          "boolean": isinstance(v, bool), "integer": isinstance(v, int) and not isinstance(v, bool),
          "number": isinstance(v, (int, float)) and not isinstance(v, bool)}[tipo]
    if not ok:
        return [f"{ruta}: se esperaba {tipo}"]
    if tipo == "object":
        faltan = [f"{ruta}.{k}: falta" for k in e.get("required", []) if k not in v]
        return faltan + [x for k, s in e.get("properties", {}).items() if k in v
                         for x in errores_esquema(v[k], s, f"{ruta}.{k}")]
    if tipo == "array":
        return [x for i, it in enumerate(v) for x in errores_esquema(it, e["items"], f"{ruta}[{i}]")]
    return [f"{ruta}: {v!r} no permitido"] if "enum" in e and v not in e["enum"] else []


# ---------------- uso ----------------
def _con_reintentos(prov, modelo, prompt, esquema, sistema, silencio, total):
    for intento in range(1, INTENTOS_RED + 1):
        try:
            return ADAPTADORES[prov](modelo, prompt, esquema, sistema, silencio, total)
        except ErrorProveedor as ex:
            espera = ex.espera if ex.espera is not None else 3.0
            # Tras un silencio no se insiste con el mismo modelo: solo duplicaría la espera
            if not ex.temporal or ex.mudo or prov == "ollama" or intento == INTENTOS_RED or espera > ESPERA_MAX:
                raise
            print(f"   [narrador] {ex} Reintento en {espera:.0f} s.", file=sys.stderr, flush=True)
            time.sleep(espera)


def pedir_a(prov: str, modelo: str, prompt: str, esquema: dict, sistema: str,
            silencio: float = SILENCIO, total: float = TOTAL) -> Respuesta:
    """Pide JSON a un modelo concreto, sin respaldo. Si no cumple el contrato, le devuelve los errores una vez."""
    var = falta_clave(prov)
    if var:
        raise ErrorProveedor(f"Falta {var} en .env para usar {prov}.")
    r, aviso, errs = Respuesta({}, prov, modelo), "", []
    for _ in range(2):
        t0 = time.time()
        texto, ent, sal = _con_reintentos(prov, modelo, prompt + aviso, esquema, sistema, silencio, total)
        r.segundos += time.time() - t0
        r.entrada += ent
        r.salida += sal
        try:
            datos = json.loads(re.sub(r"^```(?:json)?\s*|\s*```$", "", texto.strip()))
            errs = errores_esquema(datos, esquema)
        except json.JSONDecodeError as ex:
            datos, errs = None, [f"JSON inválido: {ex}"]
        if not errs:
            r.datos = datos
            return r
        r.reintentos_json += 1
        aviso = "\n\nTu respuesta anterior no cumplía el contrato: " + "; ".join(errs[:5]) + ". Devuelve el JSON completo corregido."
    raise ErrorProveedor(f"{prov}/{modelo} no devolvió un JSON válido: " + "; ".join(errs[:3]), temporal=True)


def pedir_json(prompt: str, esquema: dict, sistema: str, silencio: float = SILENCIO, total: float = TOTAL) -> Respuesta:
    """Modelo configurado -> modelo alternativo del mismo proveedor -> Ollama.

    Una clave rechazada o un modelo inexistente NO activan el respaldo: son errores
    de configuración y ocultarlos daría guiones peores sin explicación.
    """
    prov, modelo = config()
    cadena = [(prov, modelo)]
    motivos: list[str] = []
    if falta_clave(prov):
        cadena, motivos = [], [f"falta {falta_clave(prov)} en .env"]
    elif ALTERNATIVO.get(prov, modelo) != modelo:
        cadena.append((prov, ALTERNATIVO[prov]))
    if prov != RESPALDO:
        cadena.append((RESPALDO, modelo_ollama()))
    for p, m in cadena:
        if motivos:
            print(f"   [narrador] {motivos[-1]} Paso a {p} / {m}.", file=sys.stderr, flush=True)
        try:
            tope = min(total, TOTAL_RESPALDO) if motivos and p == RESPALDO else total
            r = pedir_a(p, m, prompt, esquema, sistema, silencio, tope)
        except ErrorProveedor as ex:
            if not ex.temporal:
                raise
            motivos.append(f"{m}: {ex}")
            continue
        if motivos:
            r.avisos.append(f"Respondió {p} / {m}. Antes falló: " + " | ".join(motivos))
        return r
    raise ErrorProveedor("Ningún modelo respondió. " + " | ".join(motivos), temporal=True)


# ---------------- diagnóstico ----------------
def _sonda(titulo: str, url: str, cuerpo: dict | None, espera: float) -> int:
    """Muestra código HTTP, tiempos y cuerpo sin interpretar. Devuelve el código, o 0 si no hubo respuesta."""
    clave = os.environ[CLAVES["gemini"]].strip()
    req = urllib.request.Request(url, data=json.dumps(cuerpo).encode("utf-8") if cuerpo else None,
                                 headers={"Content-Type": "application/json", "x-goog-api-key": clave})
    print(f"\n{titulo}\n  {req.get_method()} {url}", flush=True)
    t0 = time.monotonic()
    codigo, texto = 0, ""
    try:
        try:
            r = urllib.request.urlopen(req, timeout=espera)
        except urllib.error.HTTPError as ex:
            r = ex
        codigo = r.status
        print(f"  HTTP {codigo} · cabeceras en {time.monotonic() - t0:.1f} s", flush=True)
        with r:
            for linea in r:
                texto += linea.decode("utf-8", "replace")
                if time.monotonic() - t0 > espera * 2:
                    raise TimeoutError("límite total agotado")
        print(f"  Completa en {time.monotonic() - t0:.1f} s")
    except (OSError, http.client.HTTPException) as ex:
        print(f"  SIN RESPUESTA COMPLETA tras {time.monotonic() - t0:.1f} s: {type(ex).__name__}: {getattr(ex, 'reason', ex)}")
        codigo = 0
    limpio = " ".join(texto.replace(clave, "***").split())
    print(f"  Cuerpo: {limpio[:900] or '(vacío)'}{' [...]' if len(limpio) > 900 else ''}")
    return codigo


def diagnostico(espera: float = 40) -> int:
    var = falta_clave("gemini")
    if var:
        print(f"Falta {var} en .env")
        return 1
    clave = os.environ[CLAVES["gemini"]].strip()
    print(f"Clave: empieza por {clave[:3]!r}, {len(clave)} caracteres (no se muestra)")
    if re.search(r"[\s.…*]{3}|…|\*", clave):
        print("  OJO: parece una clave recortada. En AI Studio usa el botón de copiar, no el texto de la lista.")
    modelo = config()[1] if config()[0] == "gemini" else MODELOS["gemini"]
    otro = ALTERNATIVO["gemini"]
    hola = {"contents": [{"role": "user", "parts": [{"text": "Responde solo: hola"}]}]}
    con_json = _cuerpo_gemini("Saluda en español.", {
        "type": "object", "properties": {"saludo": {"type": "string"}}, "required": ["saludo"], "additionalProperties": False,
    }, "Respondes solo JSON.")
    base = _url_gemini()
    ficha = _sonda("1) Clave, URL y modelo (no genera nada)", f"{base}/models/{modelo}", None, 20)
    texto = _sonda(f"2) {modelo}: texto simple", f"{base}/models/{modelo}:generateContent", hola, espera)
    js = _sonda(f"3) {modelo}: JSON en streaming, como lo usa FLUVO", f"{base}/models/{modelo}:streamGenerateContent?alt=sse", con_json, espera)
    alt = _sonda(f"4) {otro}: lo mismo con el modelo alternativo", f"{base}/models/{otro}:streamGenerateContent?alt=sse", con_json, espera) if otro != modelo else js

    print("\nCONCLUSIÓN")
    if ficha in (400, 401, 403):
        print("  Google rechaza la clave: el motivo está en el cuerpo del paso 1.")
    elif ficha == 404:
        print(f"  El modelo {modelo} no existe o tu cuenta no tiene acceso. Revisa FLUVO_LLM_MODEL.")
    elif ficha == 0:
        print("  Ni siquiera responde la consulta básica: apunta a la red (antivirus, proxy, VPN), no al modelo.")
    elif js == 200:
        print("  Todo funciona ahora mismo. Si falló antes, fue un problema temporal del modelo.")
    elif js == 400:
        print("  Google no acepta el formato de la petición: envíame el cuerpo del paso 3.")
    elif 429 in (texto, js):
        print("  Cuota agotada: espera un minuto o hasta mañana, según indique el cuerpo.")
    elif alt == 200:
        print(f"  Clave, URL y red bien; falla {modelo}. Pon FLUVO_LLM_MODEL={otro} en .env.")
    elif texto == 200:
        print("  El texto simple funciona y el JSON no: envíame esta salida completa.")
    else:
        print("  La clave y la URL valen, pero ningún modelo genera. Prueba más tarde o usa FLUVO_LLM_PROVIDER=ollama.")
    return 0 if js == 200 else 1


def main() -> int:
    for flujo in (sys.stdout, sys.stderr):
        flujo.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Comprueba el LLM del narrador con una petición mínima.")
    ap.add_argument("--diagnostico", action="store_true", help="código HTTP y cuerpo de cada paso con Gemini")
    if ap.parse_args().diagnostico:
        return diagnostico()
    esquema = {"type": "object", "properties": {"titulo": {"type": "string"}, "gancho": {"type": "string"}},
               "required": ["titulo", "gancho"], "additionalProperties": False}
    try:
        prov, modelo = config()
        print(f"Configurado: {prov} / {modelo}. Esperando respuesta (máximo 40 s por modelo sin señal)...", flush=True)
        r = pedir_json("Premisa: cada vez que parpadeas generas dinero. Da un título y un gancho de una frase.",
                       esquema, "Eres guionista de videos cortos en español. Respondes solo JSON.", silencio=40, total=120)
    except ErrorProveedor as ex:
        print(f"ERROR: {ex}\nPara ver el detalle: añade --diagnostico al mismo comando.")
        return 1
    print(f"{'RESPALDO' if r.avisos else 'OK'}: respondió {r.proveedor} / {r.modelo} en {r.segundos:.1f} s "
          f"({r.entrada} + {r.salida} tokens)")
    print(f"  Título: {r.datos['titulo']}\n  Gancho: {r.datos['gancho']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
