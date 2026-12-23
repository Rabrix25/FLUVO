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

const fsPara = (totalChars: number) => {
  if (totalChars > 26) return 52;
  if (totalChars > 20) return 60;
  if (totalChars > 14) return 68;
  return 76;
};

export const Subtitulos: React.FC<{ palabras: Palabra[] }> = ({ palabras }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ahora = frame / fps;
  let idx = -1;
  palabras.forEach((p, i) => { if (p.t <= ahora) idx = i; });
  if (idx < 0) return null;
  const chunk = trocear(palabras).find((c) => idx >= c.ini && idx <= c.fin)!;
  const visibles = palabras.slice(chunk.ini, idx + 1);
  const totalChars = palabras.slice(chunk.ini, chunk.fin + 1).reduce((n, p) => n + p.w.length, 0) + Math.max(0, chunk.fin - chunk.ini);
  const fontSize = fsPara(totalChars);
  return (
    <div
      style={{
        position: "absolute",
        top: 200,
        left: 60,
        right: 60,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        gap: "0 18px",
        fontFamily: T.fuente,
        fontSize,
        lineHeight: 1.1,
        textShadow: "0 3px 14px rgba(0,0,0,0.85), 0 1px 3px rgba(0,0,0,0.9)",
      }}
    >
      {visibles.map((p, k) => {
        const i = chunk.ini + k;
        const actual = i === idx;
        const e = interpolate(ahora - p.t, [0, 0.18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <span
            key={i}
            style={{
              color: actual ? T.texto : "#c9c2df",
              fontWeight: actual ? 800 : 500,
              opacity: e,
              transform: `translateY(${(1 - e) * 18}px)`,
              whiteSpace: "nowrap",
            }}
          >
            {p.w}
          </span>
        );
      })}
    </div>
  );
};

export const Handle: React.FC = () => (
  <div style={{ position: "absolute", bottom: 320, left: 0, right: 0, textAlign: "center", fontFamily: T.fuente, fontSize: 38, fontWeight: 600, color: T.texto, opacity: 0.75 }}>
    {T.handle}
  </div>
);
