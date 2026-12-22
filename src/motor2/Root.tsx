import React from "react";
import { Composition } from "remotion";
import { ALTO, ANCHO, FPS } from "./config";
import { Video, duracionFrames } from "./Datos";
import { Motor2 } from "./EstiloMotor2";
import generado from "../../public/motor2.json";
import demoFutbol from "../../public/motor2_demos/demo_futbol.json";
import demoBasket from "../../public/motor2_demos/demo_baloncesto.json";

const G = generado as unknown as Video;
const F = demoFutbol as unknown as Video;
const B = demoBasket as unknown as Video;

export const RootMotor2: React.FC = () => (
  <>
    {/* El video que genera el programa (public/motor2.json). De momento trae el ejemplo del cielo. */}
    <Composition id="Generado" component={Motor2} durationInFrames={duracionFrames(G)} fps={FPS} width={ANCHO} height={ALTO} defaultProps={{ datos: G }} />
    <Composition id="DemoFutbol" component={Motor2} durationInFrames={duracionFrames(F)} fps={FPS} width={ANCHO} height={ALTO} defaultProps={{ datos: F }} />
    <Composition id="DemoBaloncesto" component={Motor2} durationInFrames={duracionFrames(B)} fps={FPS} width={ANCHO} height={ALTO} defaultProps={{ datos: B }} />
  </>
);
