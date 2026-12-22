import React from "react";
import { rnd } from "./util";

export type Pose = { lean?: number; bI?: number; bD?: number; pI?: number; pD?: number; salto?: number };

// Jugador: (x,y) = donde pisan los pies. Ángulos positivos = hacia adelante (+x).
export const Jugador: React.FC<{ x: number; y: number; s?: number; flip?: boolean; pose: Pose; camisa: string; short: string; piel?: string; num?: string }> =
  ({ x, y, s = 1, flip = false, pose, camisa, short, piel = "#E8B48A", num }) => {
    const { lean = 0, bI = 0, bD = 0, pI = 0, pD = 0, salto = 0 } = pose;
    const pierna = (dx: number, a: number) => (
      <g transform={`translate(${dx} 0) rotate(${-a})`}>
        <line x1={0} y1={0} x2={0} y2={116} stroke={piel} strokeWidth={22} strokeLinecap="round" />
        <line x1={0} y1={0} x2={0} y2={46} stroke={short} strokeWidth={32} strokeLinecap="round" />
        <ellipse cx={10} cy={122} rx={22} ry={11} fill="#16161d" />
      </g>
    );
    const brazo = (a: number) => (
      <g transform={`translate(0 -102) rotate(${-a})`}>
        <line x1={0} y1={0} x2={0} y2={76} stroke={piel} strokeWidth={17} strokeLinecap="round" />
        <line x1={0} y1={0} x2={0} y2={30} stroke={camisa} strokeWidth={22} strokeLinecap="round" />
      </g>
    );
    return (
      <g transform={`translate(${x} ${y - salto}) scale(${(flip ? -1 : 1) * s} ${s})`}>
        <g transform="translate(0 -122)">
          {pierna(-13, pI)}
          {pierna(13, pD)}
          <g transform={`rotate(${-lean})`}>
            {brazo(bI)}
            <rect x={-30} y={-124} width={60} height={126} rx={22} fill={camisa} />
            {num ? <text x={0} y={-52} textAnchor="middle" fontSize={34} fontWeight={900} fill="#fff" fontFamily="Inter, Segoe UI, sans-serif">{num}</text> : null}
            {brazo(bD)}
            <circle cx={0} cy={-154} r={27} fill={piel} />
            <path d="M-27,-158 A27,27 0 0 1 27,-158 Q0,-170 -27,-158 Z" fill="#1d1a22" />
          </g>
        </g>
      </g>
    );
  };

export const BalonFut: React.FC<{ x: number; y: number; r: number; rot: number }> = ({ x, y, r, rot }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`}>
    <circle r={r} fill="#fff" stroke="#1a1a22" strokeWidth={3} />
    <polygon points={`0,${-r * 0.5} ${r * 0.48},${-r * 0.15} ${r * 0.3},${r * 0.42} ${-r * 0.3},${r * 0.42} ${-r * 0.48},${-r * 0.15}`} fill="#1a1a22" />
    {[0, 72, 144, 216, 288].map((a) => (
      <line key={a} x1={0} y1={-r * 0.5} x2={0} y2={-r * 0.95} stroke="#1a1a22" strokeWidth={3} transform={`rotate(${a})`} />
    ))}
  </g>
);

export const BalonBas: React.FC<{ x: number; y: number; r: number; rot: number }> = ({ x, y, r, rot }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot})`} fill="none" stroke="#4a210a" strokeWidth={3}>
    <circle r={r} fill="#E8742B" />
    <line x1={0} y1={-r} x2={0} y2={r} />
    <line x1={-r} y1={0} x2={r} y2={0} />
    <path d={`M${-r * 0.7},${-r * 0.7} Q${-r * 0.2},0 ${-r * 0.7},${r * 0.7}`} />
    <path d={`M${r * 0.7},${-r * 0.7} Q${r * 0.2},0 ${r * 0.7},${r * 0.7}`} />
  </g>
);

export const Sombra: React.FC<{ x: number; y: number; w: number; o?: number }> = ({ x, y, w, o = 0.35 }) => (
  <ellipse cx={x} cy={y} rx={w} ry={w * 0.22} fill="#000" opacity={o} />
);

