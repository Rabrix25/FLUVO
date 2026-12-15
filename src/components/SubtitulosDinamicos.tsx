import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import guionRaw from "../../public/guion.json";
import { GuionConfig } from "../guionData";

const guion = guionRaw as GuionConfig;

export const SubtitulosDinamicos: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const tiempoActual = frame / fps;

  const todasFrases = guion.escenas.flatMap((e) => e.subtitulosFrases || []);
  const activa = todasFrases.find(
    (f) => tiempoActual >= f.inicioSeg && tiempoActual <= f.finSeg
  );

  if (!activa) return null;

  const entrada = interpolate(
    tiempoActual,
    [activa.inicioSeg, activa.inicioSeg + 0.16],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const salida = interpolate(
    tiempoActual,
    [activa.finSeg - 0.14, activa.finSeg],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const visibilidad = Math.min(entrada, salida);

  return (
    <div
      style={{
        position: "absolute",
        bottom: 220,
        width: "100%",
        display: "flex",
        justifyContent: "center",
        padding: "0 52px",
        boxSizing: "border-box",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          opacity: visibilidad,
          transform: `translateY(${interpolate(visibilidad, [0, 1], [14, 0])}px) scale(${interpolate(visibilidad, [0, 1], [0.96, 1])})`,
          backgroundColor: "rgba(20, 16, 13, 0.90)",
          border: "1.5px solid rgba(243, 213, 165, 0.45)",
          color: "#FFF9F0",
          fontSize: 38,
          fontWeight: 700,
          lineHeight: 1.32,
          textAlign: "center",
          padding: "22px 34px",
          borderRadius: 24,
          boxShadow: "0 16px 38px rgba(0, 0, 0, 0.42)",
          maxWidth: 940,
        }}
      >
        {activa.texto}
      </div>
    </div>
  );
};
