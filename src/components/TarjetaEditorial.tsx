import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Escena } from "../guionData";

export const TarjetaEditorial: React.FC<{ escena: Escena }> = ({ escena }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const duracionFrames = Math.max(
    1,
    Math.round((escena.finSeg - escena.inicioSeg) * fps)
  );

  const entrada = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 120 },
  });

  const pulsoSutil = interpolate(frame, [0, duracionFrames], [0.98, 1.02], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const anchoLinea = interpolate(frame, [0, duracionFrames], [24, 100], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const translateY = interpolate(entrada, [0, 1], [48, 0]);
  const opacity = interpolate(entrada, [0, 1], [0, 1]);
  const etiquetaTexto =
    escena.etiqueta && escena.etiqueta.trim().length > 0
      ? escena.etiqueta.toUpperCase()
      : `PUNTO ${String(escena.id).padStart(2, "0")}`;

  return (
    <div
      style={{
        opacity,
        transform: `translateY(${translateY}px) scale(${pulsoSutil})`,
        backgroundColor: "rgba(250, 246, 240, 0.94)",
        backdropFilter: "blur(10px)",
        border: "2px solid rgba(255, 248, 238, 0.85)",
        borderRadius: 34,
        padding: "48px 44px",
        boxShadow: "0 24px 64px rgba(0, 0, 0, 0.36)",
        width: "100%",
        maxWidth: 940,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      <div
        style={{
          alignSelf: "flex-start",
          backgroundColor: "#231D18",
          color: "#F3D5A5",
          fontSize: 22,
          fontWeight: 700,
          letterSpacing: 3,
          padding: "9px 20px",
          borderRadius: 999,
        }}
      >
        {etiquetaTexto}
      </div>

      <h1
        style={{
          margin: 0,
          fontSize: 58,
          lineHeight: 1.12,
          fontWeight: 800,
          color: "#1B1612",
        }}
      >
        {escena.titulo}
      </h1>

      <div
        style={{
          height: 6,
          width: `${anchoLinea}%`,
          maxWidth: 160,
          background: "linear-gradient(90deg, #C59B6D 0%, #8C5E2B 100%)",
          borderRadius: 99,
        }}
      />

      {escena.subtitulo && (
        <p
          style={{
            margin: 0,
            fontSize: 32,
            lineHeight: 1.38,
            color: "#463B30",
            fontWeight: 600,
          }}
        >
          {escena.subtitulo}
        </p>
      )}
    </div>
  );
};
