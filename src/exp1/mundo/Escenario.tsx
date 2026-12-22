import React from "react";
import { Camara, Item, Plantilla, cl, eob, seg } from "./util";
import { FUTBOL } from "./futbol";
import { BALONCESTO } from "./baloncesto";
import { OCEANO } from "./oceano";
import { GENERAL } from "./general";

export const REGISTRO: Record<string, Record<string, Plantilla>> = { futbol: FUTBOL, baloncesto: BALONCESTO, oceano: OCEANO, general: GENERAL };
export const PACKS: Record<string, string[]> = Object.fromEntries(Object.entries(REGISTRO).map(([k, v]) => [k, Object.keys(v)]));

const CHIPS: [string, string][] = [["#7C4DFF", "#fff"], ["#FFC21A", "#1b1400"], ["#22C55E", "#04210f"], ["#EF4444", "#fff"], ["#FF4DA6", "#fff"], ["#2DD4BF", "#032a26"]];
const FONT = "Inter, Segoe UI, system-ui, sans-serif";

const camaraDe = (k: Camara, t: number, d: number, impactos: number[]) => {
  const u = cl(t / Math.max(0.1, d));
  let z = 1, x = 0;
  if (k === "push") z = 1.02 + 0.16 * u;
  if (k === "pull") z = 1.2 - 0.17 * u;
  if (k === "panDer") { z = 1.14; x = 70 - 140 * u; }
  if (k === "panIzq") { z = 1.14; x = -70 + 140 * u; }
  let sx = 0, sy = 0;
  for (const ti of impactos) {
    const dt = t - ti;
    if (dt > 0 && dt < 0.6) { const a = Math.exp(-dt * 7) * 22; sx += Math.sin(dt * 70) * a; sy += Math.cos(dt * 83) * a * 0.7; }
  }
  return { z, x: x + sx, y: sy };
};

export const Escenario: React.FC<{
  pack: string; escena: string; t: number; d: number; idx?: number;
  etiqueta?: string; dato?: string; unidad?: string; items?: Item[]; emojis?: string[]; tono?: string;
}> = ({ pack, escena, t, d, idx = 0, etiqueta, dato, unidad, items = [], emojis = [], tono = "oscuro" }) => {
  const pl = REGISTRO[pack]?.[escena];
  if (!pl) return <svg viewBox="0 0 1080 1920" width="100%" height="100%"><rect width={1080} height={1920} fill="#111" /></svg>;
  const num = dato ? parseFloat(dato.replace(/\./g, "").replace(",", ".")) || 1000 : 1000;
  const plano = !!dato && /^\d{4}$/.test(dato) && num >= 1000 && num <= 2100;
  const cam = camaraDe(pl.camara, t, d, pl.impactos ?? []);
  const [bg, fg] = CHIPS[idx % CHIPS.length];
  const ec = etiqueta ? eob(seg(t, 0.15, 0.55)) : 0;
  const dc = dato ? eob(seg(t, 0.6, 1.0)) : 0;
  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" style={{ display: "block", background: pl.fondo }}>
      <g transform={`translate(540 960) scale(${cam.z}) translate(-540 -960) translate(${cam.x} ${cam.y})`}>
        {pl.mundo({ t, d, num, items, emojis, tono, plano, unidad: unidad ?? "" })}
      </g>
      <defs>
        <radialGradient id="vineta" cx="50%" cy="50%" r="75%"><stop offset="0.6" stopColor="#000" stopOpacity={0} /><stop offset="1" stopColor="#000" stopOpacity={0.55} /></radialGradient>
      </defs>
      <rect width={1080} height={1920} fill="url(#vineta)" />
      {etiqueta ? (() => {
        const n = etiqueta.length, fs = Math.min(66, Math.floor(860 / (n * 0.62))), w = n * fs * 0.62 + 90;
        return (
          <g transform={`translate(540 575) scale(${ec})`} opacity={cl(ec)}>
            <g transform="rotate(-2)">
              <rect x={-w / 2} y={-fs * 0.75} width={w} height={fs * 1.5} rx={22} fill={bg} />
              <text textAnchor="middle" y={fs * 0.34} fontSize={fs} fontWeight={900} fill={fg} fontFamily={FONT}>{etiqueta}</text>
            </g>
          </g>
        );
      })() : null}
      {dato && escena !== "numero" ? (
        <g transform={`translate(540 1700) scale(${dc})`} opacity={cl(dc)}>
          <rect x={-190} y={-62} width={380} height={124} rx={30} fill="#0b0f1a" stroke="#fff" strokeOpacity={0.25} strokeWidth={3} />
          <text textAnchor="middle" y={22} fontSize={78} fontWeight={900} fill="#fff" fontFamily={FONT}>{dato}<tspan fontSize={36} fill="#9fb0c8" dx={10}>{unidad ?? ""}</tspan></text>
        </g>
      ) : null}
    </svg>
  );
};
