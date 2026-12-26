// Subtítulos en grupos cortos, sincronizados palabra a palabra. Comic: recuadro; editorial: subrayado.
import React, { useMemo } from "react";
import { FPS, FUENTE, anchoTexto, cl, rebote, tinta } from "./util";

const FS = { comico: 76, editorial: 68 };
// Corta por frases y reparte cada una en grupos parejos, para no dejar palabras sueltas
export const agrupar = (palabras) => {
  const out = [];
  let frase = [];
  palabras.forEach((p, i) => {
    frase.push(p);
    const cambia = i < palabras.length - 1 && palabras[i + 1].h !== p.h; // cada quien, su subtítulo
    if (!/[.!?…:;]["»)]?$/.test(p.w) && !(/,$/.test(p.w) && frase.length > 2) && i < palabras.length - 1 && !cambia) return;
    const total = frase.reduce((a, q) => a + q.w.length + 1, 0);
    const n = Math.max(Math.ceil(total / 32), Math.ceil(frase.length / 5));
    let g = [], hechas = 0, turno = 0;
    for (const q of frase) {
      const toca = Math.floor((n * (hechas + q.w.length / 2)) / total);
      if (g.length && toca > turno) {
        out.push(g);
        g = [];
      }
      turno = toca;
      g.push(q);
      hechas += q.w.length + 1;
    }
    out.push(g);
    frase = [];
  });
  return out;
};
const Caja = () => <svg style={{ position: "absolute", inset: "-4px -14px", width: "calc(100% + 28px)", height: "calc(100% + 8px)", overflow: "visible", zIndex: -1 }}><rect width="100%" height="100%" fill="#2f6bff" rx={8} />{["0", "100%"].map((x) => ["0", "100%"].map((y) => <circle key={x + y} cx={x} cy={y} r={9} fill="#fff" stroke="#2f6bff" strokeWidth={5} />))}</svg>;

export const Subtitulos = ({ palabras, frame, estilo, fin, personajes = {} }) => {
  const grupos = useMemo(() => agrupar(palabras), [palabras]);
  const s = frame / FPS;
  // el primer grupo se ve desde el fotograma 0: el gancho no puede empezar en blanco
  const i = Math.max(0, grupos.findLastIndex((g) => g[0].a <= s + 0.05));
  const g = grupos[i];
  if (!g || s > Math.min(grupos[i + 1]?.[0].a ?? 1e9, g[g.length - 1].b + 0.7) && !(fin && i === grupos.length - 1)) return null; // la última frase se queda hasta el final
  const largo = Math.max(...g.map((p) => anchoTexto(p.w, 1)));
  const fs = Math.min(FS[estilo] + (i < 2 ? 10 : 0), 860 / largo);
  // en un diálogo, el nombre y el color de quien habla encabezan el subtítulo
  const quien = personajes[g[0].h], nuevo = quien && grupos[i - 1]?.[0].h !== g[0].h ? rebote((s - g[0].a) * 5 + 0.2) : 1;
  return (
    <>
    {quien && <div style={{ position: "absolute", left: 0, right: 0, top: 188, display: "flex", justifyContent: "center", zIndex: 6 }}><span style={{ background: quien.ropa, color: tinta(quien.ropa), border: "5px solid #fff", borderRadius: 40, padding: "6px 30px", fontFamily: FUENTE, fontWeight: 800, fontSize: 36, transform: `scale(${nuevo})` }}>{quien.nombre}</span></div>}
    <div style={{ position: "absolute", left: 70, right: 70, top: 285, height: 180, display: "flex", flexWrap: "wrap", justifyContent: "center", alignContent: "center", columnGap: fs * 0.3, rowGap: 14, fontFamily: FUENTE, fontWeight: 900, fontSize: fs, lineHeight: 1.12, zIndex: 5 }}>
      {g.map((p, k) => {
        const u = rebote((s - p.a) * 6 + 0.35), dicha = s >= p.a - 0.03;
        const activa = p.clave && dicha;
        return (
          <span key={k} style={{ position: "relative", zIndex: 0, color: "#fff", opacity: dicha ? 1 : 0.62, transform: dicha ? `scale(${0.94 + 0.06 * u})` : "none", WebkitTextStroke: activa && estilo === "comico" ? "0" : "14px #1d1438", paintOrder: "stroke fill", whiteSpace: "nowrap" }}>
            {activa && estilo === "comico" && <Caja />}
            {activa && estilo === "editorial" && <span style={{ position: "absolute", left: 0, bottom: -9, height: 13, width: `${100 * cl((s - p.a) * 5)}%`, background: "#a78bfa", borderRadius: 7, zIndex: -1 }} />}
            {p.w}
          </span>
        );
      })}
    </div>
    </>
  );
};
