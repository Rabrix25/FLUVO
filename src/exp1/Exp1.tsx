import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ESCENAS, AUDIO, SUBTITULOS, DURACION_FRAMES } from "./Datos";
import { FPS, T } from "./Tema";
import { Handle, Subtitulos } from "./Subs";
import { Mundo } from "./mundo/Mundo";

const SOLAPE = 0; // sin cuadros de solape: una escena termina antes de empezar la siguiente
const TIPOS = ["zoom", "deslizar", "flash", "giro"];

// Transición de entrada limpia (sin solape entre escenas ni doble exposición)
const Transicion: React.FC<{ tipo: string; children: React.ReactNode }> = ({ tipo, children }) => {
  const f = useCurrentFrame();
  const N = 4;
  const e = interpolate(f, [0, N], [0, 1], { extrapolateRight: "clamp" });
  const ee = 1 - Math.pow(1 - e, 3);
  let transform = "none", blur = 0;
  const opacity = Math.min(1, 0.45 + e * 0.55);
  if (tipo === "zoom") { transform = `scale(${1.12 - 0.12 * ee})`; blur = (1 - ee) * 4; }
  if (tipo === "deslizar") { transform = `translateX(${(1 - ee) * 140}px)`; blur = (1 - ee) * 6; }
  if (tipo === "giro") { transform = `rotate(${(1 - ee) * -3}deg) scale(${1.08 - 0.08 * ee})`; blur = (1 - ee) * 4; }
  return (
    <AbsoluteFill style={{ opacity, transform, filter: blur > 0.05 ? `blur(${blur}px)` : undefined }}>
      {children}
      {tipo === "flash" ? <AbsoluteFill style={{ background: "#fff", opacity: 0.28 * (1 - e) }} /> : null}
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
      const esUltima = i === ESCENAS.length - 1;
      const dur = Math.max(2, (esUltima ? Math.max(fin, DURACION_FRAMES) : fin) + SOLAPE - from);
      const tipo = e.visual.transicion ?? TIPOS[i % TIPOS.length];
      return (
        <Sequence key={"v" + i} from={from} durationInFrames={dur}>
          <Transicion tipo={i === 0 ? "zoom" : tipo}>
            <Mundo v={{ ...e.visual, idx: i }} dur={dur / FPS} />
          </Transicion>
        </Sequence>
      );
    })}
    {/* subtítulos globales con tiempos absolutos: los micro-cortes no los alteran */}
    <Subtitulos palabras={SUBTITULOS} />
    <Handle />
    {AUDIO ? <Audio src={staticFile(AUDIO)} /> : null}
  </AbsoluteFill>
);
