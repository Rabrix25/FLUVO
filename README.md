# FLUVO — Editor de Video Vertical Automático

**FLUVO** es una herramienta de automatización para crear videos verticales (formato 9:16 para Shorts, Reels y TikTok) ejecutándose de forma local en Windows. Integra inteligencia artificial local para escribir guiones, síntesis de voz neuronal en español sincronizada al milisegundo, búsqueda automática de recursos visuales y renderizado programático de video.

El objetivo del proyecto es construir un motor sólido, modular y gratuito que posteriormente contará con una interfaz gráfica intuitiva para uso público.

---

## Arquitectura y Estado Técnico Actual

El flujo de trabajo funciona como una tubería (*pipeline*) de 4 etapas secuenciales conectadas a través de un archivo central de estado (`public/guion.json`):

1. **Generación de Guion (`generar_guion.py`)**
   * **Tecnología:** Python + **Ollama** (modelos locales como `llama3.2:3b`).
   * **Función:** A partir de un tema o *prompt* en lenguaje natural, estructura un guion dividido en escenas, asignando roles narrativos, frases de subtítulos y términos de búsqueda visual context-aware. Exporta la estructura en `public/guion.json`.

2. **Síntesis de Voz y Sincronización (`voz_local/sincronizar_tiempos.py`)**
   * **Tecnología:** Python + `edge-tts`, `numpy`, `soundfile` y `ffmpeg`.
   * **Función:** Sintetiza cada frase del guion usando la voz neuronal masculina en español `es-MX-JorgeNeural` (configurada con ajuste de velocidad `+4%` y tono `-1Hz`, muestreo a `44.1 kHz` / 24-bit). Recorta silencios extremos para mantener un ritmo dinámico, mide la duración exacta de cada fragmento, actualiza los tiempos `inicioSeg` y `finSeg` dentro de `public/guion.json` y exporta la pista completa en `public/assets/narracion_guion.wav`.

3. **Descarga y Limpieza de Recursos Visuales (`descargar_media.py`)**
   * **Tecnología:** Python + API REST de **Pixabay** (`python-dotenv`, `requests`).
   * **Función:** Lee las descripciones visuales de cada escena en `public/guion.json`, consulta imágenes relevantes en Pixabay autenticándose con `PIXABAY_API_KEY` y las guarda localmente para que Remotion las consuma sin depender de red durante el render.

4. **Composición y Renderizado de Video (`src/`)**
   * **Tecnología:** **Remotion** (React + TypeScript).
   * **Componentes principales:**
     * `src/Root.tsx` y `src/VideoVerticalAutomatizado.tsx`: Composición principal vertical que orquesta el audio, las escenas y la duración dinámica total leída desde el guion.
     * `src/components/EscenaIlustrada.tsx`: Renderiza escenas con imágenes descargadas, movimiento y encuadre vertical.
     * `src/components/TarjetaEditorial.tsx`: Renderiza tarjetas tipográficas/editoriales de apoyo visual.
     * `src/components/SubtitulosDinamicos.tsx`: Muestra subtítulos sincronizados exactamente con las marcas de tiempo (`inicioSeg` / `finSeg`) calculadas en la etapa de voz.

---

## Guía de Instalación Desde Cero (Paso a Paso)

Si eres nuevo en el proyecto o vas a configurar el entorno por primera vez en Windows, sigue cada paso en orden sin saltarte ninguno.

### 1. Instalar las herramientas base en tu computador

Antes de descargar el código, asegúrate de tener instalados estos 5 programas gratuitos:

1. **Git para Windows:** Descárgalo desde [git-scm.com](https://git-scm.com/) e instálalo dejando todas las opciones por defecto (*Siguiente -> Siguiente -> Instalar*).
2. **Visual Studio Code (VS Code):** Descárgalo desde [code.visualstudio.com](https://code.visualstudio.com/) e instálalo.
3. **Python (versión 3.10 o superior):** Descárgalo desde [python.org](https://www.python.org/downloads/).
   * **Muy importante:** En la primera pantalla del instalador, marca la casilla **"Add python.exe to PATH"** abajo antes de hacer clic en *Install Now*.
4. **Node.js (versión LTS):** Descárgalo desde [nodejs.org](https://nodejs.org/) e instálalo con las opciones por defecto (esto incluye `npm`, necesario para Remotion).
5. **Ollama (para generar guiones locales con IA):** Descárgalo desde [ollama.com](https://ollama.com/). Una vez instalado, abre una terminal y descarga el modelo ejecutando:
   ```powershell
   ollama pull llama3.2:3b