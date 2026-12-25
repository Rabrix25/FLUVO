// Iconos planos en una caja de -50..50. `c` es el color principal.
import React from "react";

const T = (c, w = 9) => ({ stroke: c, strokeWidth: w, fill: "none", strokeLinecap: "round", strokeLinejoin: "round" });
const CORAZON = "M0,38 C-52,4 -44,-38 -18,-36 C-6,-35 0,-24 0,-18 C0,-24 6,-35 18,-36 C44,-38 52,4 0,38 Z";
export const COLOR_ICONO = {
  corazon: "#ff5d73", corazon_roto: "#ff5d73", pregunta: "#8b5cf6", exclamacion: "#ff8a3d", reloj: "#4a4470", calendario: "#ef5b5b", idea: "#f5b820", dinero: "#36a865", musica: "#8b5cf6", rayo: "#f5b820",
  nube: "#8fa3c4", gota: "#4aa8f0", estrella: "#f5b820", check: "#2fb866", equis: "#ef5b5b", cerebro: "#f08cb0", libro: "#4a7fe0", fuego: "#ff7a2f", casa: "#d9714a", telefono: "#3b3a5c", comida: "#e0913a", pesa: "#4a4470",
  luna: "#8b7cf6", sol: "#f5b820", engranaje: "#7b86a3", sube: "#2fb866", baja: "#ef5b5b", mensaje: "#4a7fe0", candado: "#d9a02e", trofeo: "#e8a820",
};
const D = {
  corazon: (c) => <path d={CORAZON} fill={c} />,
  corazon_roto: (c) => <><path d={CORAZON} fill={c} /><path d="M2,-22 L-8,-4 L8,6 L-3,30" {...T("#fff", 7)} /></>,
  pregunta: (c) => <><path d="M-18,-16 C-18,-40 20,-40 20,-16 C20,2 0,0 0,18" {...T(c, 13)} /><circle cy={37} r={8} fill={c} /></>,
  exclamacion: (c) => <><path d="M0,-36 V12" {...T(c, 14)} /><circle cy={36} r={8} fill={c} /></>,
  reloj: (c) => <><circle r={38} fill="#fff" stroke={c} strokeWidth={9} /><path d="M0,-20 V0 L14,10" {...T(c, 7)} /></>,
  calendario: (c) => <><rect x={-36} y={-32} width={72} height={68} rx={9} fill="#fff" /><path d="M-36,-14 V-23 a9,9 0 0 1 9,-9 H27 a9,9 0 0 1 9,9 V-14 Z" fill={c} />{[-20, 0, 20].map((x) => [2, 20].map((y) => <rect key={`${x}${y}`} x={x - 6} y={y - 5} width={12} height={11} rx={3} fill={x === 0 && y === 2 ? c : "#c9cde0"} />))}<path d="M-18,-38 V-26 M18,-38 V-26" {...T("#4a4470", 6)} /></>,
  idea: (c) => <><path d="M-14,18 C-14,6 -28,0 -28,-16 A28,28 0 0 1 28,-16 C28,0 14,6 14,18 Z" fill={c} /><path d="M-11,27 H11 M-7,37 H7" {...T("#7b86a3", 7)} /></>,
  dinero: (c) => <><rect x={-44} y={-26} width={88} height={52} rx={8} fill={c} /><circle r={15} fill="#fff" opacity={0.9} /><path d="M4,-8 C-10,-12 -10,0 0,0 C10,0 10,12 -4,8 M0,-13 V13" {...T(c, 4.5)} /></>,
  musica: (c) => <><path d="M-12,26 V-28 L24,-36 V18" {...T(c, 8)} /><ellipse cx={-21} cy={27} rx={12} ry={9} fill={c} /><ellipse cx={15} cy={19} rx={12} ry={9} fill={c} /></>,
  rayo: (c) => <path d="M10,-42 L-24,6 H-2 L-10,42 L26,-8 H4 Z" fill={c} />,
  nube: (c) => <path d="M-26,24 a20,20 0 0 1 0,-40 a26,26 0 0 1 48,-4 a22,22 0 0 1 4,44 Z" fill={c} />,
  gota: (c) => <><path d="M0,-40 C16,-14 28,0 28,14 A28,28 0 0 1 -28,14 C-28,0 -16,-14 0,-40 Z" fill={c} /><path d="M-14,14 a14,14 0 0 0 10,14" {...T("#fff", 5)} opacity={0.7} /></>,
  estrella: (c) => <path d="M0,-42 L12,-14 L42,-12 L19,8 L26,38 L0,22 L-26,38 L-19,8 L-42,-12 L-12,-14 Z" fill={c} />,
  check: (c) => <path d="M-28,2 L-8,24 L30,-24" {...T(c, 15)} />,
  equis: (c) => <path d="M-24,-24 L24,24 M24,-24 L-24,24" {...T(c, 15)} />,
  cerebro: (c) => <><path d="M-4,-34 C-20,-42 -34,-28 -32,-16 C-46,-8 -44,14 -32,18 C-30,36 -10,40 -4,30 Z M4,-34 C20,-42 34,-28 32,-16 C46,-8 44,14 32,18 C30,36 10,40 4,30 Z" fill={c} /><path d="M-20,-14 q10,2 8,12 M-24,12 q10,-6 14,4 M20,-14 q-10,2 -8,12 M24,12 q-10,-6 -14,4" {...T("#fff", 4)} opacity={0.75} /></>,
  libro: (c) => <><path d="M0,-22 C-12,-32 -30,-32 -42,-28 V26 C-30,22 -12,22 0,32 C12,22 30,22 42,26 V-28 C30,-32 12,-32 0,-22 Z" fill={c} /><path d="M0,-22 V32" {...T("#fff", 4)} /></>,
  fuego: (c) => <><path d="M2,-42 C6,-20 30,-10 28,14 A28,28 0 0 1 -28,14 C-28,0 -18,-6 -14,-20 C-8,-14 -6,-10 -5,-4 C4,-14 4,-28 2,-42 Z" fill={c} /><path d="M0,40 A14,14 0 0 1 -13,24 C-12,14 -2,12 1,0 C8,10 14,16 13,26 A14,14 0 0 1 0,40 Z" fill="#ffd23f" /></>,
  casa: (c) => <><path d="M-30,-4 V34 H30 V-4" fill="#fff" /><path d="M-30,-4 V34 H30 V-4 L0,-30 Z" fill={c} opacity={0.35} /><path d="M-42,0 L0,-36 L42,0" {...T(c, 11)} /><rect x={-9} y={8} width={18} height={26} rx={3} fill={c} /></>,
  telefono: (c) => <><rect x={-22} y={-40} width={44} height={80} rx={9} fill={c} /><rect x={-16} y={-31} width={32} height={56} rx={3} fill="#8fd3ff" /><circle cy={33} r={4} fill="#fff" /></>,
  comida: (c) => <><path d="M-42,2 H42 A42,36 0 0 1 -42,2 Z" fill="#fff" /><path d="M-42,2 H42 L40,14 H-40 Z" fill={c} /><circle cx={-16} cy={-9} r={15} fill="#5dbb6d" /><circle cx={12} cy={-11} r={16} fill="#ef5b5b" /></>,
  pesa: (c) => <><path d="M-22,0 H22" {...T(c, 10)} />{[-1, 1].map((s) => <g key={s}><rect x={s * 28 - 7} y={-26} width={14} height={52} rx={5} fill={c} /><rect x={s * 41 - 5} y={-16} width={10} height={32} rx={4} fill={c} /></g>)}</>,
  luna: (c) => <path d="M14,-40 A40,40 0 1 0 38,20 A32,32 0 0 1 14,-40 Z" fill={c} />,
  sol: (c) => <><circle r={20} fill={c} />{Array.from({ length: 8 }, (_, i) => <path key={i} d="M0,-31 V-41" {...T(c, 8)} transform={`rotate(${i * 45})`} />)}</>,
  engranaje: (c) => <>{Array.from({ length: 8 }, (_, i) => <rect key={i} x={-8} y={-42} width={16} height={20} rx={4} fill={c} transform={`rotate(${i * 45})`} />)}<circle r={29} fill={c} /><circle r={12} fill="#fff" /></>,
  sube: (c) => <><path d="M-38,26 L-12,2 L6,16 L34,-18" {...T(c, 11)} /><path d="M12,-24 H38 V2" {...T(c, 11)} /></>,
  baja: (c) => <><path d="M-38,-26 L-12,-2 L6,-16 L34,18" {...T(c, 11)} /><path d="M12,24 H38 V-2" {...T(c, 11)} /></>,
  mensaje: (c) => <><path d="M-40,-30 H40 V20 H-6 L-24,38 V20 H-40 Z" fill={c} strokeLinejoin="round" stroke={c} strokeWidth={6} />{[-18, 0, 18].map((x) => <circle key={x} cx={x} cy={-5} r={6} fill={c === "#ffffff" ? "#7c5cf0" : "#fff"} />)}</>,
  candado: (c) => <><path d="M-18,-8 V-20 A18,18 0 0 1 18,-20 V-8" {...T("#7b86a3", 9)} /><rect x={-30} y={-8} width={60} height={46} rx={9} fill={c} /><circle cy={12} r={6} fill="#fff" /><path d="M0,14 V24" {...T("#fff", 6)} /></>,
  trofeo: (c) => <><path d="M-24,-36 H24 V-12 A24,24 0 0 1 -24,-12 Z" fill={c} /><path d="M-24,-28 H-40 C-40,-6 -28,-4 -22,-4 M24,-28 H40 C40,-6 28,-4 22,-4" {...T(c, 7)} /><path d="M0,10 V26" {...T(c, 9)} /><rect x={-20} y={26} width={40} height={11} rx={4} fill="#7b5a3a" /></>,
};
export const Icono = ({ tipo, c }) => (D[tipo] ?? D.estrella)(c ?? COLOR_ICONO[tipo] ?? "#8b5cf6");
