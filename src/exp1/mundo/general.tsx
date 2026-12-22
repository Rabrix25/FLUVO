import React from "react";
import { Plantilla, Ctx, seg, eob, rnd } from "./util";

const FONT = "Inter, Segoe UI, system-ui, sans-serif";
const EMO = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

// tono = [fondo oscuro, fondo medio, color de acento]
export const TONOS: Record<string, [string, string, string]> = {
  calido: ["#2b0f0a", "#8a3314", "#ffb347"],
  frio: ["#061a38", "#0f4c81", "#4cc9f0"],
  neon: ["#10002b", "#3a0f6b", "#ff2bd6"],
  verde: ["#05210f", "#0f5a2b", "#7CFC8A"],
  oscuro: ["#07070d", "#1c1c33", "#8a8aff"],
  dorado: ["#1a1204", "#5a3d08", "#ffd23f"],
  rojo: ["#1f0508", "#7a0f1f", "#ff5a5f"],
};
const tono = (n: string) => TONOS[n] ?? TONOS.oscuro;

const FondoTono: React.FC<{ tn: string; t: number }> = ({ tn, t }) => {
  const [a, b, c] = tono(tn);
  const id = "tg" + a.slice(1) + b.slice(1), id2 = "tr" + c.slice(1);
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
        <radialGradient id={id2} cx="50%" cy="55%" r="55%"><stop offset="0" stopColor={c} stopOpacity={0.45} /><stop offset="1" stopColor={c} stopOpacity={0} /></radialGradient>
      </defs>
      <rect width={1080} height={1920} fill={`url(#${id})`} />
      <rect width={1080} height={1920} fill={`url(#${id2})`} opacity={0.75 + 0.25 * Math.sin(t * 2)} />
      {Array.from({ length: 14 }).map((_, i) => (
        <circle key={i} cx={rnd(i) * 1080} cy={1920 - ((t * (30 + rnd(i + 3) * 50) + rnd(i + 9) * 1920) % 1980) + 30} r={6 + rnd(i + 5) * 16} fill={c} opacity={0.12 + 0.1 * rnd(i + 7)} />
      ))}
    </g>
  );
};

// EMOJI: un emoji gigante que "salta" con otros girando a su alrededor. Sirve para CUALQUIER tema.
const emoji_pop: Plantilla = {
  camara: "push",
  fondo: "#07070d",
  mundo: ({ t, emojis, tono: tn }: Ctx) => {
    const E = emojis.length ? emojis : ["✨"];
    const sat = E.slice(1, 7), c = tono(tn)[2];
    const p = eob(seg(t, 0.05, 0.55)), bob = Math.sin(t * 2.4) * 18, wob = Math.sin(t * 1.7) * 4;
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        {[0, 1, 2].map((i) => {
          const u = (t * 0.5 + i / 3) % 1;
          return <circle key={i} cx={540} cy={1060} r={150 + u * 520} fill="none" stroke={c} strokeWidth={6 * (1 - u)} opacity={0.5 * (1 - u)} />;
        })}
        <ellipse cx={540} cy={1340} rx={170 - bob * 2} ry={26} fill="#000" opacity={0.3} />
        {sat.map((e, i) => {
          const a = t * 0.8 + (i / Math.max(1, sat.length)) * Math.PI * 2, pp = eob(seg(t, 0.35 + i * 0.12, 0.85 + i * 0.12));
          return <text key={i} x={540 + Math.cos(a) * 380} y={1060 + Math.sin(a) * 260} textAnchor="middle" dominantBaseline="central" fontSize={130 * pp} fontFamily={EMO}>{e}</text>;
        })}
        <text x={540} y={1060 + bob} textAnchor="middle" dominantBaseline="central" fontSize={440 * p} fontFamily={EMO} transform={`rotate(${wob} 540 ${1060 + bob})`}>{E[0]}</text>
      </g>
    );
  },
};

// NÚMERO: cifra enorme con el valor final exacto (sin conteo inventado)
const numero: Plantilla = {
  camara: "push",
  fondo: "#07070d",
  mundo: ({ t, num, tono: tn, plano, unidad }: Ctx) => {
    const c = tono(tn)[2];
    const txt = plano ? String(Math.round(num)) : num.toLocaleString("es-CO");
    const fs = Math.min(330, Math.floor(900 / (Math.max(3, String(Math.round(num)).length + (plano ? 0 : 1)) * 0.6)));
    const p = eob(seg(t, 0, 0.4));
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        <g transform={`translate(540 1040) rotate(${t * 8})`} opacity={0.14}>
          {Array.from({ length: 16 }).map((_, i) => <polygon key={i} points="0,0 -70,-1300 70,-1300" fill={c} transform={`rotate(${(i * 360) / 16})`} />)}
        </g>
        <g transform={`translate(540 1040) scale(${p})`}>
          <text textAnchor="middle" y={fs * 0.35} fontSize={fs} fontWeight={900} fill="#fff" stroke={c} strokeWidth={10} paintOrder="stroke" fontFamily={FONT}>{txt}</text>
          <text textAnchor="middle" y={fs * 0.35 + 130} fontSize={100} fontWeight={800} fill={c} fontFamily={FONT}>{unidad}</text>
        </g>
      </g>
    );
  },
};

