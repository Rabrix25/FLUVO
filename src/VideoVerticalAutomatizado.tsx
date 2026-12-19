import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import guionRaw from "../public/guion.json";
import { GuionConfig } from "./guionData";
import { MotorVisualGuion } from "./components/MotorVisualGuion";
import { SubtitulosDinamicos } from "./components/SubtitulosDinamicos";

const guion = guionRaw as GuionConfig;

export const VideoVerticalAutomatizado: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const progresoTotal = (frame / Math.max(1, durationInFrames)) * 100;

  return (
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(circle at 50% 34%, #151821 0%, #0B0D12 58%, #07080B 100%)",
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        overflow: "hidden",
        color: "#F4F6FA",
      }}
    >
      <Audio src={staticFile(guion.audioArchivo)} />

      {/* Horizonte sutil y reflejo tenue */}
      <div
        style={{
          position: "absolute",
          left: "8%",
          right: "8%",
          top: "74%",
          height: 1,
          background:
            "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.14) 22%, rgba(255,255,255,0.22) 50%, rgba(255,255,255,0.14) 78%, transparent 100%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: "74%",
          height: "26%",
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(11,13,18,0.65) 45%, #07080B 100%)",
          pointerEvents: "none",
        }}
      />

      {guion.escenas.map((escena, idx) => {
        const from = Math.round(escena.inicioSeg * fps);
        const duracionEscena = Math.max(
          1,
          Math.round((escena.finSeg - escena.inicioSeg) * fps)
        );
        const localFrame = Math.max(0, frame - from);
        const t = Math.min(1, localFrame / Math.max(1, duracionEscena));

        const esStockPrincipal =
          escena.tipoVisual === "stock_pix" && Boolean(escena.imagenArchivo);
        const zoom = interpolate(
          t,
          [0, 1],
          idx % 2 === 0 ? [1.02, 1.09] : [1.08, 1.02]
        );
        const moverX = interpolate(
          t,
          [0, 1],
          idx % 2 === 0 ? [-10, 10] : [10, -10]
        );
        const moverY = interpolate(
          t,
          [0, 1],
          idx % 3 === 0 ? [-6, 6] : [6, -6]
        );

        const opacidadEntrada = interpolate(localFrame, [0, 10], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

        return (
          <Sequence key={escena.id} from={from} durationInFrames={duracionEscena}>
            <AbsoluteFill style={{ opacity: opacidadEntrada, overflow: "hidden" }}>
              {escena.imagenArchivo && (
                <Img
                  src={staticFile(escena.imagenArchivo)}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    filter: esStockPrincipal
                      ? "brightness(0.55) contrast(1.05)"
                      : "blur(10px) brightness(0.35)",
                    opacity: esStockPrincipal ? 0.55 : 0.16,
                    transform: `scale(${zoom}) translate3d(${moverX}px, ${moverY}px, 0)`,
                  }}
                />
              )}

              <AbsoluteFill
                style={{
                  background: esStockPrincipal
                    ? "linear-gradient(180deg, rgba(8,9,13,0.72) 0%, rgba(8,9,13,0.42) 48%, rgba(8,9,13,0.86) 100%)"
                    : "radial-gradient(circle at 50% 45%, rgba(20,24,33,0.15) 0%, rgba(8,9,13,0.78) 100%)",
                }}
              />

              <AbsoluteFill
                style={{
                  justifyContent: "center",
                  alignItems: "center",
                  padding: "230px 48px 140px",
                }}
              >
                <MotorVisualGuion escena={escena} />
              </AbsoluteFill>
            </AbsoluteFill>
          </Sequence>
        );
      })}

      {/* Barra de progreso discreta arriba */}
      <div
        style={{
          position: "absolute",
          top: 52,
          left: 56,
          right: 56,
          height: 5,
          backgroundColor: "rgba(255, 255, 255, 0.12)",
          borderRadius: 99,
          overflow: "hidden",
          zIndex: 20,
        }}
      >
        <div
          style={{
            width: `${progresoTotal}%`,
            height: "100%",
            backgroundColor: "#E8B84B",
          }}
        />
      </div>

      <SubtitulosDinamicos />
    </AbsoluteFill>
  );
};