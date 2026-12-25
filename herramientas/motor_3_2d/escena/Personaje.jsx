// Personaje 2D articulado. Se dibuja mirando a la derecha y se voltea con `mira`.
// Origen local: (0,0) en el suelo, entre los pies. Ángulos en grados: 0 = hacia abajo, + = hacia donde mira.
import React from "react";
import { claro, lerp, mezcla, oscuro } from "./util";
import { EnMano } from "./Props";

const RAD = Math.PI / 180;
const seg = (p, ang, largo) => [p[0] + Math.sin(ang * RAD) * largo, p[1] + Math.cos(ang * RAD) * largo];

// Proporciones de cada estilo; las poses son comunes a los dos
export const MEDIDAS = {
  comico: { torso: 178, ancho: 122, muslo: 104, pierna: 108, gPierna: 54, brazo: 88, ante: 84, gBrazo: 42, mano: 24, cabeza: 88, cuello: 8, pie: 80, k: 1.06 },
  editorial: { torso: 196, ancho: 104, muslo: 134, pierna: 132, gPierna: 46, brazo: 98, ante: 92, gBrazo: 35, mano: 17, cabeza: 55, cuello: 26, pie: 72, k: 1.1 },
};
const COLCHON = 212; // altura de la cadera de quien está acostado en la cama

// torso, cabeza | brazo cercano a1 a2 | lejano b1 b2 | pierna cercana p1 p2 | lejana l1 l2 | alza (px) | tumbado 0-1 | sentado 0-1
const BASE = { torso: 0, cab: 0, a1: 6, a2: 10, b1: -6, b2: 10, p1: 3, p2: -3, l1: -3, l2: 0, alza: 0, tum: 0, sen: 0 };
const S = Math.sin;
const SENTADO = { p1: 86, p2: -84, l1: 80, l2: -76, sen: 1 };
export const POSES = {
  de_pie: (t) => ({ a1: 7 + S(t * 2) * 3, b1: -7 - S(t * 2) * 3, cab: S(t * 1.3) * 2 }),
  hablar: (t) => ({ a1: 42 + S(t * 5) * 12, a2: 62 + S(t * 5 + 1) * 20, b1: 14 + S(t * 3.7) * 8, b2: 40 + S(t * 4.1) * 14, cab: S(t * 3) * 3 }),
  senalar: (t) => ({ a1: 88 + S(t * 6) * 2, a2: 4, b1: -8, b2: 24, torso: 3 }),
  caminar: (t) => ({ p1: S(t * 8) * 27, p2: -14 - S(t * 8 + 1.2) * 14, l1: -S(t * 8) * 27, l2: -14 + S(t * 8 + 1.2) * 14, a1: -S(t * 8) * 28, a2: 22, b1: S(t * 8) * 28, b2: 22, torso: 3, alza: Math.abs(S(t * 8)) * 5 }),
  correr: (t) => ({ p1: S(t * 14) * 48, p2: -48 - S(t * 14 + 1.4) * 40, l1: -S(t * 14) * 48, l2: -48 + S(t * 14 + 1.4) * 40, a1: -S(t * 14) * 52, a2: 82, b1: S(t * 14) * 52, b2: 82, torso: 13, alza: Math.abs(S(t * 14)) * 20 }),
  sentado: (t) => ({ ...SENTADO, a1: 34 + S(t * 1.8) * 3, a2: 48, b1: 26, b2: 52, torso: -3, cab: S(t * 1.4) * 3 }),
  acostado: (t) => ({ tum: 1, a1: 12 + S(t * 1.5) * 1.5, a2: 34, b1: 4, b2: 10, p1: 2, p2: -4 }),
  abrazar: (t) => ({ a1: 74 + S(t * 2) * 3, a2: 34, b1: 58, b2: 44, torso: 5, cab: 9 }),
  brazos_arriba: (t) => ({ a1: 138 + S(t * 4) * 4, a2: 26, b1: -138 - S(t * 4) * 4, b2: -26, cab: -3 }),
  celebrar: (t) => ({ a1: 134 + S(t * 11) * 14, a2: 26, b1: -134 - S(t * 11) * 14, b2: -26, p1: 9, l1: -9, alza: Math.abs(S(t * 7)) * 46, cab: S(t * 7) * 5 }),
  meditar: (t) => ({ p1: 88, p2: -152, l1: 66, l2: -128, a1: 24, a2: 40, b1: 12, b2: 46, alza: 112 + S(t * 2) * 13, cab: 3 }),
  sostener: (t) => ({ a1: 50 + S(t * 2) * 3, a2: 52, b1: 40, b2: 58 }),
  agachado: (t) => ({ p1: 96, p2: -138, l1: 52, l2: -128, torso: 24, cab: 10, a1: 62 + S(t * 4) * 9, a2: 10 + S(t * 4) * 8, b1: 30, b2: 44 }),
  frotar: (t) => ({ a1: 66 + S(t * 6) * 6, a2: 52, b1: 60, b2: 58 - S(t * 6) * 8, torso: 4, cab: 6 }),
  saltar: (t) => ({ a1: 128, a2: 24, b1: -128, b2: -24, p1: 24, p2: -46, l1: -14, l2: -44, alza: Math.abs(S(t * 6)) * 90 }),
  olfatear: (t) => ({ torso: 16, cab: 10 + S(t * 6) * 4, a1: 14, a2: 26, b1: -6, b2: 20 }),
  teclear: (t) => ({ ...SENTADO, a1: 46 + S(t * 19) * 3, a2: 46 + S(t * 23) * 6, b1: 40 - S(t * 21) * 3, b2: 52 - S(t * 17) * 6, torso: 7, cab: 7 }),
  pensar: (t) => ({ a1: 30, a2: 124 + S(t * 2) * 3, b1: 36, b2: 66, cab: -7 + S(t * 1.2) * 3 }),
  consumir: (t) => ({ a1: 66 + S(t * 5) * 5, a2: 100 + S(t * 5) * 9, b1: -4, b2: 18, cab: -4 + S(t * 5) * 3 }),
  ejercitar: (t) => ({ a1: 112 + S(t * 5) * 26, a2: 52 - S(t * 5) * 30, b1: -112 - S(t * 5) * 26, b2: -52 + S(t * 5) * 30, p1: 12, p2: -10, l1: -12, l2: -4, cab: -4 }),
  abatido: (t) => ({ torso: 12, cab: 24 + S(t * 1.5) * 2, a1: 12, a2: 6, b1: 4, b2: 6, p1: 6, p2: -10 }),
  agobiado: (t) => ({ a1: 128 + S(t * 16) * 3, a2: 74, b1: -128 - S(t * 16) * 3, b2: -74, torso: 6, cab: 9 + S(t * 13) * 4 }),
  caido: (t) => ({ tum: 1, a1: 96 + S(t * 3) * 5, a2: 10, b1: 150, b2: 8, p1: 38, p2: -52, l1: 8, l2: -12, sue: 1 }),
};
export const poseDe = (nombre, t) => ({ ...BASE, sue: 0, ...(POSES[nombre] ?? POSES.de_pie)(t) });
export const mezclarPose = (a, b, u) => Object.fromEntries(Object.keys(a).map((k) => [k, lerp(a[k], b[k], u)]));

