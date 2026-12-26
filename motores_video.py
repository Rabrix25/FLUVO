# -*- coding: utf-8 -*-
"""Registro de motores visuales de FLUVO.

Todos comparten guion, voz, sincronía y mezcla de audio. Un motor solo decide
qué se ve: un constructor (guion.json -> su JSON) y una composición de Remotion.
Para añadir uno basta con una entrada en MOTORES; server.py y la UI lo leen de aquí.
"""
import json
import os
from dataclasses import dataclass
from pathlib import Path

BASE = Path(__file__).resolve().parent
PUBLIC = BASE / "public"
POR_DEFECTO = "exp1"


@dataclass(frozen=True)
class MotorVideo:
    id: str
    nombre: str
    descripcion: str
    composicion: str
    entrada: str = ""        # entry de Remotion; vacío = la de por defecto (src/index.ts)
    constructor: str = ""    # script que convierte guion.json en `datos`
    datos: str = ""          # JSON que consume la composición, relativo a public/
    usa_medios: bool = False  # descarga imágenes de Pixabay antes de la voz
    autonomo: str = ""       # script que hace todo el video (guion, voz y render); server.py solo lo lanza
    variantes: tuple[tuple[str, str], ...] = ()  # (id, nombre) de sus estilos; el primero es el de por defecto
    duraciones: tuple[tuple[str, str], ...] = ()  # (id, nombre) de sus duraciones; la primera es la de por defecto
    estado: str = "estable"  # estable | experimental | respaldo


MOTORES: dict[str, MotorVideo] = {m.id: m for m in (
    MotorVideo(
        id="exp1", nombre="Educativo", descripcion="Tarjetas y animaciones limpias",
        entrada="src/entry-exp1.ts", composicion="Exp1",
        constructor="voz_local/construir_exp1.py", datos="exp1.json",
    ),
    MotorVideo(
        id="bloques", nombre="BlockAnimation", descripcion="Historia corta con personajes 3D de bloques, guion de Gemini",
        autonomo="herramientas/prueba_3d/piloto/piloto.py", composicion="Piloto",
        estado="experimental",
    ),
    MotorVideo(
        id="vector2d", nombre="Vector2D", descripcion="Animación 2D plana sobre cualquier tema, guion de Gemini",
        autonomo="herramientas/motor_3_2d/motor3.py", composicion="Vector2D", estado="experimental",
        variantes=(("editorial", "Editorial (sin rostro)"), ("comico", "Cómico (cara animada)")),
        duraciones=(("corto", "20–30 s"), ("medio", "50–70 s"), ("largo", "90–120 s")),
    ),
    MotorVideo(
        id="clasico", nombre="Classic", descripcion="Motor clásico con imágenes de Pixabay",
        composicion="VideoVerticalAutomatizado", usa_medios=True, estado="respaldo",
    ),
)}


def por_defecto() -> str:
    """Motor de FLUVO_MOTOR; si está vacío o no existe, exp1."""
    motor = os.environ.get("FLUVO_MOTOR", "").strip().lower()
    return motor if motor in MOTORES else POR_DEFECTO


def listar() -> list[dict]:
    return [
        {"id": m.id, "nombre": m.nombre, "descripcion": m.descripcion, "estado": m.estado, "autonomo": bool(m.autonomo),
         "variantes": [{"id": i, "nombre": n} for i, n in m.variantes],
         "duraciones": [{"id": i, "nombre": n} for i, n in m.duraciones]}
        for m in MOTORES.values()
    ]


def comando_mezcla(m: MotorVideo, python_exe: str) -> list[str]:
    cmd = [python_exe, "voz_local/mezclar_audio.py"]
    if m.datos and m.id != POR_DEFECTO:
        # mezclar_audio.py lee tomas y tono de este JSON y le escribe la ruta del audio final
        cmd += ["--exp1", str(PUBLIC / m.datos)]
    return cmd


def comando_autonomo(m: MotorVideo, python_exe: str, tema: str, trabajo: Path, salida: Path, render: bool,
                     variante: str = "", duracion: str = "") -> list[str]:
    cmd = [python_exe, m.autonomo, "--premisa", tema, "--trabajo", str(trabajo), "--mp4", str(salida),
           "--exigir-voz", "--progreso", "--concurrencia", str(max(1, min(6, (os.cpu_count() or 2) // 2)))]
    if m.variantes:
        cmd += ["--estilo", variante or m.variantes[0][0]]
    if m.duraciones:
        cmd += ["--duracion", duracion or m.duraciones[0][0]]
    return cmd if render else [*cmd, "--sin-render"]


def comando_render(m: MotorVideo, npm: str, salida: Path) -> list[str]:
    cmd = [npm, "exec", "--", "remotion", "render"]
    if m.entrada:
        cmd.append(m.entrada)
    return [*cmd, m.composicion, str(salida)]


def validar_datos(m: MotorVideo) -> None:
    """Comprueba que el JSON del motor tiene escenas y un audio real antes de renderizar."""
    if not m.datos:
        return
    rel = f"public/{m.datos}"
    ruta = PUBLIC / m.datos
    if not ruta.is_file():
        raise RuntimeError(f"No se generó {rel}.")
    try:
        data = json.loads(ruta.read_text(encoding="utf-8-sig"))
    except Exception as exc:
        raise RuntimeError(f"{rel} no es un JSON válido: {exc}") from exc
    escenas = data.get("escenas")
    if not isinstance(escenas, list) or not escenas:
        raise RuntimeError(f"{rel} no contiene escenas.")
    audio_rel = str(data.get("audio") or "").strip().replace("\\", "/").lstrip("/")
    if not audio_rel:
        raise RuntimeError(f"{rel} no indica archivo de audio.")
    public_dir = PUBLIC.resolve()
    audio_abs = (public_dir / audio_rel).resolve()
    if public_dir not in audio_abs.parents or not audio_abs.is_file():
        raise RuntimeError(f"Audio de {m.nombre} no encontrado en public/{audio_rel}")
