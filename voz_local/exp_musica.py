# -*- coding: utf-8 -*-
"""FLUVO · Música de fondo 100% generada por código (sin derechos de autor, sin descargas, sin internet).

estilos: ambiental · epica · energica · misterio
"""
import numpy as np

SR = 24000
ESTILOS = {
    # bpm, compases por acorde (en pulsos), progresión [(nota_raíz_midi, 'M'|'m')], arpegio, bombo, hats, bajo
    "ambiental": dict(bpm=72, pulsos=8, prog=[(48, "M"), (45, "m"), (41, "M"), (43, "M")], arp=0.16, bombo=0.0, hats=0.0, bajo=0.0, pad=1.0),
    "epica":     dict(bpm=84, pulsos=8, prog=[(45, "m"), (41, "M"), (48, "M"), (43, "M")], arp=0.10, bombo=0.42, hats=0.0, bajo=0.30, pad=1.2),
    "energica":  dict(bpm=110, pulsos=4, prog=[(48, "M"), (43, "M"), (45, "m"), (41, "M")], arp=0.20, bombo=0.50, hats=0.05, bajo=0.34, pad=0.8),
    "misterio":  dict(bpm=62, pulsos=8, prog=[(38, "m"), (34, "M"), (43, "m"), (45, "M")], arp=0.09, bombo=0.0, hats=0.0, bajo=0.0, pad=1.2),
}
ACORDE = {"M": [0, 7, 12, 16, 19], "m": [0, 7, 12, 15, 19]}


def _hz(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


def _mm(a, w):
    w = max(1, int(w))
    c = np.cumsum(np.pad(a, (w, 0)))
    return (c[w:] - c[:-w]) / w


def _fft_conv(x, ir):
    n = len(x) + len(ir) - 1
    N = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(ir, N), N)[: len(x)]


def reverb(x, seg=1.6, mezcla=0.25, semilla=3):
    rng = np.random.default_rng(semilla)
    t = np.arange(int(seg * SR)) / SR
    ir = rng.standard_normal(len(t)) * np.exp(-t / (seg * 0.28))
    ir[0] = 0
    ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
    wet = _fft_conv(x, ir)
    return x * (1 - mezcla) + wet * mezcla * (np.std(x) / (np.std(wet) + 1e-9))


def _pad(notas, dur, rng, amp=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for m in notas:
        f = _hz(m)
        for det in (-0.004, 0.0, 0.004):
            ph = rng.uniform(0, 6.28)
            for h, a in ((1, 1.0), (2, 0.32), (3, 0.14), (4, 0.06)):
                out += a * np.sin(2 * np.pi * f * (1 + det) * h * t + ph)
    att, rel = min(1.3, dur * 0.4), min(1.6, dur * 0.4)
    env = np.minimum(1.0, t / att) * np.minimum(1.0, (dur - t) / rel)
    return out * env * amp / (len(notas) * 3)


def _pluck(f, dur=0.7):
    t = np.arange(int(dur * SR)) / SR
    return (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t)) * np.exp(-t * 6.5) * np.minimum(1, t / 0.004)


def _bombo():
    t = np.arange(int(0.32 * SR)) / SR
    fase = 2 * np.pi * np.cumsum(45 + 80 * np.exp(-t * 28)) / SR
    return np.sin(fase) * np.exp(-t * 9)


def _suma(dst, src, pos, g):
    if pos >= len(dst):
        return
    fin = min(len(dst), pos + len(src))
    dst[pos:fin] += src[: fin - pos] * g


def generar(estilo: str, dur: float, semilla: int = 7):
    est = ESTILOS.get(estilo, ESTILOS["ambiental"])
    rng = np.random.default_rng(semilla)
    total = int((dur + 2.5) * SR)
    pulso = 60.0 / est["bpm"]
    pad, arp, kick, hats, bajo = (np.zeros(total) for _ in range(5))
    dur_ac = est["pulsos"] * pulso
    k, pos = 0, 0.0
    while pos < dur + 2.5:
        raiz, tipo = est["prog"][k % len(est["prog"])]
        notas = [raiz + i for i in ACORDE[tipo][:4]]
        _suma(pad, _pad(notas + [raiz - 12], dur_ac + 1.6, rng, est["pad"]), int(pos * SR), 1.0)
        if est["arp"] > 0:
            cuerpo = [raiz + 12 + i for i in ACORDE[tipo]]
            patron = [0, 2, 3, 2, 1, 3, 4, 3]
            for j in range(int(est["pulsos"] * 2)):
                tp = pos + j * pulso / 2
                _suma(arp, _pluck(_hz(cuerpo[patron[j % 8]])), int(tp * SR), 1.0)
        for j in range(int(est["pulsos"])):
            tp = pos + j * pulso
            if est["bombo"] > 0 and k >= 1:
                _suma(kick, _bombo(), int(tp * SR), 1.0)
            if est["bajo"] > 0 and k >= 1:
                _suma(bajo, _pluck(_hz(raiz - 12), 0.45), int(tp * SR), 1.0)
            if est["hats"] > 0:
                ruido = np.diff(rng.standard_normal(int(0.05 * SR) + 1))
                _suma(hats, ruido * np.exp(-np.arange(len(ruido)) / SR * 70), int((tp + pulso / 2) * SR), 1.0)
        pos += dur_ac
        k += 1
    # eco para el arpegio
    eco = arp.copy()
    for i, g in enumerate((0.38, 0.2, 0.1), 1):
        d = int(0.375 * pulso / 0.5 * SR * i)
        eco[d:] += arp[: total - d] * g
    mezcla = pad * 1.0 + eco * est["arp"] * 6 + kick * est["bombo"] + bajo * est["bajo"] + hats * est["hats"]
    mezcla = reverb(mezcla, 1.6, 0.26)
    mezcla = mezcla[: int((dur + 2.5) * SR)]
    t = np.arange(len(mezcla)) / SR
    mezcla *= np.minimum(1.0, t / 1.5) * np.minimum(1.0, (t[-1] - t) / 2.5)
    mezcla -= np.mean(mezcla)
    return (mezcla / (np.sqrt(np.mean(mezcla ** 2)) + 1e-9) * 0.12).astype(np.float32)  # RMS ≈ -18 dBFS


def elegir_estilo(emociones: list) -> str:
    c = {"epico": 0, "energia": 0, "misterio": 0, "calma": 0}
    for e in emociones:
        c[e if e in c else "calma"] += 1
    n = max(1, len(emociones))
    if c["misterio"] / n >= 0.3:
        return "misterio"
    if c["energia"] / n >= 0.35:
        return "energica"
    if (c["epico"] + c["energia"]) / n >= 0.4:
        return "epica"
    return "ambiental"


def mezclar(voz: np.ndarray, musica: np.ndarray, nivel: float = 1.0, sr: int = SR,
            limitar: bool = True, pausa: float = 0.62, habla: float = 0.26):
    """Música debajo de la voz: baja mientras se habla y sube en las pausas (ducking suave)."""
    n = len(voz)
    m = musica[:n] if len(musica) >= n else np.pad(musica, (0, n - len(musica)))
    env = _mm(np.abs(voz), 0.12 * sr)
    umbral = 0.12 * float(np.percentile(env, 95))
    activa = _mm((env > umbral).astype(np.float64), 0.45 * sr)
    ganancia = (pausa - (pausa - habla) * activa) * nivel
    out = voz + m * ganancia
    if limitar:
        pico = float(np.max(np.abs(out)))
        if pico > 0.97:
            out = out / pico * 0.95
    return out.astype(np.float32)