// Puntos del esqueleto. La cadera se calcula para que el pie más bajo toque el suelo.
export const esqueleto = (q, m) => {
  const bajo = (a, b) => Math.cos(a * RAD) * m.muslo + Math.cos((a + b) * RAD) * m.pierna;
  const depie = Math.max(bajo(q.p1, q.p2), bajo(q.l1, q.l2)) + 16;
  const alto = lerp(depie, lerp(COLCHON, 62, q.sue), q.tum);
  const cad = [0, -alto - q.alza];
  const giro = -90 * q.tum;
  const hom = seg(cad, 180 - q.torso, m.torso - 22);
  const cue = seg(cad, 180 - q.torso, m.torso);
  const cab = seg(cue, 180 - q.torso - q.cab * 0.6, m.cuello + m.cabeza * 0.9);
  const brazo = (a, b, dx) => {
    const h = [hom[0] + dx, hom[1] + 6];
    const c = seg(h, a - q.torso * 0.3, m.brazo);
    return [h, c, seg(c, a + b - q.torso * 0.3, m.ante)];
  };
  const pierna = (a, b, dx) => {
    const h = [cad[0] + dx, cad[1]];
    const r = seg(h, a, m.muslo);
    return [h, r, seg(r, a + b, m.pierna)];
  };
  return { cad, hom, cue, cab, giro, a: brazo(q.a1, q.a2, m.ancho * 0.08), b: brazo(q.b1, q.b2, -m.ancho * 0.02), p: pierna(q.p1, q.p2, 7), l: pierna(q.l1, q.l2, -7) };
};
// Dónde queda la cabeza en coordenadas del personaje, ya girado y volteado (para globos e iconos)
export const cabezaEn = (e, m, lado) => {
  const [x, y] = [e.cab[0] - e.cad[0], e.cab[1] - e.cad[1]];
  const c = Math.cos(e.giro * RAD), s = Math.sin(e.giro * RAD);
  return [(e.cad[0] + x * c - y * s) * lado * m.k, (e.cad[1] + x * s + y * c) * m.k];
};

