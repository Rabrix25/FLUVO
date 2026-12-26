// Animales. Se dibujan mirando a la derecha; origen (0,0) en el suelo, bajo el cuerpo.
// Una pose son puntos (cadera, hombro, cabeza, patas) en lugar de ángulos: así se mezclan entre sí igual que las de personas.
import React from "react";
import { claro, oscuro } from "./util";

// L: largo entre cadera y hombro, h: patas, r: grosor del cuerpo, c: radio de la cabeza, k: escala en escena
const ESP = {
  gato: { L: 130, h: 72, r: 42, c: 54, pata: 24, k: 1.25 },
  perro: { L: 150, h: 96, r: 46, c: 56, pata: 28, k: 1.3 },
  conejo: { L: 78, h: 40, r: 44, c: 50, pata: 24, k: 1.15 },
  raton: { L: 74, h: 26, r: 34, c: 40, pata: 15, k: 1.0 },
  vaca: { L: 220, h: 128, r: 78, c: 66, pata: 38, k: 1.35 },
  pajaro: { L: 60, h: 46, r: 46, c: 40, pata: 8, k: 1.2 },
  pez: { L: 90, h: 0, r: 58, c: 50, pata: 0, k: 1.35 },
  otro: { L: 90, h: 0, r: 90, c: 90, pata: 0, k: 1.35 },
};
export const esAnimal = (e) => Boolean(e && e !== "persona" && ESP[e]);
export const medidaAnimal = (e) => ESP[e] ?? ESP.otro;
const S = Math.sin;

