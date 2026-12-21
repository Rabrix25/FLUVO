import React from "react";
import { Plantilla, Ctx, seg, eo, eob, lerp, arco } from "./util";
import { Jugador, BalonBas, Sombra, AroAtras, AroFrente, Multitud, Pose } from "./dibujos";

const Arena: React.FC<{ t: number }> = ({ t }) => (
  <g>
    <defs>
      <linearGradient id="bfondo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#140b2e" /><stop offset="1" stopColor="#3b1c6b" /></linearGradient>
    </defs>
    <rect width={1080} height={1920} fill="url(#bfondo)" />
    {[200, 540, 880].map((x, i) => <polygon key={x} points={`${x - 30},0 ${x + 30},0 ${x + 200},1300 ${x - 200},1300`} fill="#ffd9a0" opacity={0.06 + 0.03 * Math.sin(t * 2 + i)} />)}
    <Multitud x0={-20} x1={1100} y={1150} filas={4} t={t} salta={0.5} />
    <rect x={-50} y={1460} width={1200} height={600} fill="#b9772e" />
    {Array.from({ length: 7 }).map((_, i) => <line key={i} x1={-50} y1={1460 + i * 70} x2={1150} y2={1460 + i * 70} stroke="#9a5f20" strokeWidth={3} />)}
    <rect x={-50} y={1456} width={1200} height={8} fill="#fff" opacity={0.7} />
  </g>
);

const C = 3.8;
const tiro: Plantilla = {
  camara: "push",
  impactos: [2.0, 5.8, 9.6, 13.4, 17.2, 21],
  fondo: "#140b2e",
  mundo: ({ t }: Ctx) => {
    const tl = t % C, suelo = 1500, hoop = { x: 800, y: 880 };
    const salto = 150 * Math.sin(Math.PI * seg(tl, 0.7, 1.5));
    const crouch = seg(tl, 0.3, 0.7) * (1 - seg(tl, 0.7, 0.8));
    const sacude = tl < 1.1 ? 0 : seg(tl, 1.1, 1.4);
    const pose: Pose = { lean: crouch * 14, pI: -crouch * 30, pD: crouch * 30, bI: lerp(90, 150, sacude), bD: lerp(95, 170, sacude), salto };
    const px = 300;
    const start = { x: px + 70, y: suelo - 300 };
    const u = seg(tl, 1.15, 2.0);
    let bx = start.x, by = start.y - salto, rot = 0;
    if (tl >= 1.15) { const p = arco({ x: px + 70, y: suelo - 300 - 150 }, hoop, 280, eo(u)); bx = p.x; by = p.y; rot = u * 500; }
    if (tl > 2.0) { const dt = tl - 2.0; bx = hoop.x; by = hoop.y + 20 + dt * 400 * dt + dt * 120; if (by > suelo - 40) { by = suelo - 40 - Math.abs(Math.sin((dt - 0.7) * 6)) * 80 * Math.exp(-dt); } }
    const sway = tl > 2.0 ? Math.exp(-(tl - 2.0) * 2.5) * Math.sin((tl - 2.0) * 22) : 0;
    const ts = tl > 2.1 ? eob(seg(tl, 2.1, 2.5)) : 0;
    return (
      <g>
        <Arena t={t} />
        <AroAtras x={hoop.x} y={hoop.y} />
        <Sombra x={px} y={suelo + 6} w={58} o={0.3} />
        <Jugador x={px} y={suelo} s={1.55} pose={pose} camisa="#ffb703" short="#8338ec" num="23" />
        {tl < 2.0 ? <BalonBas x={bx} y={by} r={34} rot={rot} /> : null}
        <AroFrente x={hoop.x} y={hoop.y} sway={sway} />
        {tl >= 2.0 ? <BalonBas x={bx} y={by} r={34} rot={rot} /> : null}
        <g transform={`translate(500 1180) scale(${ts})`} opacity={Math.min(1, ts)}>
          <text textAnchor="middle" fontSize={190} fontWeight={900} fill="#ffe14d" stroke="#4a1d96" strokeWidth={12} paintOrder="stroke" fontFamily="Inter, Segoe UI, sans-serif">+3</text>
        </g>
      </g>
    );
  },
};

const cancha: Plantilla = {
  camara: "pull",
  fondo: "#b9772e",
  mundo: ({ t }: Ctx) => {
    const J = [0, 1, 2, 3].map((i) => ({ x: 540 + Math.cos(t * 0.9 + i * 1.6) * (180 + i * 60), y: 1130 + Math.sin(t * 0.9 + i * 1.6) * (260 - i * 20) }));
    const h = J[Math.floor(t / 1.2) % 4], bote = Math.abs(Math.sin(t * 7));
    return (
      <g>
        <rect width={1080} height={1920} fill="#c9843a" />
        {Array.from({ length: 12 }).map((_, i) => <rect key={i} x={i * 90} y={0} width={45} height={1920} fill="#bd7a33" />)}
        <rect x={80} y={640} width={920} height={1000} fill="none" stroke="#fff" strokeWidth={9} />
        <line x1={80} y1={1140} x2={1000} y2={1140} stroke="#fff" strokeWidth={9} />
        <circle cx={540} cy={1140} r={120} fill="none" stroke="#fff" strokeWidth={9} />
        <rect x={360} y={640} width={360} height={300} fill="#7b2fbf" opacity={0.55} stroke="#fff" strokeWidth={9} />
        <path d="M200,640 Q540,1060 880,640" fill="none" stroke="#fff" strokeWidth={9} />
        <circle cx={540} cy={700} r={26} fill="none" stroke="#ff5a1f" strokeWidth={9} />
        {J.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={36} fill={i % 2 ? "#ffb703" : "#8338ec"} stroke="#fff" strokeWidth={6} />)}
        <BalonBas x={h.x + 30} y={h.y + 20 - bote * 24} r={24 + bote * 4} rot={t * 300} />
      </g>
    );
  },
};

export const BALONCESTO: Record<string, Plantilla> = { tiro, cancha };
