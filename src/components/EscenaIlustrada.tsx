import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Escena } from "../guionData";

const IlustracionConcepto: React.FC<{
  frame: number;
  fps: number;
  tipo: string;
  pulso: number;
}> = ({ frame, fps, tipo, pulso }) => {
  const entrada = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 130 },
  });
  const flotar = Math.sin(frame / 10) * 5;
  const rotacion = Math.sin(frame / 16) * 3;

  return (
    <div
      style={{
        position: "absolute",
        top: -28,
        right: 22,
        opacity: interpolate(entrada, [0, 1], [0, 1]),
        transform: `translateY(${interpolate(entrada, [0, 1], [24, 0]) + flotar}px) rotate(${rotacion}deg) scale(${1 + pulso * 0.06})`,
        zIndex: 5,
      }}
    >
      <svg width="84" height="84" viewBox="0 0 84 84" fill="none">
        <circle
          cx="42"
          cy="42"
          r="36"
          fill="#161A24"
          stroke="#F3C64F"
          strokeWidth="2.5"
        />
        {tipo === "checklist_accion" ? (
          <>
            <path
              d="M26 43L37 54L59 31"
              stroke="#58D68D"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : tipo === "comparativa_ui" ? (
          <>
            <path
              d="M24 32H54M54 32L46 24M54 32L46 40"
              stroke="#F3C64F"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M60 52H30M30 52L38 44M30 52L38 60"
              stroke="#8FA1C2"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <circle cx="28" cy="30" r="5" fill="#F3C64F" />
            <circle cx="56" cy="30" r="5" fill="#5DADE2" />
            <circle cx="42" cy="56" r="6" fill="#58D68D" />
            <path
              d="M32 33L39 51M52 33L45 51M33 30H51"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </>
        )}
      </svg>
    </div>
  );
};

