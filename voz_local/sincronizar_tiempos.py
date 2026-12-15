import asyncio
import json
import shutil
import subprocess
import tempfile
from pathlib import Path
import edge_tts
import numpy as np
import soundfile as sf

base_dir = Path(__file__).resolve().parent.parent
guion_path = base_dir / "public" / "guion.json"
out_audio = base_dir / "public" / "assets" / "narracion_guion.wav"
out_audio.parent.mkdir(parents=True, exist_ok=True)

# Opciones masculinas en español: "es-MX-JorgeNeural", "es-ES-AlvaroNeural", "es-CO-GonzaloNeural"
VOZ_ESPANOL = "es-MX-JorgeNeural"
VELOCIDAD = "+4%"
TONO = "-1Hz"

guion = json.loads(guion_path.read_text(encoding="utf-8-sig"))

def preparar_texto(txt: str) -> str:
    limpio = " ".join(txt.split()).strip()
    if limpio and limpio[-1] not in ".!?…":
        limpio += "."
    return limpio

def recortar_silencios_extremos(arr: np.ndarray, sr: int, umbral: float = 0.004, margen_ms: float = 70.0) -> np.ndarray:
    if arr.size == 0:
        return arr.astype(np.float32)
    indices = np.where(np.abs(arr) > umbral)[0]
    if indices.size == 0:
        return arr.astype(np.float32)
    margen = int(sr * (margen_ms / 1000.0))
    inicio = max(0, int(indices[0]) - margen)
    fin = min(len(arr), int(indices[-1]) + margen)
    return arr[inicio:fin].astype(np.float32)

def cargar_audio_temporal(mp3_path: Path, sr_objetivo: int = 44100) -> tuple[np.ndarray, int]:
    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp_wav:
            wav_tmp = Path(tmp_wav.name)
        try:
            subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-i",
                    str(mp3_path),
                    "-ac",
                    "1",
                    "-ar",
                    str(sr_objetivo),
                    "-c:a",
                    "pcm_s24le",
                    str(wav_tmp),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            data, sr = sf.read(str(wav_tmp), dtype="float32")
            if data.ndim > 1:
                data = np.mean(data, axis=1)
            return data.astype(np.float32), sr
        finally:
            if wav_tmp.exists():
                try:
                    wav_tmp.unlink()
                except Exception:
                    pass

    data, sr = sf.read(str(mp3_path), dtype="float32")
    if data.ndim > 1:
        data = np.mean(data, axis=1)
    return data.astype(np.float32), sr

async def sintetizar_frase(texto: str, destino_mp3: Path) -> None:
    comunicador = edge_tts.Communicate(
        text=texto,
        voice=VOZ_ESPANOL,
        rate=VELOCIDAD,
        pitch=TONO,
    )
    await comunicador.save(str(destino_mp3))

async def main() -> None:
    sr_base = 44100
    partes: list[np.ndarray] = []
    pausa_frase = np.zeros(int(sr_base * 0.06), dtype=np.float32)
    pausa_escena = np.zeros(int(sr_base * 0.16), dtype=np.float32)
    cursor_seg = 0.0

    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_path = Path(tmp_dir)
        contador = 0

        for escena in guion.get("escenas", []):
            inicio_escena = round(cursor_seg, 2)
            frases = escena.get("subtitulosFrases", [])
            tuvo_audio = False

            for f_idx, f in enumerate(frases):
                txt_orig = (f.get("texto") or "").strip()
                if not txt_orig:
                    continue
                txt_limpio = preparar_texto(txt_orig)
                contador += 1
                mp3_file = tmp_path / f"frase_{contador}.mp3"

                await sintetizar_frase(txt_limpio, mp3_file)
                arr, sr_actual = cargar_audio_temporal(mp3_file, sr_objetivo=sr_base)
                sr_base = sr_actual
                arr = recortar_silencios_extremos(arr, sr_base)

                dur_frase = len(arr) / sr_base
                f["inicioSeg"] = round(cursor_seg, 2)
                f["finSeg"] = round(cursor_seg + dur_frase, 2)

                partes.append(arr)
                cursor_seg += dur_frase
                tuvo_audio = True

                es_ultima = f_idx == len(frases) - 1
                pausa = pausa_escena if es_ultima else pausa_frase
                partes.append(pausa)
                cursor_seg += len(pausa) / sr_base

            if not tuvo_audio:
                cursor_seg += 0.35
            escena["inicioSeg"] = inicio_escena
            escena["finSeg"] = round(max(cursor_seg, inicio_escena + 0.5), 2)

    if not partes:
        raise ValueError("No habia frases en subtitulosFrases dentro de public/guion.json")

    audio_final = np.concatenate(partes).astype(np.float32)
    pico = float(np.max(np.abs(audio_final))) if audio_final.size else 0.0
    if pico > 0.99:
        audio_final = (audio_final / pico) * 0.95

    sf.write(str(out_audio), audio_final, sr_base, subtype="PCM_24")
    guion["audioArchivo"] = "assets/narracion_guion.wav"
    guion["duracionSeg"] = round(len(audio_final) / sr_base, 2)

    guion_path.write_text(json.dumps(guion, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Sincronizado con {VOZ_ESPANOL} (44.1 kHz / 24-bit). Duracion total: {guion['duracionSeg']} segundos")

if __name__ == "__main__":
    asyncio.run(main())
