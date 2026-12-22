import React from "react";
import { Plantilla, Ctx, seg, eio, lerp, mezcla, rnd } from "./util";
import { Ballena, Orca, Pez, Burbujas, Rayos } from "./dibujos";

const Agua: React.FC<{ a: string; b: string }> = ({ a, b }) => {
  const id = "oagua" + a.slice(1) + b.slice(1);
  return (
    <g>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
      <rect width={1080} height={1920} fill={`url(#${id})`} />
    </g>
  );
};

const ballenas: Plantilla = {
  camara: "pull",
  fondo: "#0a3a7a",
  mundo: ({ t }: Ctx) => (
    <g>
      <Agua a="#0b4f9c" b="#03122e" />
      <Rayos t={t} />
      {[0, 1].map((i) => {
        const x = lerp(-420, 1500, ((t * 0.07 + i * 0.5) % 1)), y = 900 + i * 420 + Math.sin(t + i) * 30;
        return <Ballena key={i} x={x} y={y} s={1.05 - i * 0.3} t={t + i} />;
      })}
      {[0, 1, 2].map((i) => {
        const x = lerp(1500, -400, ((t * 0.1 + i * 0.33) % 1)), y = 700 + i * 330 + Math.sin(t * 1.3 + i) * 30;
        return <Orca key={i} x={x} y={y} s={0.55} flip t={t + i} />;
      })}
      <Burbujas t={t} />
    </g>
  ),
};

const profundidad: Plantilla = {
  camara: "push",
  fondo: "#0a3a7a",
  mundo: ({ t, num }: Ctx) => {
    const CI = 6, p = eio(seg(t % CI, 0.2, CI * 0.85));
    const bg1 = mezcla("#0b4f9c", "#02040d", p), bg2 = mezcla("#03122e", "#000000", p);
    return (
      <g>
        <Agua a={bg1} b={bg2} />
        <Rayos t={t} o={0.12 * (1 - p)} />
        {Array.from({ length: 40 }).map((_, i) => {
          const y = 1920 - ((t * (60 + rnd(i) * 90) + rnd(i + 4) * 1920) % 1980) + 30;
          return <circle key={i} cx={rnd(i + 8) * 1080} cy={y} r={2 + rnd(i + 2) * 3} fill="#cfe9ff" opacity={0.25 + 0.2 * rnd(i)} />;
        })}
        <Ballena x={640} y={1000 + p * 80} s={0.8} t={t} />
        <line x1={150} y1={700} x2={150} y2={1500} stroke="#fff" strokeWidth={4} opacity={0.6} />
        {Array.from({ length: 9 }).map((_, i) => <line key={i} x1={150} y1={700 + i * 100} x2={i % 2 ? 180 : 200} y2={700 + i * 100} stroke="#fff" strokeWidth={4} opacity={0.6} />)}
        <g transform={`translate(150 ${700 + p * 800})`}>
          <polygon points="0,0 -34,-20 -34,20" fill="#ffd23f" transform="translate(-6 0) rotate(180)" />
          <text x={50} y={14} fontSize={52} fontWeight={900} fill="#fff" fontFamily="Inter, Segoe UI, sans-serif">{Math.round(p * num).toLocaleString("es-CO")} m</text>
        </g>
      </g>
    );
  },
};

const cardumen: Plantilla = {
  camara: "push",
  fondo: "#0a3a7a",
  mundo: ({ t }: Ctx) => {
    const r = 290 + Math.sin(t * 1.2) * 30, N = 14;
    return (
      <g>
        <Agua a="#0b4f9c" b="#03122e" />
        <Rayos t={t} />
        <circle cx={540} cy={1100} r={r * 0.55} fill="none" stroke="#bfe6ff" strokeWidth={3} opacity={0.3 + 0.2 * Math.sin(t * 3)} />
        {Array.from({ length: N }).map((_, i) => {
          const a = (i / N) * Math.PI * 2 + t * 0.7;
          return <Pez key={i} x={540 + Math.cos(a) * r} y={1100 + Math.sin(a) * r} s={2.1} rot={(a * 180) / Math.PI + 90} t={t + i} color={i % 3 ? "#cfe3f2" : "#ffd23f"} />;
        })}
        {Array.from({ length: 8 }).map((_, i) => {
          const a = -(i / 8) * Math.PI * 2 - t * 0.5;
          return <Pez key={"b" + i} x={540 + Math.cos(a) * r * 0.55} y={1100 + Math.sin(a) * r * 0.55} s={1.4} rot={(a * 180) / Math.PI - 90} t={t + i} color="#9ad0f5" />;
        })}
        <Burbujas t={t} n={12} />
      </g>
    );
  },
};

export const OCEANO: Record<string, Plantilla> = { ballenas, profundidad, cardumen };
