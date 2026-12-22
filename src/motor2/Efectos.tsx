import React from "react";
import { AbsoluteFill, interpolate, random, useCurrentFrame } from "remotion";
import { ALTO, ANCHO, FUENTE, FUENTE_EMOJI } from "./config";
import { Fx, TransicionId } from "./Datos";
import { Mundo } from "./Mundos";
import { Particulas } from "./Fondos";
import { alfa, useEntrada } from "./Util";

// Etiqueta de color arriba (como en los videos virales): cambia en cada escena
const COLORES = [
  { bg: "linear-gradient(135deg,#8b5cf6,#6d28d9)", fg: "#ffffff" },
  { bg: "linear-gradient(135deg,#3b82f6,#1d4ed8)", fg: "#ffffff" },
  { bg: "linear-gradient(135deg,#ffd23a,#f5a300)", fg: "#1b1400" },
  { bg: "linear-gradient(135deg,#f472b6,#db2777)", fg: "#ffffff" },
  { bg: "linear-gradient(135deg,#fb7185,#e11d48)", fg: "#ffffff" },
  { bg: "linear-gradient(135deg,#34d399,#059669)", fg: "#05261a" },
];

export const Etiqueta: React.FC<{ texto: string; i: number }> = ({ texto, i }) => {
  const e = useEntrada(4);
  const c = COLORES[i % COLORES.length];
  const tilt = (i % 2 ? 1 : -1) * 1.6;
  return (
    <div style={{ position: "absolute", top: 640, left: 0, right: 0, display: "flex", justifyContent: "center", transform: `translateY(${(1 - e) * -90}px) scale(${0.6 + 0.4 * e}) rotate(${tilt}deg)`, opacity: Math.min(1, e * 1.4) }}>
      <div style={{ background: c.bg, color: c.fg, fontFamily: FUENTE, fontWeight: 900, fontSize: 70, letterSpacing: 1, padding: "16px 48px", borderRadius: 22, boxShadow: "0 14px 0 rgba(0,0,0,0.28), 0 24px 50px rgba(0,0,0,0.4)", maxWidth: 980, textAlign: "center", lineHeight: 1.05 }}>
        {texto}
      </div>
    </div>
  );
};

// Efectos de la escena
export const EfectoFx: React.FC<{ tipo: Fx; mundo: Mundo; f: number }> = ({ tipo, mundo, f }) => {
  const local = useCurrentFrame();
  if (tipo === "ninguno") return null;
  if (tipo === "particulas") return <Particulas tipo="chispas" f={f} n={34} color={mundo.c.acento} />;
  if (tipo === "destello") {
    const o = interpolate(local, [0, 14], [0.9, 0], { extrapolateRight: "clamp" });
    const barrido = interpolate(local, [0, 28], [-400, ANCHO + 400], { extrapolateRight: "clamp" });
    return (
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        <div style={{ position: "absolute", inset: 0, background: "#fff", opacity: o }} />
        <div style={{ position: "absolute", top: -200, bottom: -200, left: barrido, width: 220, background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)", transform: "rotate(18deg)" }} />
      </AbsoluteFill>
    );
  }
  if (tipo === "ondas") {
    return (
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        {[0, 1, 2].map((i) => {
          const t = ((local + i * 18) % 54) / 54;
          const d = 260 + t * 1500;
          return <div key={i} style={{ position: "absolute", left: ANCHO / 2 - d / 2, top: 1180 - d / 2, width: d, height: d, borderRadius: "50%", border: `8px solid ${alfa(mundo.c.acento, 0.6 * (1 - t))}` }} />;
        })}
      </AbsoluteFill>
    );
  }
  if (tipo === "rayos") {
    return (
      <AbsoluteFill style={{ pointerEvents: "none", opacity: 0.5 }}>
        <div style={{ position: "absolute", left: ANCHO / 2 - 1400, top: 1180 - 1400, width: 2800, height: 2800, background: `repeating-conic-gradient(from ${local * 0.5}deg, ${alfa(mundo.c.acento, 0.35)} 0deg 8deg, transparent 8deg 24deg)`, WebkitMaskImage: "radial-gradient(circle, black 0%, transparent 55%)", maskImage: "radial-gradient(circle, black 0%, transparent 55%)" }} />
      </AbsoluteFill>
    );
  }
  // confeti
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: 46 }).map((_, i) => {
        const x = random(`cf${i}`) * ANCHO;
        const vel = 9 + random(`cv${i}`) * 12;
        const y = -80 + ((local * vel + random(`cy${i}`) * 900) % (ALTO + 160));
        const col = ["#ff4d6d", "#ffd60a", "#4dabf7", "#69db7c", "#b197fc", "#ff922b"][i % 6];
        return <div key={i} style={{ position: "absolute", left: x + Math.sin(local / 8 + i) * 40, top: y, width: 18, height: 34, background: col, transform: `rotate(${local * (6 + (i % 5)) + i * 40}deg)`, borderRadius: 4 }} />;
      })}
    </AbsoluteFill>
  );
};

// Entrada de la escena (el corte): cada una entra de forma distinta
export const Transicion: React.FC<{ tipo: TransicionId; children: React.ReactNode }> = ({ tipo, children }) => {
  const f = useCurrentFrame();
  const t = interpolate(f, [0, 11], [0, 1], { extrapolateRight: "clamp" });
  const e = 1 - Math.pow(1 - t, 3);
  let style: React.CSSProperties = {};
  if (tipo === "zoom") style = { transform: `scale(${1.18 - 0.18 * e})`, opacity: Math.min(1, e * 2) };
  if (tipo === "deslizar") style = { transform: `translateY(${(1 - e) * 220}px)`, opacity: Math.min(1, e * 2.5) };
  if (tipo === "cortina") style = { clipPath: `inset(0 0 ${(1 - e) * 100}% 0)` };
  if (tipo === "giro") style = { transform: `rotate(${(1 - e) * -7}deg) scale(${1.15 - 0.15 * e})`, opacity: Math.min(1, e * 2) };
  if (tipo === "destello") style = { filter: `brightness(${1 + (1 - e) * 1.6}) blur(${(1 - e) * 8}px)` };
  return <AbsoluteFill style={style}>{children}</AbsoluteFill>;
};

export const EmojiFlota: React.FC<{ e: string; x: number; y: number; size: number; f: number; i: number }> = ({ e, x, y, size, f, i }) => (
  <div style={{ position: "absolute", left: x, top: y + Math.sin(f / 14 + i) * 18, fontSize: size, fontFamily: FUENTE_EMOJI, lineHeight: 1 }}>{e}</div>
);
