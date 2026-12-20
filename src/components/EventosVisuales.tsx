import React from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import guionRaw from "../../public/guion.json";
import { PaletaTema } from "../temasVisuales";

type Evento = {
  tSeg: number;
  duracionSeg?: number;
  tipo: "numero" | "palabra";
  texto: string;
  pie?: string;
};

const EVENTOS: Evento[] = ((guionRaw as any).eventos ?? []) as Evento[];

const EventoVisual: React.FC<{ ev: Evento; dur: number; paleta: PaletaTema }> = ({ ev, dur, paleta }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const entra = spring({ frame, fps, config: { damping: 12, stiffness: 190, mass: 0.6 } });
  const sale = interpolate(frame, [dur - 8, dur], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const contable = ev.tipo === "numero" && /^\d[\d.,]*$/.test(ev.texto);
  let texto = ev.texto;
  if (contable) {
    const num = parseFloat(ev.texto.replace(/\./g, "").replace(",", "."));
    const dec = /,\d/.test(ev.texto) ? 1 : 0;
    const v = interpolate(frame, [0, Math.round(fps * 0.7)], [0, num], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
    texto = v.toLocaleString("es-CO", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  const tam =
    ev.tipo === "numero"
      ? 210
      : Math.min(160, Math.floor((900 / Math.max(4, ev.texto.length)) * 1.55));

  return (
    <AbsoluteFill style={{ pointerEvents: "none", zIndex: 12 }}>
      <div
        style={{
          position: "absolute",
          top: "17%",
          left: 0,
          right: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          opacity: Math.min(1, entra * 1.4) * sale,
          transform: `translateY(${interpolate(entra, [0, 1], [30, 0])}px) scale(${interpolate(entra, [0, 1], [0.6, 1])})`,
        }}
      >
        <div
          style={{
            fontSize: tam,
            fontWeight: 900,
            letterSpacing: 2,
            color: paleta.acentoTexto,
            textShadow: `0 0 40px ${paleta.primario}AA, 0 6px 22px rgba(0,0,0,0.9)`,
          }}
        >
          {texto}
        </div>
        <div
          style={{
            height: 8,
            width: `${interpolate(entra, [0, 1], [0, 46])}%`,
            borderRadius: 99,
            marginTop: 6,
            background: `linear-gradient(90deg, ${paleta.primario}, ${paleta.secundario})`,
          }}
        />
        {ev.pie ? (
          <div
            style={{
              marginTop: 18,
              fontSize: 44,
              fontWeight: 800,
              letterSpacing: 4,
              color: "#E2E8F0",
              textTransform: "uppercase",
              textShadow: "0 4px 14px rgba(0,0,0,0.9)",
            }}
          >
            {ev.pie}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

export const EventosVisuales: React.FC<{ paleta: PaletaTema }> = ({ paleta }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {EVENTOS.map((ev, i) => {
        const from = Math.max(0, Math.round(ev.tSeg * fps));
        const dur = Math.max(12, Math.round((ev.duracionSeg ?? 1.7) * fps));
        return (
          <Sequence key={i} from={from} durationInFrames={dur}>
            <EventoVisual ev={ev} dur={dur} paleta={paleta} />
          </Sequence>
        );
      })}
    </>
  );
};