import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Escena } from "../guionData";

const IconoVectorial: React.FC<{
  indice: number;
  activo: boolean;
  tipo: string;
}> = ({ indice, activo, tipo }) => {
  const colorPrincipal = activo ? "#F3C64F" : "#8FA0B8";
  const colorSecundario = activo ? "#58D68D" : "#5D6B82";

  if (tipo === "checklist_accion") {
    return (
      <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
        <rect
          x="4"
          y="4"
          width="26"
          height="26"
          rx="8"
          stroke={colorSecundario}
          strokeWidth="2.5"
        />
        {activo && (
          <path
            d="M10.5 17.5L15 22L24 12.5"
            stroke={colorSecundario}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
    );
  }

  if (tipo === "comparativa_ui") {
    const esSegundo = indice % 2 === 1;
    return (
      <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
        <circle
          cx="17"
          cy="17"
          r="12"
          stroke={esSegundo ? colorSecundario : "#FF7B6B"}
          strokeWidth="2.5"
        />
        {esSegundo ? (
          <path
            d="M12 17.5L15.5 21L22.5 13.5"
            stroke={colorSecundario}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M13 13L21 21M21 13L13 21"
            stroke="#FF7B6B"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        )}
      </svg>
    );
  }

  // Variante dinámica por defecto: nodo/pulso/flecha de progreso
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
      <circle
        cx="17"
        cy="17"
        r="12"
        fill={activo ? "rgba(243, 198, 79, 0.16)" : "rgba(255,255,255,0.04)"}
        stroke={colorPrincipal}
        strokeWidth="2.4"
      />
      <circle cx="17" cy="17" r="5" fill={activo ? "#F3C64F" : colorSecundario} />
    </svg>
  );
};

const OrbeCentralAnimado: React.FC<{
  frame: number;
  fps: number;
  pulso: number;
  progreso: number;
}> = ({ frame, fps, pulso, progreso }) => {
  const entrada = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 110 },
  });
  const flotar = Math.sin(frame / 12) * 6;
  const radio = 54 + pulso * 8;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        opacity: interpolate(entrada, [0, 1], [0, 1]),
        transform: `translateY(${interpolate(entrada, [0, 1], [20, 0]) + flotar}px)`,
      }}
    >
      <svg width="156" height="156" viewBox="0 0 156 156" fill="none">
        <defs>
          <radialGradient id="orbeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F3C64F" stopOpacity="0.35" />
            <stop offset="70%" stopColor="#F3C64F" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#F3C64F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="78" cy="78" r={radio + 16} fill="url(#orbeGlow)" />
        <circle
          cx="78"
          cy="78"
          r={radio}
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="3"
        />
        <circle
          cx="78"
          cy="78"
          r={radio}
          stroke="#F3C64F"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${2 * Math.PI * radio}`}
          strokeDashoffset={`${2 * Math.PI * radio * (1 - progreso)}`}
          transform="rotate(-90 78 78)"
        />
        <circle cx="78" cy="65" r="14" fill="#141821" stroke="#F3C64F" strokeWidth="2.5" />
        <path
          d="M52 108C52 92 63 83 78 83C93 83 104 92 104 108"
          fill="#141821"
          stroke="#F3C64F"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};

export const MiniAnimacionEscena: React.FC<{ escena: Escena }> = ({ escena }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const tiempoActual = escena.inicioSeg + frame / fps;
  const duracionFrames = Math.max(
    1,
    Math.round((escena.finSeg - escena.inicioSeg) * fps)
  );

  const frasesEscena = escena.subtitulosFrases || [];
  let progresoNarracion = Math.min(1, Math.max(0, frame / duracionFrames));

  if (frasesEscena.length > 0) {
    const inicio = frasesEscena[0].inicioSeg;
    const fin = Math.max(inicio + 0.2, frasesEscena[frasesEscena.length - 1].finSeg);
    progresoNarracion = interpolate(tiempoActual, [inicio, fin], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  }

  const fraseActiva = frasesEscena.find(
    (f) => tiempoActual >= f.inicioSeg && tiempoActual <= f.finSeg
  );

  const pulsoVoz = fraseActiva
    ? Math.max(
        0,
        Math.sin(
          ((tiempoActual - fraseActiva.inicioSeg) /
            Math.max(0.2, fraseActiva.finSeg - fraseActiva.inicioSeg)) *
            Math.PI
        )
      )
    : 0;

  // Extraer puntos visuales breves desde nodos o frases sin mostrar bloques de texto largos
  const puntosCrudos =
    escena.nodos && escena.nodos.length > 0
      ? escena.nodos
      : frasesEscena.map((f) => f.texto);

  const puntos = puntosCrudos.slice(0, 3).map((p) => {
    const palabras = p.trim().split(/\s+/);
    return palabras.length > 6 ? `${palabras.slice(0, 6).join(" ")}…` : p;
  });

  const totalPuntos = Math.max(1, puntos.length);
  const indiceActivo = Math.min(
    totalPuntos - 1,
    Math.floor(progresoNarracion * totalPuntos)
  );

  const tipo = escena.tipoVisual || "flujo_pasos";
  const etiqueta = (escena.etiqueta || `CLAVE ${escena.id}`).toUpperCase();

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 940,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 28,
      }}
    >
      {/* Etiqueta conceptual limpia */}
      <div
        style={{
          fontSize: 20,
          fontWeight: 800,
          letterSpacing: 3.2,
          color: "#F3C64F",
          textTransform: "uppercase",
          opacity: interpolate(frame, [0, 10], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        {etiqueta}
      </div>

      {/* Núcleo visual animado */}
      <OrbeCentralAnimado
        frame={frame}
        fps={fps}
        pulso={pulsoVoz}
        progreso={progresoNarracion}
      />

      {/* Título breve de concepto */}
      <div
        style={{
          fontSize: 44,
          fontWeight: 800,
          lineHeight: 1.15,
          textAlign: "center",
          color: "#F7F8FA",
          maxWidth: 860,
          transform: `scale(${1 + pulsoVoz * 0.02})`,
        }}
      >
        {escena.titulo}
      </div>

      {/* Mini-elementos con ícono que aparecen progresivamente con la narración */}
      <div
        style={{
          width: "100%",
          maxWidth: 820,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        {puntos.map((textoPunto, idx) => {
          const umbral = idx / totalPuntos;
          const visible = progresoNarracion >= umbral - 0.02;
          const activo = idx === indiceActivo;
          const completado = idx < indiceActivo;

          const springItem = spring({
            frame: visible ? Math.max(0, frame - idx * 5) : 0,
            fps,
            config: { damping: 13, stiffness: 145 },
          });

          return (
            <div
              key={`${textoPunto}-${idx}`}
              style={{
                opacity: visible ? interpolate(springItem, [0, 1], [0.2, 1]) : 0.12,
                transform: `translateY(${visible ? interpolate(springItem, [0, 1], [18, 0]) : 12}px) scale(${activo ? 1.025 : 1})`,
                display: "flex",
                alignItems: "center",
                gap: 18,
                padding: "14px 22px",
                borderRadius: 18,
                background: activo
                  ? "rgba(243, 198, 79, 0.12)"
                  : completado
                    ? "rgba(88, 214, 141, 0.07)"
                    : "rgba(255, 255, 255, 0.03)",
                border: activo
                  ? "1.5px solid rgba(243, 198, 79, 0.65)"
                  : "1px solid rgba(255, 255, 255, 0.08)",
              }}
            >
              <IconoVectorial indice={idx} activo={activo || completado} tipo={tipo} />

              <span
                style={{
                  fontSize: 26,
                  fontWeight: 700,
                  color: activo ? "#FFF9EC" : completado ? "#D4DCEB" : "#8E99AD",
                  lineHeight: 1.25,
                }}
              >
                {textoPunto}
              </span>
            </div>
          );
        })}
      </div>

      {/* Barra de progreso fina vinculada a la voz */}
      <div
        style={{
          width: "100%",
          maxWidth: 820,
          height: 5,
          borderRadius: 99,
          backgroundColor: "rgba(255, 255, 255, 0.09)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progresoNarracion * 100}%`,
            height: "100%",
            background: "linear-gradient(90deg, #F3C64F 0%, #58D68D 100%)",
          }}
        />
      </div>
    </div>
  );
};