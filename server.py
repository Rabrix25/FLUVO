import asyncio
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel

BASE_DIR = Path(__file__).resolve().parent
VOZ_DIR = BASE_DIR / "voz_local"
sys.path.insert(0, str(VOZ_DIR))
import llm_cliente  # noqa: E402
import motores_video  # noqa: E402
import motores_voz  # noqa: E402
llm_cliente.cargar_env()

GUION_PATH = BASE_DIR / "public" / "guion.json"
OUT_DIR = BASE_DIR / "out"
RENDERS_DIR = BASE_DIR / "renders"
UI_PATH = BASE_DIR / "fluvo_ui.html"

LIMITE_AUTONOMO = 30 * 60  # segundos; un proceso colgado no debe bloquear la cola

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
    motor_video: str = motores_video.POR_DEFECTO
    variante: str = ""  # estilo del motor, si tiene varios
    duracion: str = ""  # duración objetivo, si el motor la admite
    motor_voz: str = "chatterbox"
    voz_ia: str = ""
    tts_perfil: str = ""
    tts_rate: int | None = None
    tts_pitch: int | None = None
    llm_proveedor: str = "ollama"
    llm_modelo: str = ""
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
    motor_video: str = ""  # vacío = FLUVO_MOTOR o exp1
    variante: str = ""  # vacío = la primera del motor
    duracion: str = ""  # corto | medio | largo; vacío = la primera del motor
    motor_voz: str = ""
    voz_ia: str = ""
    tts_perfil: str = ""
    tts_rate: int | None = None
    tts_pitch: int | None = None
    llm_proveedor: str = ""
    llm_modelo: str = ""


def limpiar_ansi(texto: str) -> str:
    return ANSI_RE.sub("", texto).strip()


def resumir_error(log: str, etapa: str) -> str:
    """Convierte la salida de un subproceso en un mensaje humano, sin traceback crudo."""
    lineas: list[str] = []
    for raw in (log or "").splitlines():
        linea = raw.strip()
        if not linea:
            continue
        if linea.startswith((
            "Traceback (most recent call last)",
            "File ",
            "During handling",
            "The above exception",
            "^^^",
            "~~~",
        )):
            continue
        lineas.append(linea)
    for linea in reversed(lineas):
        if any(k in linea for k in (
            "RuntimeError", "ValueError", "SystemExit", "HTTPError", "Error",
            "No pude", "Falta ", "no disponible", "No se encontró", "no encontrado",
        )):
            limpio = re.sub(r"^[A-Za-z_][\w.]*(?:Error|Exception):\s*", "", linea).strip()
            return f"No se pudo completar la etapa {etapa}: {limpio or linea}"
    return f"No se pudo completar la etapa {etapa}: {lineas[-1] if lineas else 'error desconocido'}"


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


def run_cmd(args: list[str], cwd: Path = BASE_DIR, env_extra: dict[str, str] | None = None) -> tuple[int, str]:
    env = os.environ.copy()
    env.update(env_extra or {})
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


def matar_arbol(proc: subprocess.Popen) -> None:
    """Cierra el proceso y sus hijos (node, navegador, ffmpeg)."""
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True)
    else:
        proc.kill()


def run_por_lineas(args: list[str], env_extra: dict[str, str], al_leer, limite: float) -> tuple[int, str]:
    """Como run_cmd, pero entrega cada línea a `al_leer` mientras el proceso trabaja y lo corta tras `limite`."""
    env = {**os.environ, **env_extra, "PYTHONIOENCODING": "utf-8", "PYTHONUTF8": "1", "PYTHONUNBUFFERED": "1", "NO_COLOR": "1"}
    proc = subprocess.Popen(args, cwd=str(BASE_DIR), env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                            text=True, encoding="utf-8", errors="replace")
    vencido = threading.Event()
    reloj = threading.Timer(limite, lambda: (vencido.set(), matar_arbol(proc)))
    reloj.start()
    lineas: list[str] = []
    try:
        for linea in proc.stdout:
            if not al_leer(linea.rstrip()):
                lineas.append(linea)
        codigo = proc.wait()
    finally:
        reloj.cancel()
    if vencido.is_set():
        return 1, f"Error: se superó el límite de {limite / 60:.0f} minutos y se canceló."
    return codigo, limpiar_ansi("".join(lineas))


