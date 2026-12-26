#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Motor 3 (Vector2D): tema -> guion -> voz -> sincronía -> video 2D plano.

  python herramientas/motor_3_2d/motor3.py --tema "¿Por qué procrastinamos?" --duracion medio
  python herramientas/motor_3_2d/motor3.py --guion herramientas/motor_3_2d/guion_ejemplo.json   # sin LLM

Solo escribe en out/. server.py lo lanza para la opción Vector2D (--trabajo, --mp4, --progreso).
Nunca crea videos mudos: si no hay voz, termina con error.
"""
import argparse
import importlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
from collections import Counter
from importlib import metadata
from pathlib import Path

AQUI = Path(__file__).resolve().parent
BASE = AQUI.parent.parent
sys.path[:0] = [str(AQUI), str(BASE / "voz_local")]
import contrato as C  # noqa: E402
from narrador import proveedores as P  # noqa: E402

FPS = 30
SALIDA = BASE / "out" / "vector2d"
HISTORIAL = SALIDA / "historial.json"  # común a todos los videos, para no repetir puesta en escena
# margen que se le da al LLM: (silencio máximo, total) en segundos. Un guion largo son unos 15 000 tokens
ESPERA = {"corto": (90, 300), "medio": (110, 360), "largo": (130, 480)}
# segundos mínimos para que cada overlay se entienda; en los que muestran varias piezas se suma por pieza
OVERLAY_MIN = {"telefono": (1.2, 1.0), "ventana": (0.8, 1.1), "interfaz": (2.6, 0.2), "comparacion": (2.6, 0), "pasos": (0.8, 0.7), "grafica": (1.6, 0.3), "chat": (0.6, 0.8)}
PROGRESO = False


def avance(etapa, progreso, mensaje, tipo="etapa", **extra):
    """Con --progreso, una línea @@JSON que server.py reenvía a la página; si no, texto normal."""
    if PROGRESO:
        print("@@" + json.dumps({"tipo": tipo, "etapa": etapa, "progreso": progreso, "mensaje": mensaje, "extra": extra}, ensure_ascii=False), flush=True)
    else:
        print(f"[{etapa}] {mensaje}", flush=True)


# ---------------- guion ----------------
def leer_historial():
    try:
        h = json.loads(HISTORIAL.read_text(encoding="utf-8"))
        return [x for x in h if isinstance(x, dict)] if isinstance(h, list) else []
    except (OSError, ValueError):
        return []


def recordar(historial, g, esc):
    ms = [m for e in esc["escenas"] for m in e["momentos"]]
    historial.append({
        "tema": g.get("tema", "")[:200], "duracion": round(esc["frames"] / FPS), "overlays": [o["tipo"] for e in esc["escenas"] for o in e["overlays"]], "estilo": esc["estilo"], "puesta": esc["puesta"], "escenarios": [e["escenario"] for e in esc["escenas"]],
        "transiciones": [e["transicion"] for e in esc["escenas"][1:]], "fondos": {e["escenario"]: e["variante"] % 3 for e in esc["escenas"]},
        "planos": [m["plano"] for m in ms], "pose_final": ms[-1]["personajes"][0]["pose"] if ms[-1]["personajes"] else "",
        "props": sorted({o["tipo"] for e in esc["escenas"] for o in e["props"]})})
    HISTORIAL.parent.mkdir(parents=True, exist_ok=True)
    HISTORIAL.write_text(json.dumps(historial[-12:], ensure_ascii=False, indent=1), encoding="utf-8")


def sugerir_puestas(historial, n=4):
    """Las n puestas en escena que llevan más tiempo sin usarse."""
    usadas = [x.get("puesta") for x in historial]
    return sorted(C.CAT["puestas"], key=lambda p: max((i for i, u in enumerate(usadas) if u == p), default=-1))[:n]


def resumen_usado(historial):
    return "; ".join(f"{'+'.join(x.get('escenarios', []))} con {', '.join(x.get('props', [])[:4]) or 'sin muebles'}, abre en {(x.get('planos') or ['?'])[0]}"
                     f" y termina en {x.get('pose_final') or '?'}" for x in historial[-3:])


def escribir_guion(tema, duracion, estilo, notas, historial):
    def pedir(nota, pct, que):
        avance("guion", pct, f"{que} con {P.config()[1]}...")
        silencio, total = ESPERA[duracion]
        r = P.pedir_json(C.prompt(tema, duracion, estilo, sugerir_puestas(historial), resumen_usado(historial), nota), C.ESQUEMA, C.SISTEMA,
                         silencio=silencio, total=total)
        notas["llm"].append(f"{que}: {r.proveedor} / {r.modelo}, {r.segundos:.0f} s, {r.entrada} + {r.salida} tokens")
        notas["respaldos"] += r.avisos
        return r.datos

    g = pedir("", 10, "Guion")
    fallos = C.revisar(g, duracion, tema)
    if fallos:
        notas["guion"].append("La primera versión incumplía: " + "; ".join(fallos))
        try:
            g2 = pedir("\n\nTu versión anterior falló: " + "; ".join(fallos) + ". Corrígelo y devuelve el JSON completo.", 26, "Guion corregido")
        except P.ErrorProveedor as ex:  # mejor un guion imperfecto que ninguno
            notas["guion"].append(f"No se pudo corregir ({ex}); se usa la primera versión")
        else:
            otros = C.revisar(g2, duracion, tema)
            if len(otros) <= len(fallos):
                g, fallos = g2, otros
            notas["guion"] += [f"SIN RESOLVER: {x}" for x in fallos]
    if not C.momentos(g) or not g["personajes"]:
        raise SystemExit("Error al escribir el guion: llegó sin momentos o sin personajes.")
    return {"tema": tema, **g}


# ---------------- voz ----------------
def recortar_silencios(x, sr, tope=0.34):
    """Acorta las pausas largas que añade el TTS: marcan el ritmo del video."""
    import numpy as np
    paso = int(sr * 0.01)
    n = len(x) // paso
    if n < 10:
        return x
    env = np.abs(x[: n * paso]).reshape(n, paso).max(axis=1)
    mudo = env < 0.02 * max(1e-6, float(env.max()))
    guardar, racha = np.ones(n, bool), 0
    for i, m in enumerate(mudo):
        racha = racha + 1 if m else 0
        if racha > tope * 100:
            guardar[i] = False
    y = x[: n * paso].reshape(n, paso)[guardar].reshape(-1)
    con_voz = np.flatnonzero(~mudo[guardar])
    return y[max(0, con_voz[0] * paso - int(0.08 * sr)):min(len(y), (con_voz[-1] + 1) * paso + int(0.25 * sr))] if len(con_voz) else y


def velocidad_para(voz, rango, base):
    """Velocidad (%) con la que la voz entra en el rango pedido, o None si ya está dentro. Nunca se fuerza más de lo que suena natural."""
    if not rango:
        return None
    bajo, alto = rango[0] - C.COLA, rango[1] - C.COLA
    if bajo <= voz <= alto:
        return None
    meta = bajo + 1.2 if voz < bajo else alto - 1.2
    nueva = round(((1 + base / 100) * voz / meta - 1) * 100)
    nueva = max(-30, base - 14, min(30, base + 16, nueva))
    return nueva if nueva != base else None


VOCES = {"mujer": ["es-CO-SalomeNeural", "es-MX-DaliaNeural", "es-ES-ElviraNeural"], "hombre": ["es-CO-GonzaloNeural", "es-MX-JorgeNeural", "es-ES-AlvaroNeural"]}


def repartir_voces(esc):
    """Una voz de Edge por personaje que habla, sin repetir. La voz elegida en la página es la del narrador o la del primero que encaje."""
    base = os.environ.get("FLUVO_TTS_VOZ", "").strip()
    hablan = list(dict.fromkeys(m["habla"] for e in esc["escenas"] for m in e["momentos"]))
    voces, usadas = {}, set()
    if "" in hablan:
        voces[""] = base
        usadas.add(base or VOCES["mujer"][0])
    for q in (h for h in hablan if h):
        quiere = esc["personajes"][q]["voz"]
        if quiere.endswith("Neural") and quiere not in usadas:  # voz concreta escrita en el guion
            voces[q] = quiere
        else:
            genero = quiere if quiere in VOCES else "hombre" if any(v in VOCES["mujer"] for v in usadas) else "mujer"
            lista = [v for v in ([base] if base in VOCES[genero] else []) + VOCES[genero] + VOCES["mujer"] + VOCES["hombre"] if v not in usadas]
            voces[q] = lista[0] if lista else VOCES[genero][0]
        usadas.add(voces[q])
    return voces


def turnos_de(esc):
    """[(quién habla, texto, pausa previa en segundos)]: momentos seguidos de la misma voz se graban juntos, para que entone bien."""
    out = []
    for m in (m for e in esc["escenas"] for m in e["momentos"]):
        entra = any(p["entra"] for p in m["personajes"])
        if out and out[-1][0] == m["habla"] and not entra:
            out[-1][1] += " " + m["narracion"]
        else:
            out.append([m["habla"], m["narracion"], 0.0 if not out else 0.75 if entra else 0.24])
    return out


def version_real(modulo, paquete):
    """Versión instalada del paquete, o "" si lo que se importa no es el paquete de verdad (falta, o es un sustituto de pruebas)."""
    try:
        ruta = Path(importlib.import_module(modulo).__file__).resolve()
        dist = metadata.distribution(paquete)
    except (ImportError, TypeError, AttributeError):
        return ""
    return dist.version if ruta.is_relative_to(Path(dist.locate_file("")).resolve()) else ""


def quien_sintetiza(M, motor):
    """(simulada, nombre, voz_usada): qué produce de verdad el audio. Lo decide el código cargado, no la configuración."""
    f = M.sintetizar
    if f.__module__ != "motores_voz":
        return True, getattr(f, "motor", "sustituto sin identificar"), getattr(f, "voz_usada", lambda v: "sin identificar")
    if motor != "edge":
        propia = {"elevenlabs": "ELEVENLABS_VOICE_ID", "kokoro": "FLUVO_KOKORO_VOZ"}.get(motor, "")
        return False, motor, lambda v: v or ("la configurada en .env" if propia and os.environ.get(propia) else "la predeterminada del motor")
    v = version_real("edge_tts", "edge-tts")
    if not v:
        return True, "sustituto de edge-tts", lambda _: "sin identificar"
    return False, f"edge (edge-tts {v})", lambda x: x or os.environ.get("FLUVO_TTS_VOZ", "").strip() or "es-CO-SalomeNeural"


def narrar(turnos, voces, notas, rango=None):
    """Devuelve (audio mono, sr, [(ini, fin)] por palabra). Sin voz no hay video."""
    toks = " ".join(t for _, t, _ in turnos).split()
    import numpy as np
    import soundfile as sf
    try:
        import alinear_voz as A
        import motores_voz as M
        motor = M.motor_por_defecto()
        if len(voces) > 1 and motor != "edge":
            if M.disponible("edge")[0]:
                notas["respaldos"].append(f"{motor} solo tiene una voz configurada: el diálogo se graba con edge")
                motor = "edge"
            else:
                notas["respaldos"].append(f"{motor} solo tiene una voz: los personajes suenan igual")
        simulada, nombre, usada = quien_sintetiza(M, motor)
        avance("voz", 48, f"Grabando la narración con {'voces simuladas: ' + nombre if simulada else motor}...")
        ruta = SALIDA / "publico" / "voz.wav"

        def tomar(texto, voz, **ajuste):
            # Edge entona mejor el texto seguido; los demás motores trabajan por frases
            M.sintetizar([texto] if motor == "edge" else A.oraciones(texto), motor=motor, voz=voz, salida=ruta, **ajuste)
            x, sr = sf.read(str(ruta), dtype="float32")
            x = recortar_silencios(x.mean(axis=1) if x.ndim > 1 else x, sr)
            if not len(x) or float(np.abs(x).max()) < 0.01:
                raise RuntimeError("el audio salió vacío")
            return x, sr

        def pedida(quien):
            return voces.get(quien, "") if motor == "edge" else os.environ.get("FLUVO_TTS_VOZ", "")

        def grabar(**ajuste):
            partes, sr, limites, t = [], 0, [], 0.0
            for quien, texto, pausa in turnos:
                x, nuevo = tomar(texto, pedida(quien), **ajuste)
                if sr and nuevo != sr:
                    x = np.interp(np.arange(round(len(x) * sr / nuevo)) / sr, np.arange(len(x)) / nuevo, x).astype("float32")
                sr = sr or nuevo
                if len(turnos) > 1:  # todas las voces al mismo volumen
                    x = x * (0.11 / max(1e-4, float(np.sqrt(np.mean(x[np.abs(x) > 0.02] ** 2))))) if np.any(np.abs(x) > 0.02) else x
                partes += [np.zeros(round(pausa * sr), dtype="float32"), x]
                limites.append((t + pausa, t + pausa + len(x) / sr))
                t = limites[-1][1]
            x = np.concatenate(partes)
            return x, sr, limites

        x, sr, limites = grabar()
        if motor == "edge" and rango:
            base = M.ajustes_edge()["rate"]
            nueva = velocidad_para(len(x) / sr, rango, base)
            if nueva is not None:
                antes = len(x) / sr
                avance("voz", 55, "Ajustando el ritmo de la voz a la duración elegida...")
                try:
                    x, sr, limites = grabar(rate=nueva)
                    notas["audio"].append(f"Voz regrabada a {nueva:+d} % (antes {base:+d} %) para entrar en el rango: {antes:.1f} s → {len(x) / sr:.1f} s")
                except Exception as ex:  # la primera toma es válida: se usa esa
                    notas["respaldos"].append(f"No se pudo ajustar la velocidad de la voz ({type(ex).__name__}: {ex})")
        sf.write(str(ruta), x, sr)
    except Exception as ex:
        raise SystemExit(f"Error de voz: {ex}") from ex
    dur = len(x) / sr
    reparto = {q: usada(pedida(q)) for q in voces}
    if rango:
        total = dur + C.COLA
        if not rango[0] - 0.5 <= total <= rango[1] + 0.5:
            notas["respaldos"].append(f"El video dura {total:.0f} s, fuera del rango pedido ({rango[0]}–{rango[1]} s): el guion llegó {'corto' if total < rango[0] else 'largo'}")
        else:
            notas["audio"].append(f"Duración dentro del rango pedido: {total:.1f} s de {rango[0]}–{rango[1]} s")
    avance("sync", 62, "Sincronizando cada palabra con la voz...")
    tiempos, oidas, fallo = [None] * len(toks), 0, ""
    try:
        asr = A.palabras_whisper(ruta, "")
        if asr:
            tiempos, oidas = A.alinear(toks, asr), len(asr)
    except Exception as ex:
        fallo = f"falló: {type(ex).__name__}"
        notas["respaldos"].append(f"Whisper no disponible ({type(ex).__name__}: {ex})")
    whisper = version_real("faster_whisper", "faster-whisper") if oidas and A.palabras_whisper.__module__ == "alinear_voz" else ""
    if oidas and not whisper:
        fallo = "sustituto de pruebas"
    ok = sum(v is not None for v in tiempos) / len(toks)
    if ok < 0.7:
        notas["respaldos"].append(f"Sincronía estimada para el {1 - ok:.0%} de las palabras")
    # lo que falte se interpola dentro de su turno: una palabra nunca cae en la voz del otro
    k, filas = 0, []
    for (quien, frase, pausa), (ini, fin) in zip(turnos, limites):
        n = len(frase.split())
        tramo = [v if v is None or ini - 0.3 <= v[0] <= fin + 0.3 else None for v in tiempos[k:k + n]]
        filas.append((quien, reparto[quien], ini, fin, pausa, sum(v is not None for v in tramo), n))
        A.rellenar(tramo, [len(w) + (5 if re.search(r"[.!?…]$", w) else 2) for w in toks[k:k + n]], ini, fin)
        tiempos[k:k + n] = tramo
        k += n
    modo = "simulación local" if simulada else "ejecución real" if whisper else "ejecución real con sincronía estimada"
    notas["ejecucion"] = {"modo": modo, "simulada": simulada, "voz": nombre, "segundos": dur, "turnos": filas,
                          "whisper": f"faster-whisper {whisper}, modelo {os.environ.get('FLUVO_WHISPER', 'small')}: oyó {oidas} palabras y emparejó {ok:.0%} del guion" if whisper
                          else f"no se ejecutó ({fallo or 'no está instalado o no oyó nada'}); tiempos estimados"}
    return x, sr, A.monotonizar(tiempos)


def poner_overlays(esc, notas):
    """Da a cada overlay el tiempo que necesita para entenderse, sin pisar a otro ni al cierre."""
    ultimo = esc["escenas"][-1]["momentos"][-1]
    for e in esc["escenas"]:
        e["overlays"] = []
        tope = ultimo["desde"] if ultimo in e["momentos"] else e["hasta"] - 2
        pend = [(m, o) for m in e["momentos"] for o in m.pop("overlays", [])]
        for k, (m, o) in enumerate(pend):
            fijo, pieza = OVERLAY_MIN[o["tipo"]]
            minimo = round((fijo + pieza * len(o["items"])) * FPS)
            tope_o = min([tope, *(n["desde"] for n in e["momentos"] if n["desde"] > m["desde"] and any(p["entra"] for p in n["personajes"]))])  # una entrada se ve limpia
            if o["tipo"] in ("telefono", "ventana") and m["habla"]:  # tapa al otro: se va antes de que le toque hablar
                tope_o = min(tope_o, next((n["desde"] for n in e["momentos"][e["momentos"].index(m):] if n["habla"] != m["habla"]), tope_o))
            limite = min(tope_o, pend[k + 1][1].get("t", pend[k + 1][0]["desde"]) - 8) if k + 1 < len(pend) else tope_o
            suelo = max(e["desde"] + (15 if e is not esc["escenas"][0] else 20), e["overlays"][-1]["hasta"] + 8 if e["overlays"] else 0)
            desde = max(suelo, min(o.pop("t", m["desde"] + 5), m["hasta"] - 8) - 4)
            hasta = min(limite, max(m["hasta"], desde + minimo))
            desde = max(suelo, min(desde, hasta - minimo))  # si no hay sitio después, aparece un poco antes
            o.pop("cuando", None)
            if hasta - desde < min(minimo, 50 if len(o["items"]) > 1 else 40):
                notas["guion"].append(f"Overlay {o['tipo']} omitido: solo había {max(0, hasta - desde) / FPS:.1f} s para mostrarlo")
                continue
            e["overlays"].append({**o, "desde": desde, "hasta": hasta})


def poner_tiempos(esc, x, sr, tiempos, notas):
    """Reparte palabras, cortes, apertura de boca y mezcla final."""
    import numpy as np
    import soundfile as sf
    total = len(x) / sr + C.COLA
    ms = [m for e in esc["escenas"] for m in e["momentos"]]
    k, palabras = 0, []
    for m in ms:
        ps = m["narracion"].split()
        m["_ini"] = tiempos[k][0] - (0.5 if k and any(p["entra"] for p in m["personajes"]) else 0)  # la puerta se abre antes de que hable
        for w, (a, b) in zip(ps, tiempos[k:k + len(ps)]):
            n = C.norm(w)
            clave = bool(n) and n in m["clave"].split() and len(n) > 2
            palabras.append({"w": w, "a": round(a, 3), "b": round(b, 3), "clave": clave, "h": m["habla"]})
            for el in [*m["elementos"], *m["overlays"]]:
                if "t" not in el and n and n in el["cuando"].split():
                    el["t"] = round(a * FPS)
        k += len(ps)
    cortes = [0] + [round(m["_ini"] * FPS) for m in ms[1:]] + [round(total * FPS)]
    for i in range(1, len(cortes)):  # siempre en orden: ni huecos ni solapes
        cortes[i] = max(cortes[i], cortes[i - 1] + 1)
    for i, m in enumerate(ms):
        m["desde"], m["hasta"] = cortes[i], cortes[i + 1]
        del m["_ini"], m["clave"]
        for j, el in enumerate(m["elementos"]):
            el["t"] = max(m["desde"] + 4 + j * 9, min(el.get("t", 0), m["hasta"] - 12))
            del el["cuando"]
        s = (m["hasta"] - m["desde"]) / FPS
        if m is ms[-1]:
            s -= C.COLA
        if not 1.2 <= s <= 4.6:
            notas["audio"].append(f"Momento de {s:.1f} s, fuera de lo ideal (2–4 s): «{m['narracion'][:50]}»")
    for e in esc["escenas"]:
        e["desde"], e["hasta"] = e["momentos"][0]["desde"], e["momentos"][-1]["hasta"]
    poner_overlays(esc, notas)
    esc["cierre"]["fin"] = round(tiempos[-1][1] * FPS)
    y = np.pad(x, (0, round(total * sr) - len(x)))
    n = round(total * FPS)
    vol = np.array([float(np.sqrt(np.mean(y[round(i * sr / FPS):round((i + 1) * sr / FPS)] ** 2) + 1e-12)) for i in range(n)])
    esc["boca"] = [round(float(v), 2) for v in np.clip(vol / max(1e-6, np.percentile(vol, 92)), 0, 1)]
    try:
        import exp_musica as X
        import mezclar_audio as Z
        if sr != X.SR:
            m_ = round(len(y) * X.SR / sr)
            y, sr = np.interp(np.arange(m_) / X.SR, np.arange(len(y)) / sr, y).astype("float32"), X.SR
        sfx = np.zeros(len(y), dtype="float32")
        for m in ms:
            for el in m["elementos"]:
                Z._sumar(sfx, Z._pop(sr), el["t"] / FPS, sr, 0.16)
        Z._sumar(sfx, Z._impacto(sr), 0.0, sr, 0.22)
        for o in (o for e in esc["escenas"] for o in e["overlays"]):
            Z._sumar(sfx, Z._whoosh(sr), max(0, o["desde"] / FPS - 0.06), sr, 0.13)
            Z._sumar(sfx, Z._pop(sr), o["desde"] / FPS + 0.12, sr, 0.2)
        for e in esc["escenas"][1:]:
            Z._sumar(sfx, Z._whoosh(sr), max(0, e["desde"] / FPS - 0.1), sr, 0.2)
        y = X.mezclar(y, X.generar("ambiental" if esc["estilo"] == "editorial" else "energica", total), 0.6, sr) + sfx
        n_fin = min(len(y), int(1.1 * sr))
        y[len(y) - n_fin:] *= np.linspace(1, 0, n_fin, dtype="float32") ** 1.4  # la música se apaga, no se corta
        y = y * min(1.0, 0.97 / max(1e-6, float(np.abs(y).max())))
    except Exception as ex:
        notas["respaldos"].append(f"Sin música ni efectos ({type(ex).__name__}: {ex})")
    sf.write(str(SALIDA / "publico" / "mezcla.wav"), y, sr)
    esc.update(palabras=palabras, frames=n, audio="mezcla.wav")


# ---------------- render e informe ----------------
def render(a, mp4, esc):
    shutil.copy2(AQUI / "escena" / "fuentes" / "Montserrat.ttf", SALIDA / "publico" / "Montserrat.ttf")
    cmd = [shutil.which("node") or "node", str(BASE / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"), "render",
           "herramientas/motor_3_2d/escena/index.jsx", "Vector2D", str(mp4), f"--props={SALIDA / 'escena.json'}",
           f"--public-dir={SALIDA / 'publico'}", f"--concurrency={a.concurrencia}", "--log=verbose"]
    cmd += [f"--browser-executable={a.navegador}"] if a.navegador else []
    cmd += [f"--scale={a.escala}"] if a.escala != 1 else []
    p = subprocess.Popen(cmd, cwd=BASE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
    lineas, decima = [], 0
    for linea in p.stdout:
        lineas.append(linea)
        m = re.search(r"Rendered (\d+)/(\d+)", linea)
        if m and int(m[1]) * 10 // max(1, int(m[2])) > decima:
            decima = int(m[1]) * 10 // int(m[2])
            avance("render", 72 + int(decima * 2.7), f"Renderizando video 2D: {decima * 10} %")
    log = re.sub(r"\x1b\[[0-9;]*m", "", "".join(lineas))
    (SALIDA / "render.log").write_text(log, encoding="utf-8")
    if p.wait() or not mp4.is_file():
        err = [x.strip() for x in log.splitlines() if re.search(r"\bError\b", x)]
        raise SystemExit(f"Error de render: {err[0][:300] if err else 'sin detalle'} (ver {SALIDA / 'render.log'})")
    return log


def seccion_ejecucion(esc, x):
    """Lo que se ejecutó de verdad, para no confundir una prueba con un video de producción."""
    L = ["", "## Ejecución", "", f"- Modo: {x['modo']}", f"- Voz: {x['voz']}, {x['segundos']:.1f} s", f"- Whisper: {x['whisper']}"]
    if x["simulada"]:
        L.append("- El audio y los tiempos de este video no representan la voz ni la sincronía de producción")
    L += ["", "| Turno | Quién | Voz usada | Tiempo | Pausa previa | Palabras sincronizadas |", "|---|---|---|---|---|---|"]
    return L + [f"| {i} | {esc['personajes'][q]['nombre'] if q else 'Voz en off'} | {v} | {a:.2f}–{b:.2f} s | {p:.2f} s | {n}/{t} |" for i, (q, v, a, b, p, n, t) in enumerate(x["turnos"], 1)]


def informe(g, esc, tr, notas, seg, log):
    ms = [m for e in esc["escenas"] for m in e["momentos"]]
    graves = [c for c in tr.casos if c[0] == "grave"]
    js = sorted(set(re.findall(r'AVISO_M3=([^"\n]+)', log)))
    L = [f"# Vector2D: {esc['titulo']}", "", f"**Modo: {notas['ejecucion']['modo']}**", "", f"**Tema:** {g.get('tema', '')}", "",
         f"- Estilo {esc['estilo']} · puesta {esc['puesta'] or 'sin definir'} · {esc['frames'] / FPS:.1f} s · {len(esc['escenas'])} escenas · {len(ms)} momentos de {esc['frames'] / FPS / len(ms):.1f} s de media",
         f"- Escenarios: {', '.join(e['escenario'] + ' (' + e['momento_dia'] + ')' for e in esc['escenas'])}",
         f"- Planos: {dict(Counter(m['plano'] for m in ms))}",
         f"- Encuadres: {dict(Counter(m['encuadre'] for m in ms))} · movimientos: {dict(Counter(m['movimiento'] for m in ms))}",
         f"- Transiciones: {', '.join(e['transicion'] for e in esc['escenas'][1:]) or 'una sola escena'}",
         f"- En pantalla: {', '.join(p['nombre'] + ' (' + p['especie'] + ')' for p in esc['personajes'].values())}",
         f"- Hablan: {', '.join(esc['personajes'][h]['nombre'] if h else 'voz en off' for h in dict.fromkeys(m['habla'] for m in ms))}",
         f"- Overlays: {', '.join(o['tipo'] for e in esc['escenas'] for o in e['overlays']) or 'ninguno'}",
         f"- Cierre hablado ({esc['cierre']['tipo']}): «{esc['cierre']['frase']}» · gesto: {', '.join(p['pose'] for p in ms[-1]['personajes'])}",
         f"- Render: {seg:.0f} s" if seg else "- Render omitido", "",
         *(["> " + " ".join(m["narracion"] for m in ms)] if not any(m["habla"] for m in ms) else
           [f"> **{esc['personajes'][q]['nombre'] if q else 'Voz en off'}:** {t}  " for q, t, _ in turnos_de(esc)]), "", "## Respaldos que saltaron", ""]
    L += [f"- {x}" for x in notas["respaldos"] + js] or ["- Ninguno"]
    L += seccion_ejecucion(esc, notas["ejecucion"])
    L += ["", "## Guion → catálogo", "", f"{len(graves)} graves sobre {sum(tr.total.values())} piezas.", "", "| Nivel | Qué | Dónde | Detalle |", "|---|---|---|---|"]
    L += [f"| {a} | {b} | {c} | {str(d).replace('|', '/')} |" for a, b, c, d in sorted(tr.casos, key=lambda c: "gli".index(c[0][0]))]
    for t, k in (("Guion", "guion"), ("LLM", "llm"), ("Ritmo", "audio")):
        L += ["", f"## {t}", ""] + ([f"- {x}" for x in notas[k]] or ["- Sin incidencias"])
    (SALIDA / "informe.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    return "\n".join(L)


def leer_duracion(v):
    """Acepta el nombre (corto) o el rango (20-30)."""
    k = str(v).strip().lower().replace("–", "-").replace("s", "").replace(" ", "")
    for nombre, d in C.DURACIONES.items():
        if k in (nombre, f"{d['min']}-{d['max']}"):
            return nombre
    raise argparse.ArgumentTypeError(f"usa {', '.join(C.DURACIONES)} o un rango: {', '.join(str(d['min']) + '-' + str(d['max']) for d in C.DURACIONES.values())}")


def leer_segundos(v):
    m = re.fullmatch(r"\s*(\d{1,3})\s*[-–]\s*(\d{1,3})\s*s?\s*", str(v))
    if not m or not 10 <= int(m[1]) < int(m[2]) <= 120:
        raise argparse.ArgumentTypeError("usa un rango entre 10 y 120, por ejemplo 25-33")
    return int(m[1]), int(m[2])


def main():
    global SALIDA, PROGRESO
    for f in (sys.stdout, sys.stderr):
        f.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Motor 3 (Vector2D): video 2D plano sobre cualquier tema.")
    ap.add_argument("--tema", "--premisa", dest="tema", default="", help="tema libre o premisa")
    ap.add_argument("--guion", type=Path, help="usa un guion ya escrito y no llama al LLM")
    ap.add_argument("--duracion", type=leer_duracion, default=None, metavar="corto|medio|largo", help="20-30 s (por defecto), 50-70 s o 90-120 s")
    ap.add_argument("--segundos", type=leer_segundos, metavar="25-33", help="rango exacto para un --guion: ajusta el ritmo de la voz para entrar en el")
    ap.add_argument("--exigir-real", action="store_true", help="se detiene antes del render si la voz o Whisper no son los reales")
    ap.add_argument("--estilo", choices=C.ESTILOS, default="", help="editorial (por defecto, sin rostro detallado) o comico (cara animada)")
    ap.add_argument("--semilla", type=int, help="repite la misma dirección visual; por defecto cambia en cada video")
    ap.add_argument("--trabajo", type=Path, default=SALIDA)
    ap.add_argument("--mp4", type=Path)
    ap.add_argument("--concurrencia", type=int, default=max(1, min(6, (os.cpu_count() or 2) // 2)))
    ap.add_argument("--progreso", action="store_true")
    ap.add_argument("--sin-render", action="store_true")
    ap.add_argument("--exigir-voz", action="store_true", help="siempre activo; se acepta por compatibilidad con server.py")
    ap.add_argument("--navegador", default="", help=argparse.SUPPRESS)
    ap.add_argument("--escala", type=float, default=1, help=argparse.SUPPRESS)
    a = ap.parse_args()
    if not a.tema and not a.guion:
        ap.error("falta --tema o --guion")
    if a.segundos and not a.guion:
        ap.error("--segundos solo sirve con --guion; con --tema usa --duracion")
    guion = a.guion and a.guion.resolve()
    SALIDA, PROGRESO = a.trabajo.resolve(), a.progreso
    mp4 = (a.mp4 or SALIDA / "vector2d.mp4").resolve()
    os.chdir(BASE)
    (SALIDA / "publico").mkdir(parents=True, exist_ok=True)
    mp4.parent.mkdir(parents=True, exist_ok=True)
    mp4.unlink(missing_ok=True)
    historial = leer_historial()
    semilla = a.semilla if a.semilla is not None else random.randrange(10**6)
    duracion = a.duracion or ("" if guion else "corto")  # un guion ya escrito dura lo que dure, salvo que se pida un rango
    notas = {k: [] for k in ("llm", "guion", "audio", "respaldos")}

    if guion:
        g = json.loads(guion.read_text(encoding="utf-8-sig"))
        notas["llm"].append(f"Guion leído de {guion.name}: no se llamó a ningún modelo")
    else:
        try:
            g = escribir_guion(a.tema, duracion, a.estilo or C.ESTILOS[0], notas, historial)
        except P.ErrorProveedor as ex:
            raise SystemExit(f"Error al escribir el guion: {ex}")
        (SALIDA / "guion.json").write_text(json.dumps(g, ensure_ascii=False, indent=2), encoding="utf-8")
    tr = C.Traductor()
    esc = tr.traducir(g, g.get("tema", a.tema), a.estilo or ("" if guion else C.ESTILOS[0]), semilla, historial[-1] if historial else {}, duracion)
    if not esc["escenas"]:
        raise SystemExit("Error al escribir el guion: no quedó ninguna escena válida.")
    notas["guion"].append(f"Semilla de dirección: {semilla} (--semilla {semilla} la repite)")
    ms = [m for e in esc["escenas"] for m in e["momentos"]]
    texto = " ".join(m["narracion"] for m in ms)
    avance("guion", 40, f"Guion listo: {len(ms)} momentos", "guion_listo",
           guion={"titulo": esc["titulo"], "numEscenas": len(esc["escenas"]), "duracionSeg": round(C.duracion_estimada(esc) + C.COLA)},
           guion_texto=texto, log="\n".join(notas["llm"] + notas["respaldos"] + notas["guion"]))
    avance("media", 44, "Preparando personajes, escenarios y objetos 2D...")
    rango = a.segundos or ((C.DURACIONES[duracion]["min"], C.DURACIONES[duracion]["max"]) if duracion else None)
    voz = narrar(turnos_de(esc), repartir_voces(esc), notas, rango)
    if a.exigir_real and notas["ejecucion"]["modo"] != "ejecución real":
        x = notas["ejecucion"]
        raise SystemExit(f"Error: se pidió ejecución real y salió «{x['modo']}». No se renderiza.\n  Voz: {x['voz']}\n  Whisper: {x['whisper']}")
    poner_tiempos(esc, *voz, notas)
    (SALIDA / "escena.json").write_text(json.dumps(esc, ensure_ascii=False), encoding="utf-8")
    seg, log = 0.0, ""
    if not a.sin_render:
        avance("render", 72, f"Renderizando {esc['frames'] / FPS:.0f} s de video 2D ({esc['frames']} fotogramas)...")
        t0 = time.time()
        log = render(a, mp4, esc)
        seg = time.time() - t0
        recordar(historial, g, esc)
    print("\n" + informe(g, esc, tr, notas, seg, log))
    print(f"\nVideo: {mp4 if seg else 'omitido'}\nInforme: {SALIDA / 'informe.md'}")


if __name__ == "__main__":
    main()
