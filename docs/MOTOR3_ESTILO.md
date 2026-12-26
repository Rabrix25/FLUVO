# Motor 3 (Vector2D): guía de estilo

Video vertical 2D plano, dibujado en SVG. El estilo se elige en la página (`Estilo:`) o con `--estilo`; por defecto, `editorial`. El LLM combina piezas de `herramientas/motor_3_2d/catalogo.json`; no dibuja nada.

## Dos estilos

| | `editorial` | `comico` |
|---|---|---|
| Para | psicología, relaciones, reflexión | hábitos, humor, curiosidades, absurdos |
| Cara | sin rasgos: hablan la postura y los elementos | ojos, cejas y boca; la boca sigue el volumen de la voz |
| Proporción | cabeza pequeña, piernas largas | cabeza grande |
| Palabra clave | subrayado violeta | recuadro azul con esquinas |
| Música | ambiental | enérgica |

## Lo que se ve es el tema

- Si el tema trata de un animal, el animal es el protagonista. Dibujados: gato, perro, conejo, ratón, vaca, pájaro y pez. El resto, y sujetos como un virus o un planeta, usan `especie: otro` con su emoji animado.
- Lo invisible se dibuja: `rastro` (olor, feromonas), `ondas` (sonido), `particulas` (hormonas, virus, energía), `aura` (calma, calor), `resalte` (una parte del cuerpo, con etiqueta).
- `zona` dice de qué parte sale el efecto y `hacia`, a qué personaje llega.
- Si el guion ignora al animal del tema se pide una corrección; si insiste, el motor lo añade.

## Anti-molde

- **Puesta en escena:** 8 enfoques en `catalogo.json` → `puestas`. Al LLM solo se le ofrecen los 4 que llevan más tiempo sin usarse.
- **Historial:** `out/vector2d/historial.json` guarda los últimos 12 videos. El prompt pide no repetir los 3 últimos; el código cambia colores de fondo, primera transición y pose final respecto al anterior.
- **Efectos con medida:** partículas, ondas, auras, corazones y destellos solo si la narración los nombra, o uno suelto cada siete momentos. Van detrás de los personajes, nunca sobre la cara.
- **Acción:** si dos momentos seguidos repiten pose, el segundo cambia (`SEGUNDA` en `contrato.py`).
- **Dentro de un video:** transiciones que no se repiten en seis escenas, al menos 3 planos, nunca dos momentos seguidos con el mismo plano y encuadre.
- **Semilla:** cada video sale distinto. El informe la anota y `--semilla N` la repite. Borrar el historial es seguro.

## Retención

- **Gancho:** 4 a 10 palabras, con golpe de cámara y subtítulo desde el primer fotograma. Las fórmulas gastadas («¿Alguna vez te has preguntado…?») se rechazan.
- **Cierre hablado:** la última frase la dice la voz y le habla a quien mira. `cierre.frase` debe coincidir con ella; si el LLM la deja fuera de la narración, se le pide corregirlo y, si insiste, el motor la añade a la voz. No hay tarjeta final.
- **Cierre actuado:** el personaje acompaña la frase con un gesto (corazón, saludo, brazos abiertos, encogerse…) distinto al del video anterior. Quedan 1,3 s de gesto y música bajando.
- `cierre.tipo`: `conclusion`, `reflexion`, `pregunta` o `invitacion`. Si el tema pide seguir, comentar o dar me gusta, es `invitacion`, sin fórmulas como «dale like» o «sígueme».
- Un momento de más de 9 palabras se parte en dos planos.

## Duración

| `--duracion` | Total | Palabras | Escenas | Overlays | Desarrollo |
|---|---|---|---|---|---|
| `corto` o `20-30` | 20–30 s | ~70 | 2–3 | 0–1 | una idea con su ejemplo |
| `medio` o `50-70` | 50–70 s | ~165 | 4–6 | 1–3 | contexto, 2 o 3 ideas y un giro |
| `largo` o `90-120` | 90–120 s | ~295 | 6–9 | 3–5 | tres bloques, segundo gancho a la mitad, giro y síntesis |

