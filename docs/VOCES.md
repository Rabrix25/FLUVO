# Voces TTS de FLUVO

FLUVO no clona ni copia la voz de videos de referencia (por ejemplo `video_2.mp4`). Lo que se aproxima es el **estilo de locución**: español claro, ritmo medio, energía contenida y buena dicción. `voz_local/referencia.wav` no se usa por defecto; solo se utiliza si se indica explícitamente.

## Prioridad de motores

1. **ElevenLabs** (si `ELEVENLABS_API_KEY` y `ELEVENLABS_VOICE_ID` están en `.env`).
2. **Edge TTS en español** (gratuito, requiere `edge-tts` instalado).
3. **Chatterbox** (solo si se elige a mano; sin clonación automática).
4. **Kokoro** (si está instalado).

Si `FLUVO_TTS=` está vacío, FLUVO elige el primer motor disponible con esa prioridad. También puedes forzarlo con `FLUVO_TTS=edge`, `FLUVO_TTS=elevenlabs`, etc.

## ElevenLabs (recomendado)

Añade a `.env`:

```env
ELEVENLABS_API_KEY=tu_clave
ELEVENLABS_VOICE_ID=id_de_una_voz_narrativa_en_espanol
ELEVENLABS_MODEL=eleven_multilingual_v2
ELEVENLABS_STABILITY=0.45
ELEVENLABS_SIMILARITY_BOOST=0.78
ELEVENLABS_STYLE=0.22
ELEVENLABS_SPEED=1.0
ELEVENLABS_SPEAKER_BOOST=true
```

Elige en el panel de ElevenLabs una voz narrativa en español (femenina o masculina, según el tono del canal) y pega su `voice_id`. No hace falta clonar la voz de la referencia.

## Edge TTS en español (alternativa gratuita)

```env
FLUVO_TTS=edge
FLUVO_TTS_VOZ=es-CO-SalomeNeural
FLUVO_TTS_PERFIL=documental
```

Voces incluidas en la UI: `es-CO-SalomeNeural`, `es-CO-GonzaloNeural`, `es-MX-DaliaNeural`, `es-MX-JorgeNeural`, `es-ES-ElviraNeural`, `es-ES-AlvaroNeural`.

La prosodia se ajusta con `rate` (velocidad %, `-30..30`), `pitch` (tono Hz, `-20..20`) y `volume` (%, `-20..20`). Puedes hacerlo desde la UI, por CLI o con variables de entorno:

```powershell
.\.venv-voz\Scripts\python.exe voz_local\generar_desde_guion.py --motor edge --voz es-CO-SalomeNeural --perfil documental --rate -4 --pitch 4
```

Perfiles de locución:

| Perfil | rate | pitch | volume | Uso sugerido |
|---|---:|---:|---:|---|
| `documental` | -4 % | +4 Hz | 0 % | Narrativa clara, ritmo medio |
| `misterio` | -8 % | -2 Hz | -2 % | Suspenso, ritmo pausado |
| `energico` | +6 % | +5 Hz | +4 % | Datos sorprendentes, listas |
| `neutro` | 0 % | 0 Hz | 0 % | Voz base sin ajustes |

## Fallbacks claros

| Situación | Qué ocurre | Solución |
|---|---|---|
| Falta `ELEVENLABS_API_KEY` o `ELEVENLABS_VOICE_ID` | El motor aparece como no disponible con el detalle de lo que falta; no se lanza el job. | Añadir las claves al `.env` o usar Edge TTS. |
| Falta `edge-tts` | Error claro indicando `pip install edge-tts`; no se lanza el job. | Instalar la dependencia o configurar ElevenLabs. |
| Edge falla con una voz | Error con la voz usada y sugerencia de probar otra voz en español. | Cambiar de voz o revisar la conexión. |
| Chatterbox sin referencia | Habla sin clonar; nunca toma `referencia.wav` por defecto. | Pasar `--voz ruta\autorizada.wav` o definir `FLUVO_CHATTERBOX_REFERENCIA`. |
| Falta `kokoro` | Error claro con `pip install kokoro`. | Instalarlo o elegir Edge/ElevenLabs. |

## Mezcla de audio

La etapa `voz_local/mezclar_audio.py` conserva la voz original y añade música de fondo con ducking (más baja mientras se habla) y SFX sutiles de transición/pop. Ajusta los niveles con `FLUVO_MUSICA_NIVEL` y `FLUVO_SFX_NIVEL` (por defecto `1.0`).
