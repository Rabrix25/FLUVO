import React from "react";
import { Plantilla, Ctx, seg, eob, eo } from "./util";
import { BalonFut } from "./dibujos";

// LÍNEA DE TIEMPO vertical: fechas y hechos que aparecen uno a uno, con una pelota que rueda hacia el siguiente
const linea_tiempo: Plantilla = {
  camara: "push",
  fondo: "#0b1226",
  mundo: ({ t, d, items }: Ctx) => {
    const n = Math.max(1, items.length), x0 = 210, y0 = 820, paso = 290;
    const t_i = (i: number) => 0.5 + (i * (d - 1.8)) / n;
    let idx = 0;
    items.forEach((_, i) => { if (t >= t_i(i)) idx = i; });
    const prog = (i: number) => seg(t, t_i(i), t_i(i) + 0.45);
    const ballY = y0 + idx * paso + (idx < n - 1 ? eo(seg(t, t_i(idx) + 0.9, t_i(idx) + 1.3)) * 0 : 0);
    return (
      <g>
        <defs><linearGradient id="gfondo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0b1226" /><stop offset="1" stopColor="#1b1f4a" /></linearGradient></defs>
        <rect width={1080} height={1920} fill="url(#gfondo)" />
        {Array.from({ length: 14 }).map((_, i) => <line key={i} x1={0} y1={i * 150} x2={1080} y2={i * 150} stroke="#fff" opacity={0.04} strokeWidth={2} />)}
        <line x1={x0} y1={y0 - 60} x2={x0} y2={y0 + (n - 1) * paso + 60} stroke="#3b4a86" strokeWidth={10} strokeLinecap="round" />
        <line x1={x0} y1={y0 - 60} x2={x0} y2={y0 - 60 + (ballY - y0 + 60)} stroke="#ffc21a" strokeWidth={10} strokeLinecap="round" />
        {items.map((it, i) => {
          const p = eob(prog(i)), y = y0 + i * paso;
          return (
            <g key={i} opacity={Math.min(1, p)}>
              <circle cx={x0} cy={y} r={26 * p} fill="#ffc21a" stroke="#0b1226" strokeWidth={8} />
              <g transform={`translate(${x0 + 80 + (1 - p) * 60} ${y})`}>
                <text y={-8} fontSize={104} fontWeight={900} fill="#ffc21a" fontFamily="Inter, Segoe UI, sans-serif">{it.a}</text>
                <text y={58} fontSize={44} fontWeight={600} fill="#e6ecff" fontFamily="Inter, Segoe UI, sans-serif">{it.b}</text>
              </g>
            </g>
          );
        })}
        <BalonFut x={x0} y={ballY} r={30} rot={ballY * 1.4} />
      </g>
    );
  },
};

export const GENERAL: Record<string, Plantilla> = { linea_tiempo };
