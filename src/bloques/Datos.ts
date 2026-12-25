import { Palabra } from "../exp1/Subs";
import { FPS } from "../exp1/Tema";
import datosRaw from "../../public/bloques.json";
import catalogo from "./catalogo.json";

// Contrato de public/bloques.json, que crea voz_local/construir_bloques.py
export type NombreEscena = keyof typeof catalogo.escenas;
export type ItemBloques = { emoji: string; texto: string };
export type VisualBloques = {
  tipo: "bloques";
  escena: NombreEscena;
  tono: string;
  emojis: string[];
  items: ItemBloques[];
  dato: string;
  unidad: string;
};
export type TomaBloques = { desde: number; hasta: number; texto: string; visual: VisualBloques };

const R = datosRaw as unknown as { audio?: string; duracionSeg: number; subtitulos: Palabra[]; escenas: TomaBloques[] };
export const TOMAS = R.escenas;
export const SUBTITULOS = R.subtitulos;
export const AUDIO = R.audio || undefined;
export const DURACION_FRAMES = Math.max(30, Math.ceil(R.duracionSeg * FPS));
