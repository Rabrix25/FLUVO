import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Escena } from "../guionData";

function extraerEtiquetaCorta(texto: string, respaldo: string): string {
  const limpias = texto
    .replace(/[.,;:!?¿¡"()]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (limpias.length === 0) return respaldo;
  return limpias.slice(0, 3).join(" ").toUpperCase();
}

const IconoDinamico: React.FC<{
  variante: number;
  activo: boolean;
  frame: number;
}> = ({ variante, activo, frame }) => {
  const color = activo ? "#F3C64F" : "#7F8CA3";
  const verde = activo ? "#58D68D" : "#5B677A";
  const pulso = activo ? 1 + Math.sin(frame / 6) * 0.08 : 1;

  const mod = variante % 4;

  return (
    <div
      style={{
        transform: `scale(${pulso})`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg width="52" height="52" viewBox="0 0 52 52" fill="none">
        <circle
          cx="26"
          cy="26"
          r="22"
          fill={activo ? "rgba(243, 198, 79, 0.15)" : "rgba(255,255,255,0.03)"}
          stroke={color}
          strokeWidth="2.4"
        />
        {mod === 0 && (
          <path
            d="M16 26.5L23 33.5L36.5 19.5"
            stroke={verde}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {mod === 1 && (
          <path
            d="M28 14L17 28H26L24 38L35 24H26L28 14Z"
            fill={color}
          />
        )}
        {mod === 2 && (
          <>
            <circle cx="26" cy="26" r="11" stroke={color} strokeWidth="2.5" />
            <path
              d="M26 19V26L31 29"
              stroke={verde}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </>
        )}
        {mod === 3 && (
          <>
            <circle cx="19" cy="26" r="4.5" fill={color} />
            <circle cx="33" cy="26" r="4.5" fill={verde} />
            <path
              d="M23.5 26H28.5"
              stroke="#E6ECF5"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </>
        )}
      </svg>
    </div>
  );
};

const GraficoCurvaDinamica: React.FC<{
  progreso: number;
  frame: number;
  pulso: number;
}> = ({ progreso, frame, pulso }) => {
  const largoTotal = 520;
  const avance = interpolate(progreso, [0, 1], [0, largoTotal], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const puntoX = interpolate(progreso, [0, 1], [50, 570], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const puntoY =
    interpolate(progreso, [0, 1], [175, 42], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }) + Math.sin(frame / 7) * 4;

  return (
    <div style={{ width: "100%", display: "flex", justifyContent: "center" }}>
      <svg width="620" height="220" viewBox="0 0 620 220" fill="none">
        <defs>
          <linearGradient id="trazoCurva" x1="50" y1="175" x2="570" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#58D68D" />
            <stop offset="100%" stopColor="#F3C64F" />
          </linearGradient>
        </defs>

        {/* Ejes sutiles */}
        <line
          x1="45"
          y1="190"
          x2="585"
          y2="190"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="2"
        />
        <line
          x1="45"
          y1="25"
          x2="45"
          y2="190"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="2"
        />

        {/* Curva base tenue */}
        <path
          d="M50 175 C 180 172, 260 120, 360 95 C 445 74, 510 52, 570 42"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Curva animada al ritmo de la voz */}
        <path
          d="M50 175 C 180 172, 260 120, 360 95 C 445 74, 510 52, 570 42"
          stroke="url(#trazoCurva)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${avance} ${largoTotal}`}
        />

        {/* Ondas expansivas en el punto activo */}
        <circle
          cx={puntoX}
          cy={puntoY}
          r={16 + pulso * 10}
          fill="rgba(243, 198, 79, 0.22)"
        />
        <circle
          cx={puntoX}
          cy={puntoY}
          r={8 + pulso * 3}
          fill="#F3C64F"
        />
      </svg>
    </div>
  );
};

export const AnimacionDinamica: React.FC<{ escena: Escena }> = ({ escena }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const tiempoActual = escena.inicioSeg + frame / fps;
  const frases = escena.subtitulosFrases || [];

  const fraseActivaIndex = frases.findIndex(
    (f) => tiempoActual >= f.inicioSeg && tiempoActual <= f.finSeg
  );
  const fraseActiva =
    fraseActivaIndex >= 0 ? frases[fraseActivaIndex] : undefined;

  const inicioNarracion = frases.length > 0 ? frases[0].inicioSeg : escena.inicioSeg;
  const finNarracion =
    frases.length > 0
      ? Math.max(inicioNarracion + 0.2, frases[frases.length - 1].finSeg)
      : escena.finSeg;

  const progreso = interpolate(
    tiempoActual,
    [inicioNarracion, finNarracion],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const pulso = fraseActiva
    ? Math.max(
        0,
        Math.sin(
          ((tiempoActual - fraseActiva.inicioSeg) /
            Math.max(0.2, fraseActiva.finSeg - fraseActiva.inicioSeg)) *
            Math.PI
        )
      )
    : 0;

  // Etiquetas cortas visuales derivadas de nodos o de las frases de la escena
  const fuentes =
    escena.nodos && escena.nodos.length > 0
      ? escena.nodos
      : frases.map((f) => f.texto);

  const fichas = fuentes.slice(0, 4).map((fuente, idx) => ({
    id: idx,
    etiqueta: extraerEtiquetaCorta(fuente, `PUNTO ${idx + 1}`),
  }));

  const cantidadFichas = Math.max(1, fichas.length);
  const indiceActivo =
    fraseActivaIndex >= 0
      ? Math.min(cantidadFichas - 1, fraseActivaIndex % cantidadFichas)
      : Math.min(cantidadFichas - 1, Math.floor(progreso * cantidadFichas));

  const usarCurva =
    escena.tipoVisual === "comparativa_ui" || escena.id % 2 === 0;

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 960,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 34,
      }}
    >
      {/* Cabecera minimalista sin caja ni párrafo */}
      <div
        style={{
          fontSize: 21,
          fontWeight: 800,
          letterSpacing: 3.5,
          color: "#F3C64F",
          textTransform: "uppercase",
          opacity: interpolate(frame, [0, 8], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        {(escena.etiqueta || `ESCENA ${escena.id}`).toUpperCase()}
      </div>

      {/* Gráfico animado principal según el ritmo de la voz */}
      {usarCurva ? (
        <GraficoCurvaDinamica
          progreso={progreso}
          frame={frame}
          pulso={pulso}
        />
      ) : (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 28,
            flexWrap: "wrap",
          }}
        >
          {fichas.map((ficha, idx) => {
            const apareceEnFrame = Math.round(
              ((idx / cantidadFichas) * (finNarracion - inicioNarracion) +
                Math.max(0, inicioNarracion - escena.inicioSeg)) *
                fps
            );
            const visible = frame >= apareceEnFrame - 2;
            const springEntrada = spring({
              frame: visible ? Math.max(0, frame - apareceEnFrame) : 0,
              fps,
              config: { damping: 12, stiffness: 150 },
            });
            const activo = idx === indiceActivo && Boolean(fraseActiva);

            return (
              <div
                key={ficha.id}
                style={{
                  opacity: visible ? interpolate(springEntrada, [0, 1], [0, 1]) : 0,
                  transform: `translateY(${visible ? interpolate(springEntrada, [0, 1], [28, 0]) : 28}px) scale(${activo ? 1.07 + pulso * 0.04 : 1})`,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 12,
                  padding: "18px 22px",
                  borderRadius: 24,
                  background: activo
                    ? "rgba(243, 198, 79, 0.14)"
                    : "rgba(255, 255, 255, 0.04)",
                  border: activo
                    ? "1.5px solid rgba(243, 198, 79, 0.7)"
                    : "1px solid rgba(255, 255, 255, 0.1)",
                  minWidth: 185,
                }}
              >
                <IconoDinamico
                  variante={idx + escena.id}
                  activo={activo || idx < indiceActivo}
                  frame={frame}
                />
                <span
                  style={{
                    fontSize: 21,
                    fontWeight: 800,
                    letterSpacing: 1.2,
                    color: activo ? "#FFF9EC" : "#C9D2E2",
                    textAlign: "center",
                  }}
                >
                  {ficha.etiqueta}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Medidor horizontal limpio de progreso de la escena */}
      <div
        style={{
          width: "100%",
          maxWidth: 620,
          height: 6,
          borderRadius: 99,
          backgroundColor: "rgba(255, 255, 255, 0.1)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progreso * 100}%`,
            height: "100%",
            background: "linear-gradient(90deg, #58D68D 0%, #F3C64F 100%)",
          }}
        />
      </div>
    </div>
  );
};