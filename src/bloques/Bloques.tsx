import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Handle, Subtitulos } from "../exp1/Subs";
import { FPS } from "../exp1/Tema";
import { AUDIO, DURACION_FRAMES, SUBTITULOS, TOMAS, VisualBloques } from "./Datos";
import { paleta } from "./Tema";
import { ESCENAS } from "./escenas";
import { Render } from "./nucleo/Render";

const Toma: React.FC<{ v: VisualBloques; d: number; idx: number }> = ({ v, d, idx }) => {
  const f = useCurrentFrame();
  const p = paleta(v.tono);
  const { bloques, camara } = (ESCENAS[v.escena] ?? ESCENAS.presentador)({ v, t: f / FPS, d, idx, p });
  const zoom = interpolate(f, [0, 5], [1.07, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ transform: `scale(${zoom})` }}>
      <Render bloques={bloques} camara={camara} p={p} />
    </AbsoluteFill>
  );
};

export const Bloques: React.FC = () => (
  <AbsoluteFill style={{ background: "#0b0a26" }}>
    {TOMAS.map((e, i) => {
      // mismo criterio que Exp1: cada toma empieza en el cuadro exacto en que acaba la anterior
      const from = Math.round(e.desde * FPS);
      const fin = i === TOMAS.length - 1 ? DURACION_FRAMES : Math.round(e.hasta * FPS);
      const dur = Math.max(1, fin - from);
      return (
        <Sequence key={i} from={from} durationInFrames={dur}>
          <Toma v={e.visual} d={dur / FPS} idx={i} />
        </Sequence>
      );
    })}
    <Subtitulos palabras={SUBTITULOS} />
    <div style={{ textShadow: "0 2px 8px rgba(0,0,0,0.75)" }}><Handle /></div>
    {AUDIO ? <Audio src={staticFile(AUDIO)} /> : null}
  </AbsoluteFill>
);
