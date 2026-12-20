import React from "react";
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from "remotion";
import { Camara as CamaraId } from "./Datos";

export type Cam = { x: number; y: number; s: number; r: number };

// Movimiento de cámara de la escena (acercar, alejar, paneo, sacudida...) + pulso de "cámara en mano"
export const useCamara = (tipo: CamaraId, dur: number): Cam => {
  const f = useCurrentFrame();
  const p = interpolate(f, [0, Math.max(1, dur)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const e = Easing.inOut(Easing.cubic)(p);
  let x = 0, y = 0, s = 1, r = 0;
  switch (tipo) {
    case "empujar": s = 1 + 0.24 * e; break;
    case "alejar": s = 1.26 - 0.26 * e; break;
    case "izquierda": s = 1.14; x = 110 - 220 * e; break;
    case "derecha": s = 1.14; x = -110 + 220 * e; break;
    case "subir": s = 1.14; y = 130 - 260 * e; break;
    case "bajar": s = 1.14; y = -130 + 260 * e; break;
    case "giro": s = 1.14; r = -4 + 8 * e; break;
    case "sacudir": {
      const fuerza = Math.max(0, 1 - f / 22) * 26 + 3;
      x = (random(`sx${f}`) - 0.5) * fuerza;
      y = (random(`sy${f}`) - 0.5) * fuerza;
      s = 1.08 + 0.05 * e;
      break;
    }
    default: s = 1 + 0.04 * e;
  }
  x += Math.sin(f / 23) * 6;
  y += Math.cos(f / 29) * 5;
  return { x, y, s, r };
};

export const ConCamara: React.FC<{ cam: Cam; children: React.ReactNode }> = ({ cam, children }) => (
  <AbsoluteFill style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.s}) rotate(${cam.r}deg)`, transformOrigin: "50% 58%" }}>
    {children}
  </AbsoluteFill>
);