export const poseAnimal = (especie, nombre, t) => {
  const m = medidaAnimal(especie);
  const { L, h, r, c } = m;
  const y = -(h + r * 0.75);
  // de pie: cadera, hombro, cabeza y pies (delantera cerca/lejos, trasera cerca/lejos)
  const q = {
    hx: -L / 2, hy: y, sx: L / 2, sy: y, cx: L / 2 + c * 0.75, cy: y - c * 0.95 + S(t * 2) * 2, ca: 0,
    d1: L / 2 + 6, d1y: 0, d2: L / 2 - 14, d2y: 0, t1: -L / 2 + 4, t1y: 0, t2: -L / 2 - 16, t2y: 0,
    co: 40 + S(t * 3) * 14, anca: 0, ojo: 1, alza: 0, ala: 0.1, gx: 0, tum: 0, sen: 0,
  };
  const paso = (v, a) => {
    q.d1 += S(t * v) * a; q.d2 -= S(t * v) * a; q.t1 -= S(t * v) * a; q.t2 += S(t * v) * a;
    q.d1y = -Math.max(0, S(t * v + 1.6)) * a * 0.5; q.d2y = -Math.max(0, -S(t * v + 1.6)) * a * 0.5;
    q.t1y = -Math.max(0, -S(t * v + 1.6)) * a * 0.5; q.t2y = -Math.max(0, S(t * v + 1.6)) * a * 0.5;
  };
  const p = { teclear: "sentado", sostener: "sentado", meditar: "sentado", abrazar: "frotar", celebrar: "saltar", brazos_arriba: "saltar", ejercitar: "saltar", caido: "acostado", saludar: "hablar", invitar: "hablar", aplaudir: "saltar", bailar: "saltar", grabar: "sentado", leer: "sentado", escuchar: "pensar", empujar: "frotar", estirarse: "olfatear", encogerse: "pensar" }[nombre] ?? nombre;
  if (especie === "pajaro" || especie === "pez" || especie === "otro") {
    const vuela = ["caminar", "correr", "saltar"].includes(p);
    if (especie === "pez") { q.alza = 260 + S(t * 2) * 22; q.co = S(t * (vuela ? 14 : 6)) * 24; q.ca = S(t * 2) * 4; }
    else if (especie === "pajaro") { q.alza = vuela ? 330 + S(t * 6) * 18 : 0; q.ala = vuela ? 0.5 + 0.5 * S(t * 22) : 0.05; }
    else { q.alza = vuela ? Math.abs(S(t * 7)) * 46 : 6 + S(t * 2.4) * 6; q.ca = S(t * (vuela ? 7 : 2)) * (vuela ? 7 : 3); }
    if (p === "frotar") { q.gx = S(t * 5) * 14; q.ca = 10 + S(t * 5) * 6; q.ojo = 0; }
    if (p === "consumir" || p === "olfatear") { q.cy += c * 0.8; q.ca = 26 + S(t * 9) * 8; }
    if (p === "acostado") { q.ojo = 0; q.alza = especie === "pez" ? 120 : 0; }
    return q;
  }
  if (p === "caminar") { paso(8, h * 0.42); q.cy += Math.abs(S(t * 8)) * 4; }
  if (p === "correr") { paso(15, h * 0.85 + 14); q.alza = Math.abs(S(t * 15)) * 22; q.hy += S(t * 15) * 9; q.sy -= S(t * 15) * 9; q.co = -8 + S(t * 15) * 12; q.cx += 12; q.cy += 16; }
  if (p === "sentado") { Object.assign(q, { hx: -L * 0.3, hy: -r * 0.92, sx: L * 0.16, sy: -(h + r * 1.45), d1: L * 0.24, d2: L * 0.12, t1: L * 0.02, t2: -L * 0.05, anca: 1, sen: 1, co: -62 + S(t * 2.4) * 12 }); q.cx = q.sx + c * 0.42; q.cy = q.sy - c * 1.02 + S(t * 2) * 2; }
  if (p === "acostado") { Object.assign(q, { hx: -L * 0.42, hy: -r * 0.86, sx: L * 0.42, sy: -r * 0.86, d1: L * 0.62, d2: L * 0.5, t1: -L * 0.1, t2: -L * 0.16, anca: 0.9, ojo: 0, co: -78, ca: 6 }); q.cx = L * 0.42 + c * 0.7; q.cy = -c * 0.98 + S(t * 1.6) * 2.5; }
  if (p === "frotar") { const u = S(t * 4.6); Object.assign(q, { gx: u * 15, co: 82 + S(t * 16) * 5, ojo: 0, ca: 12 + u * 10 }); q.cx += 8; q.cy += 4 + u * 7; q.d1 -= u * 8; q.sy -= 3; }
  if (p === "saltar") { const u = Math.abs(S(t * 6)); q.alza = u * 78; q.d1 += 26 * u; q.d2 += 20 * u; q.t1 -= 26 * u; q.t2 -= 20 * u; q.d1y = q.d2y = -26 * u; q.t1y = q.t2y = -8 * u; q.sy -= 12 * u; q.cy -= 14 * u; q.co = 66; }
  if (p === "consumir" || p === "olfatear") { const v = p === "consumir" ? 10 : 6; q.sy += h * 0.24; q.cx += c * 0.32; q.cy = -c * 0.98 + S(t * v) * 6; q.ca = 22 + S(t * v) * 5; q.co = 28; }
  if (p === "abatido" || p === "agobiado") { q.cy += c * 0.7; q.ca = 16; q.co = -58; if (p === "agobiado") { q.gx = S(t * 34) * 3; q.hy -= 10; } }
  if (p === "senalar" || p === "hablar") { q.d1 += 32; q.d1y = -h * 0.55 - S(t * 6) * 8; q.ca = -5 + S(t * 4) * 4; }
  if (p === "pensar") q.ca = -14 + S(t * 1.6) * 4;
  return q;
};

