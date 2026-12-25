import React from "react";
import { Composition, continueRender, delayRender, registerRoot, staticFile } from "remotion";
import { FPS, H, W, avisar } from "./util";
import { Video } from "./Video";

// La fuente viaja con el motor para que se vea igual en cualquier equipo
const espera = delayRender("fuente");
new FontFace("Montserrat", `url(${staticFile("Montserrat.ttf")})`, { weight: "100 900" })
  .load()
  .then((f) => document.fonts.add(f))
  .catch(() => avisar("no cargó Montserrat; se usa la fuente del sistema"))
  .finally(() => continueRender(espera));

registerRoot(() => (
  <Composition id="Vector2D" component={Video} width={W} height={H} fps={FPS} durationInFrames={30}
    defaultProps={{ estilo: "comico", personajes: {}, escenas: [{ escenario: "sala", momento_dia: "dia", luz: "neutra", props: [], desde: 0, hasta: 30, momentos: [{ desde: 0, hasta: 30, plano: "general", foco: "", personajes: [], elementos: [] }] }], palabras: [], boca: [], audio: "" }}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, props.frames ?? 30) })} />
));
