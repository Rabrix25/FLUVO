import React from "react";
import { Camara, Item, Plantilla, cl, eob, seg } from "./util";
import { FUTBOL } from "./futbol";
import { BALONCESTO } from "./baloncesto";
import { OCEANO } from "./oceano";
import { GENERAL } from "./general";

export const REGISTRO: Record<string, Record<string, Plantilla>> = { futbol: FUTBOL, baloncesto: BALONCESTO, oceano: OCEANO, general: GENERAL };
export const PACKS: Record<string, string[]> = Object.fromEntries(Object.entries(REGISTRO).map(([k, v]) => [k, Object.keys(v)]));

const FONT = "Inter, Segoe UI, system-ui, sans-serif";

// Cámara contenida: nunca deja bordes descubiertos ni empuja el contenido fuera de la zona segura.
const camaraDe = (k: Camara, t: number, d: number, impactos: number[]) => {
  const u = cl(t / Math.max(0.1, d));
  let z = 1, x = 0;
  if (k === "push") z = 1.04 + 0.06 * u;
  if (k === "pull") z = 1.12 - 0.06 * u;
  if (k === "panDer") { z = 1.09; x = 30 - 60 * u; }
  if (k === "panIzq") { z = 1.09; x = -30 + 60 * u; }
  let sx = 0, sy = 0;
  for (const ti of impactos) {
    const dt = t - ti;
    if (dt > 0 && dt < 0.6) {
      const a = Math.exp(-dt * 8) * 9;
      sx += Math.sin(dt * 70) * a;
      sy += Math.cos(dt * 83) * a * 0.6;
    }
  }
  return { z, x: x + sx, y: sy };
};

export const Escenario: React.FC<{
  pack: string; escena: string; t: number; d: number; idx?: number;
  dato?: string; unidad?: string; items?: Item[]; emojis?: string[]; tono?: string;
}> = ({ pack, escena, t, d, dato, unidad, items = [], emojis = [], tono = "oscuro" }) => {
  const pl = (REGISTRO[pack] && REGISTRO[pack][escena]) || GENERAL.emoji_pop;
  const num = dato ? parseFloat(dato.replace(/\./g, "").replace(",", ".")) || 1000 : 1000;
  const plano = !!dato && /^\d{4}$/.test(dato) && num >= 1000 && num <= 2100;
  const cam = camaraDe(pl.camara, t, d, pl.impactos ?? []);
  const dc = dato ? eob(seg(t, 0.6, 1.0)) : 0;
  const datoTxt = String(dato ?? "");
  const unidadTxt = String(unidad ?? "");
  const chipW = Math.min(720, Math.max(300, 150 + datoTxt.length * 46 + unidadTxt.length * 22));
  const chipFs = Math.max(34, Math.min(78, Math.floor((chipW - 64) / Math.max(1, datoTxt.length * 0.62 + unidadTxt.length * 0.34 + 0.3))));
  const unidadFs = Math.max(22, Math.round(chipFs * 0.5));
  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" style={{ display: "block", background: pl.fondo }}>
      <g transform={`translate(540 960) scale(${cam.z}) translate(-540 -960) translate(${cam.x} ${cam.y})`}>
        {pl.mundo({ t, d, num, items, emojis, tono, plano, unidad: unidad ?? "" })}
      </g>
      <defs>
        <radialGradient id="vineta" cx="50%" cy="50%" r="75%"><stop offset="0.6" stopColor="#000" stopOpacity={0} /><stop offset="1" stopColor="#000" stopOpacity={0.5} /></radialGradient>
      </defs>
      <rect width={1080} height={1920} fill="url(#vineta)" />
      {dato && escena !== "numero" ? (
        <g transform={`translate(540 1590) scale(${dc})`} opacity={cl(dc)}>
          <rect x={-chipW / 2} y={-56} width={chipW} height={112} rx={30} fill="#0b0819" stroke="#fff" strokeOpacity={0.22} strokeWidth={3} />
          <text textAnchor="middle" dominantBaseline="central" y={2} fontSize={chipFs} fontWeight={900} fill="#fff" fontFamily={FONT}>
            {datoTxt}
            {unidadTxt ? <tspan fontSize={unidadFs} fill="#c9c2df" dx={10}>{unidadTxt}</tspan> : null}
          </text>
        </g>
      ) : null}
    </svg>
  );
};
