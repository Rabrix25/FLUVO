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
- **Dentro de un video:** transiciones distintas, al menos 3 planos, nunca dos momentos seguidos con el mismo plano y encuadre.
- **Semilla:** cada video sale distinto. El informe la anota y `--semilla N` la repite. Borrar el historial es seguro.

## Retención

- **Gancho:** 4 a 10 palabras, con golpe de cámara y subtítulo desde el primer fotograma. Las fórmulas gastadas («¿Alguna vez te has preguntado…?») se rechazan.
- **Cierre:** conclusión o pregunta. Tras la última palabra quedan 2,2 s con la tarjeta final y la música bajando.
- Un momento de más de 11 palabras se parte en dos planos.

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
| Guion corto, telegráfico o con personajes sin definir | se pide una corrección al LLM (una sola) |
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
  "elementos": [{ "tipo": "checklist", "texto": "", "iconos": ["libro", "reloj", "estrella"], "de": "", "zona": "cabeza", "hacia": "", "valor": 1, "color": "verde", "cuando": "frase" }]
}
```
