# CLAUDE.md — Guía de trabajo en FLUVO

FLUVO genera videos verticales 9:16 (1080×1920, 30 fps) a partir de un tema: guion con LLM → voz → sincronía palabra por palabra → escenas animadas → música y SFX → MP4. Corre en local, en Windows. Responde y comenta en español.

## Reglas estrictas

1. **No hacer `git commit` ni `git push` sin autorización explícita** del usuario en la conversación.
2. **No modificar, mover ni borrar** estos archivos protegidos:
   - `guion_dinosaurios_backup.json`
   - `voz_local/referencia.wav`
   - `renders/fluvo_promo_9x16.mp4`
3. **No subir a Git** `.env`, claves API, `.wav` de prueba ni renders `.mp4`. No mostrar el contenido de `.env`; las variables disponibles están en `.env.example`.
4. **Saneo estricto de glifos CJK**: ningún carácter chino, japonés o coreano puede llegar a pantalla. No relajar estos filtros:
   - `solo_latino()` en `generar_guion.py`
   - `es_emoji()` en `voz_local/exp_director.py`
   - `emojiSeguro()` en `src/exp1/mundo/util.ts`
5. **Cero solapes y cero huecos entre escenas** en `src/exp1/` y `src/bloques/`. En Exp1: `SOLAPE = 0` en `Exp1.tsx`, y el `hasta` de cada escena es igual al `desde` de la siguiente.

## Estado de referencia

- Rama `main`, commit `692ec85` (22-dic-2026). Comprobar con `git log -1` si ha avanzado.
- Motores visuales (`motores_video.py`, detalle en `docs/MOTORES.md`): `exp1` = Motor 1, estable y por defecto; `bloques` = Motor 2 "BlockAnimation" en la UI, experimental y en espera; `vector2d` = Motor 3 "Vector2D", 2D plano, experimental; `clasico` = "Classic", respaldo.
- La UI elige el motor de cada video. `FLUVO_MOTOR` fija el de por defecto; rollback con `FLUVO_MOTOR=clasico` (en `.env` o en el entorno) y reiniciar el servidor.
- **"Motor 2" es `bloques`**, no `src/motor2/`, que es un experimento anterior.
- ESLint: `src/exp1` y `src/bloques` dan 0 errores. `src` completo da **12 errores preexistentes** en `VideoVerticalAutomatizado.tsx`, `EventosVisuales.tsx`, `SubtitulosDinamicos.tsx` y `motor2/Fondos.tsx`. No sumar errores nuevos.
- `/assets/logo-fluvo.png` da 404: `server.py` no tiene ruta para `/assets`. La UI usa un logo incrustado como respaldo.

## Mapa del código

| Parte | Dónde | Qué hace |
|---|---|---|
| API y orquestación | `server.py` | FastAPI: jobs en memoria, eventos SSE, lanza cada etapa como subproceso |
| Interfaz | `fluvo_ui.html` | HTML, CSS y JS en un solo archivo; llama a `/api/*` con rutas relativas |
| Guion | `generar_guion.py`, `voz_local/llm_cliente.py` | Ollama por defecto o API compatible con OpenAI |
| LLM del Motor 2 | `voz_local/narrador/proveedores.py` | Gemini por defecto; también Claude, OpenAI u Ollama. JSON con esquema |
| Voz | `voz_local/generar_desde_guion.py`, `motores_voz.py` | TTS → `voz_local/narracion_ia_actual.wav` |
| Sincronía | `voz_local/alinear_voz.py` | faster-whisper; fija los tiempos reales en `guion.json` |
| Escenas | `voz_local/construir_exp1.py`, `exp_director.py` | `guion.json` → `exp1.json` |
| Audio final | `voz_local/mezclar_audio.py`, `exp_musica.py` | Voz + música + SFX |
| Registro de motores | `motores_video.py` | Constructor, JSON y composición de cada motor |
| Video: Motor 1 | `src/entry-exp1.ts`, `src/exp1/` | Composición Remotion `Exp1` |
| Video: Motor 2 | `herramientas/prueba_3d/piloto/` | Motor autónomo: `piloto.py` hace guion, voz y render 3D. Salida en `out/` |
| Video: Motor 3 | `herramientas/motor_3_2d/` | Motor autónomo: `motor3.py`, contrato en `contrato.py`, piezas en `catalogo.json`. Estilo en `docs/MOTOR3_ESTILO.md` |
| Motor 2, versión SVG | `voz_local/construir_bloques.py`, `src/bloques/` | Anterior; ya no la lanza el servidor |
| Video: clásico | `src/index.ts`, `src/VideoVerticalAutomatizado.tsx`, `src/components/` | Motor clásico; usa `descargar_media.py` (Pixabay) |
| Experimentos | `src/motor2/`, `src/reel/`, `voz_local/v2/`, `hf_prueba/` | Fuera del pipeline de `server.py`. `hf_prueba/CLAUDE.md` solo aplica a esa carpeta |

### Contratos JSON en `public/`

