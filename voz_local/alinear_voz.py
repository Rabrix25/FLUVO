#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Sincronía real con la voz (palabra por palabra).
Uso: python voz_local/alinear_voz.py [--audio ruta] [--sin-whisper]
"""
import argparse, difflib, json, os, re, shutil, subprocess, sys, tempfile, unicodedata
from pathlib import Path
import numpy as np
import soundfile as sf

BASE = Path(__file__).resolve().parent.parent
GUION = BASE / "public" / "guion.json"
VOZ_DIR = BASE / "voz_local"
AUDIO_OUT = BASE / "public" / "assets" / "narracion_guion.wav"
PRE_SEG, COLA_SEG = 0.20, 0.70   # aire antes/después de la voz
MAX_PAL_SUB = 4                  # palabras por subtítulo
SEP_EVENTOS = 2.5                # segundos mínimos entre eventos animados

FUNCIONALES = {"de", "del", "la", "las", "el", "los", "un", "una", "unos", "unas", "que", "con",
               "por", "para", "y", "o", "a", "al", "en", "su", "sus", "se", "como", "sin", "e", "u", "ni", "lo"}
NUMEROS = {"mil": "1.000", "cien": "100", "ciento": "100", "millón": "1M", "millon": "1M",
           "doble": "×2", "triple": "×3"}


def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", s)


FUNC_N = {norm(x) for x in FUNCIONALES}


def oraciones(texto: str) -> list[str]:
    partes = re.split(r"(?<=[.!?…])\s+(?=[¿¡\"“A-ZÁÉÍÓÚÑ0-9])", texto.strip())
    return [p.strip() for p in partes if p.strip()]


def texto_de_escena(e: dict) -> str:
    t = (e.get("texto") or "").strip()
    if not t:
        t = " ".join((f.get("texto") or "").strip() for f in e.get("subtitulosFrases", []))
    if not t:
        t = e.get("subtitulo", "")
    return " ".join(t.split())


# ---------------- audio ----------------
def cargar_audio(ruta: Path):
    ff = shutil.which("ffmpeg")
    if ff:
        with tempfile.TemporaryDirectory() as d:
            tmp = Path(d) / "a.wav"
            subprocess.run([ff, "-y", "-i", str(ruta), "-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le", str(tmp)],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            x, sr = sf.read(str(tmp), dtype="float32")
    else:
        x, sr = sf.read(str(ruta), dtype="float32")
        if x.ndim > 1:
            x = x.mean(axis=1)
    return x.astype(np.float32), sr


def ventana_voz(x, sr, hop=0.02, min_sil=0.15):
    h = int(sr * hop); n = len(x) // h
    rms = np.sqrt((x[: n * h].reshape(n, h) ** 2).mean(axis=1)) + 1e-9
    db = 20 * np.log10(rms)
    voz = db > (np.percentile(db, 95) - 35)
    idx = np.flatnonzero(voz)
    if idx.size == 0:
        raise SystemExit("El audio parece silencio: revisa el micrófono.")
    t0 = max(0.0, idx[0] * hop - 0.05); t1 = (idx[-1] + 1) * hop + 0.10
    sil, i = [], int(idx[0])
    while i <= idx[-1]:
        if voz[i]:
            i += 1; continue
        j = i
        while j <= idx[-1] and not voz[j]:
            j += 1
        if (j - i) * hop >= min_sil:
            sil.append(((i + j) / 2) * hop)
        i = j
    return t0, t1, sil


def audio_16k(ruta: Path):
    """Entrega el audio a Whisper ya decodificado (mono, 16 kHz), sin pasar por PyAV."""
    x, sr = cargar_audio(ruta)
    if sr == 16000:
        return x
    try:
        from math import gcd
        from scipy.signal import resample_poly
        g = gcd(16000, sr)
        return resample_poly(x, 16000 // g, sr // g).astype(np.float32)
    except ImportError:
        n = int(len(x) * 16000 / sr)
        return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


def palabras_whisper(ruta: Path, pista: str):
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("faster-whisper no está instalado: uso modo energía (menos preciso).")
        return None
    modelo = WhisperModel(os.environ.get("FLUVO_WHISPER", "small"), device="cpu", compute_type="int8")
    # Sin initial_prompt con la primera frase: Whisper puede tomarla como contexto y omitirla.
    segs, _ = modelo.transcribe(audio_16k(ruta), language="es", word_timestamps=True, vad_filter=True,
                                beam_size=5)
    out = []
    for s in segs:
        for w in (s.words or []):
            t = w.word.strip()
            if t:
                out.append({"t": t, "ini": float(w.start), "fin": float(w.end)})
    return out or None


# ---------------- alineación ----------------
def alinear(tokens: list[str], asr: list[dict]):
    a = [norm(t) for t in tokens]; b = [norm(p["t"]) for p in asr]
    tiempos = [None] * len(a)
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if tag == "equal" or (tag == "replace" and i2 - i1 == j2 - j1):
            for k in range(i2 - i1):
                tiempos[i1 + k] = (asr[j1 + k]["ini"], asr[j1 + k]["fin"])
    return tiempos


def rellenar(tiempos, pesos, t0, t1):
    n, i = len(tiempos), 0
    while i < n:
        if tiempos[i]:
            i += 1; continue
        j = i
        while j < n and not tiempos[j]:
            j += 1
        a = tiempos[i - 1][1] if i > 0 else t0
        b = tiempos[j][0] if j < n else t1
        b = max(b, a + 0.05 * (j - i))
        tot, cur = sum(pesos[i:j]), a
        for k in range(i, j):
            d = (b - a) * pesos[k] / tot
            tiempos[k] = (cur, cur + d); cur += d
        i = j


def monotonizar(tiempos):
    prev, out = 0.0, []
    for ini, fin in tiempos:
        ini = max(ini, prev); fin = max(fin, ini + 0.04)
        out.append((ini, fin)); prev = fin
    return out


def ajustar_a_silencios(tiempos, rangos, silencios, t0, t1):
    cortes, prev = [], t0
    for k in range(len(rangos) - 1):
        est = (tiempos[rangos[k][1]][1] + tiempos[rangos[k + 1][0]][0]) / 2
        c = [s for s in silencios if abs(s - est) <= 0.7 and s > prev + 0.35]
        b = min(c, key=lambda s: abs(s - est)) if c else est
        cortes.append(b); prev = b
    lim = [t0] + cortes + [t1]
    for k, (i, j) in enumerate(rangos):
        a, b = lim[k], lim[k + 1]
        oa, ob = tiempos[i][0], tiempos[j][1]
        esc = (b - a) / max(1e-6, ob - oa)
        for m in range(i, j + 1):
            tiempos[m] = (a + (tiempos[m][0] - oa) * esc, a + (tiempos[m][1] - oa) * esc)


# ---------------- subtítulos y eventos ----------------
def trocear(pals, max_n=MAX_PAL_SUB):
    out, i, n = [], 0, len(pals)
    while i < n:
        j = min(n, i + max_n)
        corte = None
        for k in range(i + 2, j + 1):
            if re.search(r"[,;:.!?…]$", pals[k - 1]["t"]):
                corte = k
        if corte:
            j = corte
        while j - i > 2 and j < n and norm(pals[j - 1]["t"]) in FUNC_N:
            j -= 1
        if n - j == 1:
            j = n
        out.append(pals[i:j]); i = j
    return out


def derivar_eventos(escenas, toks, tiempos, idx_e):
    cand = []
    for ei, e in enumerate(escenas):
        claves = {norm(x) for x in (e.get("palabrasClave") or e.get("nodos") or [])} - FUNC_N
        usadas = set()
        for pos, k in enumerate(idx_e[ei]):
            wl = toks[k]["t"].lower().strip(".,;:!?¿¡\"“”()")
            n = norm(wl)
            if not n:
                continue
            t = tiempos[k][0] - 0.04
            pie = " ".join(toks[m]["t"].strip(".,;:!?").upper() for m in idx_e[ei][pos + 1:pos + 3])
            if re.search(r"\d", wl):
                cand.append((t, "numero", wl, pie, e["id"], 2.0))
            elif wl in NUMEROS:
                cand.append((t, "numero", NUMEROS[wl], pie, e["id"], 2.0))
            elif n in claves and n not in usadas:
                usadas.add(n)
                cand.append((t, "palabra", wl.upper(), "", e["id"], 1.6))
    cand.sort(key=lambda c: c[0])
    out, ult = [], -99.0
    for t, tipo, texto, pie, eid, dur in cand:
        if t - ult >= SEP_EVENTOS:
            out.append({"tSeg": round(max(0, t), 3), "duracionSeg": dur, "tipo": tipo,
                        "texto": texto, "pie": pie, "escena": eid})
            ult = t
    return out


# ---------------- principal ----------------
def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("--audio", type=Path)
    ap.add_argument("--sin-whisper", action="store_true")
    a = ap.parse_args()

    g = json.loads(GUION.read_text(encoding="utf-8-sig"))
    escenas = g["escenas"]
    fuente = a.audio or next((p for p in (VOZ_DIR / "narracion_usuario.wav", VOZ_DIR / "narracion_usuario.mp3",
                                          VOZ_DIR / "narracion_ia_original.wav")
                              if p.exists() and p.stat().st_size > 0), AUDIO_OUT)
    print(f"Audio fuente: {fuente}")

    toks, estructura, idx_e = [], [], {}
    for ei, e in enumerate(escenas):
        e["texto"] = texto_de_escena(e)
        rangos, idx_e[ei] = [], []
        for oi, o in enumerate(oraciones(e["texto"])):
            ws = [w for w in o.split() if norm(w)]
            if not ws:
                continue
            rangos.append((len(toks), len(toks) + len(ws) - 1))
            for w in ws:
                idx_e[ei].append(len(toks)); toks.append({"t": w, "e": ei, "o": oi})
        if not idx_e[ei]:
            raise SystemExit(f"La escena {e.get('id', ei)} no tiene texto.")
        estructura.append(rangos)

    x, sr = cargar_audio(fuente)
    dur = len(x) / sr
    t0e, t1e, sil = ventana_voz(x, sr)
    pesos = [max(1, len(norm(t["t"]))) for t in toks]
    tiempos, metodo = None, "energia"

    if not a.sin_whisper:
        asr = palabras_whisper(fuente, " ".join(t["t"] for t in toks))
        if asr:
            tt = alinear([t["t"] for t in toks], asr)
            cob = sum(1 for v in tt if v) / len(tt)
            print(f"Whisper: {len(asr)} palabras detectadas · cobertura del guion {cob:.0%}")
            print("  Whisper oyó al inicio: " + " ".join(f"{p['t']}@{p['ini']:.1f}s" for p in asr[:12]))
            sin = [toks[k]["t"] for k, v in enumerate(tt) if not v]
            if sin:
                print(f"  Palabras del guion sin emparejar ({len(sin)}): " + " ".join(sin[:15])
                      + (" …" if len(sin) > 15 else ""))
            if cob < 0.85:
                print("  AVISO: cobertura baja. Escucha el audio: quizá no dice el texto del guion.")
            if cob >= 0.6:
                tiempos, metodo = tt, "whisper"
                conocidos = [v for v in tt if v]
                # la voz real empieza/termina donde dice la energía, aunque Whisper no emparejara las puntas
                t0, t1 = min(conocidos[0][0], t0e), max(conocidos[-1][1], t1e)
                rellenar(tiempos, pesos, t0, t1)
            else:
                print("Cobertura baja (¿leíste otro texto?): paso a modo energía.")

    if tiempos is None:
        t0, t1 = t0e, t1e
        tiempos = [None] * len(toks)
        rellenar(tiempos, pesos, t0, t1)
        ajustar_a_silencios(tiempos, [r for rs in estructura for r in rs], sil, t0, t1)

    tiempos = monotonizar(tiempos)
    t0, t1 = tiempos[0][0], tiempos[-1][1]

    # recorte del audio: adiós a la cola muerta
    ini_rec = max(0.0, t0 - PRE_SEG); fin_rec = min(dur, t1 + COLA_SEG)
    duracion = fin_rec - ini_rec
    audio = x[int(ini_rec * sr):int(fin_rec * sr)]
    pico = float(np.max(np.abs(audio)))
    if pico > 0.99:
        audio = audio / pico * 0.95
    AUDIO_OUT.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(AUDIO_OUT), audio, sr, subtype="PCM_24")
    tiempos = [(max(0.0, i - ini_rec), min(duracion, f - ini_rec)) for i, f in tiempos]

    # bordes de escena = mitad de la pausa entre escenas
    n = len(escenas)
    bordes = [0.0]
    for ei in range(n - 1):
        ult = idx_e[ei][-1]
        bordes.append((tiempos[ult][1] + tiempos[ult + 1][0]) / 2)
    bordes.append(duracion)

    for ei, e in enumerate(escenas):
        e_ini, e_fin = bordes[ei], bordes[ei + 1]
        e["inicioSeg"], e["finSeg"] = round(e_ini, 3), round(e_fin, 3)
        ors = []
        for oi, (i, j) in enumerate(estructura[ei]):
            ini = e_ini if oi == 0 else max(ors[-1]["inicioSeg"] + 0.2, tiempos[i][0] - 0.10)
            ors.append({"texto": " ".join(toks[k]["t"] for k in range(i, j + 1)),
                        "inicioSeg": round(ini, 3), "finSeg": None})
        for oi in range(len(ors)):
            ors[oi]["finSeg"] = ors[oi + 1]["inicioSeg"] if oi + 1 < len(ors) else round(e_fin, 3)
        e["oraciones"] = ors
        frases = []
        for (i, j) in estructura[ei]:
            pals = [{"t": toks[k]["t"], "ini": round(tiempos[k][0], 3), "fin": round(tiempos[k][1], 3)}
                    for k in range(i, j + 1)]
            for ch in trocear(pals):
                frases.append({"texto": " ".join(p["t"] for p in ch),
                               "inicioSeg": ch[0]["ini"], "finSeg": ch[-1]["fin"], "palabras": ch})
        e["subtitulosFrases"] = frases

    todas = [f for e in escenas for f in e["subtitulosFrases"]]
    for k, f in enumerate(todas):
        sig = todas[k + 1]["inicioSeg"] if k + 1 < len(todas) else duracion
        f["finSeg"] = round(sig if sig - f["finSeg"] < 0.4 else f["finSeg"] + 0.25, 3)

    g.update({"audioArchivo": "assets/narracion_guion.wav", "duracionSeg": round(duracion, 3),
              "fps": g.get("fps", 30), "estimacionPrevia": False, "fase": "sincronizado",
              "sincronia": {"metodo": metodo, "recorteInicioSeg": round(ini_rec, 3),
                            "recorteFinSeg": round(dur - fin_rec, 3)},
              "eventos": derivar_eventos(escenas, toks, tiempos, idx_e)})

    prev = 0.0
    for e in escenas:
        assert abs(e["inicioSeg"] - prev) < 0.002 and e["finSeg"] > e["inicioSeg"], f"escena {e['id']} mal cortada"
        prev = e["finSeg"]
    assert abs(prev - g["duracionSeg"]) < 0.002

    tmp = GUION.with_suffix(".tmp")
    tmp.write_text(json.dumps(g, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, GUION)
    print(f"OK método={metodo} · duración {duracion:.2f}s (recortados {ini_rec:.2f}s al inicio y {dur - fin_rec:.2f}s al final)"
          f" · {len(todas)} subtítulos · {len(g['eventos'])} eventos")
    for e in escenas:
        print(f"  escena {e['id']}: {e['inicioSeg']:.2f}–{e['finSeg']:.2f} · ...{e['texto'][-35:]}")


if __name__ == "__main__":
    main()