export const Porteria: React.FC<{ x: number; y: number; w: number; h: number; ripple: number }> = ({ x, y, w, h, ripple }) => (
  <g>
    {Array.from({ length: 9 }).map((_, i) => (
      <line key={"v" + i} x1={x + (i * w) / 8} y1={y - h} x2={x + (i * w) / 8 + ripple * 14 * Math.sin(i)} y2={y} stroke="#fff" opacity={0.35} strokeWidth={3} />
    ))}
    {Array.from({ length: 8 }).map((_, i) => (
      <line key={"h" + i} x1={x} y1={y - (i * h) / 7} x2={x + w + ripple * 18} y2={y - (i * h) / 7 + ripple * 8 * Math.cos(i)} stroke="#fff" opacity={0.35} strokeWidth={3} />
    ))}
    <path d={`M${x},${y} L${x},${y - h} L${x + w},${y - h} L${x + w},${y}`} fill="none" stroke="#fff" strokeWidth={12} strokeLinejoin="round" />
  </g>
);

export const AroAtras: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g>
    <rect x={x + 56} y={y - 190} width={16} height={230} rx={6} fill="#cfd6e4" />
    <rect x={x + 56} y={y - 190} width={16} height={230} rx={6} fill="none" stroke="#fff" strokeWidth={3} />
    <rect x={x + 18} y={y - 14} width={46} height={10} rx={4} fill="#ff5a1f" />
  </g>
);
export const AroFrente: React.FC<{ x: number; y: number; sway: number }> = ({ x, y, sway }) => (
  <g>
    {Array.from({ length: 7 }).map((_, i) => {
      const x0 = x - 56 + i * 18.7;
      const x1 = x - 34 + i * 11.3 + sway * 16;
      return <line key={i} x1={x0} y1={y} x2={x1} y2={y + 92} stroke="#fff" opacity={0.85} strokeWidth={3} />;
    })}
    {[0.33, 0.66, 1].map((k) => (
      <line key={k} x1={x - 56 + 22 * k + sway * 6 * k} y1={y + 92 * k} x2={x + 56 - 22 * k + sway * 16 * k} y2={y + 92 * k} stroke="#fff" opacity={0.7} strokeWidth={3} />
    ))}
    <ellipse cx={x} cy={y} rx={60} ry={13} fill="none" stroke="#ff5a1f" strokeWidth={9} />
  </g>
);

const COL = ["#e94560", "#f5c542", "#4cc9f0", "#fff", "#9b5de5", "#2ec4b6"];
export const Multitud: React.FC<{ x0: number; x1: number; y: number; filas: number; t: number; salta?: number }> = ({ x0, x1, y, filas, t, salta = 1 }) => {
  const out: React.ReactElement[] = [];
  const paso = 40;
  for (let r = 0; r < filas; r++) {
    for (let k = 0, n = Math.floor((x1 - x0) / paso); k <= n; k++) {
      const id = r * 100 + k;
      const j = Math.max(0, Math.sin(t * (4 + rnd(id) * 3) + rnd(id + 7) * 6.28)) * 14 * salta;
      const cx = x0 + k * paso + (r % 2) * (paso / 2);
      const cy = y - r * 38 - j;
      out.push(
        <g key={id}>
          <rect x={cx - 13} y={cy} width={26} height={40} rx={10} fill={COL[Math.floor(rnd(id + 3) * COL.length)]} opacity={0.9 - r * 0.12} />
          <circle cx={cx} cy={cy - 8} r={12} fill="#e8b48a" opacity={0.95 - r * 0.12} />
        </g>
      );
    }
  }
  return <g>{out}</g>;
};

