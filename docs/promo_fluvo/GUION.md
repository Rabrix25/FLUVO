# FLUVO · Promo vertical 9:16

**Tema:** FLUVO: de idea a video, sin fricción
**Formato:** 1080×1920 · 30 fps · 41.3 s (1239 frames)
**Tono:** moderno, directo, claro y creíble. Sin cifras ni promesas no verificables.
**Salida:** `renders/fluvo_promo_9x16.mp4`

## Estructura por escenas (tiempos reales)

| # | Rol | Duración | Narración |
|---|-----|----------|-----------|
| 1 | Gancho | 0.00–5.67 s | ¿Tienes la idea, pero te frena la edición? No es falta de creatividad: es tiempo. |
| 2 | Problema | 5.67–12.59 s | Escribir, grabar, cortar, subtitular y añadir efectos. Así se van las horas. |
| 3 | Qué es FLUVO | 12.59–20.65 s | FLUVO es un editor automático de video vertical. Convierte un tema o guion en un video listo para Reels, TikTok y Shorts. |
| 4 | Cómo funciona | 20.65–26.80 s | Escribes el tema o pegas el guion. FLUVO pone voz, subtítulos y animaciones. |
| 5 | Audio y ritmo | 26.80–33.65 s | La música baja cuando habla la voz y los efectos marcan cada cambio. Se entiende bien en el celular. |
| 6 | Cierre + CTA | 33.65–41.30 s | Revisa, ajusta y exporta. De idea a video, sin fricción. Prueba FLUVO. |

Total: 93 palabras · 22 micro-tomas · 93 subtítulos palabra por palabra.

## Configuración de producción

- **Motor:** `exp1` (plantillas procedurales `general/*`, 1080×1920, 30 fps, `SOLAPE=0`).
- **Voz:** Edge TTS `es-CO-SalomeNeural`, perfil `energico` (`rate +15 %`, `pitch +5 Hz`, `volume +4 %`).
- **Alineación:** Whisper `small` (cobertura 100 % del guion; 30 subtítulos agrupados, 93 palabras).
- **Mezcla:** `voz_local/mezclar_audio.py --estilo energica` → voz + música con ducking (~10 dB de separación) + SFX sutiles; pico 0.876, RMS −17.3 dBFS, 41.30 s.
- **Dirección visual:** `docs/promo_fluvo/aplicar_direccion.py` (22 tomas con plantillas, tonos, emojis e items literales).
- **Layout:** subtítulos arriba (`top: 200`), handle `@fluvo.studio` abajo (`bottom: 320`).
- **Render:** `npx remotion render src/entry-exp1.ts Exp1 renders/fluvo_promo_9x16.mp4 --crf=16 --color-space=bt709`
  - H.264 High · yuv420p · BT.709 · 30 fps · 41.30 s · AAC LC estéreo 48 kHz · 23.9 MB.
- **Fuente editable:** `docs/promo_fluvo/guion_fuente.json` (borrador; el pipeline escribe `public/guion.json` y `public/exp1.json`).

## Copys sugeridos

**Caption IG:**
Tu idea ya está. Lo que falta es el video. Con FLUVO pasas de un tema o guion a un video vertical con voz, subtítulos, música con ducking y SFX, sin editar a mano. De idea a video, sin fricción. ¿Qué video probarías primero?

**Hashtags:** #FLUVO #VideoVertical #Reels #TikTok #Shorts #EdicionDeVideo #CreadoresDeContenido