export const EscenaIlustrada: React.FC<{ escena: Escena }> = ({ escena }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const tiempoActual = escena.inicioSeg + frame / fps;
  const duracionFrames = Math.max(
    1,
    Math.round((escena.finSeg - escena.inicioSeg) * fps)
  );

  // Calcular progreso sincronizado con las frases de voz de esta escena
  const frasesEscena = escena.subtitulosFrases || [];
  let progresoNarracion = Math.min(1, Math.max(0, frame / duracionFrames));

  if (frasesEscena.length > 0) {
    const primera = frasesEscena[0].inicioSeg;
    const ultima = Math.max(
      primera + 0.2,
      frasesEscena[frasesEscena.length - 1].finSeg
    );
    progresoNarracion = interpolate(tiempoActual, [primera, ultima], [0, 1], {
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

  const entradaEscena = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 125 },
  });

  const elementos =
    escena.nodos && escena.nodos.length > 0
      ? escena.nodos
      : frasesEscena.map((f) => f.texto);

  const itemsVisibles = elementos.slice(0, 3);
  const totalItems = Math.max(1, itemsVisibles.length);

  // Avance progresivo guiado por la narración
  const indiceActivo = Math.min(
    totalItems - 1,
    Math.floor(progresoNarracion * totalItems)
  );

  const etiqueta = (escena.etiqueta || `PASO ${escena.id}`).toUpperCase();
  const tipo = escena.tipoVisual || "flujo_pasos";

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 960,
        opacity: interpolate(entradaEscena, [0, 1], [0, 1]),
        transform: `translateY(${interpolate(entradaEscena, [0, 1], [36, 0])}px)`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        gap: 22,
      }}
    >
      <IlustracionConcepto
        frame={frame}
        fps={fps}
        tipo={tipo}
        pulso={pulsoVoz}
      />

      {/* Pill superior sobrio */}
      <div style={{ display: "flex", justifyContent: "center" }}>
        <div
          style={{
            backgroundColor: "rgba(243, 198, 79, 0.14)",
            color: "#F3C64F",
            border: "1.5px solid rgba(243, 198, 79, 0.45)",
            borderRadius: 999,
            padding: "9px 26px",
            fontSize: 21,
            fontWeight: 800,
            letterSpacing: 3,
            transform: `scale(${1 + pulsoVoz * 0.03})`,
          }}
        >
          {etiqueta}
        </div>
      </div>

      {/* Tarjeta principal oscura de alto contraste */}
      <div
        style={{
          backgroundColor: "rgba(18, 22, 31, 0.92)",
          backdropFilter: "blur(12px)",
          borderRadius: 32,
          border: "1.5px solid rgba(255, 255, 255, 0.12)",
          boxShadow: "0 26px 64px rgba(0, 0, 0, 0.55)",
          padding: "36px 34px 38px",
          display: "flex",
          flexDirection: "column",
          gap: 22,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span
            style={{
              fontSize: 19,
              fontWeight: 700,
              color: "#9AA5B8",
              letterSpacing: 2,
            }}
          >
            {escena.rol ? escena.rol.toUpperCase() : "DESARROLLO"}
          </span>

          {/* Indicador dinámico de ritmo de voz */}
          <div style={{ display: "flex", alignItems: "flex-end", gap: 5, height: 22 }}>
            {[0, 1, 2, 3].map((bar) => {
              const alturaBarra = fraseActiva
                ? 7 +
                  Math.abs(Math.sin(frame / 4 + bar * 1.1)) *
                    (11 + pulsoVoz * 4)
                : 6;
              return (
                <span
                  key={bar}
                  style={{
                    width: 5,
                    height: alturaBarra,
                    borderRadius: 99,
                    backgroundColor: fraseActiva ? "#F3C64F" : "#4A5264",
                  }}
                />
              );
            })}
          </div>
        </div>

        <h1
          style={{
            margin: 0,
            fontSize: 50,
            lineHeight: 1.14,
            fontWeight: 800,
            color: "#F7F8FA",
          }}
        >
          {escena.titulo}
        </h1>

        {/* Barra de avance de la escena sincronizada con la narración */}
        <div
          style={{
            width: "100%",
            height: 6,
            borderRadius: 99,
            backgroundColor: "rgba(255,255,255,0.08)",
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

        {tipo === "flujo_pasos" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {itemsVisibles.map((itemTexto, i) => {
              const umbralInicio = i / totalItems;
              const revelado = progresoNarracion >= umbralInicio - 0.03;
              const activo = i === indiceActivo;
              const completado = i < indiceActivo;

              const animItem = spring({
                frame: revelado ? Math.max(0, frame - i * 6) : 0,
                fps,
                config: { damping: 12, stiffness: 140 },
              });

              return (
                <div
                  key={`${itemTexto}-${i}`}
                  style={{
                    opacity: revelado ? interpolate(animItem, [0, 1], [0.25, 1]) : 0.22,
                    transform: `translateX(${revelado ? interpolate(animItem, [0, 1], [-22, 0]) : -12}px) scale(${activo ? 1.02 + pulsoVoz * 0.015 : 1})`,
                    backgroundColor: activo
                      ? "rgba(243, 198, 79, 0.14)"
                      : completado
                        ? "rgba(88, 214, 141, 0.09)"
                        : "rgba(255, 255, 255, 0.03)",
                    color: activo ? "#FFF9EC" : "#D6DCE8",
                    border: activo
                      ? "1.5px solid #F3C64F"
                      : completado
                        ? "1.5px solid rgba(88, 214, 141, 0.4)"
                        : "1.5px solid rgba(255, 255, 255, 0.08)",
                    borderRadius: 18,
                    padding: "16px 20px",
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    fontSize: 26,
                    fontWeight: 700,
                  }}
                >
                  <span
                    style={{
                      minWidth: 38,
                      height: 38,
                      borderRadius: 999,
                      backgroundColor: activo
                        ? "#F3C64F"
                        : completado
                          ? "#2ECC71"
                          : "rgba(255,255,255,0.1)",
                      color: activo || completado ? "#0E1117" : "#9AA5B8",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 18,
                      fontWeight: 800,
                    }}
                  >
                    {completado ? "✓" : i + 1}
                  </span>
                  <span style={{ lineHeight: 1.25 }}>{itemTexto}</span>
                </div>
              );
            })}
          </div>
        )}

        {tipo === "checklist_accion" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {itemsVisibles.map((itemTexto, i) => {
              const marcado = i <= indiceActivo;
              const activo = i === indiceActivo;
              const animCheck = spring({
                frame: marcado ? Math.max(0, frame - i * 6) : 0,
                fps,
                config: { damping: 12, stiffness: 145 },
              });

              return (
                <div
                  key={`${itemTexto}-${i}`}
                  style={{
                    opacity: marcado ? 1 : 0.35,
                    transform: `translateY(${marcado ? interpolate(animCheck, [0, 1], [14, 0]) : 8}px) scale(${activo ? 1.015 : 1})`,
                    backgroundColor: activo
                      ? "rgba(88, 214, 141, 0.14)"
                      : marcado
                        ? "rgba(255, 255, 255, 0.06)"
                        : "rgba(255, 255, 255, 0.025)",
                    border: activo
                      ? "1.5px solid #58D68D"
                      : "1.5px solid rgba(255, 255, 255, 0.08)",
                    borderRadius: 18,
                    padding: "16px 20px",
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    fontSize: 26,
                    fontWeight: 700,
                    color: "#F4F6FA",
                  }}
                >
                  <span
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: marcado ? "#2ECC71" : "transparent",
                      border: "2px solid #2ECC71",
                      color: "#0B0D12",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 20,
                      fontWeight: 800,
                      flexShrink: 0,
                      transform: `scale(${marcado ? interpolate(animCheck, [0, 1], [0.7, 1]) : 1})`,
                    }}
                  >
                    {marcado ? "✓" : ""}
                  </span>
                  <span style={{ lineHeight: 1.25 }}>{itemTexto}</span>
                </div>
              );
            })}
          </div>
        )}

        {tipo === "comparativa_ui" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div
              style={{
                backgroundColor: "rgba(231, 76, 60, 0.12)",
                border: "1.5px solid rgba(231, 76, 60, 0.55)",
                borderRadius: 22,
                padding: "20px 22px",
                transform: `translateX(${interpolate(entradaEscena, [0, 1], [-24, 0])}px)`,
              }}
            >
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 800,
                  color: "#FF8A7A",
                  letterSpacing: 1.5,
                  marginBottom: 6,
                }}
              >
                ESCENARIO A EVITAR
              </div>
              <div
                style={{
                  fontSize: 27,
                  fontWeight: 700,
                  color: "#F5F7FA",
                  lineHeight: 1.3,
                }}
              >
                {itemsVisibles[0] || escena.titulo}
              </div>
            </div>

            <div
              style={{
                opacity: progresoNarracion > 0.35 ? 1 : 0.4,
                backgroundColor: "rgba(46, 204, 113, 0.13)",
                border: "1.5px solid rgba(46, 204, 113, 0.6)",
                borderRadius: 22,
                padding: "20px 22px",
                transform: `translateX(${interpolate(entradaEscena, [0, 1], [24, 0])}px)`,
              }}
            >
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 800,
                  color: "#6CE59E",
                  letterSpacing: 1.5,
                  marginBottom: 6,
                }}
              >
                ENFOQUE RECOMENDADO
              </div>
              <div
                style={{
                  fontSize: 27,
                  fontWeight: 700,
                  color: "#F5F7FA",
                  lineHeight: 1.3,
                }}
              >
                {itemsVisibles[itemsVisibles.length - 1] ||
                  escena.subtitulo ||
                  escena.titulo}
              </div>
            </div>
          </div>
        )}

        {escena.subtitulo && (
          <p
            style={{
              margin: 0,
              fontSize: 27,
              lineHeight: 1.36,
              color: "#B6C0D2",
              fontWeight: 600,
            }}
          >
            {escena.subtitulo}
          </p>
        )}
      </div>

      {/* Pie dinámico sincronizado con la frase actual */}
      {fraseActiva && (
        <div
          style={{
            backgroundColor: "rgba(255, 255, 255, 0.04)",
            border: "1px solid rgba(255, 255, 255, 0.09)",
            borderRadius: 20,
            padding: "16px 22px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <span
            style={{
              fontSize: 21,
              color: "#CBD3E3",
              fontWeight: 600,
              lineHeight: 1.3,
            }}
          >
            {fraseActiva.texto}
          </span>
          <span
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: "#F3C64F",
              whiteSpace: "nowrap",
            }}
          >
            {Math.round(progresoNarracion * 100)}%
          </span>
        </div>
      )}
    </div>
  );
};