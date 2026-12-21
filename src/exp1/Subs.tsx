import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { T } from "./Tema";

export type Palabra = { w: string; t: number };

// Subtítulos palabra por palabra: dichas en gris, la actual en blanco y negrita
const trocear = (ps: Palabra[]) => {
  const out: { ini: number; fin: number }[] = [];
  let ini = 0;
  ps.forEach((p, i) => {
    const n = i - ini + 1;
    if (n >= 4 || /[.,;:?!»]$/.test(p.w) || i === ps.length - 1) {
      out.push({ ini, fin: i });
      ini = i + 1;
    }
  });
  return out;
};

export const Subtitulos: React.FC<{ palabras: Palabra[] }> = ({ palabras }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ahora = frame / fps;
  let idx = -1;
  palabras.forEach((p, i) => { if (p.t <= ahora) idx = i; });
  if (idx < 0) return null;
  const chunk = trocear(palabras).find((c) => idx >= c.ini && idx <= c.fin)!;
  return (
    <div style={{ position: "absolute", top: 230, left: 70, right: 70, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0 22px", fontFamily: T.fuente, fontSize: 84, lineHeight: 1.15, textShadow: "0 4px 18px rgba(0,0,0,0.7)" }}>
      {palabras.slice(chunk.ini, idx + 1).map((p, k) => {
        const i = chunk.ini + k;
        const actual = i === idx;
        const e = interpolate(ahora - p.t, [0, 0.18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <span key={i} style={{ color: actual ? T.texto : "#aeb4c4", fontWeight: actual ? 800 : 500, opacity: e, transform: `translateY(${(1 - e) * 24}px)` }}>
            {p.w}
          </span>
        );
      })}
    </div>
  );
};

export const Handle: React.FC = () => (
  <div style={{ position: "absolute", bottom: 150, left: 0, right: 0, textAlign: "center", fontFamily: T.fuente, fontSize: 38, fontWeight: 600, color: T.texto, opacity: 0.75 }}>
    {T.handle}
  </div>
);
