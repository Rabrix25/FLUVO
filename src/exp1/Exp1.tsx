import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ESCENAS, AUDIO } from "./Datos";
import { FPS, T } from "./Tema";
import { Handle, Subtitulos } from "./Subs";
import { Mundo } from "./mundo/Mundo";

// Entrada con zoom suave y salida con desenfoque
const Transicion: React.FC<{ dur: number; children: React.ReactNode }> = ({ dur, children }) => {
  const f = useCurrentFrame();
  const entra = interpolate(f, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  const sale = interpolate(f, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity: entra * sale, transform: `scale(${1.05 - 0.05 * entra})`, filter: `blur(${(1 - sale) * 12}px)` }}>
      {children}
    </AbsoluteFill>
  );
};

export const Exp1: React.FC = () => (
  <AbsoluteFill style={{ background: T.bgProfundo }}>
    {ESCENAS.map((e, i) => {
      const from = Math.round(e.desde * FPS);
      const dur = Math.max(1, Math.round((e.hasta - e.desde) * FPS));
      const palabras = e.palabras.map((p) => ({ ...p, t: p.t - e.desde }));
      return (
        <Sequence key={i} from={from} durationInFrames={dur}>
          <Transicion dur={dur}>
            <Mundo v={{ ...e.visual, idx: i }} dur={dur / FPS} />
            <Subtitulos palabras={palabras} />
          </Transicion>
        </Sequence>
      );
    })}
    <Handle />
    {AUDIO ? <Audio src={staticFile(AUDIO)} /> : null}
  </AbsoluteFill>
);
