import React from "react";
import { Plantilla, Ctx, seg, eo, eio, eob, lerp, arco } from "./util";
import { Jugador, BalonFut, Sombra, Porteria, Multitud, Pose } from "./dibujos";

const Cielo: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <defs>
      <linearGradient id="fcielo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#070d24" /><stop offset="1" stopColor="#173a73" /></linearGradient>
    </defs>
    <rect width={1080} height={1920} fill="url(#fcielo)" />
    {[170, 540, 910].map((x, i) => (
      <g key={x}>
        <polygon points={`${x - 120},1020 ${x + 120},1020 ${x + 40},0 ${x - 40},0`} fill="#fff7c2" opacity={0.07 + 0.03 * Math.sin(t * 2 + i)} />
        <circle cx={x} cy={150} r={46} fill="#fffbe0" opacity={0.95} />
      </g>
    ))}
  </g>
);

const Cesped: React.FC<{ y: number }> = ({ y }) => (
  <g>
    <rect x={-100} y={y} width={1300} height={700} fill="#1f8f3a" />
    {Array.from({ length: 9 }).map((_, i) => (
      <rect key={i} x={-100 + i * 150} y={y} width={75} height={700} fill="#27a845" opacity={0.7} />
    ))}
    <rect x={-100} y={y} width={1300} height={8} fill="#fff" opacity={0.8} />
  </g>
);

const C_GOL = 3.8;
const gol: Plantilla = {
  camara: "push",
  impactos: [2.0, 5.8, 9.6, 13.4, 17.2, 21],
  fondo: "#070d24",
  mundo: ({ t }: Ctx) => {
    const tl = t % C_GOL, suelo = 1480;
    const corre = seg(tl, 0, 1.0), px = lerp(120, 360, eio(corre));
    const run = tl < 1.0 ? Math.sin(tl * 15) : 0;
    const ku = seg(tl, 0.95, 1.2);
    const pose: Pose = tl < 1.0
      ? { lean: 8, pI: run * 45, pD: -run * 45, bI: -run * 40, bD: run * 40 }
      : { lean: lerp(8, -6, ku), pD: lerp(-55, 75, eo(ku)), pI: -10, bI: 30, bD: -40 };
    const A = { x: 450, y: suelo - 26 }, B = { x: 930, y: suelo - 170 };
    const u = seg(tl, 1.1, 2.0);
    let bx = A.x, by = A.y, rot = 0;
    if (tl >= 1.1) { const p = arco(A, B, 380, eo(u)); bx = p.x; by = p.y; rot = u * 900; }
    if (tl > 2.0) { const dt = tl - 2.0; bx = B.x - Math.min(dt * 60, 40); by = B.y + Math.min(dt * dt * 380, 150); rot += dt * 200; }
    const rip = tl > 2.0 ? Math.exp(-(tl - 2.0) * 3) * Math.sin((tl - 2.0) * 28) : 0;
    const gs = tl > 2.05 ? eob(seg(tl, 2.05, 2.4)) : 0;
    return (
      <g>
        <Cielo t={t} />
        <Multitud x0={-20} x1={1100} y={1180} filas={3} t={t} salta={tl > 2.0 ? 2 : 0.6} />
        <Cesped y={suelo} />
        <Porteria x={800} y={suelo} w={230} h={250} ripple={rip} />
        <Sombra x={px} y={suelo + 6} w={58} />
        <Jugador x={px} y={suelo} s={1.55} pose={pose} camisa="#e63946" short="#f1f1f1" num="10" />
        <Sombra x={bx} y={suelo + 8} w={26 - (suelo - by) / 40} o={0.3} />
        <BalonFut x={bx} y={by} r={26} rot={rot} />
        <g transform={`translate(540 880) scale(${gs})`} opacity={Math.min(1, gs)}>
          <text textAnchor="middle" fontSize={170} fontWeight={900} fill="#ffe14d" stroke="#7a3b00" strokeWidth={10} paintOrder="stroke" fontFamily="Inter, Segoe UI, sans-serif">¡GOL!</text>
        </g>
      </g>
    );
  },
};

const estadio: Plantilla = {
  camara: "panDer",
  fondo: "#070d24",
  mundo: ({ t }: Ctx) => {
    const bote = Math.abs(Math.sin(t * 3.2)), by = 1440 - bote * 330;
    return (
      <g>
        <Cielo t={t} />
        <Multitud x0={-60} x1={1140} y={1330} filas={5} t={t} />
        <Multitud x0={-40} x1={1120} y={1180} filas={4} t={t + 1} />
        <Cesped y={1460} />
        <Sombra x={540} y={1500} w={60 - bote * 20} o={0.4 - bote * 0.2} />
        <BalonFut x={540} y={by} r={60} rot={t * 300} />
      </g>
    );
  },
};

const tactica: Plantilla = {
  camara: "pull",
  fondo: "#14602b",
  mundo: ({ t }: Ctx) => {
    const P = [{ x: 250, y: 1350 }, { x: 560, y: 900 }, { x: 850, y: 1250 }, { x: 600, y: 1520 }];
    const orden = [0, 1, 2, 3, 1, 2];
    const T = 0.9, k = Math.floor(t / T) % orden.length, u = eio((t % T) / T);
    const a = P[orden[k]], b = P[orden[(k + 1) % orden.length]];
    const bx = lerp(a.x, b.x, u), by = lerp(a.y, b.y, u);
    return (
      <g>
        <rect width={1080} height={1920} fill="#1b7a37" />
        {Array.from({ length: 8 }).map((_, i) => <rect key={i} x={0} y={i * 240} width={1080} height={120} fill="#208a3f" />)}
        <rect x={60} y={620} width={960} height={1000} fill="none" stroke="#fff" strokeWidth={8} opacity={0.85} />
        <line x1={60} y1={1120} x2={1020} y2={1120} stroke="#fff" strokeWidth={8} opacity={0.85} />
        <circle cx={540} cy={1120} r={120} fill="none" stroke="#fff" strokeWidth={8} opacity={0.85} />
        <rect x={290} y={620} width={500} height={170} fill="none" stroke="#fff" strokeWidth={8} opacity={0.85} />
        <rect x={290} y={1450} width={500} height={170} fill="none" stroke="#fff" strokeWidth={8} opacity={0.85} />
        {[0, 1, 2].map((i) => (
          <circle key={"r" + i} cx={300 + i * 250 + Math.sin(t * 1.4 + i) * 50} cy={1000 + (i % 2) * 260 + Math.cos(t * 1.1 + i) * 40} r={30} fill="#e63946" stroke="#fff" strokeWidth={5} />
        ))}
        {P.map((p, i) => <line key={"l" + i} x1={p.x} y1={p.y} x2={P[(i + 1) % 4].x} y2={P[(i + 1) % 4].y} stroke="#fff" strokeWidth={5} strokeDasharray="14 16" opacity={0.5} />)}
        {P.map((p, i) => <circle key={"p" + i} cx={p.x} cy={p.y} r={34} fill="#2c6bff" stroke="#fff" strokeWidth={6} />)}
        <BalonFut x={bx} y={by - Math.sin(u * Math.PI) * 30} r={24} rot={t * 400} />
      </g>
    );
  },
};

export const FUTBOL: Record<string, Plantilla> = { gol, estadio, tactica };
