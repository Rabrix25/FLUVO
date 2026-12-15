import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Escena } from "../guionData";

const MascotaAnimada: React.FC<{
  frame: number;
  fps: number;
  rol?: string;
}> = ({ frame, fps, rol }) => {
  const rebote = spring({
    frame,
    fps,
    config: { damping: 11, stiffness: 125 },
  });
  const flotar = Math.sin(frame / 11) * 5;
  const inclinacion =
    rol === "situacion"
      ? Math.sin(frame / 9) * 6
      : Math.sin(frame / 14) * 3.5;
  const colorCuerpo = rol === "situacion" ? "#D97254" : "#E58A5C";

  return (
    <div
      style={{
        position: "absolute",
        top: -26,
        right: 24,
        transform: `translateY(${interpolate(rebote, [0, 1], [22, 0]) + flotar}px) rotate(${inclinacion}deg)`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        zIndex: 4,
      }}
    >
      <div
        style={{
          width: 70,
          height: 60,
          borderRadius: 20,
          backgroundColor: colorCuerpo,
          border: "3px solid #231D18",
          boxShadow: "0 10px 22px rgba(0,0,0,0.22)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          gap: 6,
        }}
      >
        <div style={{ display: "flex", gap: 14 }}>
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: 99,
              backgroundColor: "#231D18",
              display: "inline-block",
            }}
          />
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: 99,
              backgroundColor: "#231D18",
              display: "inline-block",
            }}
          />
        </div>
        {rol === "situacion" ? (
          <div
            style={{
              width: 16,
              height: 4,
              borderRadius: 99,
              backgroundColor: "#231D18",
            }}
          />
        ) : (
          <div
            style={{
              width: 16,
              height: 7,
              borderBottomLeftRadius: 9,
              borderBottomRightRadius: 9,
              border: "2.5px solid #231D18",
              borderTop: "none",
            }}
          />
        )}
      </div>
      <div style={{ display: "flex", gap: 18, marginTop: -2 }}>
        <div
          style={{
            width: 8,
            height: 13,
            backgroundColor: "#231D18",
            borderRadius: 4,
          }}
        />
        <div
          style={{
            width: 8,
            height: 13,
            backgroundColor: "#231D18",
            borderRadius: 4,
          }}
        />
      </div>
    </div>
  );
};