def leer_resumen_guion() -> dict[str, Any]:
    if not GUION_PATH.exists():
        return {}
    data = json.loads(GUION_PATH.read_text(encoding="utf-8-sig"))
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
    for i, e in enumerate(escenas, start=1):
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


def limpiar_audio_ia_previo() -> None:
    ruta = VOZ_DIR / "narracion_ia_actual.wav"
    if ruta.exists():
        try:
            ruta.unlink()
        except Exception:
            pass


def entorno_job(job: JobState) -> dict[str, str]:
    env = {
        "FLUVO_TTS": job.motor_voz,
        "FLUVO_LLM": job.llm_proveedor,
        "FLUVO_LLM_MODELO": job.llm_modelo,
    }
    if job.voz_ia:
        env["FLUVO_TTS_VOZ"] = job.voz_ia
    if job.tts_perfil:
        env["FLUVO_TTS_PERFIL"] = job.tts_perfil
    if job.tts_rate is not None:
        env["FLUVO_TTS_RATE"] = str(job.tts_rate)
    if job.tts_pitch is not None:
        env["FLUVO_TTS_PITCH"] = str(job.tts_pitch)
    return env


def localizar_video_final() -> Path | None:
    candidatos: list[Path] = []
    for carpeta in (OUT_DIR, RENDERS_DIR, BASE_DIR):
        if carpeta.exists():
            candidatos.extend(carpeta.glob("*.mp4"))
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


async def ejecutar_autonomo(job: JobState, motor: motores_video.MotorVideo, python_exe: str) -> None:
    """Motores que hacen todo el video con su propio script. No usan guion.json ni los audios compartidos."""
    bucle = asyncio.get_running_loop()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    salida_mp4 = OUT_DIR / f"fluvo_{job.job_id[:8]}.mp4"
    trabajo = OUT_DIR / motor.id / job.job_id[:8]
    job.etapa_actual, job.progreso = "guion", 5
    await emitir(job, "etapa", f"Iniciando {motor.nombre}...", {"etapa": "guion"})

    def al_leer(linea: str) -> bool:
        if not linea.startswith("@@"):
            return False
        ev = json.loads(linea[2:])
        job.etapa_actual, job.progreso = ev["etapa"], ev["progreso"]
        asyncio.run_coroutine_threadsafe(
            emitir(job, ev["tipo"], ev["mensaje"], {"etapa": ev["etapa"], **ev.get("extra", {})}), bucle
        ).result()
        return True

    cmd = motores_video.comando_autonomo(motor, python_exe, job.tema, trabajo, salida_mp4, job.incluir_render, job.variante, job.duracion)
    code, log = await asyncio.to_thread(run_por_lineas, cmd, entorno_job(job), al_leer, LIMITE_AUTONOMO)
    if trabajo.is_dir():
        (trabajo / "proceso.log").write_text(log, encoding="utf-8")
    if code != 0:
        raise RuntimeError(resumir_error(log, motor.nombre))
    job.progreso, job.estado = 100, "completado"
    if not job.incluir_render:
        await emitir(job, "completado", "Guion y voz listos (render omitido).", {"etapa": "sync"})
        return
    if not salida_mp4.is_file():
        raise RuntimeError(f"{motor.nombre} terminó sin crear {salida_mp4.name}.")
    job.video_path = salida_mp4
    job.video_url = f"/api/jobs/{job.job_id}/video"
    await emitir(job, "completado", f"Video listo: out/{salida_mp4.name}", {"etapa": "render", "video_url": job.video_url})


