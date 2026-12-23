import argparse
import json
import sys
from pathlib import Path

voz_dir = Path(__file__).resolve().parent
base_dir = voz_dir.parent
sys.path.insert(0, str(voz_dir))
import motores_voz  # noqa: E402


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description="Sintetiza la narración IA del guion actual.")
    ap.add_argument("--motor", choices=motores_voz.MOTORES, default=motores_voz.motor_por_defecto())
    ap.add_argument("--voz", default="", help="voz Edge, voz Kokoro, voice_id de ElevenLabs o wav de referencia")
    ap.add_argument("--perfil", default="", help="documental | misterio | energico | neutro")
    ap.add_argument("--rate", type=int, default=None, help="velocidad Edge en %% (-30..30)")
    ap.add_argument("--pitch", type=int, default=None, help="tono Edge en Hz (-20..20)")
    ap.add_argument("--volume", type=int, default=None, help="volumen Edge en %% (-20..20)")
    a = ap.parse_args()

    guion_path = base_dir / "public" / "guion.json"
    guion = json.loads(guion_path.read_text(encoding="utf-8-sig"))
    frases = []
    for escena in guion.get("escenas", []):
        for f in escena.get("subtitulosFrases", []):
            txt = (f.get("texto") or "").strip()
            if txt:
                frases.append(txt)
    if not frases:
        raise ValueError("No se encontraron frases en subtitulosFrases dentro de public/guion.json")

    out_audio = voz_dir / "narracion_ia_actual.wav"
    if out_audio.exists():
        out_audio.unlink()
    ruta, duracion = motores_voz.sintetizar(
        frases,
        motor=a.motor,
        voz=a.voz,
        salida=out_audio,
        perfil=a.perfil,
        rate=a.rate,
        pitch=a.pitch,
        volume=a.volume,
    )
    print(f"Listo [{a.motor}]: {ruta} ({duracion:.2f} segundos)")


if __name__ == "__main__":
    main()