export const EscenaIlustrada: React.FC<{ escena: Escena }> = ({ escena }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const duracionFrames = Math.max(
    1,
    Math.round((escena.finSeg - escena.inicioSeg) * fps)
  );
  const progresoEscena = Math.min(1, Math.max(0, frame / duracionFrames));

  const entrada = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 115 },
  });

  const elementos =
    escena.nodos && escena.nodos.length > 0
      ? escena.nodos
      : (escena.subtitulosFrases || []).map((f) => f.texto);

  const itemsVisibles = elementos.slice(0, 3);
  const indiceActivo = Math.min(
    Math.max(0, itemsVisibles.length - 1),
    Math.floor(progresoEscena * itemsVisibles.length)
  );

  const etiqueta = (escena.etiqueta || `PASO ${escena.id}`).toUpperCase();
  const tipo = escena.tipoVisual || "flujo_pasos";

  return (
    <div
      style={{
        width: "100%",
        opacity: interpolate(entrada, [0, 1], [0, 1]),
        transform: `translateY(${interpolate(entrada, [0, 1], [34, 0])}px)`,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      <MascotaAnimada frame={frame} fps={fps} rol={escena.rol} />

      <div style={{ display: "flex", justifyContent: "center" }}>
        <div
          style={{
            backgroundColor: "#FAF6F0",
            color: "#231D18",
            border: "2px solid #231D18",
            borderRadius: 999,
            padding: "10px 26px",
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: 3,
            boxShadow: "0 8px 20px rgba(0,0,0,0.22)",
          }}
        >
          {etiqueta}
        </div>
      </div>

      <div
        style={{
          backgroundColor: "rgba(251, 247, 241, 0.96)",
          borderRadius: 32,
          border: "2px solid rgba(35, 29, 24, 0.16)",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.34)",
          padding: "34px 34px 38px",
          display: "flex",
          flexDirection: "column",
          gap: 22,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            style={{
              width: 13,
              height: 13,
              borderRadius: 99,
              backgroundColor: "#E06D53",
            }}
          />
          <span
            style={{
              width: 13,
              height: 13,
              borderRadius: 99,
              backgroundColor: "#E5B454",
            }}
          />
          <span
            style={{
              width: 13,
              height: 13,
              borderRadius: 99,
              backgroundColor: "#4EA87E",
            }}
          />
          <span
            style={{
              marginLeft: 10,
              fontSize: 20,
              fontWeight: 700,
              color: "#6E5B4B",
              letterSpacing: 1.5,
            }}
          >
            {escena.rol ? escena.rol.toUpperCase() : "DESARROLLO"}
          </span>
        </div>

        <h1
          style={{
            margin: 0,
            fontSize: 50,
            lineHeight: 1.14,
            fontWeight: 800,
            color: "#1B1612",
          }}
        >
          {escena.titulo}
        </h1>

        {tipo === "flujo_pasos" && (
          <div
            style={{
              backgroundColor: "#F3ECE1",
              borderRadius: 24,
              padding: "22px 20px",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            {itemsVisibles.map((itemTexto, i) => {
              const aparicion = spring({
                frame: Math.max(0, frame - i * 8),
                fps,
                config: { damping: 13, stiffness: 120 },
              });
              const activo = i === indiceActivo;
              const completado = i < indiceActivo;
              return (
                <div
                  key={`${itemTexto}-${i}`}
                  style={{
                    opacity: interpolate(aparicion, [0, 1], [0, 1]),
                    transform: `translateX(${interpolate(aparicion, [0, 1], [-18, 0])}px) scale(${activo ? 1.02 : 1})`,
                    backgroundColor: activo
                      ? "#231D18"
                      : completado
                        ? "#EEF7F1"
                        : "#FFFFFF",
                    color: activo ? "#FFF8EE" : "#231D18",
                    border: activo
                      ? "2px solid #E58A5C"
                      : completado
                        ? "2px solid #68B88E"
                        : "2px solid #E2D6C5",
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
                      minWidth: 36,
                      height: 36,
                      borderRadius: 999,
                      backgroundColor: activo
                        ? "#E58A5C"
                        : completado
                          ? "#2E9E6B"
                          : "#E9DFD0",
                      color: activo || completado ? "#FFFFFF" : "#463B30",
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
          <div
            style={{
              backgroundColor: "#F6F1E9",
              borderRadius: 24,
              padding: "22px 22px",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            {itemsVisibles.map((itemTexto, i) => {
              const marcado = i <= indiceActivo;
              const aparicion = spring({
                frame: Math.max(0, frame - i * 7),
                fps,
                config: { damping: 14, stiffness: 120 },
              });
              return (
                <div
                  key={`${itemTexto}-${i}`}
                  style={{
                    opacity: interpolate(aparicion, [0, 1], [0, 1]),
                    transform: `translateY(${interpolate(aparicion, [0, 1], [14, 0])}px)`,
                    backgroundColor: marcado ? "#FFFFFF" : "#EFE8DC",
                    border: marcado
                      ? "2px solid #2E9E6B"
                      : "2px solid #DFD4C4",
                    borderRadius: 18,
                    padding: "16px 20px",
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    fontSize: 26,
                    fontWeight: 700,
                    color: "#1F1A16",
                  }}
                >
                  <span
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: marcado ? "#2E9E6B" : "#FAF6F0",
                      border: "2px solid #2E9E6B",
                      color: "#FFFFFF",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 20,
                      fontWeight: 800,
                      flexShrink: 0,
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
                backgroundColor: "#FFF2EC",
                border: "2px solid #E06D53",
                borderRadius: 22,
                padding: "20px 22px",
                transform: `translateX(${interpolate(entrada, [0, 1], [-20, 0])}px)`,
              }}
            >
              <div
                style={{
                  fontSize: 19,
                  fontWeight: 800,
                  color: "#B5472A",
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
                  color: "#231D18",
                  lineHeight: 1.3,
                }}
              >
                {itemsVisibles[0] || escena.titulo}
              </div>
            </div>

            <div
              style={{
                backgroundColor: "#EDF8F2",
                border: "2px solid #3B9B6E",
                borderRadius: 22,
                padding: "20px 22px",
                transform: `translateX(${interpolate(entrada, [0, 1], [20, 0])}px)`,
              }}
            >
              <div
                style={{
                  fontSize: 19,
                  fontWeight: 800,
                  color: "#237550",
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
                  color: "#231D18",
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
              fontSize: 28,
              lineHeight: 1.36,
              color: "#463B30",
              fontWeight: 600,
            }}
          >
            {escena.subtitulo}
          </p>
        )}
      </div>
    </div>
  );
};
