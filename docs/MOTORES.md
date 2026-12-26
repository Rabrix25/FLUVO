# Motores visuales de FLUVO

Todos los motores comparten guion, voz, sincronía y mezcla. Un motor solo decide **qué se ve**.

```text
tema → generar_guion.py → voz → alinear_voz.py → public/guion.json
                                                      │
             constructor del motor (guion.json → JSON propio)
                                                      │
              mezclar_audio.py → composición de Remotion → MP4
```

| id | Nombre | Constructor | Datos | Composición | Estado |
|---|---|---|---|---|---|
| `exp1` | Motor 1 · Educativo | `construir_exp1.py` | `public/exp1.json` | `Exp1` | estable, por defecto |
| `bloques` | Motor 2 · BlockAnimation | autónomo: `herramientas/prueba_3d/piloto/piloto.py` | `out/bloques/<job>/escena.json` | `Piloto` | experimental, en espera |
| `vector2d` | Motor 3 · Vector2D | autónomo: `herramientas/motor_3_2d/motor3.py` | `out/vector2d/<job>/escena.json` | `Vector2D` | experimental |
| `clasico` | Clásico (Pixabay) | — | `public/guion.json` | `VideoVerticalAutomatizado` | respaldo |

El registro está en `motores_video.py`. `server.py` y el selector de la UI leen de ahí. El motor de cada video se elige en la UI (`motor_video` en `POST /api/jobs`); si no llega, se usa `FLUVO_MOTOR` y, si está vacío, `exp1`.

> `src/motor2/` y `voz_local/v2/` son un experimento anterior y no están conectados al servidor. **El Motor 2 es `bloques`.**

## Añadir un motor

1. Entrada en `MOTORES` (`motores_video.py`).
2. Constructor que lea `guion.json` y escriba su propio JSON con `audio`, `duracionSeg`, `subtitulos` y `escenas[]` (`desde`, `hasta`, `texto`, `visual`). `mezclar_audio.py` usa `escenas[].desde` y `visual.tono`.
3. Entry y composición en `src/`. No modificar las carpetas de otros motores.

## Vector2D (Motor 3)

Animación 2D plana sobre cualquier tema. Autónomo, como BlockAnimation, y sin dependencias nuevas. No importa código de otros motores visuales.

```text
herramientas/motor_3_2d/
  motor3.py            guion → voz → sincronía → mezcla → render
  contrato.py          esquema JSON, prompt, validación y fallbacks
  catalogo.json        lo único que el LLM puede elegir
  guion_ejemplo.json   guion de prueba, sin LLM
  guion_dialogo.json   prueba de diálogo: 2 personajes, 2 voces y entrada por la puerta
  escena/              Remotion + SVG: Personaje, Animal, Escenarios, Props, Overlays, Iconos, Elementos, Subtitulos, Video
```

```powershell
.\.venv-voz\Scripts\python.exe herramientas\motor_3_2d\motor3.py --tema "¿Por qué procrastinamos?"
.\.venv-voz\Scripts\python.exe herramientas\motor_3_2d\motor3.py --guion herramientas\motor_3_2d\guion_ejemplo.json
```

- Una llamada al LLM por video y una de corrección si el guion no cumple. Misma cadena que BlockAnimation.
- Opciones: `--duracion corto|medio|largo` (20–30, 50–70 y 90–120 s; por defecto `corto`), `--estilo editorial|comico` (por defecto `editorial`) y `--semilla` (repite la dirección visual).
- Los selectores `Estilo:` y `Duración:` salen de `variantes` y `duraciones` en `motores_video.py` y llegan como `variante` y `duracion` en `POST /api/jobs`. Los motores que no los declaran no los muestran.
- Comparte solo `narrador/proveedores.py`, la voz, `alinear_voz`, la música y los efectos. Un cambio ahí le afecta.
- Estilo, zonas seguras y cómo añadir piezas: `docs/MOTOR3_ESTILO.md`.

## BlockAnimation: cómo corre desde la UI

Es un motor **autónomo** (`autonomo` en `motores_video.py`): `server.py` lanza `piloto.py`, que hace guion (Gemini), voz, sincronía y render 3D, y reenvía su progreso a la página. No usa `generar_guion.py`, `guion.json` ni los audios compartidos.

- Video: `out/fluvo_<job>.mp4`. Guion, informe, audio y registros: `out/bloques/<job>/`.
- Sin narración no hay video: si la voz falla, el job termina en error. Límite de 30 minutos por job.
- Requiere las dependencias de `herramientas/prueba_3d` y `GEMINI_API_KEY`. Aún no admite voz propia.
- `src/bloques/` y `construir_bloques.py` son la versión SVG anterior: ya no los lanza el servidor.

## Motor 2: versión SVG anterior

Mundo 3D de bloques con personajes y objetos originales. No usa logos, personajes ni recursos de Roblox u otros juegos.

