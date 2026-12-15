from pathlib import Path
import soundfile as sf
import torch
from chatterbox.tts import ChatterboxTTS

base_dir = Path(__file__).resolve().parent
referencia = base_dir / "referencia.wav"
salida = base_dir / "prueba_clonada.wav"

device = "cuda" if torch.cuda.is_available() else "cpu"
print(f"Usando dispositivo: {device}")
print(f"Cargando referencia de voz desde: {referencia}")

model = ChatterboxTTS.from_pretrained(device=device)
texto_prueba = "Hola, esta es una prueba de mi voz clonada localmente para generar videos verticales automáticos."

wav = model.generate(texto_prueba, audio_prompt_path=str(referencia))
audio_numpy = wav.squeeze(0).detach().cpu().numpy()
sf.write(str(salida), audio_numpy, model.sr)
print(f"Audio generado en: {salida}")