const RAD = Math.PI / 180;
// Puntos con nombre para resaltes, partículas y rastros
export const zonaAnimal = (especie, q, zona) => {
  const { r, c, L } = medidaAnimal(especie);
  if (especie === "otro") return { cabeza: [0, -150], mejilla: [40, -110], pecho: [30, -80], estomago: [0, -70], mano: [70, -70], espalda: [-60, -100], pies: [0, -14], cola: [-80, -60] }[zona] ?? [0, -110];
  if (especie === "pez") return { mejilla: [L * 0.5, -r * 0.8], cola: [-L - 30, -r], espalda: [0, -r * 1.9], estomago: [0, -r * 0.3] }[zona] ?? [L * 0.45, -r * 1.1];
  const gira = (x, y) => [q.cx + (x * Math.cos(q.ca * RAD) - y * Math.sin(q.ca * RAD)) * c, q.cy + (x * Math.sin(q.ca * RAD) + y * Math.cos(q.ca * RAD)) * c];
  return {
    cabeza: gira(0, -0.6), mejilla: gira(-0.1, 0.42), pecho: [q.sx + r * 0.5, q.sy + r * 0.5], estomago: [(q.hx + q.sx) / 2, (q.hy + q.sy) / 2 + r * 0.5], mano: [q.d1, q.d1y - 8],
    espalda: [(q.hx + q.sx) / 2, (q.hy + q.sy) / 2 - r * 0.8], pies: [q.t1, q.t1y - 6], cola: [q.hx - r * 1.4, q.hy - r * 0.9],
  }[zona] ?? [q.cx, q.cy];
};
export const cabezaAnimal = (especie, q) => (especie === "otro" ? [0, -105 - q.alza] : especie === "pez" ? [40, -58 - q.alza] : [q.cx + q.gx, q.cy - q.alza]);

