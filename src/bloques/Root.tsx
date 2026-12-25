import React from "react";
import { Composition } from "remotion";
import { ALTO, ANCHO, FPS } from "../exp1/Tema";
import { Bloques } from "./Bloques";
import { DURACION_FRAMES } from "./Datos";

export const RootBloques: React.FC = () => (
  <Composition id="Bloques" component={Bloques} durationInFrames={DURACION_FRAMES} fps={FPS} width={ANCHO} height={ALTO} />
);
