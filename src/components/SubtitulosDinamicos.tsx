import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import guionRaw from "../../public/guion.json";
import { GuionConfig } from "../guionData";
import { obtenerPaletaPorGuion, PaletaTema } from "../temasVisuales";

const guion = guionRaw as GuionConfig;

const PALABRAS_CLAVE = new Set([
  "no", "si", "sí", "clave", "real", "mejor", "peor", "paso", "pasos",
  "flujo", "sistema", "control", "visual", "simple", "claro",
  "espacio", "luna", "marte", "nasa", "apollo", "gagarin", "cohete",
  "orbita", "órbita", "futuro", "historia", "primer", "primera",
]);

function limpiarPalabra(palabra: string): string {
  return palabra.toLowerCase().replace(/[.,;:!?¿¡"()]/g, "");
}

function limpiarTextoBasura(texto: string): string {
  return texto
    .replace(/\[?\s*l[íi]ne[ao]\s+(en\s+)?blanco\s*\]?\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const SubtitulosDinamicos: React.FC<{ paleta?: PaletaTema }> = ({
  paleta,
}) => {
  const frame = useCurrentFrame();
  const { fps, height } = useVideoConfig();
  const tiempoActual = frame / fps;

  const todasFrases = guion.escenas.flatMap((e) => e.subtitulosFrases || []);
  const activa = todasFrases.find(
    (f) => tiempoActual >= f.inicioSeg && tiempoActual <= f.finSeg
  );

  if (!activa) return null;

  const textoLimpio = limpiarTextoBasura(activa.texto);
  if (!textoLimpio) return null;

  const paletaFinal =
    paleta ??
    obtenerPaletaPorGuion(
      `${(guion as { tema?: string; titulo?: string }).tema ?? ""} ${textoLimpio}`,
      (guion as { tema?: string }).tema
    );

  const palabras = textoLimpio.split(/\s+/).filter(Boolean);

  // Divide en bloques dinámicos de máximo 4 palabras según el avance de la frase
  const TAMANO_BLOQUE = 4;
  const totalBloques = Math.max(1, Math.ceil(palabras.length / TAMANO_BLOQUE));
  const duracionFrase = Math.max(0.25, activa.finSeg - activa.inicioSeg);
  const progresoFrase = Math.min(
    0.9999,
    Math.max(0, (tiempoActual - activa.inicioSeg) / duracionFrase)
  );
  const indiceBloque = Math.floor(progresoFrase * totalBloques);
  const inicioBloque = indiceBloque * TAMANO_BLOQUE;
  const palabrasVisibles = palabras.slice(inicioBloque, inicioBloque + TAMANO_BLOQUE);

  // Animación pop en cada cambio de bloque
  const duracionBloque = duracionFrase / totalBloques;
  const tiempoEnBloque = Math.max(
    0,
    tiempoActual - (activa.inicioSeg + indiceBloque * duracionBloque)
  );
  const pop = spring({
    frame: Math.round(tiempoEnBloque * fps),
    fps,
    config: { damping: 14, stiffness: 180, mass: 0.6 },
  });

  const entrada = interpolate(
    tiempoActual,
    [activa.inicioSeg, activa.inicioSeg + 0.08],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  const salida = interpolate(
    tiempoActual,
    [activa.finSeg - 0.08, activa.finSeg],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );
  const visibilidad = Math.min(entrada, salida);

  const topSeguro = Math.round(height * 0.68);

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
          transform: `translateY(${interpolate(pop, [0, 1], [12, 0])}px) scale(${interpolate(pop, [0, 1], [0.92, 1])})`,
          maxWidth: 960,
          padding: "14px 26px",
          borderRadius: 18,
          backgroundColor: "rgba(5, 8, 20, 0.58)",
          backdropFilter: "blur(6px)",
          border: `1px solid ${paletaFinal.primario}33`,
          textAlign: "center",
          fontSize: 44,
          fontWeight: 900,
          lineHeight: 1.18,
          letterSpacing: 0.8,
          textTransform: "uppercase",
          textShadow: "0 4px 18px rgba(0, 0, 0, 0.9)",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: 14,
          rowGap: 6,
        }}
      >
        {palabrasVisibles.map((palabra, index) => {
          const limpia = limpiarPalabra(palabra);
          const esDestacada =
            PALABRAS_CLAVE.has(limpia) || /\d/.test(limpia) || limpia.length >= 8;

          return (
            <span
              key={`${indiceBloque}-${palabra}-${index}`}
              style={{
                color: esDestacada ? paletaFinal.acentoTexto : "#F8FAFC",
                textShadow: esDestacada
                  ? `0 0 18px ${paletaFinal.primario}AA, 0 4px 14px rgba(0,0,0,0.9)`
                  : "0 4px 14px rgba(0,0,0,0.9)",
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
