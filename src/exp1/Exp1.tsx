import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ESCENAS, AUDIO } from "./Datos";
import { FPS, T } from "./Tema";
import { Handle, Subtitulos } from "./Subs";
import { Mundo } from "./mundo/Mundo";

const SOLAPE = 4; // cuadros que se montan una escena sobre otra para que el cambio sea fluido
const TIPOS = ["zoom", "deslizar", "flash", "giro"];

// Transición de entrada (según tipo) + salida con desenfoque
const Transicion: React.FC<{ dur: number; tipo: string; children: React.ReactNode }> = ({ dur, tipo, children }) => {
  const f = useCurrentFrame();
  const N = 8;
  const e = interpolate(f, [0, N], [0, 1], { extrapolateRight: "clamp" });
  const ee = 1 - Math.pow(1 - e, 3);
  const sale = interpolate(f, [dur - N, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  let transform = "none", blur = (1 - sale) * 8, opacity = Math.min(1, e * 1.6) * sale;
  if (tipo === "zoom") transform = `scale(${1.2 - 0.2 * ee})`;
  if (tipo === "deslizar") { transform = `translateX(${(1 - ee) * 220}px)`; blur += (1 - ee) * 10; }
  if (tipo === "giro") transform = `rotate(${(1 - ee) * -5}deg) scale(${1.14 - 0.14 * ee})`;
  if (tipo === "flash") { opacity = sale; }
  return (
    <AbsoluteFill style={{ opacity, transform, filter: `blur(${blur}px)` }}>
      {children}
      {tipo === "flash" ? <AbsoluteFill style={{ background: "#fff", opacity: Math.max(0, 0.85 * (1 - e * 2)) }} /> : null}
    </AbsoluteFill>
  );
};

export const Exp1: React.FC = () => (
  <AbsoluteFill style={{ background: T.bgProfundo }}>
    {/* capa de imágenes y animaciones */}
    {ESCENAS.map((e, i) => {
      const ini = Math.round(e.desde * FPS);
      const fin = Math.round(e.hasta * FPS);
      const from = Math.max(0, ini - SOLAPE);
      const dur = Math.max(2, fin + SOLAPE - from);
      const tipo = e.visual.transicion ?? TIPOS[i % TIPOS.length];
      return (
        <Sequence key={"v" + i} from={from} durationInFrames={dur}>
          <Transicion dur={dur} tipo={i === 0 ? "zoom" : tipo}>
            <Mundo v={{ ...e.visual, idx: i }} dur={dur / FPS} />
          </Transicion>
        </Sequence>
      );
    })}
    {/* capa de subtítulos: siempre nítida, sin transiciones */}
    {ESCENAS.map((e, i) => {
      const ini = Math.round(e.desde * FPS);
      const dur = Math.max(2, Math.round(e.hasta * FPS) - ini);
      const palabras = e.palabras.map((p) => ({ ...p, t: p.t - ini / FPS }));
      return (
        <Sequence key={"s" + i} from={ini} durationInFrames={dur}>
          <Subtitulos palabras={palabras} />
        </Sequence>
      );
    })}
    <Handle />
    {AUDIO ? <Audio src={staticFile(AUDIO)} /> : null}
  </AbsoluteFill>
);
