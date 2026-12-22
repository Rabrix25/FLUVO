import { FPS } from "./Tema";
import { Palabra } from "./Subs";
import { VMundo } from "./mundo/Mundo";
import expRaw from "../../public/exp1.json";

export type Escena = { desde: number; hasta: number; texto: string; palabras?: Palabra[]; visual: VMundo };

// Todo viene de public/exp1.json, que crea voz_local/construir_exp1.py
const R = expRaw as unknown as { audio?: string; duracionSeg?: number; subtitulos?: Palabra[]; escenas: Escena[] };
export const ESCENAS: Escena[] = R.escenas ?? [];
export const SUBTITULOS: Palabra[] = R.subtitulos ?? ESCENAS.flatMap((e) => e.palabras ?? []);
export const AUDIO: string | undefined = R.audio || undefined;
export const DURACION_FRAMES = Math.max(30, Math.ceil((R.duracionSeg ?? 10) * FPS));