async def ejecutar_pipeline(job: JobState) -> None:
    async with render_lock:
        job.estado = "ejecutando"
        python_exe = sys.executable
        motor = motores_video.MOTORES[job.motor_video]

        try:
            if motor.autonomo:
                await ejecutar_autonomo(job, motor, python_exe)
                return

            if job.modo_voz == "ia":
                limpiar_voz_usuario_previa()
                limpiar_audio_ia_previo()

            # 1. Guion con el proveedor LLM configurado
            job.etapa_actual = "guion"
            job.progreso = 12
            await emitir(job, "etapa", f"Generando guion con {job.llm_proveedor} ({job.llm_modelo or 'modelo por defecto'})...", {"etapa": "guion"})

            code, log = await asyncio.to_thread(
                run_cmd, [python_exe, "generar_guion.py", job.tema, "--modo", job.modo_voz], BASE_DIR, entorno_job(job)
            )
            if code != 0:
                raise RuntimeError(resumir_error(log, "generar_guion.py"))

            resumen = leer_resumen_guion()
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

            # 3. Medios en Pixabay (solo los motores que usan imágenes; el resto dibuja por código)
            job.etapa_actual = "media"
            job.progreso = 55
            if motor.usa_medios:
                await emitir(job, "etapa", "Descargando recursos visuales de Pixabay...", {"etapa": "media"})

                code, log = await asyncio.to_thread(
                    run_cmd, [python_exe, "descargar_media.py"]
                )
                if code != 0:
                    raise RuntimeError(resumir_error(log, "descargar_media.py"))

                job.progreso = 68
                await emitir(job, "media_lista", "Imágenes de escena actualizadas.", {"etapa": "media"})
            else:
                await emitir(job, "etapa", "Preparando animaciones procedurales (sin descarga de medios)...", {"etapa": "media"})
                job.progreso = 68
                await emitir(job, "media_lista", f"Medios omitidos: el motor {motor.nombre} usa animaciones procedurales.", {"etapa": "media"})

            # 4. Voz IA (solo cuando no se grabó voz propia)
            if job.modo_voz != "propia":
                job.etapa_actual = "voz"
                job.progreso = 74
                await emitir(job, "etapa", f"Sintetizando narración de voz ({job.motor_voz})...", {"etapa": "voz"})

                cmd_voz = [python_exe, "voz_local/generar_desde_guion.py", "--motor", job.motor_voz]
                if job.voz_ia:
                    cmd_voz += ["--voz", job.voz_ia]
                if job.tts_perfil:
                    cmd_voz += ["--perfil", job.tts_perfil]
                if job.tts_rate is not None:
                    cmd_voz += ["--rate", str(job.tts_rate)]
                if job.tts_pitch is not None:
                    cmd_voz += ["--pitch", str(job.tts_pitch)]
                code, log = await asyncio.to_thread(
                    run_cmd, cmd_voz, BASE_DIR, entorno_job(job)
                )
                if code != 0:
                    raise RuntimeError(resumir_error(log, "generar_desde_guion.py"))

            # 5. Sincronía real palabra por palabra con el audio (recorta silencios, fija duración real)
            job.etapa_actual = "sync"
            job.progreso = 82
            await emitir(job, "etapa", "Alineando guion con tu voz (palabra por palabra)...", {"etapa": "sync"})

            python_alinear = os.environ.get("FLUVO_PY_ALINEAR", python_exe)
            if job.modo_voz == "propia":
                audio_alinear = job.voz_ruta or (VOZ_DIR / "narracion_usuario.wav")
            else:
                audio_alinear = VOZ_DIR / "narracion_ia_actual.wav"
            if not audio_alinear.is_file():
                raise RuntimeError(f"No se encontró el audio para alinear: {audio_alinear}")
            code, log = await asyncio.to_thread(
                run_cmd, [python_alinear, "voz_local/alinear_voz.py", "--audio", str(audio_alinear)]
            )
            if code != 0:
                raise RuntimeError(resumir_error(log, "alinear_voz.py"))

            resumen_sync = leer_resumen_guion()
            resumen_sync_limpio = {k: v for k, v in resumen_sync.items() if k != "escenas"}
            await emitir(
                job,
                "sync_lista",
                f"Subtítulos sincronizados ({resumen_sync.get('duracionSeg', 0)}s reales).",
                {"etapa": "sync", "guion": resumen_sync_limpio, "log": log[-600:]},
            )

            # 6. Render Remotion
            if job.incluir_render:
                job.etapa_actual = "render"
                job.progreso = 90

                OUT_DIR.mkdir(parents=True, exist_ok=True)
                salida_mp4 = OUT_DIR / f"fluvo_{job.job_id[:8]}.mp4"
                npm_cmd = "npm.cmd" if os.name == "nt" else "npm"
                if motor.constructor:
                    await emitir(job, "etapa", f"Preparando escenas animadas ({motor.nombre})...", {"etapa": "render"})
                    code, log = await asyncio.to_thread(
                        run_cmd, [python_exe, motor.constructor], BASE_DIR, entorno_job(job)
                    )
                    if code != 0:
                        raise RuntimeError(resumir_error(log, Path(motor.constructor).name))
                await emitir(job, "etapa", "Mezclando música de fondo y efectos de sonido...", {"etapa": "render"})
                code, log = await asyncio.to_thread(
                    run_cmd, motores_video.comando_mezcla(motor, python_exe), BASE_DIR, entorno_job(job)
                )
                if code != 0:
                    raise RuntimeError(resumir_error(log, "mezclar_audio.py"))
                motores_video.validar_datos(motor)
                comando_render = motores_video.comando_render(motor, npm_cmd, salida_mp4)
                mensaje_render = f"Renderizando video con Remotion ({motor.nombre})..."
                await emitir(job, "etapa", mensaje_render, {"etapa": "render"})
                code, log = await asyncio.to_thread(run_cmd, comando_render)
                if code != 0:
                    raise RuntimeError(resumir_error(log, "Remotion render"))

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

        except Exception as exc:
            job.estado = "error"
            job.error = str(exc)
            await emitir(job, "error", job.error, {"etapa": job.etapa_actual})


