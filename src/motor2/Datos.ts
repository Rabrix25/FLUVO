import { FPS } from "./config";

export type Palabra = { w: string; t: number }; // t = segundo ABSOLUTO del video

export type Camara = "empujar" | "alejar" | "izquierda" | "derecha" | "subir" | "bajar" | "sacudir" | "giro" | "quieta";
export type Fx = "ninguno" | "particulas" | "destello" | "ondas" | "rayos" | "confeti";
export type TransicionId = "zoom" | "deslizar" | "destello" | "cortina" | "giro";
export type Movimiento = "flotar" | "rebotar" | "girar" | "latir" | "caer" | "cruzar";

export type Item = { sujeto: string; texto: string };
export type Linea = { quien: string; texto: string; t?: number };

// "sujeto" = un emoji cualquiera (🏀 🐋 🧠 ...) o uno dibujado por código:
// balon_futbol, balon_basket, sol, nube, moneda, aro
export type Visual =
  | { tipo: "heroe"; sujeto: string; titulo?: string; movimiento?: Movimiento }
  | { tipo: "dato"; numero: number; prefijo?: string; sufijo?: string; etiqueta: string; sujeto?: string }
  | { tipo: "versus"; izq: Item; der: Item }
  | { tipo: "lista"; items: Item[] }
  | { tipo: "proceso"; pasos: Item[] }
  | { tipo: "orbita"; centro: string; satelites: string[]; titulo?: string }
  | { tipo: "lluvia"; sujeto: string; titulo?: string; cantidad?: number }
  | { tipo: "pregunta"; texto: string; sujeto?: string }
  | { tipo: "dialogo"; personajes: string[]; lineas: Linea[] }
  | { tipo: "cta"; texto: string; boton: string; sujeto?: string };

export type Escena = {
  desde: number;
  hasta: number;
  texto: string;
  palabras?: Palabra[];
  emocion?: string;
  etiqueta?: string;
  camara?: Camara;
  fx?: Fx;
  transicion?: TransicionId;
  ambiente?: number; // 0..1 (profundidad, hora del día, intensidad...)
  visual: Visual;
};

export type Video = {
  titulo: string;
  mundo: string;
  audio?: string;
  duracionSeg: number;
  escenas: Escena[];
};

export const duracionFrames = (v: Video) => Math.max(30, Math.ceil(v.duracionSeg * FPS));

// Si faltan los tiempos reales de palabra, se reparten según la longitud
export const palabrasDe = (e: Escena): Palabra[] => {
  if (e.palabras && e.palabras.length) return e.palabras;
  const ws = e.texto.trim().split(/\s+/);
  const pesos = ws.map((w) => Math.max(2, w.length) + (/[.,;:?!]$/.test(w) ? 3 : 0));
  const total = pesos.reduce((a, b) => a + b, 0);
  const util = (e.hasta - e.desde) * 0.9;
  let acc = 0;
  return ws.map((w, i) => {
    const t = e.desde + (acc / total) * util;
    acc += pesos[i];
    return { w, t };
  });
};