// LISTA: tarjetas con emoji que entran una a una
const lista: Plantilla = {
  camara: "pull",
  fondo: "#07070d",
  mundo: ({ t, d, items, tono: tn }: Ctx) => {
    const c = tono(tn)[2], n = Math.max(1, Math.min(5, items.length)), paso = Math.min(0.7, Math.max(0.25, (d - 1) / n));
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        {items.slice(0, 5).map((it, i) => {
          const p = eob(seg(t, 0.3 + i * paso, 0.8 + i * paso)), y = 780 + i * 205;
          return (
            <g key={i} transform={`translate(${(1 - p) * 700} 0)`} opacity={Math.min(1, p * 1.5)}>
              <rect x={80} y={y} width={920} height={170} rx={42} fill="#ffffff" fillOpacity={0.1} stroke={c} strokeOpacity={0.7} strokeWidth={4} />
              <text x={190} y={y + 86} textAnchor="middle" dominantBaseline="central" fontSize={104} fontFamily={EMO}>{it.a}</text>
              <text x={300} y={y + 108} fontSize={Math.min(70, Math.floor(640 / Math.max(6, it.b.length * 0.58)))} fontWeight={800} fill="#fff" fontFamily={FONT}>{it.b}</text>
            </g>
          );
        })}
      </g>
    );
  },
};

// VERSUS: dos lados que chocan
const versus: Plantilla = {
  camara: "push",
  fondo: "#07070d",
  mundo: ({ t, items, tono: tn }: Ctx) => {
    const c = tono(tn)[2], A = items[0] ?? { a: "❓", b: "" }, B = items[1] ?? { a: "❓", b: "" };
    const pl = eob(seg(t, 0.1, 0.6)), vs = eob(seg(t, 0.7, 1.1));
    const lado = (it: { a: string; b: string }, x: number, dx: number) => (
      <g transform={`translate(${x + dx} 1040)`}>
        <text textAnchor="middle" dominantBaseline="central" fontSize={290} fontFamily={EMO} y={Math.sin(t * 3 + x) * 12}>{it.a}</text>
        <text textAnchor="middle" y={250} fontSize={Math.min(76, Math.floor(420 / Math.max(5, it.b.length * 0.6)))} fontWeight={900} fill="#fff" fontFamily={FONT}>{it.b}</text>
      </g>
    );
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        <polygon points="0,0 640,0 440,1920 0,1920" fill="#000" opacity={0.28} />
        {lado(A, 270, (1 - pl) * -500)}
        {lado(B, 810, (1 - pl) * 500)}
        <g transform={`translate(540 1040) scale(${vs}) rotate(${Math.sin(t * 9) * 3})`}>
          <circle r={96} fill={c} stroke="#fff" strokeWidth={8} />
          <text textAnchor="middle" y={34} fontSize={92} fontWeight={900} fill="#10101a" fontFamily={FONT}>VS</text>
        </g>
      </g>
    );
  },
};

// TÍTULO CINÉTICO: palabras clave gigantes que golpean la pantalla
const titulo_cinetico: Plantilla = {
  camara: "push",
  fondo: "#07070d",
  mundo: ({ t, d, items, tono: tn }: Ctx) => {
    const c = tono(tn)[2], cols = ["#fff", c, "#ffd23f"], n = Math.max(1, Math.min(4, items.length)), paso = Math.min(0.55, Math.max(0.2, (d - 0.8) / n));
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        {items.slice(0, 4).map((it, i) => {
          const p = eob(seg(t, 0.2 + i * paso, 0.55 + i * paso));
          const fs = Math.min(190, Math.floor(940 / Math.max(3, it.a.length * 0.66)));
          return (
            <g key={i} transform={`translate(540 ${1040 + (i - (n - 1) / 2) * 220}) rotate(${(i % 2 ? 3 : -3) * (1 - p)}) scale(${p})`} opacity={Math.min(1, p * 2)}>
              <text textAnchor="middle" y={fs * 0.35} fontSize={fs} fontWeight={900} fill={cols[i % 3]} stroke="#000" strokeWidth={8} paintOrder="stroke" fontFamily={FONT}>{it.a}</text>
            </g>
          );
        })}
      </g>
    );
  },
};