@app.get("/")
def servir_ui() -> FileResponse:
    if not UI_PATH.exists():
        raise HTTPException(status_code=404, detail="fluvo_ui.html no encontrado.")
    return FileResponse(UI_PATH, media_type="text/html; charset=utf-8")


@app.get("/api/config")
def obtener_config() -> dict[str, Any]:
    cfg = llm_cliente.config()
    key_el = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    vid_el = os.environ.get("ELEVENLABS_VOICE_ID", "").strip()
    return {
        "motor": motores_video.por_defecto(),
        "motores": motores_video.listar(),
        "llm": {
            "proveedor": cfg["proveedor"],
            "modelo": cfg["modelo"],
            "proveedores": ["ollama", "openai"],
            "modelos": {
                "ollama": llm_cliente.modelo_por_defecto("ollama"),
                "openai": llm_cliente.modelo_por_defecto("openai"),
            },
            "openai_listo": bool(cfg["api_key"]),
        },
        "tts": {
            "motor": motores_voz.motor_por_defecto(),
            "motores": motores_voz.listar(),
            "voces": motores_voz.VOCES_EDGE,
            "perfil": motores_voz.perfil_actual(),
            "perfiles": list(motores_voz.PERFILES.keys()),
            "perfil_ajustes": motores_voz.PERFILES,
            "edge": motores_voz.ajustes_edge(),
            "elevenlabs": {
                "configurado": bool(key_el and vid_el),
                "modelo": os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2"),
                "voice_id": vid_el,
                "ajustes": motores_voz.ajustes_elevenlabs(),
            },
        },
    }