Se cumple en tres pasos: el prompt pide las palabras, `revisar()` rechaza un guion corto, largo o con frases repetidas (una corrección), y la voz de Edge se regraba algo más rápida o lenta si aún queda fuera. Si no basta, el informe lo dice. Los valores están en `DURACIONES` (`contrato.py`).

## Diálogos

- `momentos[].habla` = id de quien dice esa narración; vacío = voz en off. Pueden mezclarse.
- `personajes[].voz` = `mujer` u `hombre`. Cada quien recibe una voz de Edge distinta (hay seis en español); también vale escribir el id de una voz concreta.
- Los turnos se graban por separado, se igualan de volumen y se unen con una pausa corta.
- Quien habla mueve la boca (cómico), acompaña con la cabeza y gesticula; quien escucha lo mira. El subtítulo lleva el nombre y el color de quien habla.
- `entra: true` = llega por la puerta: se añade una si falta, se abre antes de que hable y camina hasta su sitio.
- `insignia` (opcional, solo en guiones escritos a mano) = un icono en el pecho.
- **Encuadre:** quien sale en cuadro sale entero; si no cabe, no sale. En un plano cercano queda solo el protagonista (y quien lo toca), y al cambiar quién sale se corta de plano en vez de deslizar la cámara.
- **Cierre:** nadie acaba con un teléfono en la mano, el aro de luz no queda entre dos personas y, si ya hubo un corazón en la mano, no salen más.
- Ejemplo completo: `guion_dialogo.json`. Con `--tema`, basta con pedir un diálogo; las frases entre comillas se respetan.

## Informe: real o simulado

`informe.md` abre con `Modo:` y se basa en el código que se ejecutó, no en lo configurado.

- `ejecución real`: edge-tts (u otro motor de voz) y faster-whisper de verdad. Lista la voz usada en cada turno, su tiempo y cuántas palabras se sincronizaron.
- `ejecución real con sincronía estimada`: la voz es real, pero Whisper no corrió.
- `simulación local`: la voz la puso un sustituto. No aparece ninguna voz de producción.
- `--exigir-real` se detiene antes del render si el modo no es `ejecución real`.
- `--segundos 25-35` (solo con `--guion`) ajusta el ritmo de la voz para entrar en ese rango.

## Overlays

Ejemplos animados sobre la escena. Van en `momentos[].overlays` (uno por momento) y aparecen en la palabra `cuando`.

| Tipo | Qué muestra | Items |
|---|---|---|
| `telefono` | un celular con videos cortos: mini-escenas reales del motor | 1–4: `escenario`, `pose`, `especie`, `texto` |
| `ventana` | ventana flotante con mini-escenas | 1–3, igual |
| `interfaz` | app simulada: se escribe, se pulsa y salen resultados | lo escrito, el botón y hasta 3 resultados |
| `comparacion` | dos tarjetas enfrentadas | 2: `texto`, `icono` |
| `pasos` | flujo numerado | 2–4: `texto`, `icono` |
| `grafica` | barras | 2–5: `texto`, `valor` |
| `chat` | conversación | 2–4: `texto` |

- El personaje se aparta solo: a la izquierda si el overlay es vertical, debajo si es ancho. Los demás rótulos esperan.
- Cada tipo tiene un tiempo mínimo en pantalla (`OVERLAY_MIN` en `motor3.py`); si no cabe, se omite y queda en el informe.
- Si la voz habla de videos o de una app y el guion no trae ninguno, el motor añade uno.
- Uno nuevo: `overlays` en `catalogo.json`, dibujo en `TIPOS` (`Overlays.jsx`) y su mínimo de items en `Traductor.overlay`.

