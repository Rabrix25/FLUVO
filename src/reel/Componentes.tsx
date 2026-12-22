import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { T } from "./Tema";
import { Palabra } from "./Datos";

// Fondo oscuro con resplandor cálido que respira
export const Fondo: React.FC<{ color?: string; y?: number }> = ({ color = T.acento, y = 62 }) => {
  const f = useCurrentFrame();
  const mueve = Math.sin(f / 40) * 4;
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${50 + mueve}% ${y}%, ${color}55 0%, ${color}18 28%, transparent 58%), radial-gradient(circle at 50% 0%, #00000088, transparent 50%), ${T.bg}`,
      }}
    />
  );
};

// Subtítulos palabra por palabra: palabras ya dichas en gris, la actual en blanco y negrita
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
    <div style={{ position: "absolute", top: 230, left: 70, right: 70, display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "0 22px", fontFamily: T.fuente, fontSize: 84, lineHeight: 1.15 }}>
      {palabras.slice(chunk.ini, idx + 1).map((p, k) => {
        const i = chunk.ini + k;
        const actual = i === idx;
        const e = interpolate(ahora - p.t, [0, 0.18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <span key={i} style={{ color: actual ? T.texto : T.gris, fontWeight: actual ? 800 : 500, opacity: e, transform: `translateY(${(1 - e) * 24}px)` }}>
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

// Texto que se escribe solo + cursor
export const Maquina: React.FC<{ texto: string; inicio: number; cps?: number; size?: number; color?: string }> = ({ texto, inicio, cps = 24, size = 52, color = T.texto }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = Math.max(0, Math.min(texto.length, Math.floor(((f - inicio) / fps) * cps)));
  const cursor = Math.floor(f / 15) % 2 === 0;
  return (
    <span style={{ fontFamily: T.fuente, fontSize: size, fontWeight: 500, color, lineHeight: 1.25 }}>
      {texto.slice(0, n)}
      <span style={{ opacity: n < texto.length || cursor ? 1 : 0, color: T.acento }}>|</span>
    </span>
  );
};

// Aparición con resorte reutilizable
export const useEntrada = (retraso = 0) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - retraso, fps, config: { damping: 14, stiffness: 160, mass: 0.7 } });
};

// Iconos brillantes
export const Engranaje: React.FC<{ size: number; color?: string }> = ({ size, color = T.acento2 }) => {
  const pts: string[] = [];
  const dientes = 8;
  for (let i = 0; i < dientes; i++) {
    const a = (i / dientes) * Math.PI * 2;
    const w = (Math.PI / dientes) * 0.5;
    ([[a - w, 40], [a - w * 0.55, 50], [a + w * 0.55, 50], [a + w, 40]] as [number, number][]).forEach(([ang, r]) =>
      pts.push(`${50 + Math.cos(ang) * r},${50 + Math.sin(ang) * r}`)
    );
  }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={{ filter: `drop-shadow(0 0 40px ${color})` }}>
      <polygon points={pts.join(" ")} fill={color} />
      <circle cx="50" cy="50" r="16" fill={T.bg} />
    </svg>
  );
};

export const Play: React.FC<{ size: number }> = ({ size }) => (
  <svg viewBox="0 0 100 100" width={size} height={size} style={{ filter: `drop-shadow(0 0 40px ${T.acento})` }}>
    <rect x="8" y="14" width="84" height="72" rx="20" fill={T.acento} />
    <polygon points="42,34 42,66 68,50" fill={T.texto} />
  </svg>
);

export const Chispa: React.FC<{ size: number }> = ({ size }) => (
  <svg viewBox="0 0 100 100" width={size} height={size} style={{ filter: `drop-shadow(0 0 40px ${T.acento2})` }}>
    <polygon points="50,4 61,39 96,50 61,61 50,96 39,61 4,50 39,39" fill={T.acento2} />
  </svg>
);
