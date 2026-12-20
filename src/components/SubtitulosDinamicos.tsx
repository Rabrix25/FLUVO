import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import guionRaw from "../../public/guion.json";
import { obtenerPaletaPorGuion, PaletaTema } from "../temasVisuales";

type PalabraT = { t: string; ini: number; fin: number };
type Frase = { texto: string; inicioSeg: number; finSeg: number; palabras?: PalabraT[] };

const G = guionRaw as any;
const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

const FRASES: Frase[] = G.escenas.flatMap((e: any) => e.subtitulosFrases ?? []);
const CLAVES = new Set<string>(
  [
    ...G.escenas.flatMap((e: any) => (e.palabrasClave ?? e.nodos ?? []) as string[]).map(norm),
    ...((G.eventos ?? []) as any[]).filter((ev) => ev.tipo === "palabra").map((ev) => norm(ev.texto)),
  ].filter(Boolean)
);

export const SubtitulosDinamicos: React.FC<{ paleta?: PaletaTema }> = ({ paleta }) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const t = frame / fps;

  const activa = FRASES.find((f) => t >= f.inicioSeg && t < f.finSeg);
  if (!activa) return null;

  const p = paleta ?? obtenerPaletaPorGuion(`${G.titulo ?? ""}`, G.tema);

  const palabras: PalabraT[] = activa.palabras?.length
    ? activa.palabras
    : (() => {
        const ws = activa.texto.split(/\s+/).filter(Boolean);
        const d = (activa.finSeg - activa.inicioSeg) / ws.length;
        return ws.map((w, i) => ({ t: w, ini: activa.inicioSeg + i * d, fin: activa.inicioSeg + (i + 1) * d }));
      })();

  const idxActual = palabras.reduce((acc, w, i) => (t >= w.ini ? i : acc), -1);

  const pop = spring({
    frame: Math.round((t - activa.inicioSeg) * fps),
    fps,
    config: { damping: 14, stiffness: 200, mass: 0.55 },
  });
  const salida = interpolate(t, [activa.finSeg - 0.06, activa.finSeg], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        top: Math.round(height * 0.68),
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        padding: "0 48px",
        boxSizing: "border-box",
        pointerEvents: "none",
        zIndex: 15,
      }}
    >
      <div
        style={{
          opacity: salida,
          transform: `translateY(${interpolate(pop, [0, 1], [12, 0])}px) scale(${interpolate(pop, [0, 1], [0.94, 1])})`,
          maxWidth: 960,
          padding: "14px 26px",
          borderRadius: 18,
          backgroundColor: "rgba(5, 8, 20, 0.58)",
          backdropFilter: "blur(6px)",
          border: `1px solid ${p.primario}33`,
          textAlign: "center",
          fontSize: 46,
          fontWeight: 900,
          lineHeight: 1.18,
          letterSpacing: 0.8,
          textTransform: "uppercase",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: 14,
          rowGap: 6,
        }}
      >
        {palabras.map((w, i) => {
          const actual = i === idxActual;
          const clave = CLAVES.has(norm(w.t)) || /\d/.test(w.t);
          const escala = actual
            ? interpolate(t, [w.ini, w.ini + 0.1], [1, 1.1], { extrapolateRight: "clamp" })
            : 1;
          return (
            <span
              key={`${activa.inicioSeg}-${i}`}
              style={{
                display: "inline-block",
                transform: `scale(${escala})`,
                color: actual || clave ? p.acentoTexto : "#F8FAFC",
                opacity: i > idxActual ? 0.6 : 1,
                textShadow:
                  actual || clave
                    ? `0 0 18px ${p.primario}AA, 0 4px 14px rgba(0,0,0,0.9)`
                    : "0 4px 14px rgba(0,0,0,0.9)",
              }}
            >
              {w.t}
            </span>
          );
        })}
      </div>
    </div>
  );
};