export const Ballena: React.FC<{ x: number; y: number; s: number; flip?: boolean; t: number; cuerpo?: string; panza?: string }> =
  ({ x, y, s, flip = false, t, cuerpo = "#4a5a6e", panza = "#cfd8e3" }) => (
    <g transform={`translate(${x} ${y}) scale(${(flip ? -1 : 1) * s} ${s})`}>
      <g transform={`translate(-200 0) rotate(${Math.sin(t * 3) * 10})`}>
        <path d="M0,0 C-40,-10 -70,-50 -98,-62 C-86,-30 -86,30 -98,62 C-70,50 -40,10 0,0Z" fill={cuerpo} />
      </g>
      <path d="M-210,0 C-210,-60 -60,-85 90,-72 C170,-64 215,-30 215,0 C215,36 160,62 90,64 C-60,76 -210,50 -210,0Z" fill={cuerpo} />
      <path d="M-120,26 C-10,52 120,50 200,12" fill="none" stroke={panza} strokeWidth={14} strokeLinecap="round" opacity={0.9} />
      <path d={`M10,30 C30,${70 + Math.sin(t * 3) * 6} 70,${88 + Math.sin(t * 3) * 6} 90,84 C70,60 50,40 10,30Z`} fill={cuerpo} />
      <circle cx={150} cy={-12} r={7} fill="#0d1117" />
    </g>
  );

export const Orca: React.FC<{ x: number; y: number; s: number; flip?: boolean; t: number }> = ({ x, y, s, flip = false, t }) => (
  <g transform={`translate(${x} ${y}) scale(${(flip ? -1 : 1) * s} ${s})`}>
    <g transform={`translate(-150 0) rotate(${Math.sin(t * 4) * 12})`}>
      <path d="M0,0 C-30,-8 -52,-38 -72,-46 C-62,-22 -62,22 -72,46 C-52,38 -30,8 0,0Z" fill="#11141c" />
    </g>
    <path d="M-160,0 C-160,-44 -40,-60 70,-52 C130,-46 165,-22 165,0 C165,26 120,44 70,46 C-40,54 -160,38 -160,0Z" fill="#11141c" />
    <path d="M-20,-50 L10,-112 L40,-52Z" fill="#11141c" />
    <path d="M90,12 C120,10 150,18 160,6 C150,34 110,40 80,36Z" fill="#fff" />
    <ellipse cx={92} cy={-22} rx={20} ry={9} fill="#fff" transform="rotate(-12 92 -22)" />
    <circle cx={120} cy={-8} r={4} fill="#fff" />
  </g>
);

export const Pez: React.FC<{ x: number; y: number; s: number; rot?: number; t: number; color?: string }> = ({ x, y, s, rot = 0, t, color = "#cfe3f2" }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    <g transform={`translate(-22 0) rotate(${Math.sin(t * 9 + x) * 16})`}><polygon points="0,0 -20,-12 -20,12" fill={color} /></g>
    <ellipse cx={0} cy={0} rx={28} ry={13} fill={color} />
    <circle cx={14} cy={-3} r={2.6} fill="#0d1117" />
  </g>
);

export const Burbujas: React.FC<{ t: number; n?: number; w?: number; h?: number; vel?: number }> = ({ t, n = 18, w = 1080, h = 1920, vel = 90 }) => (
  <g>
    {Array.from({ length: n }).map((_, i) => {
      const y = h - ((t * vel * (0.5 + rnd(i)) + rnd(i + 9) * h) % (h + 60)) + 30;
      const x = rnd(i + 3) * w + Math.sin(t * 2 + i) * 14;
      return <circle key={i} cx={x} cy={y} r={4 + rnd(i + 5) * 9} fill="none" stroke="#bfe6ff" strokeWidth={2} opacity={0.45} />;
    })}
  </g>
);

export const Rayos: React.FC<{ t: number; color?: string; o?: number }> = ({ t, color = "#8fd0ff", o = 0.1 }) => (
  <g>
    {Array.from({ length: 6 }).map((_, i) => {
      const x0 = 40 + i * 190 + Math.sin(t * 0.6 + i * 1.7) * 50;
      return <polygon key={i} points={`${x0},0 ${x0 + 90},0 ${x0 + 260},1920 ${x0 + 60},1920`} fill={color} opacity={o + 0.05 * Math.sin(t + i)} />;
    })}
  </g>
);
