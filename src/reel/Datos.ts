import { FPS } from "./Tema";
import reelRaw from "../../public/reel.json";

export type Palabra = { w: string; t: number }; // t = segundo (absoluto en el video) en que se dice

export type Visual =
  | { tipo: "hook"; numero: number; sufijo: string; etiqueta: string }
  | { tipo: "chat"; prompt: string; respuesta?: string }
  | { tipo: "concepto"; icono: "engranaje" | "play" | "chispa"; titulo?: string }
  | { tipo: "tarjetas"; items: { titulo: string; detalle: string }[] }
  | { tipo: "cta"; texto: string; boton: string };

export type Escena = {
  desde: number; // seg
  hasta: number; // seg
  texto: string; // lo que dice la voz en esta escena
  palabras?: Palabra[]; // tiempos reales de cada palabra. Si no hay, se reparten solos.
  visual: Visual;
};

// Reparte las palabras en el tiempo según su longitud (solo se usa si faltan los tiempos)
export const repartirPalabras = (texto: string, desde: number, hasta: number): Palabra[] => {
  const ws = texto.trim().split(/\s+/);
  const pesos = ws.map((w) => Math.max(2, w.length) + (/[.,;:?!]$/.test(w) ? 3 : 0));
  const total = pesos.reduce((a, b) => a + b, 0);
  const util = (hasta - desde) * 0.92;
  let acc = 0;
  return ws.map((w, i) => {
    const t = desde + (acc / total) * util;
    acc += pesos[i];
    return { w, t };
  });
};

// Todo viene de public/reel.json, que crea voz_local/generar_reel.py
const R = reelRaw as unknown as { audio?: string; duracionSeg?: number; escenas: Escena[] };

export const ESCENAS: Escena[] = R.escenas ?? [];
export const AUDIO: string | undefined = R.audio || undefined;
export const DURACION_FRAMES = Math.max(
  30,
  Math.ceil((R.duracionSeg ?? (ESCENAS.length ? ESCENAS[ESCENAS.length - 1].hasta : 1)) * FPS)
);