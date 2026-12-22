import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ESCENAS, AUDIO, repartirPalabras } from "./Datos";
import { FPS, T } from "./Tema";
import { Handle, Subtitulos } from "./Componentes";
import { RenderBloque } from "./Bloques";

// Transición entre escenas: entra con zoom suave y sale con desenfoque
const Transicion: React.FC<{ dur: number; children: React.ReactNode }> = ({ dur, children }) => {
  const f = useCurrentFrame();
  const entra = interpolate(f, [0, 9], [0, 1], { extrapolateRight: "clamp" });
  const sale = interpolate(f, [dur - 7, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity: entra * sale, transform: `scale(${1.04 - 0.04 * entra})`, filter: `blur(${(1 - sale) * 10}px)` }}>
      {children}
    </AbsoluteFill>
  );
};

export const EstiloReel: React.FC<{ audio?: string }> = ({ audio = AUDIO }) => (
  <AbsoluteFill style={{ background: T.bgProfundo }}>
    {ESCENAS.map((e, i) => {
      const from = Math.round(e.desde * FPS);
      const dur = Math.max(1, Math.round((e.hasta - e.desde) * FPS));
      // las palabras son absolutas; dentro de Sequence el reloj empieza en 0 → restamos "desde"
      const palabras = (e.palabras ?? repartirPalabras(e.texto, e.desde, e.hasta)).map((p) => ({ ...p, t: p.t - e.desde }));
      return (
        <Sequence key={i} from={from} durationInFrames={dur}>
          <Transicion dur={dur}>
            <RenderBloque v={e.visual} />
            <Subtitulos palabras={palabras} />
          </Transicion>
        </Sequence>
      );
    })}
    <Handle />
    {audio ? <Audio src={staticFile(audio)} /> : null}
  </AbsoluteFill>
);