// LÍNEA DE TIEMPO vertical con una pelota que baja por ella
const linea_tiempo: Plantilla = {
  camara: "push",
  fondo: "#0b1226",
  mundo: ({ t, d, items }: Ctx) => {
    const n = Math.max(1, items.length), x0 = 210, y0 = 820, paso = 290;
    const t_i = (i: number) => 0.5 + (i * Math.max(0.5, d - 1.8)) / n;
    let idx = 0;
    items.forEach((_, i) => { if (t >= t_i(i)) idx = i; });
    const prog = (i: number) => seg(t, t_i(i), t_i(i) + 0.45);
    const ballY = y0 + idx * paso;
    return (
      <g>
        <defs><linearGradient id="gfondo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0b1226" /><stop offset="1" stopColor="#1b1f4a" /></linearGradient></defs>
        <rect width={1080} height={1920} fill="url(#gfondo)" />
        {Array.from({ length: 14 }).map((_, i) => <line key={i} x1={0} y1={i * 150} x2={1080} y2={i * 150} stroke="#fff" opacity={0.04} strokeWidth={2} />)}
        <line x1={x0} y1={y0 - 60} x2={x0} y2={y0 + (n - 1) * paso + 60} stroke="#3b4a86" strokeWidth={10} strokeLinecap="round" />
        <line x1={x0} y1={y0 - 60} x2={x0} y2={ballY} stroke="#ffc21a" strokeWidth={10} strokeLinecap="round" />
        {items.map((it, i) => {
          const p = eob(prog(i)), y = y0 + i * paso;
          return (
            <g key={i} opacity={Math.min(1, p)}>
              <circle cx={x0} cy={y} r={26 * p} fill="#ffc21a" stroke="#0b1226" strokeWidth={8} />
              <g transform={`translate(${x0 + 80 + (1 - p) * 60} ${y})`}>
                <text y={-8} fontSize={104} fontWeight={900} fill="#ffc21a" fontFamily={FONT}>{it.a}</text>
                <text y={58} fontSize={44} fontWeight={600} fill="#e6ecff" fontFamily={FONT}>{it.b}</text>
              </g>
            </g>
          );
        })}
        <circle cx={x0} cy={ballY} r={24} fill="#fff" stroke="#ffc21a" strokeWidth={8} />
      </g>
    );
  },
};

// TARJETA: una palabra clave literal de la frase en una tarjeta grande
const tarjeta: Plantilla = {
  camara: "push",
  fondo: "#07070d",
  mundo: ({ t, items, emojis, tono: tn }: Ctx) => {
    const c = tono(tn)[2], it = items[0] ?? { a: "", b: "" }, p = eob(seg(t, 0.05, 0.5));
    const txt = it.a || "", emo = it.b || emojis[0] || "✨";
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        <g transform={`translate(540 1040) scale(${0.86 + 0.14 * p})`} opacity={Math.min(1, p * 1.5)}>
          <rect x={-390} y={-300} width={780} height={600} rx={64} fill="#fff" fillOpacity={0.08} stroke={c} strokeWidth={6} />
          <text textAnchor="middle" y={-55} fontSize={230} fontFamily={EMO}>{emo}</text>
          <text textAnchor="middle" y={175} fontSize={Math.min(94, Math.floor(680 / Math.max(6, txt.length * 0.58)))} fontWeight={900} fill="#fff" fontFamily={FONT}>{txt}</text>
        </g>
      </g>
    );
  },
};

// ICONOS: 2 a 4 iconos en abanico con su etiqueta corta
const iconos: Plantilla = {
  camara: "pull",
  fondo: "#07070d",
  mundo: ({ t, items, tono: tn }: Ctx) => {
    const c = tono(tn)[2], n = Math.max(2, Math.min(4, items.length));
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        {items.slice(0, 4).map((it, i) => {
          const p = eob(seg(t, 0.08 + i * 0.12, 0.45 + i * 0.12));
          const ang = -0.36 + (i / Math.max(1, n - 1)) * 0.72;
          return (
            <g key={i} transform={`translate(${540 + Math.sin(ang) * 560} ${1090 - Math.cos(ang) * 250}) scale(${p})`} opacity={Math.min(1, p * 2)}>
              <circle r={138} fill="#fff" fillOpacity={0.08} stroke={c} strokeWidth={6} />
              <text textAnchor="middle" dominantBaseline="central" y={-16} fontSize={140} fontFamily={EMO}>{it.a}</text>
              {it.b ? <text textAnchor="middle" y={210} fontSize={48} fontWeight={800} fill="#fff" fontFamily={FONT}>{it.b}</text> : null}
            </g>
          );
        })}
      </g>
    );
  },
};

export const GENERAL: Record<string, Plantilla> = { emoji_pop, tarjeta, iconos, numero, lista, versus, titulo_cinetico, linea_tiempo };
