#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Motor 3 (Vector2D): tema -> guion -> voz -> sincronía -> video 2D plano.

  python herramientas/motor_3_2d/motor3.py --tema "¿Por qué procrastinamos?"
  python herramientas/motor_3_2d/motor3.py --guion herramientas/motor_3_2d/guion_ejemplo.json   # sin LLM

Solo escribe en out/. server.py lo lanza para la opción Vector2D (--trabajo, --mp4, --progreso).
Nunca crea videos mudos: si no hay voz, termina con error.
"""
import argparse
import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

AQUI = Path(__file__).resolve().parent
BASE = AQUI.parent.parent
sys.path[:0] = [str(AQUI), str(BASE / "voz_local")]
import contrato as C  # noqa: E402
from narrador import proveedores as P  # noqa: E402

FPS = 30
SALIDA = BASE / "out" / "vector2d"
HISTORIAL = SALIDA / "historial.json"  # común a todos los videos, para no repetir puesta en escena
COLA = 2.2  # segundos de tarjeta final después de la última palabra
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
        "tema": g.get("tema", ""), "estilo": esc["estilo"], "puesta": esc["puesta"], "escenarios": [e["escenario"] for e in esc["escenas"]],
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


def escribir_guion(tema, seg, estilo, notas, historial):
    def pedir(nota, pct, que):
        avance("guion", pct, f"{que} con {P.config()[1]}...")
        r = P.pedir_json(C.prompt(tema, seg, estilo, sugerir_puestas(historial), resumen_usado(historial), nota), C.ESQUEMA, C.SISTEMA, silencio=90)
        notas["llm"].append(f"{que}: {r.proveedor} / {r.modelo}, {r.segundos:.0f} s, {r.entrada} + {r.salida} tokens")
        notas["respaldos"] += r.avisos
        return r.datos

    g = pedir("", 10, "Guion")
    fallos = C.revisar(g, seg, tema)
    if fallos:
        notas["guion"].append("La primera versión incumplía: " + "; ".join(fallos))
        try:
            g2 = pedir("\n\nTu versión anterior falló: " + "; ".join(fallos) + ". Corrígelo y devuelve el JSON completo.", 26, "Guion corregido")
        except P.ErrorProveedor as ex:  # mejor un guion imperfecto que ninguno
            notas["guion"].append(f"No se pudo corregir ({ex}); se usa la primera versión")
        else:
            otros = C.revisar(g2, seg, tema)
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


def narrar(toks, notas):
    """Devuelve (audio mono, sr, [(ini, fin)] por palabra). Sin voz no hay video."""
    import numpy as np
    import soundfile as sf
    try:
        import alinear_voz as A
        import motores_voz as M
        motor = M.motor_por_defecto()
        avance("voz", 48, f"Grabando la narración con {motor}...")
        ruta = SALIDA / "publico" / "voz.wav"
        texto = " ".join(toks)
        # Edge entona mejor el texto seguido; los demás motores trabajan por frases
        M.sintetizar([texto] if motor == "edge" else A.oraciones(texto), motor=motor, voz=os.environ.get("FLUVO_TTS_VOZ", ""), salida=ruta)
        x, sr = sf.read(str(ruta), dtype="float32")
        x = recortar_silencios(x.mean(axis=1) if x.ndim > 1 else x, sr)
        if not len(x) or float(np.abs(x).max()) < 0.01:
            raise RuntimeError("el audio salió vacío")
        sf.write(str(ruta), x, sr)
    except Exception as ex:
        raise SystemExit(f"Error de voz: {ex}") from ex
    dur = len(x) / sr
    notas["audio"].append(f"Voz: {motor}, {dur:.1f} s")
    avance("sync", 62, "Sincronizando cada palabra con la voz...")
    tiempos = [None] * len(toks)
    try:
        asr = A.palabras_whisper(ruta, "")
        if asr:
            tiempos = A.alinear(toks, asr)
    except Exception as ex:
        notas["respaldos"].append(f"Whisper no disponible ({type(ex).__name__}: {ex})")
    ok = sum(v is not None for v in tiempos) / len(toks)
    notas["audio"].append(f"Whisper reconoció el {ok:.0%} de las palabras; el resto se interpola")
    if ok < 0.7:
        notas["respaldos"].append(f"Sincronía estimada para el {1 - ok:.0%} de las palabras")
    A.rellenar(tiempos, [len(w) + (5 if re.search(r"[.!?…]$", w) else 2) for w in toks], 0.0, dur)
    return x, sr, A.monotonizar(tiempos)


def poner_tiempos(esc, x, sr, tiempos, notas):
    """Reparte palabras, cortes, apertura de boca y mezcla final."""
    import numpy as np
    import soundfile as sf
    total = len(x) / sr + COLA
    ms = [m for e in esc["escenas"] for m in e["momentos"]]
    k, palabras = 0, []
    for m in ms:
        ps = m["narracion"].split()
        m["_ini"] = tiempos[k][0]
        for w, (a, b) in zip(ps, tiempos[k:k + len(ps)]):
            n = C.norm(w)
            clave = bool(n) and n in m["clave"].split() and len(n) > 2
            palabras.append({"w": w, "a": round(a, 3), "b": round(b, 3), "clave": clave})
            for el in m["elementos"]:
                if "t" not in el and n and n in el["cuando"].split():
                    el["t"] = round(a * FPS)
        k += len(ps)
    cortes = [0] + [round(m["_ini"] * FPS) for m in ms[1:]] + [round(total * FPS)]
    for i, m in enumerate(ms):
        m["desde"], m["hasta"] = cortes[i], max(cortes[i] + 1, cortes[i + 1])
        del m["_ini"], m["clave"]
        for j, el in enumerate(m["elementos"]):
            el["t"] = max(m["desde"] + 4 + j * 9, min(el.get("t", 0), m["hasta"] - 12))
            del el["cuando"]
        s = (m["hasta"] - m["desde"]) / FPS
        if m is ms[-1]:
            s -= COLA
        if not 1.2 <= s <= 4.6:
            notas["audio"].append(f"Momento de {s:.1f} s, fuera de lo ideal (2–4 s): «{m['narracion'][:50]}»")
    for e in esc["escenas"]:
        e["desde"], e["hasta"] = e["momentos"][0]["desde"], e["momentos"][-1]["hasta"]
    esc["cierre"]["desde"] = round((len(x) / sr + 0.12) * FPS)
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
        Z._sumar(sfx, Z._pop(sr), esc["cierre"]["desde"] / FPS, sr, 0.24)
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


def informe(g, esc, tr, notas, seg, log):
    ms = [m for e in esc["escenas"] for m in e["momentos"]]
    graves = [c for c in tr.casos if c[0] == "grave"]
    js = sorted(set(re.findall(r'AVISO_M3=([^"\n]+)', log)))
    L = [f"# Vector2D: {esc['titulo']}", "", f"**Tema:** {g.get('tema', '')}", "",
         f"- Estilo {esc['estilo']} · puesta {esc['puesta'] or 'sin definir'} · {esc['frames'] / FPS:.1f} s · {len(esc['escenas'])} escenas · {len(ms)} momentos de {esc['frames'] / FPS / len(ms):.1f} s de media",
         f"- Escenarios: {', '.join(e['escenario'] + ' (' + e['momento_dia'] + ')' for e in esc['escenas'])}",
         f"- Planos: {dict(Counter(m['plano'] for m in ms))}",
         f"- Encuadres: {dict(Counter(m['encuadre'] for m in ms))} · movimientos: {dict(Counter(m['movimiento'] for m in ms))}",
         f"- Transiciones: {', '.join(e['transicion'] for e in esc['escenas'][1:]) or 'una sola escena'}",
         f"- En pantalla: {', '.join(p['nombre'] + ' (' + p['especie'] + ')' for p in esc['personajes'].values())}",
         f"- Cierre ({esc['cierre']['tipo']}): {esc['cierre']['pantalla']}",
         f"- Render: {seg:.0f} s" if seg else "- Render omitido", "",
         "> " + " ".join(m["narracion"] for m in ms), "", "## Respaldos que saltaron", ""]
    L += [f"- {x}" for x in notas["respaldos"] + js] or ["- Ninguno"]
    L += ["", "## Guion → catálogo", "", f"{len(graves)} graves sobre {sum(tr.total.values())} piezas.", "", "| Nivel | Qué | Dónde | Detalle |", "|---|---|---|---|"]
    L += [f"| {a} | {b} | {c} | {str(d).replace('|', '/')} |" for a, b, c, d in sorted(tr.casos, key=lambda c: "gli".index(c[0][0]))]
    for t, k in (("Guion", "guion"), ("LLM", "llm"), ("Audio", "audio")):
        L += ["", f"## {t}", ""] + ([f"- {x}" for x in notas[k]] or ["- Sin incidencias"])
    (SALIDA / "informe.md").write_text("\n".join(L) + "\n", encoding="utf-8")
    return "\n".join(L)


def main():
    global SALIDA, PROGRESO
    for f in (sys.stdout, sys.stderr):
        f.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Motor 3 (Vector2D): video 2D plano sobre cualquier tema.")
    ap.add_argument("--tema", "--premisa", dest="tema", default="", help="tema libre o premisa")
    ap.add_argument("--guion", type=Path, help="usa un guion ya escrito y no llama al LLM")
    ap.add_argument("--segundos", type=int, default=28)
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
    guion = a.guion and a.guion.resolve()
    SALIDA, PROGRESO = a.trabajo.resolve(), a.progreso
    mp4 = (a.mp4 or SALIDA / "vector2d.mp4").resolve()
    os.chdir(BASE)
    (SALIDA / "publico").mkdir(parents=True, exist_ok=True)
    mp4.parent.mkdir(parents=True, exist_ok=True)
    mp4.unlink(missing_ok=True)
    historial = leer_historial()
    semilla = a.semilla if a.semilla is not None else random.randrange(10**6)
    notas = {k: [] for k in ("llm", "guion", "audio", "respaldos")}

    if guion:
        g = json.loads(guion.read_text(encoding="utf-8-sig"))
        notas["llm"].append(f"Guion leído de {guion.name}: no se llamó a ningún modelo")
    else:
        try:
            g = escribir_guion(a.tema, a.segundos, a.estilo or C.ESTILOS[0], notas, historial)
        except P.ErrorProveedor as ex:
            raise SystemExit(f"Error al escribir el guion: {ex}")
        (SALIDA / "guion.json").write_text(json.dumps(g, ensure_ascii=False, indent=2), encoding="utf-8")
    tr = C.Traductor()
    esc = tr.traducir(g, g.get("tema", a.tema), a.estilo or ("" if guion else C.ESTILOS[0]), semilla, historial[-1] if historial else {})
    if not esc["escenas"]:
        raise SystemExit("Error al escribir el guion: no quedó ninguna escena válida.")
    notas["guion"].append(f"Semilla de dirección: {semilla} (--semilla {semilla} la repite)")
    ms = [m for e in esc["escenas"] for m in e["momentos"]]
    texto = " ".join(m["narracion"] for m in ms)
    avance("guion", 40, f"Guion listo: {len(ms)} momentos", "guion_listo",
           guion={"titulo": esc["titulo"], "numEscenas": len(esc["escenas"]), "duracionSeg": round(C.duracion_estimada(g))},
           guion_texto=texto, log="\n".join(notas["llm"] + notas["respaldos"] + notas["guion"]))
    avance("media", 44, "Preparando personajes, escenarios y objetos 2D...")
    poner_tiempos(esc, *narrar(texto.split(), notas), notas)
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
