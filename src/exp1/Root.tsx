import React from "react";
import { Composition } from "remotion";
import { Exp1 } from "./Exp1";
import { DURACION_FRAMES } from "./Datos";
import { FPS } from "./Tema";

export const RootExp1: React.FC = () => (
  <Composition id="Exp1" component={Exp1} durationInFrames={DURACION_FRAMES} fps={FPS} width={1080} height={1920} defaultProps={{}} />
);
