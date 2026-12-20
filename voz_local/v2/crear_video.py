#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""FLUVO · Todo en un solo comando: tema -> guion con dirección de arte -> voz con emoción -> JSON para Remotion.

Uso (desde C:\\MiEditorAutomatico\\proyecto, con el entorno .venv-voz activado y Ollama abierto):
  python voz_local/v2/crear_video.py "por qué el cielo es azul"
  python voz_local/v2/crear_video.py "los secretos del fútbol" --escenas 12 --voz es-CO-GonzaloNeural
  python voz_local/v2/crear_video.py "tema" --hechos hechos.txt     (si quieres darle los datos tú)
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import director  # noqa: E402
import locutor  # noqa: E402


def main():
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("tema")
    ap.add_argument("--escenas", type=int, default=10)
    ap.add_argument("--hechos", default="", help="texto o ruta de un .txt con hechos verificados")
    ap.add_argument("--modelo", default="", help="por ejemplo qwen2.5:14b")
    ap.add_argument("--voz", default="")
    ap.add_argument("--rate", type=int, default=0)
    ap.add_argument("--sin-sfx", action="store_true")
    ap.add_argument("--solo-guion", action="store_true", help="se detiene después del guion para que lo revises")
    a = ap.parse_args()

    director.crear_guion(a.tema, a.escenas, director.leer_hechos(a.hechos), a.modelo)
    if a.solo_guion:
        print("Revisa public/motor2_guion.json y luego corre: python voz_local/v2/locutor.py")
        return
    locutor.producir(a.voz, a.rate, not a.sin_sfx)
    print("\nPara verlo:  npx remotion studio src/entry-motor2.ts   (composición 'Generado')")
    print("Para exportar:  npx remotion render src/entry-motor2.ts Generado renders/video_motor2.mp4")


if __name__ == "__main__":
    main()