// ---------- cabezas ----------
const Ojos = ({ xs, y, ap, expr, editorial, r = 0.17 }) => xs.map((x) => (editorial || ap < 0.3 || expr === "feliz" || expr === "dormido" ? (
  <path key={x} d={`M${x - r * 0.8},${y + (expr === "feliz" ? 0.04 : 0)} q${r * 0.8},${expr === "feliz" && ap > 0.3 ? -0.17 : 0.13} ${r * 1.6},0`} stroke="#241826" strokeWidth={editorial ? 0.055 : 0.075} fill="none" strokeLinecap="round" opacity={editorial ? 0.75 : 1} />
) : (
  <g key={x}><ellipse cx={x} cy={y} rx={r} ry={r * (expr === "sorprendido" || expr === "estresado" ? 1.3 : 1.12)} fill="#fff" /><ellipse cx={x + 0.03} cy={y} rx={r * 0.55} ry={r * 0.85} fill="#241826" /><circle cx={x + 0.075} cy={y - 0.07} r={0.035} fill="#fff" />{(expr === "cansado" || expr === "triste") && <path d={`M${x - r},${y - r * 0.5} h${r * 2} v${-r} h${-r * 2} z`} fill="#000" opacity={0.14} />}</g>
)));
const Boca = ({ x, y, abre }) => <><path d={`M${x - 0.15},${y} q0.075,0.11 0.15,0 q0.075,0.11 0.15,0`} stroke="#5b2230" strokeWidth={0.05} fill="none" strokeLinecap="round" />{abre > 0.14 && <ellipse cx={x} cy={y + 0.12} rx={0.09} ry={0.04 + abre * 0.12} fill="#8a2f42" />}</>;
const Cabeza = ({ especie, f, ap, expr, boca, editorial, t }) => {
  const c = f.piel, o = f.pelo, cl2 = claro(c, 0.55), guino = t % 3.4 > 3.28 ? 0 : 1;
  const ojos = <Ojos xs={[0.08, 0.58]} y={-0.06} ap={ap * guino} expr={expr} editorial={editorial} />;
  const abre = boca;
  if (especie === "gato") return (
    <g>
      <path d="M-0.86,-0.42 L-0.74,-1.36 L-0.12,-0.9 Z" fill={c} /><path d="M-0.72,-0.62 L-0.66,-1.12 L-0.32,-0.86 Z" fill="#f2a3a8" opacity={0.75} />
      <path d="M0.24,-0.92 L0.84,-1.34 L0.9,-0.4 Z" fill={c} /><path d="M0.4,-0.88 L0.76,-1.12 L0.78,-0.6 Z" fill="#f2a3a8" opacity={0.75} />
      <ellipse rx={1.04} ry={0.94} fill={c} />
      {[-0.2, 0.02, 0.24].map((x, i) => <path key={x} d={`M${x + 0.12},-0.9 q0.02,0.16 0.02,${i === 1 ? 0.34 : 0.24}`} stroke={o} strokeWidth={0.1} strokeLinecap="round" fill="none" />)}
      <path d="M-1.0,0.06 h0.3 M-0.96,0.28 h0.26" stroke={o} strokeWidth={0.09} strokeLinecap="round" />
      <ellipse cx={0.36} cy={0.44} rx={0.46} ry={0.32} fill={cl2} />{ojos}
      <path d="M0.27,0.24 h0.2 l-0.1,0.12 z" fill="#e8707a" stroke="#e8707a" strokeWidth={0.04} strokeLinejoin="round" /><Boca x={0.37} y={0.42} abre={abre} />
      <path d="M0.76,0.36 l0.5,-0.08 M0.76,0.46 l0.5,0.08 M-0.02,0.4 l-0.44,-0.04 M-0.02,0.5 l-0.42,0.1" stroke="#fff" strokeWidth={0.035} strokeLinecap="round" opacity={0.9} />
    </g>
  );
  if (especie === "perro") return (
    <g>
      <ellipse rx={0.98} ry={0.92} fill={c} /><ellipse cx={0.62} cy={0.36} rx={0.62} ry={0.38} fill={cl2} />{ojos}
      <ellipse cx={1.08} cy={0.18} rx={0.17} ry={0.13} fill="#2a1a22" /><path d="M1.06,0.3 q-0.02,0.22 -0.36,0.22" stroke="#5b2230" strokeWidth={0.05} fill="none" strokeLinecap="round" />
      {(abre > 0.14 || expr === "feliz") && <path d="M0.62,0.54 q0.02,0.34 0.18,0.34 q0.16,0 0.14,-0.36 z" fill="#ef7d8e" />}
      <path d="M-0.62,-0.78 C-1.3,-0.72 -1.32,0.3 -1.0,0.62 C-0.66,0.66 -0.5,0 -0.36,-0.62 Z" fill={o} />
    </g>
  );
  if (especie === "conejo") return (
    <g>
      {[[-0.36, -14], [0.16, 8]].map(([x, a]) => <g key={x} transform={`rotate(${a + S(t * 3) * 3},${x},-0.7)`}><ellipse cx={x} cy={-1.52} rx={0.24} ry={0.92} fill={c} /><ellipse cx={x} cy={-1.5} rx={0.12} ry={0.68} fill="#f2a3a8" opacity={0.8} /></g>)}
      <ellipse rx={0.98} ry={0.92} fill={c} /><ellipse cx={0.42} cy={0.42} rx={0.44} ry={0.32} fill={cl2} />{ojos}<path d="M0.36,0.24 h0.18 l-0.09,0.11 z" fill="#e8707a" /><Boca x={0.45} y={0.4} abre={abre} /><rect x={0.39} y={0.47} width={0.13} height={0.13} rx={0.03} fill="#fff" />
    </g>
  );
  if (especie === "raton") return (
    <g>
      {[[-0.62, -0.78], [0.32, -0.9]].map(([x, y]) => <g key={x}><circle cx={x} cy={y} r={0.52} fill={c} /><circle cx={x} cy={y} r={0.34} fill="#f2a3a8" opacity={0.8} /></g>)}
      <path d="M-0.92,-0.1 C-0.9,-1.05 0.6,-1.0 1.36,0.36 C1.0,0.92 -0.9,1.1 -0.92,-0.1 Z" fill={c} />{ojos}<circle cx={1.34} cy={0.36} r={0.13} fill="#e8707a" />
      <path d="M0.95,0.5 l0.36,0.22 M0.9,0.56 l0.22,0.34" stroke="#fff" strokeWidth={0.04} strokeLinecap="round" />
    </g>
  );
  return (
    <g>
      <path d="M-0.5,-0.8 q-0.24,-0.46 0,-0.62 M0.34,-0.84 q0.28,-0.42 0.06,-0.62" stroke="#e9dcc0" strokeWidth={0.18} fill="none" strokeLinecap="round" /><ellipse cx={-0.98} cy={-0.4} rx={0.38} ry={0.2} fill={o} transform="rotate(18,-0.98,-0.4)" />
      <path d="M-0.82,-0.5 C-0.6,-1.05 0.6,-1.05 0.82,-0.46 L0.98,0.4 C0.9,0.9 -0.3,0.9 -0.56,0.4 Z" fill={c} /><path d="M-0.8,-0.5 C-0.6,-1.0 -0.2,-1 0,-0.94 C0,-0.4 -0.3,-0.1 -0.68,0 Z" fill={o} />
      <ellipse cx={0.42} cy={0.6} rx={0.66} ry={0.4} fill="#f3b6b4" /><ellipse cx={0.24} cy={0.52} rx={0.07} ry={0.1} fill="#a85a62" /><ellipse cx={0.62} cy={0.52} rx={0.07} ry={0.1} fill="#a85a62" />{ojos}<Boca x={0.44} y={0.74} abre={abre} />
    </g>
  );
};