// Puntos con nombre para resaltes, partículas y rastros
export const zonaPersona = (e, m, lado, zona) => {
  const [hx, hy] = cabezaEn(e, m, lado), r = m.cabeza * m.k, l = lado * m.k;
  const p = { mano: e.a[2], espalda: [e.hom[0] - m.ancho * 0.5, e.hom[1] + 30], pecho: [m.ancho * 0.2 + e.hom[0], e.hom[1] + 34], estomago: [e.cad[0] + m.ancho * 0.15, e.cad[1] - m.torso * 0.28], pies: e.p[2], cola: e.cad }[zona];
  if (!p || e.giro < -45) return [hx + (zona === "mejilla" ? r * 0.35 * lado : 0), hy + (zona === "mejilla" ? r * 0.35 : 0)];
  return [p[0] * l, p[1] * m.k];
};

const Miembro = ({ pts, w, c }) => <path d={`M${pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" L")}`} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const Pie = ({ pts, m, c, girado }) => {
  const [r, t] = [pts[1], pts[2]];
  const ang = Math.atan2(t[0] - r[0], t[1] - r[1]) / RAD;
  return (
    <g transform={`translate(${t[0]},${t[1]}) rotate(${girado ? -ang : -ang * 0.35})`}>
      <path d={`M${-m.gPierna * 0.52},-8 h${m.gPierna} q${m.pie * 0.45},4 ${m.pie * 0.42},24 h${-m.gPierna - m.pie * 0.42} z`} fill={c} />
      <rect x={-m.gPierna * 0.52} y={12} width={m.gPierna + m.pie * 0.42} height={6} rx={3} fill={oscuro(c, 0.45)} />
    </g>
  );
};

// ---------- pelo (normalizado a cabeza de radio 1) ----------
const GORRO = "M-1.06,0.3 C-1.32,-0.85 -0.6,-1.32 0.12,-1.24 C0.82,-1.2 1.12,-0.72 1.0,-0.3 C0.62,-0.62 0.18,-0.66 -0.22,-0.52 C-0.5,-0.42 -0.52,-0.02 -0.6,0.32 Z";
const PeloAtras = ({ tipo, c }) => {
  if (tipo === "largo") return <path d="M0.1,-1.24 C-1.45,-1.3 -1.38,0.3 -1.42,1.35 C-1.44,2.25 -0.85,2.5 -0.3,2.2 C-0.02,1.9 0,0.6 0.1,-0.4 Z" fill={oscuro(c, 0.18)} />;
  if (tipo === "cola") return <path d="M-0.85,-0.75 C-1.9,-0.75 -1.85,0.55 -1.6,1.45 C-1.35,1.05 -1.1,0.5 -0.8,0.05 Z" fill={oscuro(c, 0.15)} />;
  if (tipo === "mono") return <circle cx={-0.72} cy={-1.18} r={0.46} fill={oscuro(c, 0.12)} />;
  return null;
};
const Pelo = ({ tipo, c }) => {
  if (tipo === "calvo") return null;
  if (tipo === "rizado")
    return (
      <g fill={c}>
        <path d={GORRO} />
        {[[-1.0, 0.05], [-1.05, -0.4], [-0.82, -0.82], [-0.42, -1.12], [0.05, -1.22], [0.5, -1.08], [0.84, -0.74]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={0.33} />)}
      </g>
    );
  return (
    <g>
      <path d={GORRO} fill={c} />
      {tipo === "largo" && <path d="M-1.02,0.1 C-1.1,0.9 -1.1,1.5 -0.95,2.05 C-0.7,1.8 -0.62,0.9 -0.52,0.1 Z" fill={c} />}
      <path d="M-0.55,-0.98 C-0.2,-1.15 0.25,-1.12 0.6,-0.92" stroke={claro(c, 0.18)} strokeWidth={0.07} fill="none" strokeLinecap="round" />
    </g>
  );
};
const Barba = ({ c }) => <path d="M-0.6,0.1 C-0.58,0.95 0.02,1.24 0.5,1.1 C0.95,0.98 1.02,0.6 0.98,0.24 C0.8,0.42 0.55,0.3 0.38,0.36 C0.02,0.46 -0.36,0.34 -0.42,0.02 Z" fill={c} />;
const Gafas = ({ ojos }) => (
  <g fill="none" stroke="#2a2140" strokeWidth={0.075}>
    {ojos.map((x) => <circle key={x} cx={x} cy={-0.1} r={0.26} fill="#ffffff" fillOpacity={0.16} />)}
    <path d={`M${ojos[0] + 0.26},-0.1 H${ojos[1] - 0.26} M${ojos[0] - 0.26},-0.1 L-0.62,-0.16`} />
  </g>
);

