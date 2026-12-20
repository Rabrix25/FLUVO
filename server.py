import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
GUION_PATH = BASE_DIR / "public" / "guion.json"
MOTOR2_JSON_PATH = BASE_DIR / "public" / "motor2.json"
MOTOR2_VOZ_PATH = BASE_DIR / "public" / "assets" / "motor2_voz.wav"
MOTOR2_SCRIPT_PATH = BASE_DIR / "voz_local" / "v2" / "crear_video.py"
MOTOR2_ENTRY_PATH = BASE_DIR / "src" / "entry-motor2.ts"
MOTOR2_COMPOSITION = "Generado"

VOZ_DIR = BASE_DIR / "voz_local"
OUT_DIR = BASE_DIR / "out"
RENDERS_DIR = BASE_DIR / "renders"
UI_PATH = BASE_DIR / "fluvo_ui.html"

ANSI_RE = re.compile(r"\x1b\[[0-9;]*[A-Za-z]|\[\d{1,3}m")

app = FastAPI(title="FLUVO Studio API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

render_lock = asyncio.Lock()


@dataclass
class JobState:
    job_id: str
    tema: str
    incluir_render: bool = True
    modo_voz: str = "ia"  # "ia" | "propia"
    motor: str = "v2"  # "v2" | "v1"
    estado: str = "pendiente"
    etapa_actual: str = "en_cola"
    progreso: int = 0
    video_url: str | None = None
    video_path: Path | None = None
    error: str | None = None
    eventos: list[dict[str, Any]] = field(default_factory=list)
    subscribers: list[asyncio.Queue[dict[str, Any]]] = field(default_factory=list)
    voz_evento: asyncio.Event = field(default_factory=asyncio.Event)
    voz_ruta: Path | None = None


JOBS: dict[str, JobState] = {}


class CreateJobRequest(BaseModel):
    tema: str
    incluir_render: bool = True
    modo_voz: str = "ia"
    motor: str = "v2"


def limpiar_ansi(texto: str) -> str:
    return ANSI_RE.sub("", texto).strip()


async def emitir(job: JobState, tipo: str, mensaje: str, extra: dict[str, Any] | None = None) -> None:
    payload = {
        "job_id": job.job_id,
        "tipo": tipo,
        "mensaje": mensaje,
        "progreso": job.progreso,
        **(extra or {}),
    }
    job.eventos.append(payload)
    for q in list(job.subscribers):
        await q.put(payload)


def run_cmd(args: list[str], cwd: Path = BASE_DIR) -> tuple[int, str]:
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    env["FORCE_COLOR"] = "0"
    env["NO_COLOR"] = "1"
    proc = subprocess.run(
        args,
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    salida = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
    return proc.returncode, limpiar_ansi(salida)


def leer_resumen_guion(ruta: Path = GUION_PATH) -> dict[str, Any]:
    if not ruta.exists():
        return {}
    data = json.loads(ruta.read_text(encoding="utf-8-sig"))
    escenas = data.get("escenas") or []
    return {
        "titulo": data.get("titulo", ""),
        "duracionSeg": data.get("duracionSeg") or 0,
        "numEscenas": len(escenas),
        "layouts": [e.get("varianteLayout") for e in escenas],
        "escenas": escenas,
    }


def extraer_texto_guion(resumen: dict[str, Any]) -> str:
    escenas = resumen.get("escenas") or []
    lineas: list[str] = []
    for e in escenas:
        if not isinstance(e, dict):
            continue
        texto = (
            e.get("narracion")
            or e.get("texto")
            or e.get("guion")
            or e.get("locucion")
            or ""
        ).strip()
        if not texto and isinstance(e.get("subtitulosFrases"), list):
            texto = " ".join(
                (f.get("texto") or "").strip()
                for f in e["subtitulosFrases"]
                if isinstance(f, dict) and (f.get("texto") or "").strip()
            ).strip()
        if texto:
            lineas.append(texto)
    return "\n\n".join(lineas)


def limpiar_voz_usuario_previa() -> None:
    for nombre in ("narracion_usuario.wav", "narracion_usuario.mp3"):
        ruta = VOZ_DIR / nombre
        if ruta.exists():
            try:
                ruta.unlink()
            except Exception:
                pass


def localizar_video_final(prefijo: str | None = None) -> Path | None:
    candidatos: list[Path] = []
    for carpeta in (OUT_DIR, RENDERS_DIR, BASE_DIR):
        if not carpeta.exists():
            continue
        for p in carpeta.glob("*.mp4"):
            if prefijo and not p.name.startswith(prefijo):
                continue
            candidatos.append(p)
    if not candidatos:
        return None
    candidatos.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    return candidatos[0]


def normalizar_audio_voz(origen: Path) -> Path:
    VOZ_DIR.mkdir(parents=True, exist_ok=True)
    destino_wav = VOZ_DIR / "narracion_usuario.wav"
    destino_mp3 = VOZ_DIR / "narracion_usuario.mp3"

    ffmpeg_exe = shutil.which("ffmpeg")
    if ffmpeg_exe:
        code, _ = run_cmd(
            [
                ffmpeg_exe,
                "-y",
                "-i",
                str(origen),
                "-ac",
                "1",
                "-ar",
                "44100",
                str(destino_wav),
            ]
        )
        if code == 0 and destino_wav.exists():
            shutil.copy2(destino_wav, destino_mp3)
            return destino_wav

    shutil.copy2(origen, destino_mp3)
    return destino_mp3


async def ejecutar_pipeline_motor2(job: JobState, python_exe: str) -> None:
    if not MOTOR2_SCRIPT_PATH.exists():
        raise RuntimeError(f"No se encontró {MOTOR2_SCRIPT_PATH}")

    # 1. Guion + voz con Motor 2
    job.etapa_actual = "guion"
    job.progreso = 20
    await emitir(job, "etapa", "Generando guion y voz con Motor 2...", {"etapa": "guion"})

    code, log = await asyncio.to_thread(
        run_cmd, [python_exe, str(MOTOR2_SCRIPT_PATH), job.tema]
    )
    if code != 0:
        raise RuntimeError(f"Error en voz_local/v2/crear_video.py:\n{log[-1200:]}")

    resumen = leer_resumen_guion(MOTOR2_JSON_PATH)
    guion_texto = extraer_texto_guion(resumen)
    resumen_limpio = {k: v for k, v in resumen.items() if k != "escenas"}

    job.progreso = 65
    await emitir(
        job,
        "guion_listo",
        f"Motor 2 listo: {resumen.get('numEscenas', 0)} escenas ({resumen.get('duracionSeg', 0)}s)",
        {
            "etapa": "guion",
            "guion": resumen_limpio,
            "guion_texto": guion_texto,
            "log": log[-800:],
        },
    )

    if not MOTOR2_VOZ_PATH.exists():
        raise RuntimeError(f"No se generó el audio esperado en {MOTOR2_VOZ_PATH}")

    # 2. Render con Remotion usando entry-motor2.ts y composición Generado
    if job.incluir_render:
        job.etapa_actual = "render"
        job.progreso = 80
        await emitir(job, "etapa", "Renderizando video con Remotion (Motor 2)...", {"etapa": "render"})

        OUT_DIR.mkdir(parents=True, exist_ok=True)
        salida_mp4 = OUT_DIR / f"fluvo_m2_{job.job_id[:8]}.mp4"
        npm_cmd = "npm.cmd" if os.name == "nt" else "npm"

        code, log = await asyncio.to_thread(
            run_cmd,
            [
                npm_cmd,
                "exec",
                "--",
                "remotion",
                "render",
                str(MOTOR2_ENTRY_PATH),
                MOTOR2_COMPOSITION,
                str(salida_mp4),
            ],
        )
        if code != 0:
            raise RuntimeError(f"Error en Remotion render (Motor 2):\n{log[-1200:]}")

        job.video_path = salida_mp4
        job.video_url = f"/api/jobs/{job.job_id}/video"
        job.progreso = 100
        job.estado = "completado"
        await emitir(
            job,
            "completado",
            "Video listo para reproducir (Motor 2).",
            {"etapa": "render", "video_url": job.video_url},
        )
    else:
        job.progreso = 100
        job.estado = "completado"
        await emitir(
            job,
            "completado",
            "Guion y voz de Motor 2 listos (render omitido).",
            {"etapa": "guion", "guion": resumen_limpio},
        )


async def ejecutar_pipeline_v1(job: JobState, python_exe: str) -> None:
    if job.modo_voz == "ia":
        limpiar_voz_usuario_previa()

    # 1. Guion con Ollama
    job.etapa_actual = "guion"
    job.progreso = 12
    await emitir(job, "etapa", "Generando guion con Ollama...", {"etapa": "guion"})

    code, log = await asyncio.to_thread(
        run_cmd, [python_exe, "generar_guion.py", job.tema, "--modo", job.modo_voz]
    )
    if code != 0:
        raise RuntimeError(f"Error en generar_guion.py:\n{log[-1000:]}")

    resumen = leer_resumen_guion(GUION_PATH)
    guion_texto = extraer_texto_guion(resumen)
    resumen_limpio = {k: v for k, v in resumen.items() if k != "escenas"}

    job.progreso = 28
    await emitir(
        job,
        "guion_listo",
        f"Guion listo: {resumen.get('numEscenas', 0)} escenas",
        {
            "etapa": "guion",
            "guion": resumen_limpio,
            "guion_texto": guion_texto,
            "log": log[-600:],
        },
    )

    # 2. En modo voz propia: pausar para grabar ANTES de descargar medios y fijar duraciones
    if job.modo_voz == "propia":
        job.etapa_actual = "voz"
        job.progreso = 36
        job.estado = "esperando_voz"
        job.voz_evento.clear()
        await emitir(
            job,
            "esperando_voz",
            "Lee el guion y graba tu voz. Después adaptaremos medios y tiempos a tu ritmo.",
            {
                "etapa": "voz",
                "guion": resumen_limpio,
                "guion_texto": guion_texto,
            },
        )

        await job.voz_evento.wait()

        if job.estado == "cancelado":
            return
        if not job.voz_ruta or not job.voz_ruta.exists():
            raise RuntimeError("No se recibió el archivo de voz del usuario.")

        job.estado = "ejecutando"
        job.progreso = 45
        await emitir(
            job,
            "voz_recibida",
            f"Voz propia cargada ({job.voz_ruta.name}).",
            {"etapa": "voz"},
        )

    # 3. Medios en Pixabay
    job.etapa_actual = "media"
    job.progreso = 55
    await emitir(job, "etapa", "Descargando recursos visuales de Pixabay...", {"etapa": "media"})

    code, log = await asyncio.to_thread(
        run_cmd, [python_exe, "descargar_media.py"]
    )
    if code != 0:
        raise RuntimeError(f"Error en descargar_media.py:\n{log[-1000:]}")

    job.progreso = 68
    await emitir(job, "media_lista", "Imágenes de escena actualizadas.", {"etapa": "media"})

    # 4. Voz IA (solo cuando no se grabó voz propia)
    if job.modo_voz != "propia":
        job.etapa_actual = "voz"
        job.progreso = 74
        await emitir(job, "etapa", "Sintetizando narración de voz...", {"etapa": "voz"})

        code, log = await asyncio.to_thread(
            run_cmd, [python_exe, "voz_local/generar_desde_guion.py"]
        )
        if code != 0:
            raise RuntimeError(f"Error en generar_desde_guion.py:\n{log[-1000:]}")

    # 5. Sincronía real palabra por palabra con el audio
    job.etapa_actual = "sync"
    job.progreso = 82
    await emitir(job, "etapa", "Alineando guion con tu voz (palabra por palabra)...", {"etapa": "sync"})

    python_alinear = os.environ.get("FLUVO_PY_ALINEAR", python_exe)
    code, log = await asyncio.to_thread(
        run_cmd, [python_alinear, "voz_local/alinear_voz.py"]
    )
    if code != 0:
        raise RuntimeError(f"Error en alinear_voz.py:\n{log[-1000:]}")

    resumen_sync = leer_resumen_guion(GUION_PATH)
    resumen_sync_limpio = {k: v for k, v in resumen_sync.items() if k != "escenas"}
    await emitir(
        job,
        "sync_lista",
        f"Subtítulos sincronizados ({resumen_sync.get('duracionSeg', 0)}s reales).",
        {"etapa": "sync", "guion": resumen_sync_limpio, "log": log[-600:]},
    )

    # 6. Render Remotion (legacy)
    if job.incluir_render:
        job.etapa_actual = "render"
        job.progreso = 90
        await emitir(job, "etapa", "Renderizando video con Remotion...", {"etapa": "render"})

        OUT_DIR.mkdir(parents=True, exist_ok=True)
        salida_mp4 = OUT_DIR / f"fluvo_{job.job_id[:8]}.mp4"
        npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
        code, log = await asyncio.to_thread(
            run_cmd,
            [
                npm_cmd,
                "exec",
                "--",
                "remotion",
                "render",
                "VideoVerticalAutomatizado",
                str(salida_mp4),
            ],
        )
        if code != 0:
            raise RuntimeError(f"Error en Remotion render:\n{log[-1000:]}")

        job.video_path = salida_mp4
        job.video_url = f"/api/jobs/{job.job_id}/video"
        job.progreso = 100
        job.estado = "completado"
        await emitir(
            job,
            "completado",
            "Video listo para reproducir.",
            {"etapa": "render", "video_url": job.video_url},
        )
    else:
        job.progreso = 100
        job.estado = "completado"
        await emitir(
            job,
            "completado",
            "Guion, medios y voz listos (render omitido para prueba rápida).",
            {"etapa": "sync", "guion": resumen_sync_limpio},
        )


async def ejecutar_pipeline(job: JobState) -> None:
    async with render_lock:
        job.estado = "ejecutando"
        python_exe = sys.executable

        try:
            if job.motor == "v1":
                await ejecutar_pipeline_v1(job, python_exe)
            else:
                if job.modo_voz == "propia":
                    # Si el usuario pide voz propia, usamos el flujo v1 que soporta pausa y alineación
                    await ejecutar_pipeline_v1(job, python_exe)
                else:
                    await ejecutar_pipeline_motor2(job, python_exe)
        except Exception as exc:
            job.estado = "error"
            job.error = str(exc)
            await emitir(job, "error", job.error, {"etapa": job.etapa_actual})


@app.get("/")
def servir_ui() -> FileResponse:
    if not UI_PATH.exists():
        raise HTTPException(status_code=404, detail="fluvo_ui.html no encontrado.")
    return FileResponse(UI_PATH, media_type="text/html; charset=utf-8")


@app.post("/api/jobs")
async def crear_job(req: CreateJobRequest) -> dict[str, str]:
    tema = req.tema.strip()
    if not tema:
        raise HTTPException(status_code=400, detail="El tema no puede estar vacío.")
    modo_voz = req.modo_voz if req.modo_voz in ("ia", "propia") else "ia"
    motor = req.motor if req.motor in ("v2", "v1") else "v2"
    job_id = uuid.uuid4().hex
    job = JobState(
        job_id=job_id,
        tema=tema,
        incluir_render=req.incluir_render,
        modo_voz=modo_voz,
        motor=motor,
    )
    JOBS[job_id] = job
    asyncio.create_task(ejecutar_pipeline(job))
    return {"job_id": job_id}


@app.post("/api/jobs/{job_id}/voz")
async def subir_voz_propia(job_id: str, audio: UploadFile = File(...)) -> dict[str, str]:
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job no encontrado.")
    if job.estado != "esperando_voz":
        raise HTTPException(status_code=409, detail="El job no está esperando grabación de voz.")

    VOZ_DIR.mkdir(parents=True, exist_ok=True)
    ext = Path(audio.filename or "grabacion.webm").suffix or ".webm"
    raw_path = VOZ_DIR / f"raw_{job_id[:8]}{ext}"
    contenido = await audio.read()
    if not contenido:
        raise HTTPException(status_code=400, detail="El archivo de audio está vacío.")

    raw_path.write_bytes(contenido)
    normalizada = await asyncio.to_thread(normalizar_audio_voz, raw_path)

    job.voz_ruta = normalizada
    job.voz_evento.set()
    return {"status": "ok", "archivo": normalizada.name}


@app.get("/api/jobs/{job_id}/events")
async def eventos_job(job_id: str) -> StreamingResponse:
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job no encontrado.")

    queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
    job.subscribers.append(queue)

    async def stream():
        try:
            for ev in job.eventos:
                yield f"data: {json.dumps(ev, ensure_ascii=False)}\n\n"
            if job.estado in ("completado", "error", "cancelado"):
                return
            while True:
                ev = await queue.get()
                yield f"data: {json.dumps(ev, ensure_ascii=False)}\n\n"
                if ev.get("tipo") in ("completado", "error"):
                    break
        finally:
            if queue in job.subscribers:
                job.subscribers.remove(queue)

    return StreamingResponse(stream(), media_type="text/event-stream")


@app.get("/api/jobs/{job_id}/video")
async def obtener_video(job_id: str) -> FileResponse:
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job no encontrado.")
    if job.estado == "error":
        raise HTTPException(status_code=500, detail=job.error or "El job falló al generar el video.")

    candidatos: list[Path] = []
    if job.video_path:
        candidatos.append(job.video_path)
    candidatos.append(OUT_DIR / f"fluvo_m2_{job_id[:8]}.mp4")
    candidatos.append(OUT_DIR / f"fluvo_{job_id[:8]}.mp4")

    seleccionado = next((p for p in candidatos if p.exists()), None)
    if not seleccionado:
        prefijo = "fluvo_m2_" if job.motor == "v2" and job.modo_voz != "propia" else "fluvo_"
        seleccionado = localizar_video_final(prefijo=prefijo) or localizar_video_final()
    if not seleccionado:
        raise HTTPException(status_code=404, detail="Video no encontrado.")

    return FileResponse(seleccionado, media_type="video/mp4", filename=seleccionado.name)