@app.post("/api/jobs")
async def crear_job(req: CreateJobRequest) -> dict[str, str]:
    tema = req.tema.strip()
    if not tema:
        raise HTTPException(status_code=400, detail="El tema no puede estar vacío.")
    modo_voz = req.modo_voz if req.modo_voz in ("ia", "propia") else "ia"
    motor_video = req.motor_video.strip().lower() or motores_video.por_defecto()
    if motor_video not in motores_video.MOTORES:
        raise HTTPException(
            status_code=400,
            detail=f"Motor de video desconocido: {motor_video}. Usa: {', '.join(motores_video.MOTORES)}.",
        )
    variantes = [i for i, _ in motores_video.MOTORES[motor_video].variantes]
    variante = req.variante.strip().lower() if variantes else ""
    if variante and variante not in variantes:
        raise HTTPException(status_code=400, detail=f"Estilo desconocido: {variante}. Usa: {', '.join(variantes)}.")
    duraciones = [i for i, _ in motores_video.MOTORES[motor_video].duraciones]
    duracion = req.duracion.strip().lower() if duraciones else ""
    if duracion and duracion not in duraciones:
        raise HTTPException(status_code=400, detail=f"Duración desconocida: {duracion}. Usa: {', '.join(duraciones)}.")
    autonomo = bool(motores_video.MOTORES[motor_video].autonomo)
    if autonomo and modo_voz == "propia":
        raise HTTPException(
            status_code=400,
            detail=f"{motores_video.MOTORES[motor_video].nombre} aún no admite voz propia. Elige voz IA.",
        )
    motor_voz = req.motor_voz if req.motor_voz in motores_voz.MOTORES else motores_voz.motor_por_defecto()
    cfg_llm = llm_cliente.config()
    llm_proveedor = req.llm_proveedor if req.llm_proveedor in ("ollama", "openai") else cfg_llm["proveedor"]
    pedido_modelo = req.llm_modelo.strip()
    if pedido_modelo:
        llm_modelo = pedido_modelo
    elif llm_proveedor == cfg_llm["proveedor"]:
        llm_modelo = cfg_llm["modelo"]
    else:
        llm_modelo = llm_cliente.modelo_por_defecto(llm_proveedor)
    ok_llm, motivo_llm = llm_cliente.validar_proveedor(llm_proveedor, llm_modelo)
    if not ok_llm and not autonomo:  # los autónomos usan su propio LLM (narrador/proveedores.py)
        raise HTTPException(status_code=400, detail=motivo_llm)

    voz_ia = req.voz_ia.strip()
    if modo_voz == "ia":
        ok_voz, detalle_voz = motores_voz.disponible(motor_voz, voz_ia)
        if not ok_voz:
            raise HTTPException(
                status_code=400,
                detail=f"Motor de voz '{motor_voz}' no disponible: {detalle_voz}. Elige otro motor o instala la dependencia.",
            )
    perfil = req.tts_perfil.strip().lower()
    if perfil and perfil not in motores_voz.PERFILES:
        raise HTTPException(
            status_code=400,
            detail=f"Perfil de voz desconocido: {perfil}. Usa: {', '.join(motores_voz.PERFILES)}.",
        )
    if req.tts_rate is not None and not (-30 <= req.tts_rate <= 30):
        raise HTTPException(status_code=400, detail="tts_rate debe estar entre -30 y 30.")
    if req.tts_pitch is not None and not (-20 <= req.tts_pitch <= 20):
        raise HTTPException(status_code=400, detail="tts_pitch debe estar entre -20 y 20.")

    job_id = uuid.uuid4().hex
    job = JobState(
        job_id=job_id,
        tema=tema,
        incluir_render=req.incluir_render,
        modo_voz=modo_voz,
        motor_video=motor_video,
        variante=variante,
        duracion=duracion,
        motor_voz=motor_voz,
        voz_ia=voz_ia,
        tts_perfil=perfil,
        tts_rate=req.tts_rate,
        tts_pitch=req.tts_pitch,
        llm_proveedor=llm_proveedor,
        llm_modelo=llm_modelo,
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
    candidato = job.video_path or (OUT_DIR / f"fluvo_{job_id[:8]}.mp4")
    if not candidato.exists():
        raise HTTPException(status_code=404, detail="Video no encontrado.")
    return FileResponse(candidato, media_type="video/mp4", filename=candidato.name)