// ---------- caras ----------
// apertura de ojo, inclinación de ceja (+ enfado), altura de ceja, boca
const CARAS = {
  neutro: [1, 0, 0, "linea"], feliz: [1, -6, -0.05, "risa"], sorprendido: [1.25, -8, -0.16, "o"], cansado: [0.45, -9, 0.03, "plana"],
  estresado: [1.12, -16, -0.06, "onda"], dormido: [0, -3, 0.05, "dormida"], triste: [0.8, -20, 0, "triste"], enojado: [0.72, 20, 0.08, "mueca"], hablando: [1, -3, -0.04, "habla"],
};
const Boca = ({ tipo, abre }) => {
  const t = { stroke: "#5b2230", strokeWidth: 0.07, strokeLinecap: "round", fill: "none" };
  if (abre > 0.14) return <g><ellipse cx={0.42} cy={0.5} rx={0.2 - abre * 0.03} ry={0.05 + abre * 0.17} fill="#5b1d2b" /><ellipse cx={0.42} cy={0.55 + abre * 0.1} rx={0.11} ry={0.02 + abre * 0.05} fill="#e8707a" /></g>;
  if (tipo === "risa") return <g><path d="M0.16,0.4 Q0.44,0.48 0.72,0.36 Q0.66,0.76 0.42,0.74 Q0.2,0.72 0.16,0.4 Z" fill="#5b1d2b" /><path d="M0.2,0.43 Q0.44,0.5 0.69,0.4 L0.67,0.48 Q0.44,0.57 0.22,0.51 Z" fill="#fff" /></g>;
  if (tipo === "o") return <ellipse cx={0.44} cy={0.54} rx={0.11} ry={0.16} fill="#5b1d2b" />;
  if (tipo === "onda") return <path d="M0.2,0.52 q0.08,-0.11 0.16,0 t0.16,0 t0.16,0" {...t} />;
  if (tipo === "triste") return <path d="M0.24,0.6 Q0.44,0.42 0.64,0.58" {...t} />;
  if (tipo === "mueca") return <path d="M0.24,0.56 Q0.46,0.42 0.68,0.5" {...t} strokeWidth={0.09} />;
  if (tipo === "dormida") return <ellipse cx={0.44} cy={0.52} rx={0.08} ry={0.05} fill="#5b1d2b" />;
  if (tipo === "plana") return <path d="M0.28,0.54 H0.6" {...t} />;
  return <path d="M0.24,0.48 Q0.44,0.58 0.64,0.47" {...t} />;
};
const CabezaComica = ({ f, expr, boca, t }) => {
  const [ap, inc, sube, tipo] = CARAS[expr] ?? CARAS.neutro;
  const guino = expr !== "dormido" && t % 3.1 > 2.98 ? 0.08 : 1;
  const ojo = ap * guino;
  const ojos = [0.12, 0.62];
  return (
    <g>
      <PeloAtras tipo={f.peinado} c={f.pelo} />
      <ellipse cx={0} cy={0} rx={1} ry={1.02} fill={f.piel} />
      <path d="M-0.2,1.0 C0.5,1.05 1.02,0.6 1,0 C0.9,0.55 0.4,0.85 -0.2,1.0 Z" fill={oscuro(f.piel, 0.12)} opacity={0.6} />
      {f.barba && <Barba c={f.pelo} />}
      <circle cx={0.02} cy={0.34} r={0.17} fill="#ff7a6b" opacity={0.32} />
      <Pelo tipo={f.peinado} c={f.pelo} />
      <ellipse cx={-0.58} cy={0.1} rx={0.19} ry={0.25} fill={mezcla(f.piel, "#e07a5f", 0.18)} />
      <ellipse cx={-0.56} cy={0.12} rx={0.09} ry={0.14} fill={oscuro(f.piel, 0.22)} opacity={0.5} />
      {expr === "cansado" && ojos.map((x) => <path key={x} d={`M${x - 0.18},0.06 Q${x},0.24 ${x + 0.18},0.06`} fill="#7a5b8c" opacity={0.45} />)}
      {ojos.map((x) => ojo < 0.12 ? (
        <path key={x} d={`M${x - 0.16},-0.08 Q${x},0.05 ${x + 0.16},-0.08`} stroke="#2a1a22" strokeWidth={0.07} fill="none" strokeLinecap="round" />
      ) : (
        <g key={x}>
          <ellipse cx={x} cy={-0.1} rx={0.18} ry={0.2 * Math.min(1.25, ojo)} fill="#fff" />
          <circle cx={x + 0.05} cy={-0.09} r={expr === "sorprendido" || expr === "estresado" ? 0.075 : 0.1} fill="#241826" />
          <circle cx={x + 0.085} cy={-0.13} r={0.028} fill="#fff" />
          {ojo < 0.9 && <path d={`M${x - 0.2},-0.1 a0.2,0.21 0 0 1 0.4,0 z`} fill={oscuro(f.piel, 0.14)} transform={`translate(0,${-0.02 - (ojo - 0.45) * 0.2})`} />}
        </g>
      ))}
      {ojos.map((x, i) => <path key={x} d={`M${x - 0.17},${-0.42 + sube} Q${x},${-0.5 + sube} ${x + 0.17},${-0.42 + sube}`} stroke={f.pelo} strokeWidth={0.085} fill="none" strokeLinecap="round" transform={`rotate(${i ? -inc : inc},${x},${-0.44 + sube})`} />)}
      {f.gafas && <Gafas ojos={ojos} />}
      <Boca tipo={tipo} abre={expr === "hablando" ? boca : 0} />
    </g>
  );
};
// Editorial: sin rasgos; la emoción la dan la postura, la inclinación y los elementos
const CabezaEditorial = ({ f }) => (
  <g>
    <PeloAtras tipo={f.peinado} c={f.pelo} />
    <path d="M-0.72,-0.7 C-0.2,-1.25 0.82,-1.05 0.86,-0.25 C0.87,-0.1 1.04,0.12 0.98,0.24 C0.94,0.32 0.88,0.3 0.88,0.42 C0.9,0.95 0.55,1.22 0.12,1.12 C-0.45,1.0 -0.85,0.3 -0.72,-0.7 Z" fill={f.piel} />
    <path d="M0.86,-0.25 C0.87,-0.1 1.04,0.12 0.98,0.24 C0.94,0.32 0.88,0.3 0.88,0.42 C0.9,0.95 0.55,1.22 0.12,1.12 C0.5,0.9 0.6,0.3 0.5,-0.4 Z" fill={claro(f.piel, 0.16)} opacity={0.7} />
    {f.barba && <Barba c={f.pelo} />}
    <Pelo tipo={f.peinado} c={f.pelo} />
    <ellipse cx={-0.46} cy={0.12} rx={0.14} ry={0.2} fill={oscuro(f.piel, 0.12)} />
    {f.gafas && <Gafas ojos={[0.2, 0.7]} />}
  </g>
);