const Pata = ({ de, a, w, c, garra }) => <g><path d={`M${de[0]},${de[1]} Q${(de[0] + a[0]) / 2 - w * 0.35},${(de[1] + a[1]) / 2} ${a[0]},${a[1] - w * 0.45}`} stroke={c} strokeWidth={w} fill="none" strokeLinecap="round" /><ellipse cx={a[0] + w * 0.22} cy={a[1] - w * 0.32} rx={w * 0.68} ry={w * 0.36} fill={garra} /></g>;
const Cuadrupedo = ({ f, q, expr, boca, editorial, t, id }) => {
  const e = f.especie, m = medidaAnimal(e), { r, c, pata } = m;
  const col = f.piel, osc = oscuro(col, 0.22), garra = e === "vaca" ? "#4a3a3a" : claro(col, 0.45);
  const [hx, hy, sx, sy] = [q.hx, q.hy, q.sx, q.sy];
  const cola = () => {
    if (e === "conejo") return <circle cx={hx - r * 0.95} cy={hy - 6} r={17} fill={claro(col, 0.65)} />;
    const l = { gato: 118, perro: 78, raton: 120, vaca: 120 }[e], w = { gato: 20, perro: 22, raton: 8, vaca: 10 }[e];
    const a = (e === "vaca" ? -58 : q.co) * RAD, b = a + (e === "perro" ? 0.3 : 0.9) + S(t * 3.2) * 0.22;
    const p0 = [hx - r * 0.7, hy - r * 0.2], p1 = [p0[0] - Math.cos(a) * l * 0.55, p0[1] - S(a) * l * 0.55], p2 = [p1[0] - Math.cos(b) * l * 0.6, Math.min(-8, p1[1] - S(b) * l * 0.6)];
    return <><path d={`M${p0} Q${p1} ${p2}`} stroke={e === "raton" ? "#e8a0a0" : col} strokeWidth={w} fill="none" strokeLinecap="round" />{(e === "gato" || e === "vaca") && <circle cx={p2[0]} cy={p2[1]} r={w * (e === "vaca" ? 1.5 : 0.52)} fill={f.pelo} />}</>;
  };
  const ang = Math.atan2(sy - hy, sx - hx) / RAD, largo = Math.hypot(sx - hx, sy - hy);
  return (
    <g transform={`translate(${q.gx},${-q.alza})`}>
      {cola()}
      <Pata de={[sx - 8, sy]} a={[q.d2, q.d2y]} w={pata} c={osc} garra={oscuro(garra, 0.2)} /><Pata de={[hx - 4, hy]} a={[q.t2, q.t2y]} w={pata} c={osc} garra={oscuro(garra, 0.2)} />
      <g transform={`translate(${hx},${hy}) rotate(${ang})`}>
        <clipPath id={`cu-${id}`}><rect x={-r} y={-r} width={largo + 2 * r} height={2 * r} rx={r} /></clipPath>
        <g clipPath={`url(#cu-${id})`}>
          <rect x={-r} y={-r} width={largo + 2 * r} height={2 * r} fill={col} /><ellipse cx={largo * 0.6} cy={r * 0.98} rx={largo * 0.8} ry={r * 0.55} fill={claro(col, 0.45)} opacity={0.8} />
          {e === "gato" && [0.08, 0.36, 0.64].map((u) => <path key={u} d={`M${largo * u},${-r} q12,${r * 0.5} 0,${r * 0.95}`} stroke={f.pelo} strokeWidth={11} fill="none" strokeLinecap="round" opacity={0.85} />)}
          {e === "vaca" && [[0.05, -0.3, 44], [0.5, -0.55, 52], [0.8, 0.3, 34]].map(([u, v, k]) => <ellipse key={u} cx={largo * u} cy={r * v} rx={k} ry={k * 0.72} fill={f.pelo} />)}
          {e === "perro" && <ellipse cx={largo * 0.2} cy={-r * 0.7} rx={52} ry={32} fill={f.pelo} />}
        </g>
      </g>
      <g opacity={q.anca}><ellipse cx={hx + r * 0.3} cy={-r * 0.72} rx={r * 0.86} ry={r * 0.74} fill={col} /><path d={`M${hx - r * 0.3},${-r * 1.1} q${r * 0.7},-${r * 0.5} ${r * 1.2},${r * 0.3}`} stroke={osc} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.6} /></g>
      <Pata de={[hx + 6, hy]} a={[q.t1, q.t1y]} w={pata * 1.06} c={col} garra={garra} /><Pata de={[sx + 4, sy]} a={[q.d1, q.d1y]} w={pata * 1.06} c={col} garra={garra} />
      <path d={`M${sx + 2},${sy - 4} L${q.cx - c * 0.2},${q.cy + c * 0.2}`} stroke={col} strokeWidth={r * 1.35} strokeLinecap="round" />
      {e !== "raton" && <path d={`M${q.cx - c * 0.72},${q.cy + c * 0.72} q${c * 0.5},${c * 0.52} ${c * 1.05},${c * 0.12}`} stroke={f.ropa} strokeWidth={13} fill="none" strokeLinecap="round" />}
      <g transform={`translate(${q.cx},${q.cy}) rotate(${q.ca}) scale(${c})`}><Cabeza especie={e} f={f} ap={q.ojo} expr={expr} boca={boca} editorial={editorial} t={t} /></g>
    </g>
  );
};
const Pajaro = ({ f, q, expr, editorial }) => (
  <g transform={`translate(${q.gx},${-q.alza}) `}>
    {q.alza < 100 && <path d="M-6,-44 V-4 h14 M14,-44 V-4 h14" stroke="#e0913a" strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    <path d="M-52,-92 L-122,-74 L-112,-104 Z" fill={f.pelo} /><path d="M-66,-88 C-60,-150 4,-150 34,-128 C70,-100 50,-38 0,-38 C-40,-38 -62,-58 -66,-88 Z" fill={f.piel} /><path d="M-20,-46 C10,-34 48,-60 44,-100 C20,-80 -10,-70 -20,-46 Z" fill={claro(f.piel, 0.55)} />
    <g transform={`translate(${q.cx - 24},${-142 + (q.ca > 20 ? 44 : 0)}) rotate(${q.ca}) scale(40)`}><path d="M0.8,-0.06 L1.6,0.2 L0.8,0.42 Z" fill="#f5a623" /><circle r={1} fill={f.piel} /><Ojos xs={[0.42]} y={-0.12} ap={q.ojo} expr={expr} editorial={editorial} r={0.22} /></g>
    <path d="M-30,-116 C0,-132 24,-110 10,-84 C-6,-60 -50,-64 -74,-70 C-50,-84 -44,-100 -30,-116 Z" fill={f.pelo} transform={`rotate(${q.ala * 95},-10,-108)`} />
  </g>
);
const Pez = ({ f, q, expr, boca, editorial, id }) => (
  <g transform={`translate(${q.gx},${-q.alza - 58}) rotate(${q.ca})`}>
    <path d="M-78,0 L-142,-52 Q-122,0 -142,52 Z" fill={f.pelo} transform={`skewY(${q.co})`} /><path d="M-30,-48 Q0,-104 44,-46 Z" fill={f.pelo} />
    <clipPath id={`pz-${id}`}><path d="M-92,0 C-60,-76 60,-76 104,0 C60,76 -60,76 -92,0 Z" /></clipPath>
    <g clipPath={`url(#pz-${id})`}><rect x={-100} y={-80} width={210} height={160} fill={f.piel} /><ellipse cx={20} cy={52} rx={90} ry={34} fill={claro(f.piel, 0.55)} />{[-44, -4].map((x) => <path key={x} d={`M${x},-80 q18,80 0,160`} stroke={f.pelo} strokeWidth={16} fill="none" />)}</g>
    <g transform="translate(40,-8) scale(54)"><Ojos xs={[0.42]} y={-0.1} ap={q.ojo} expr={expr} editorial={editorial} r={0.2} /><path d="M0.84,0.3 q-0.12,0.14 -0.28,0.08" stroke="#5b2230" strokeWidth={0.06} fill="none" strokeLinecap="round" />{boca > 0.2 && <ellipse cx={0.92} cy={0.24} rx={0.08} ry={0.1} fill="#5b2230" />}</g>
    <path d="M0,10 q-14,34 -40,30 q8,-22 10,-40 Z" fill={f.pelo} transform={`rotate(${q.co * 0.6})`} />
  </g>
);
export const Animal = (p) => {
  // los animales tienen menos gestos: cada expresión nueva cae en la más cercana
  const expr = { risa: "feliz", enamorado: "feliz", picaro: "feliz", asustado: "sorprendido", confundido: "neutro", asqueado: "triste" }[p.expr] ?? p.expr;
  const { f, q, lado, estilo, id } = p, k = medidaAnimal(f.especie).k;
  const r = { ...p, boca: p.habla || expr === "hablando" ? p.boca : 0, expr, editorial: estilo === "editorial", id };
  return (
    <g transform={`scale(${lado * k},${k})`}>
      {f.especie === "pajaro" ? <Pajaro {...r} /> : f.especie === "pez" ? <Pez {...r} /> : f.especie !== "otro" ? <Cuadrupedo {...r} /> : (
        // Sujeto sin dibujo propio: su emoji, grande y animado
        <g transform={`translate(${q.gx},${-q.alza}) rotate(${q.ca})`}>{f.emoji ? <text y={-92} fontSize={176} textAnchor="middle" dominantBaseline="central" fontFamily={'"Segoe UI Emoji","Noto Color Emoji",sans-serif'} transform={`scale(${-1},1)`}>{f.emoji}</text> : <><ellipse cy={-90} rx={84} ry={88} fill={f.piel} /><g transform="translate(0,-96) scale(80)"><Ojos xs={[0.05, 0.5]} y={-0.1} ap={q.ojo} expr={expr} editorial={r.editorial} /></g></>}</g>
      )}
    </g>
  );
};