## Zonas en pantalla (1080×1920)

| Zona | y | Qué va |
|---|---|---|
| Libre | 0–280 | nada: la tapa la interfaz de la app |
| Subtítulos | 285–465 | 1 o 2 líneas |
| Barra | 500–750 | badge, sello, checklist, contador (2 como máximo) |
| Acción | 750–1500 | personajes, globos e iconos |
| Libre | 1540–1920 | solo suelo: la tapan la descripción y los botones |

La cámara mueve el decorado y los personajes. Los elementos y subtítulos no se escalan.

## Color

- Fondos suaves; la ropa de los personajes, saturada y distinta entre ellos.
- Paredes, suelos y alfombras: `TONOS` en `Escenarios.jsx`. La noche los oscurece sola.
- Acentos: violeta `#7c5cf0`, verde `#2fb866`, coral `#ff6b57`, azul `#3f7ff0`, amarillo `#ffc93c`.
- Fuente: Montserrat, incluida en `escena/fuentes/` (licencia OFL).
- Diseños originales: sin marcas ni personajes existentes.

## Ritmo

- Un cambio cada 2–4 s: pose, plano o elemento, en la palabra que lo nombra (`cuando`).
- Entre momentos no hay cortes: la cámara se desliza y los personajes caminan. Entre escenas, paso lateral.
- `medio` y `primer_plano` se centran en la cabeza de `foco`.

## Si algo falta

| Caso | Qué pasa |
|---|---|
| Prop fuera del catálogo | se busca uno parecido por nombre; si no, tarjeta con emoji o silueta y su nombre |
| Pose, expresión o lugar inválido | el más parecido o uno neutro |
| Icono inválido | el más parecido o se omite |
| Alguien duerme, se sienta o teclea sin mueble | se añade cama, asiento o escritorio |
| Dos personajes en el mismo sitio | uno se mueve al sitio libre |
| Elemento sin texto ni iconos | se omite |
| Guion fuera de duración, telegráfico, repetitivo, sin cierre hablado o con personajes sin definir | se pide una corrección al LLM (una sola) |
| Falla la voz | error; nunca un video mudo |

Todo queda anotado en `informe.md`.

## Añadir una pieza

- **Prop:** nombre y palabras clave en `catalogo.json` → `props`, y dibujo en `PROPS` (`Props.jsx`), con el origen en el centro de la base.
- **Pose:** `catalogo.json` → `poses`, y ángulos en `POSES` (`Personaje.jsx`). 0° es hacia abajo y positivo es hacia donde mira.
- **Icono:** `catalogo.json` → `iconos`, y dibujo y color en `Iconos.jsx`.
- **Lugar:** `catalogo.json` → `escenarios`, y `Escenarios.jsx`.
- **Animal:** `catalogo.json` → `especies`; medidas en `ESP` y cabeza en `Animal.jsx`.

## Ejemplo de momento

```json
{
  "narracion": "Abre el documento y escribe una sola frase, aunque sea mala.",
  "palabra_clave": "frase", "plano": "medio", "encuadre": "centrado", "movimiento": "acercar", "foco": "leo",
  "personajes": [{ "id": "leo", "posicion": "derecha", "mira": "izquierda", "pose": "sostener", "expresion": "neutro", "sostiene": "papeles" }],
  "elementos": [{ "tipo": "checklist", "texto": "", "iconos": ["libro", "reloj", "estrella"], "de": "", "zona": "cabeza", "hacia": "", "valor": 1, "color": "verde", "cuando": "frase" }],
  "overlays": [{ "tipo": "comparacion", "titulo": "", "cuando": "sola", "items": [
    { "texto": "Esperar inspiración", "icono": "reloj", "valor": 0, "escenario": "", "pose": "", "especie": "" },
    { "texto": "Una frase mala", "icono": "check", "valor": 0, "escenario": "", "pose": "", "especie": "" }] }]
}
```
