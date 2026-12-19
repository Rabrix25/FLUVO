import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import guionRaw from "../public/guion.json";
import { GuionConfig } from "./guionData";
import { MotorVisualGuion } from "./components/MotorVisualGuion";
import { SubtitulosDinamicos } from "./components/SubtitulosDinamicos";
import { obtenerPaletaPorGuion } from "./temasVisuales";

const guion = guionRaw as GuionConfig;

// Generador determinista de puntos de luz / partículas para fondo vivo
const PARTICULAS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  x: (i * 53 + 17) % 100,
  y: (i * 37 + 11) % 100,
  size: 2 + (i % 4),
  speed: 0.25 + (i % 5) * 0.12,
  opacity: 0.18 + (i % 3) * 0.14,
}));

export const VideoVerticalAutomatizado: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const progresoTotal = (frame / Math.max(1, durationInFrames)) * 100;

  const paleta = useMemo(() => {
    const textoGuion = [
      (guion as { tema?: string; titulo?: string }).tema ?? "",
      (guion as { titulo?: string }).titulo ?? "",
      ...guion.escenas.map((e) =>
        [e.titulo, e.subtitulo, e.etiqueta, e.consultaPixabay].filter(Boolean).join(" ")
      ),
    ].join(" ");
    return obtenerPaletaPorGuion(textoGuion, (guion as { tema?: string }).tema);
  }, []);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: paleta.fondoBase,
        backgroundImage: paleta.gradienteOverlay,
        fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        overflow: "hidden",
        color: "#F4F6FA",
      }}
    >
      <Audio src={staticFile(guion.audioArchivo)} />

      {/* Horizonte sutil teñido con el color del tema */}
      <div
        style={{
          position: "absolute",
          left: "8%",
          right: "8%",
          top: "74%",
          height: 1,
          background: `linear-gradient(90deg, transparent 0%, ${paleta.primario}33 22%, ${paleta.primario}66 50%, ${paleta.secundario}33 78%, transparent 100%)`,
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
          background: `linear-gradient(180deg, ${paleta.primario}14 0%, ${paleta.fondoBase}AA 48%, ${paleta.fondoBase} 100%)`,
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

        // Micro-pulso de edición cada ~2.2 segundos para mantener estímulo visual
        const framesPorPulso = Math.max(1, Math.round(fps * 2.2));
        const frameEnPulso = localFrame % framesPorPulso;
        const indicePulso = Math.floor(localFrame / framesPorPulso);
        const punchZoom = spring({
          frame: frameEnPulso,
          fps,
          config: { damping: 14, stiffness: 200, mass: 0.6 },
        });
        const extraScale = interpolate(punchZoom, [0, 1], [0.06, 0]);
        const flashPulso =
          localFrame > 8
            ? interpolate(frameEnPulso, [0, 6], [0.14, 0], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              })
            : 0;

        // Alternancia agresiva de cámara entre escenas y micro-pulsos
        const modo = (idx + indicePulso) % 3;
        const zoomBase =
          modo === 0
            ? interpolate(t, [0, 1], [1.05, 1.18])
            : modo === 1
            ? interpolate(t, [0, 1], [1.18, 1.05])
            : interpolate(t, [0, 1], [1.08, 1.2]);
        const zoom = zoomBase + extraScale;

        const moverX =
          modo === 1
            ? interpolate(t, [0, 1], [-26, 26])
            : interpolate(t, [0, 1], [-12, 12]);
        const moverY =
          modo === 2
            ? interpolate(t, [0, 1], [24, -24])
            : interpolate(t, [0, 1], [-10, 10]);

        // Rotación sutil de encuadre para evitar sensación estática
        const rotacion =
          idx % 2 === 0
            ? interpolate(t, [0, 1], [-0.8, 0.8])
            : interpolate(t, [0, 1], [0.8, -0.8]);

        const opacidadEntrada = interpolate(localFrame, [0, 7], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

        const entradaContenido = spring({
          frame: localFrame,
          fps,
          config: { damping: 13, stiffness: 150, mass: 0.65 },
        });
        const escalaContenido = interpolate(entradaContenido, [0, 1], [0.9, 1]);
        const offsetContenidoY = interpolate(entradaContenido, [0, 1], [24, 0]);

        const flashCorte = interpolate(localFrame, [0, 7], [0.28, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

        // Variación sutil de color/contraste por escena
        const filtroEscena = esStockPrincipal
          ? idx % 2 === 0
            ? "brightness(0.66) contrast(1.12) saturate(1.2)"
            : "brightness(0.6) contrast(1.16) saturate(1.1)"
          : "blur(9px) brightness(0.4) saturate(1.2)";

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
                    filter: filtroEscena,
                    opacity: esStockPrincipal ? 0.7 : 0.25,
                    transform: `scale(${zoom}) translate3d(${moverX}px, ${moverY}px, 0) rotate(${rotacion}deg)`,
                  }}
                />
              )}

              {/* Overlay con la paleta del tema */}
              <AbsoluteFill
                style={{
                  background: esStockPrincipal
                    ? `linear-gradient(180deg, ${paleta.fondoBase}C0 0%, ${paleta.fondoBase}58 46%, ${paleta.fondoBase}E8 100%)`
                    : paleta.gradienteOverlay,
                }}
              />

              {/* Partículas ambientales en movimiento continuo */}
              <AbsoluteFill style={{ pointerEvents: "none" }}>
                {PARTICULAS.map((p) => {
                  const py = (p.y - (frame * p.speed * 0.18)) % 100;
                  const yPos = py < 0 ? py + 100 : py;
                  const driftX = Math.sin((frame + p.id * 19) / 24) * 1.4;
                  return (
                    <div
                      key={p.id}
                      style={{
                        position: "absolute",
                        left: `${p.x + driftX}%`,
                        top: `${yPos}%`,
                        width: p.size,
                        height: p.size,
                        borderRadius: "50%",
                        backgroundColor:
                          p.id % 2 === 0 ? paleta.primario : paleta.acentoTexto,
                        opacity: p.opacity,
                        boxShadow: `0 0 ${p.size * 4}px ${paleta.primario}`,
                      }}
                    />
                  );
                })}
              </AbsoluteFill>

              {/* Flash sutil en el corte y en cada micro-pulso */}
              <AbsoluteFill
                style={{
                  background: `radial-gradient(circle at 50% 45%, ${paleta.primario}, transparent 72%)`,
                  opacity: Math.max(flashCorte, flashPulso),
                  pointerEvents: "none",
                }}
              />

              <AbsoluteFill
                style={{
                  justifyContent: "center",
                  alignItems: "center",
                  padding: "230px 48px 140px",
                  transform: `translateY(${offsetContenidoY}px) scale(${escalaContenido})`,
                }}
              >
                <MotorVisualGuion escena={escena} idx={idx} paleta={paleta} />
              </AbsoluteFill>
            </AbsoluteFill>
          </Sequence>
        );
      })}

      {/* Barra de progreso con gradiente dinámico del tema */}
      <div
        style={{
          position: "absolute",
          top: 52,
          left: 56,
          right: 56,
          height: 6,
          backgroundColor: "rgba(255, 255, 255, 0.14)",
          borderRadius: 99,
          overflow: "hidden",
          zIndex: 20,
        }}
      >
        <div
          style={{
            width: `${progresoTotal}%`,
            height: "100%",
            background: `linear-gradient(90deg, ${paleta.primario}, ${paleta.secundario})`,
            boxShadow: `0 0 12px ${paleta.primario}`,
          }}
        />
      </div>

      <SubtitulosDinamicos paleta={paleta} />
    </AbsoluteFill>
  );
};
