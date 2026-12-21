import { FPS } from "./Tema";
import { Palabra } from "./Subs";
import { VMundo } from "./mundo/Mundo";
import expRaw from "../../public/exp1.json";

export type Escena = { desde: number; hasta: number; texto: string; palabras: Palabra[]; visual: VMundo };

// Todo viene de public/exp1.json, que crea voz_local/exp1_voz.py
const R = expRaw as unknown as { audio?: string; duracionSeg?: number; escenas: Escena[] };
export const ESCENAS: Escena[] = R.escenas ?? [];
export const AUDIO: string | undefined = R.audio || undefined;
export const DURACION_FRAMES = Math.max(30, Math.ceil((R.duracionSeg ?? 10) * FPS));
