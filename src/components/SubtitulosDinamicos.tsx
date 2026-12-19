import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import guionRaw from "../../public/guion.json";
import { GuionConfig } from "../guionData";

const guion = guionRaw as GuionConfig;

const PALABRAS_CLAVE = new Set([
  "no",
  "si",
  "sí",
  "clave",
  "real",
  "mejor",
  "peor",
  "paso",
  "pasos",
  "flujo",
  "sistema",
  "control",
  "visual",
  "simple",
  "claro",
]);

function limpiarPalabra(palabra: string): string {
  return palabra.toLowerCase().replace(/[.,;:!?¿¡"()]/g, "");
}

export const SubtitulosDinamicos: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const tiempoActual = frame / fps;

  const todasFrases = guion.escenas.flatMap((e) => e.subtitulosFrases || []);
  const activa = todasFrases.find(
    (f) => tiempoActual >= f.inicioSeg && tiempoActual <= f.finSeg
  );

  if (!activa) return null;

  const entrada = interpolate(
    tiempoActual,
    [activa.inicioSeg, activa.inicioSeg + 0.12],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const salida = interpolate(
    tiempoActual,
    [activa.finSeg - 0.12, activa.finSeg],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const visibilidad = Math.min(entrada, salida);
  const palabras = activa.texto.trim().split(/\s+/).filter(Boolean);

  // Zona segura media-baja (~66% de altura): evita cabecera arriba y UI/descripción abajo
  const topSeguro = Math.round(height * 0.66);

  return (
    <div
      style={{
        position: "absolute",
        top: topSeguro,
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
          opacity: visibilidad,
          transform: `translateY(${interpolate(visibilidad, [0, 1], [10, 0])}px)`,
          maxWidth: 960,
          textAlign: "center",
          fontSize: 40,
          fontWeight: 800,
          lineHeight: 1.24,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          textShadow: "0 4px 18px rgba(0, 0, 0, 0.85)",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: 12,
          rowGap: 4,
        }}
      >
        {palabras.map((palabra, index) => {
          const limpia = limpiarPalabra(palabra);
          const esDestacada =
            PALABRAS_CLAVE.has(limpia) || /\d/.test(limpia) || limpia.length >= 8;

          return (
            <span
              key={`${palabra}-${index}`}
              style={{
                color: esDestacada ? "#F3C64F" : "#F6F7FA",
              }}
            >
              {palabra}
            </span>
          );
        })}
      </div>
    </div>
  );
};