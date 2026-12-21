import React from "react";
import { Composition } from "remotion";
import { EstiloReel, DURACION_FRAMES, ANCHO, ALTO, FPS } from "./index";

// Para probar solo el prototipo. En tu proyecto, copia el <Composition> dentro de tu Root.tsx.
export const RootReel: React.FC = () => (
  <Composition id="Reel" component={EstiloReel} durationInFrames={DURACION_FRAMES} fps={FPS} width={ANCHO} height={ALTO} defaultProps={{}} />
);
