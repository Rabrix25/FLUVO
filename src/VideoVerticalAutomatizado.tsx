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
import { EscenaIlustrada } from "./components/EscenaIlustrada";
import { TarjetaEditorial } from "./components/TarjetaEditorial";
import { SubtitulosDinamicos } from "./components/SubtitulosDinamicos";

const guion = guionRaw as GuionConfig;

export const VideoVerticalAutomatizado: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const progresoTotal = (frame / Math.max(1, durationInFrames)) * 100;

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(160deg, #F6EFE4 0%, #E7D8C3 100%)",
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        overflow: "hidden",
      }}
    >
      <Audio src={staticFile(guion.audioArchivo)} />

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
          idx % 2 === 0 ? [1.04, 1.15] : [1.14, 1.03]
        );
        const moverX = interpolate(
          t,
          [0, 1],
          idx % 2 === 0 ? [-18, 18] : [18, -18]
        );
        const moverY = interpolate(
          t,
          [0, 1],
          idx % 3 === 0 ? [-12, 12] : [12, -12]
        );

        const opacidadEntrada = interpolate(localFrame, [0, 8], [0, 1], {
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
                    filter: esStockPrincipal ? "none" : "blur(8px) brightness(0.92)",
                    opacity: esStockPrincipal ? 1 : 0.2,
                    transform: `scale(${zoom}) translate3d(${moverX}px, ${moverY}px, 0)`,
                  }}
                />
              )}

              <AbsoluteFill
                style={{
                  background: esStockPrincipal
                    ? "linear-gradient(180deg, rgba(16,14,12,0.34) 0%, rgba(16,14,12,0.16) 52%, rgba(16,14,12,0.68) 100%)"
                    : "radial-gradient(circle at 50% 25%, rgba(255,250,242,0.62) 0%, rgba(224,206,182,0.72) 100%)",
                }}
              />

              <AbsoluteFill
                style={{
                  justifyContent: "center",
                  alignItems: "center",
                  padding: "0 46px",
                  paddingBottom: 175,
                }}
              >
                {esStockPrincipal ? (
                  <TarjetaEditorial escena={escena} />
                ) : (
                  <EscenaIlustrada escena={escena} />
                )}
              </AbsoluteFill>
            </AbsoluteFill>
          </Sequence>
        );
      })}

      <div
        style={{
          position: "absolute",
          top: 64,
          left: 64,
          right: 64,
          height: 8,
          backgroundColor: "rgba(35, 29, 24, 0.16)",
          borderRadius: 99,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progresoTotal}%`,
            height: "100%",
            backgroundColor: "#C87D4B",
          }}
        />
      </div>

      <SubtitulosDinamicos />
    </AbsoluteFill>
  );
};