// ---------- cuerpo ----------
const Torso = ({ f, m, id, e, q, editorial }) => {
  const w = m.ancho, h = m.torso;
  const [x, y] = e.cad;
  return (
    <g transform={`translate(${x},${y}) rotate(${q.torso})`}>
      <rect x={-w * 0.47} y={-26} width={w * 0.94} height={50} rx={20} fill={f.pantalon} />
      {editorial ? (
        <path d={`M${-w * 0.3},${-h} C${-w * 0.62},${-h + 14} ${-w * 0.5},${-h * 0.5} ${-w * 0.56},4 Q0,20 ${w * 0.56},4 C${w * 0.5},${-h * 0.45} ${w * 0.62},${-h + 20} ${w * 0.28},${-h} Z`} fill={`url(#ropa-${id})`} />
      ) : (
        <rect x={-w / 2} y={-h} width={w} height={h - 4} rx={34} fill={`url(#ropa-${id})`} />
      )}
      {!editorial && <rect x={-w * 0.36} y={-h + 26} width={w * 0.1} height={h * 0.5} rx={6} fill="#ffffff" opacity={0.28} />}
      {f.prenda === "camisa" && <><path d={`M${w * 0.22},${-h + 10} V-4`} stroke={claro(f.ropa, 0.5)} strokeWidth={4} />{[0.2, 0.42, 0.64, 0.86].map((k) => <circle key={k} cx={w * 0.29} cy={-h + h * k} r={4} fill={claro(f.ropa, 0.75)} />)}<path d={`M${-w * 0.12},${-h - 4} L${w * 0.2},${-h + 24} L${w * 0.32},${-h - 2} Z`} fill={claro(f.ropa, 0.35)} /></>}
      {f.prenda === "chaqueta" && <path d={`M${w * 0.02},${-h + 2} L${w * 0.3},${-h * 0.5} V-4 H${w * 0.44} V${-h + 24} Z`} fill={claro(f.ropa, 0.72)} />}
      {f.prenda === "sueter" && <><rect x={-w * 0.5} y={-18} width={w} height={16} rx={7} fill={oscuro(f.ropa, 0.2)} opacity={0.6} /><path d={`M${-w * 0.2},${-h + 3} q${w * 0.2},22 ${w * 0.44},0`} stroke={oscuro(f.ropa, 0.25)} strokeWidth={9} fill="none" strokeLinecap="round" /></>}
      {editorial && <path d={`M${w * 0.1},${-h * 0.2} q${w * 0.22},8 ${w * 0.38},-6 M${w * 0.16},${-h * 0.1} q${w * 0.16},4 ${w * 0.32},-4`} stroke={oscuro(f.ropa, 0.3)} strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.7} />}
    </g>
  );
};
export const Personaje = ({ f, q, estilo, expr, boca, sostiene, lado, t, id }) => {
  const m = MEDIDAS[estilo];
  const editorial = estilo === "editorial";
  const e = esqueleto(q, m);
  const lejos = oscuro(f.ropa, 0.28), pantLejos = oscuro(f.pantalon, 0.28);
  const manga = f.prenda === "camiseta";
  const Brazo = ({ pts, c, piel }) => (
    <g>
      {manga ? <><Miembro pts={pts} w={m.gBrazo * 0.82} c={piel} /><Miembro pts={[pts[0], [lerp(pts[0][0], pts[1][0], 0.6), lerp(pts[0][1], pts[1][1], 0.6)]]} w={m.gBrazo} c={c} /></> : <Miembro pts={pts} w={m.gBrazo} c={c} />}
      <circle cx={pts[2][0]} cy={pts[2][1]} r={m.mano} fill={piel} />
    </g>
  );
  const mano = e.a[2];
  const arriba = q.a1 > 104 && q.tum < 0.5; // los brazos en alto pasan por detrás de la cabeza
  const cercano = (
    <>
      {sostiene && sostiene !== "ninguno" && <g transform={`translate(${mano[0]},${mano[1]}) rotate(${-e.giro}) scale(${editorial ? 0.82 : 1})`}><EnMano tipo={sostiene} t={t} /></g>}
      <Brazo pts={e.a} c={claro(f.ropa, 0.06)} piel={f.piel} />
    </>
  );
  const r = m.cabeza;
  return (
    <g transform={`scale(${lado * m.k},${m.k})`}>
      <defs>
        <linearGradient id={`ropa-${id}`} x1="0" x2="1"><stop offset="0" stopColor={claro(f.ropa, 0.1)} /><stop offset="0.6" stopColor={f.ropa} /><stop offset="1" stopColor={oscuro(f.ropa, 0.2)} /></linearGradient>
      </defs>
      <g transform={`rotate(${e.giro},${e.cad[0]},${e.cad[1]})`}>
        <Brazo pts={e.b} c={lejos} piel={oscuro(f.piel, 0.18)} />
        <Miembro pts={e.l} w={m.gPierna} c={pantLejos} /><Pie pts={e.l} m={m} c={oscuro(f.zapatos, 0.2)} girado={q.sen > 0.5} />
        <Miembro pts={e.p} w={m.gPierna} c={f.pantalon} /><Pie pts={e.p} m={m} c={f.zapatos} girado={q.sen > 0.5} />
        <path d={`M${e.hom[0]},${e.hom[1]} L${e.cab[0]},${e.cab[1]}`} stroke={oscuro(f.piel, 0.16)} strokeWidth={r * (editorial ? 0.62 : 0.55)} strokeLinecap="round" />
        <Torso f={f} m={m} id={id} e={e} q={q} editorial={editorial} />
        {arriba && cercano}
        <g transform={`translate(${e.cab[0]},${e.cab[1]}) rotate(${q.torso * 0.5 + q.cab}) scale(${r})`}>
          {editorial ? <CabezaEditorial f={f} /> : <CabezaComica f={f} expr={expr} boca={boca} t={t} />}
        </g>
        {!arriba && cercano}
      </g>
    </g>
  );
};
