import React from "react";
import { FUENTE_EMOJI } from "./config";

// Dibujos hechos por código. Cualquier otro "sujeto" se pinta como emoji.
const BalonFutbol: React.FC<{ size: number }> = ({ size }) => {
  const pent = (cx: number, cy: number, r: number, rot: number) =>
    Array.from({ length: 5 }, (_, i) => {
      const a = rot + (i / 5) * Math.PI * 2 - Math.PI / 2;
      return `${cx + Math.cos(a) * r},${cy + Math.sin(a) * r}`;
    }).join(" ");
  const parches = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    return { x: 50 + Math.cos(a) * 36, y: 50 + Math.sin(a) * 36, a };
  });
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <defs>
        <radialGradient id="bf" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#e9e9ee" />
          <stop offset="100%" stopColor="#a9abb5" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="47" fill="url(#bf)" stroke="#1a1a1f" strokeWidth="2.5" />
      <polygon points={pent(50, 50, 14, 0)} fill="#1a1a1f" />
      {parches.map((p, i) => (
        <g key={i}>
          <line x1={50 + Math.cos(p.a) * 13} y1={50 + Math.sin(p.a) * 13} x2={p.x} y2={p.y} stroke="#1a1a1f" strokeWidth="2.2" />
          <polygon points={pent(p.x, p.y, 8, p.a + Math.PI / 2.5)} fill="#1a1a1f" />
        </g>
      ))}
      <circle cx="50" cy="50" r="47" fill="none" stroke="#00000022" strokeWidth="6" />
    </svg>
  );
};

const BalonBasket: React.FC<{ size: number }> = ({ size }) => (
  <svg viewBox="0 0 100 100" width={size} height={size}>
    <defs>
      <radialGradient id="bb" cx="36%" cy="30%" r="80%">
        <stop offset="0%" stopColor="#ffb35c" />
        <stop offset="60%" stopColor="#f2771c" />
        <stop offset="100%" stopColor="#b34a08" />
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="47" fill="url(#bb)" />
    <g fill="none" stroke="#1d0f05" strokeWidth="2.4" strokeLinecap="round">
      <path d="M50 3 V97" />
      <path d="M3 50 H97" />
      <path d="M17 14 Q42 50 17 86" />
      <path d="M83 14 Q58 50 83 86" />
    </g>
    <circle cx="50" cy="50" r="47" fill="none" stroke="#1d0f05" strokeWidth="2.4" />
  </svg>
);

const Sol: React.FC<{ size: number }> = ({ size }) => (
  <svg viewBox="0 0 100 100" width={size} height={size}>
    <defs>
      <radialGradient id="sl" cx="50%" cy="45%" r="55%">
        <stop offset="0%" stopColor="#fff7b0" />
        <stop offset="60%" stopColor="#ffd23a" />
        <stop offset="100%" stopColor="#ff9d1a" />
      </radialGradient>
    </defs>
    {Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return <line key={i} x1={50 + Math.cos(a) * 36} y1={50 + Math.sin(a) * 36} x2={50 + Math.cos(a) * 48} y2={50 + Math.sin(a) * 48} stroke="#ffc533" strokeWidth="4" strokeLinecap="round" />;
    })}
    <circle cx="50" cy="50" r="30" fill="url(#sl)" />
  </svg>
);

const Nube: React.FC<{ size: number }> = ({ size }) => (
  <svg viewBox="0 0 120 80" width={size} height={size * 0.667}>
    <g fill="#ffffff">
      <circle cx="38" cy="48" r="22" />
      <circle cx="62" cy="36" r="26" />
      <circle cx="88" cy="48" r="20" />
      <rect x="30" y="48" width="66" height="22" rx="11" />
    </g>
    <g fill="#d8e8f7" opacity="0.8">
      <ellipse cx="62" cy="64" rx="34" ry="6" />
    </g>
  </svg>
);

const Moneda: React.FC<{ size: number }> = ({ size }) => (
  <svg viewBox="0 0 100 100" width={size} height={size}>
    <defs>
      <linearGradient id="mo" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fff2a8" />
        <stop offset="55%" stopColor="#ffc928" />
        <stop offset="100%" stopColor="#c98a00" />
      </linearGradient>
    </defs>
    <circle cx="50" cy="50" r="46" fill="url(#mo)" stroke="#a86a00" strokeWidth="3" />
    <circle cx="50" cy="50" r="36" fill="none" stroke="#b8790a" strokeWidth="3" />
    <text x="50" y="66" textAnchor="middle" fontSize="48" fontWeight="900" fill="#b8790a" fontFamily="Arial, sans-serif">$</text>
  </svg>
);

const Aro: React.FC<{ size: number }> = ({ size }) => (
  <svg viewBox="0 0 100 100" width={size} height={size}>
    <rect x="12" y="6" width="76" height="50" rx="4" fill="#f4f6fa" stroke="#9aa3b2" strokeWidth="3" />
    <rect x="34" y="24" width="32" height="22" fill="none" stroke="#e5484d" strokeWidth="3" />
    <ellipse cx="50" cy="60" rx="20" ry="5" fill="none" stroke="#ff6a1a" strokeWidth="4" />
    <g stroke="#ffffff" strokeWidth="1.6" opacity="0.9">
      {[-16, -8, 0, 8, 16].map((dx, i) => (
        <line key={i} x1={50 + dx} y1="62" x2={50 + dx * 0.55} y2="88" />
      ))}
      <path d="M38 72 H62 M41 80 H59" fill="none" />
    </g>
  </svg>
);

const LIB: Record<string, React.FC<{ size: number }>> = {
  balon_futbol: BalonFutbol,
  balon_basket: BalonBasket,
  sol: Sol,
  nube: Nube,
  moneda: Moneda,
  aro: Aro,
};

export const Sujeto: React.FC<{ s: string; size: number; glow?: string; style?: React.CSSProperties }> = ({ s, size, glow, style }) => {
  const Dibujo = LIB[s];
  const sombra = glow ? `drop-shadow(0 0 ${size * 0.12}px ${glow})` : "drop-shadow(0 14px 22px rgba(0,0,0,0.35))";
  if (Dibujo) {
    return (
      <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", filter: sombra, ...style }}>
        <Dibujo size={size} />
      </div>
    );
  }
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: FUENTE_EMOJI,
        fontSize: size * 0.8,
        lineHeight: 1,
        filter: sombra,
        ...style,
      }}
    >
      {s}
    </div>
  );
};