```text
src/bloques/
  catalogo.json      escenas disponibles y equivalencia con las de Exp1 (lo leen Python y TypeScript)
  Datos.ts           contrato de bloques.json
  Tema.ts            una paleta por tono (cielo, suelo, tierra, acento, nubes)
  nucleo/modelo.ts   Bloque = 8 vértices + color + capa; mover, girar, escalar
  nucleo/camara.ts   órbita y acercamiento, alternando por toma
  nucleo/Render.tsx  proyección, luz y orden de dibujo
  piezas/            terreno, personaje, objetos: funciones que devuelven Bloque[]
  escenas/index.ts   composición de piezas + cámara por cada escena
```

Dependencias en un solo sentido: `escenas → piezas → nucleo`. Las piezas no saben de guiones y el núcleo no sabe de piezas.

**Render.** Hoy dibuja en SVG, sin dependencias nuevas ni GPU. Limitaciones: sin sombras reales ni texturas, y el orden por distancia puede fallar si dos bloques grandes se cruzan. Si hace falta más realismo, se pasa a three.js (`@remotion/three`), lo que obliga a rehacer piezas y escenas. Se conservan el registro, el audio, los tiempos y los subtítulos.

**Qué reutiliza de Exp1.** Utilidades matemáticas, `emojiSeguro`, subtítulos, marca y medidas. En Python, `construir_exp1.construir()` para tomas, tiempos y saneo CJK. Un cambio ahí afecta a los dos motores.

| Escena | Contenido | Viene de Exp1 |
|---|---|---|
| `presentador` | personaje + cubos con emoji | `emoji_pop` y packs temáticos |
| `cartel` | letrero de 1 a 4 líneas | `tarjeta`, `iconos`, `lista`, `titulo_cinetico`, `linea_tiempo` |
| `cifra` | torres + número | `numero`, `profundidad` |
| `duelo` | dos personajes | `versus` |

**Añadir una escena:** entrada en `catalogo.json` y función en `escenas/index.ts` (TypeScript falla si falta una de las dos). Para que se use, asignarla en `desdeExp1`.

### Hoja de ruta

| Fase | Contenido | Estado |
|---|---|---|
| 1 | LLM externo (`voz_local/narrador/proveedores.py`) y prueba A/B | hecha: gana `gemini-3.8-flash`. La usa BlockAnimation |
| 2 | Biblia → Tomas y parámetros de historia en la UI | pendiente |
| 3a | Medir three.js en el PC (`herramientas/prueba_3d/`) | hecha: RTX 3050, 1,3 min por video de 60 s con concurrencia 6 |
| Piloto | Guion → 3D (`herramientas/prueba_3d/piloto/piloto.py`), conectado a la UI como BlockAnimation | en prueba |
| 3b | Personajes, lugares, objetos y efectos en 3D | pendiente; la biblioteca del piloto es el punto de partida |
| 3c | Retirar el dibujo SVG | pendiente |

La prueba 3a tiene sus propias dependencias y no cambia el `package.json` del proyecto:

```powershell
npm install --prefix herramientas/prueba_3d --legacy-peer-deps --no-package-lock
node herramientas/prueba_3d/medir.mjs
```

### Decisión: LLM del narrador (23-dic-2026)

**Titular: `gemini-3.8-flash`.** Respaldo: `gemini-3.6-flash` y, solo en emergencia, Ollama (3 min como máximo por petición).

| Premisa | Modelo | Tomas | s por toma | Planos distintos | Referencias inexistentes | Tiempo |
|---|---|---|---|---|---|---|
| Absurda | gemini-3.8-flash | 33 | 1,8 | 6 | 0 | 76 s |
| Absurda | qwen2.5:7b | 15 | 3,7 | 2 | 2 | 104 s |
| Educativa | gemini-3.8-flash | 33 | 1,8 | 6 | 0 | 99 s |
| Educativa | qwen2.5:7b | — | — | — | — | agotó el tiempo |

Una ejecución por premisa; Claude y OpenAI no se probaron. Coste de lista: 0,05–0,07 USD por guion.

A corregir en los prompts de la fase 2:

- El giro de la absurda contradice su propia regla: los billetes eran "recién impresos" y al final salían de la cuenta.
- Las dos historias ocurren en un solo lugar.
- El protagonista sale en el 42 % de las tomas de la educativa.
- Describe personajes como cubos o cilindros; hay que pedir personajes articulados.

### Pendiente de definir

- Director propio: que el LLM elija lugar, personajes y acción en vez de traducir las escenas de Exp1.
- Biblioteca de lugares (ciudad, espacio, aula, océano) y de objetos por tema.
- Elenco: quién narra, vestuario y expresiones.
- Continuidad: mismo lugar durante varias tomas, con cambio de cámara.
- Paso a three.js: decidido en principio, confirmado por la medición 3a. Implica rehacer piezas y escenas, no solo `Render.tsx`.

### Probar

```powershell
.\.venv-voz\Scripts\python.exe voz_local\construir_bloques.py --sin-ia-director
npx remotion studio src/entry-bloques.ts
```
