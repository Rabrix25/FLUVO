import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { FUENTE } from "./config";
import { Palabra } from "./Datos";

// Misma lógica de subtítulos que ya te gusta (palabra por palabra), con una sombra suave
// para que se lean bien sobre fondos claros (cielo, cocina...).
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
  const chunk = trocear(palabras).find((c) => idx >= c.ini && idx <= c.fin);
  if (!chunk) return null;
  return (
    <div style={{ position: "absolute", top: 230, left: 70, right: 70, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0 22px", fontFamily: FUENTE, fontSize: 84, lineHeight: 1.15, textShadow: "0 4px 22px rgba(0,0,0,0.6)" }}>
      {palabras.slice(chunk.ini, idx + 1).map((p, k) => {
        const i = chunk.ini + k;
        const actual = i === idx;
        const e = interpolate(ahora - p.t, [0, 0.18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <span key={i} style={{ color: actual ? "#ffffff" : "rgba(255,255,255,0.62)", fontWeight: actual ? 800 : 500, opacity: e, transform: `translateY(${(1 - e) * 24}px)` }}>
            {p.w}
          </span>
        );
      })}
    </div>
  );
};
