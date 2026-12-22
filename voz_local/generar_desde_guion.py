import json
from pathlib import Path
import numpy as np
import soundfile as sf
import torch
from chatterbox.tts import ChatterboxTTS

base_dir = Path(__file__).resolve().parent.parent
voz_dir = Path(__file__).resolve().parent
guion_path = base_dir / "public" / "guion.json"
ref_path = voz_dir / "referencia.wav"
# Audio crudo del TTS IA: alinear_voz.py lo recorta y escribe public/assets/narracion_guion.wav
out_audio = voz_dir / "narracion_ia_actual.wav"

guion = json.loads(guion_path.read_text(encoding="utf-8-sig"))
frases = []
for escena in guion.get("escenas", []):
    for f in escena.get("subtitulosFrases", []):
        txt = (f.get("texto") or "").strip()
        if txt:
            frases.append(txt)

if not frases:
    raise ValueError("No se encontraron frases en subtitulosFrases dentro de public/guion.json")

device = "cuda" if torch.cuda.is_available() else "cpu"
model = ChatterboxTTS.from_pretrained(device=device)

partes = []
silencio = np.zeros(int(model.sr * 0.25), dtype=np.float32)

for idx, frase in enumerate(frases, start=1):
    print(f"[{idx}/{len(frases)}] Generando: {frase}")
    wav = model.generate(frase, audio_prompt_path=str(ref_path))
    arr = wav.squeeze(0).detach().cpu().numpy().astype(np.float32)
    partes.append(arr)
    partes.append(silencio)

audio_final = np.concatenate(partes)
sf.write(str(out_audio), audio_final, model.sr)
duracion_total = len(audio_final) / model.sr
print(f"Listo: {out_audio} ({duracion_total:.2f} segundos)")