- `guion.json`: estado central. Pasa de `fase: "borrador"` a `"sincronizado"`.
- `exp1.json`: lo que consume Remotion (`audio`, `duracionSeg`, `subtitulos`, `escenas[]`).
- `bloques.json`: solo para la versión SVG anterior del Motor 2. Contrato en `src/bloques/Datos.ts`.
- **Cada job los sobrescribe y están versionados**: tras una prueba aparecen como modificados. No incluirlos en un commit por accidente.
- Si cambia un campo, actualizar a la vez el Python que lo escribe, `src/exp1/Datos.ts` y `VMundo` en `src/exp1/mundo/Mundo.tsx`.
- El catálogo de escenas está duplicado: `PACKS` en `exp_director.py` y `REGISTRO` en `src/exp1/mundo/Escenario.tsx`. Una escena nueva va en ambos. En `bloques` hay uno solo: `src/bloques/catalogo.json`.

## LLM: dos configuraciones separadas

| | exp1 y clasico | Motor 2 (`bloques`) |
|---|---|---|
| Variables | `FLUVO_LLM`, `FLUVO_LLM_MODELO` | `FLUVO_LLM_PROVIDER`, `FLUVO_LLM_MODEL` |
| Código | `voz_local/llm_cliente.py` | `voz_local/narrador/proveedores.py` |
| Por defecto | Ollama | `gemini-3.8-flash`, con Ollama de respaldo |

- No mezclarlas: un cambio en el Motor 2 no debe tocar `llm_cliente.py`.
- **Titular decidido tras la prueba A/B del 23-dic-2026: `gemini-3.8-flash`** (datos en `docs/MOTORES.md`). No cambiarlo sin pedirlo.
- Orden si falla: `gemini-3.8-flash` → `gemini-3.6-flash` → Ollama. Cubre falta de clave, conexión, cuota o modelo que no responde (75 s sin datos). Una clave rechazada o un modelo inexistente dan error a propósito.
- BlockAnimation usa este narrador desde `piloto.py`; no pasa por `generar_guion.py`.
- `gpt-4o-mini`, valor por defecto de la opción OpenAI en `llm_cliente.py`, se apaga el 14-ene-2027. Pendiente por decisión del usuario; no cambiarlo sin pedirlo.

## Voz y audio

- Prioridad automática: **ElevenLabs > Edge TTS > Chatterbox > Kokoro** (el primero disponible). `FLUVO_TTS` fuerza uno.
- ElevenLabs necesita `ELEVENLABS_API_KEY` y `ELEVENLABS_VOICE_ID`.
- Chatterbox no clona por defecto; solo usa una referencia si se indica explícitamente. Ver `docs/VOCES.md`.
- `public/assets/narracion_guion.wav` es la voz alineada. `narracion_guion_mix.wav` es la mezcla con música (ducking) y SFX, y es la que va al video. Niveles: `FLUVO_MUSICA_NIVEL` y `FLUVO_SFX_NIVEL`.

## Comandos (PowerShell, desde la raíz)

```powershell
# Servidor (la UI funciona en cualquier puerto)
.\.venv-voz\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000

# Remotion Studio
npx remotion studio src/entry-exp1.ts      # Motor 1
npx remotion studio src/entry-bloques.ts   # Motor 2
```

### Probar el LLM del Motor 2

```powershell
.\.venv-voz\Scripts\python.exe voz_local\narrador\proveedores.py      # conexión y clave
.\.venv-voz\Scripts\python.exe voz_local\narrador\proveedores.py --diagnostico   # código HTTP y cuerpo de cada paso
.\.venv-voz\Scripts\python.exe herramientas\prueba_ab_guiones.py       # comparativa; resultados en out/ab_guiones/
```

### Verificación antes de dar un cambio por terminado

```powershell
# Python
.\.venv-voz\Scripts\python.exe -m py_compile server.py motores_video.py generar_guion.py descargar_media.py (Get-ChildItem voz_local -Recurse -Filter *.py).FullName

# TypeScript y ESLint de los motores activos (todo debe dar 0 errores)
npx tsc --noEmit
npx eslint src/exp1 src/bloques --ext .ts,.tsx

# JS principal de fluvo_ui.html (lo extrae a out/, ignorado por Git)
node -e "const f=require('fs');const h=f.readFileSync('fluvo_ui.html','utf8');const s=h.split('<script>').slice(1).map(x=>x.split('</script>')[0]).sort((a,b)=>b.length-a.length)[0];f.mkdirSync('out',{recursive:true});f.writeFileSync('out/_ui_check.js',s)"
node --check out/_ui_check.js
```

Ejecutar solo lo que corresponda a lo modificado. Si cambia lo visual en `src/exp1/`, revisar además algún fotograma: `npx remotion still src/entry-exp1.ts Exp1 out/prueba.png --frame=60`.

## Forma de trabajar

- El trabajo en un motor no debe modificar los archivos de otro. `src/bloques/` importa utilidades de `src/exp1/`: si se tocan, comprobar ambos.
- Cambios pequeños y acotados a lo pedido; no refactorizar de paso los motores heredados.
- No lanzar un job completo sin avisar: sobrescribe los JSON y audios actuales y puede gastar créditos de ElevenLabs.
- Al terminar, indicar qué archivos cambiaron y qué comprobaciones se ejecutaron, con su resultado real.
