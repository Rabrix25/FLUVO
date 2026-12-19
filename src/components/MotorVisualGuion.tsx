import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Escena } from "../guionData";

type TemaVisual =
  | "relaciones"
  | "comida"
  | "deporte"
  | "mente"
  | "tiempo"
  | "contraste"
  | "general";

const PALABRAS_POR_TEMA: Record<Exclude<TemaVisual, "general">, string[]> = {
  relaciones: [
    "pareja",
    "corazon",
    "corazón",
    "conexion",
    "conexión",
    "cultura",
    "respeto",
    "autenticidad",
    "emocional",
    "juntos",
    "vinculo",
    "vínculo",
  ],
  comida: [
    "comida",
    "comer",
    "cocina",
    "plato",
    "receta",
    "ingrediente",
    "sabor",
    "dieta",
    "nutricion",
    "nutrición",
    "hambre",
    "agua",
  ],
  deporte: [
    "deporte",
    "entrenar",
    "entrenamiento",
    "gimnasio",
    "correr",
    "fuerza",
    "musculo",
    "músculo",
    "ritmo",
    "fisico",
    "físico",
    "mover",
  ],
  mente: [
    "mente",
    "mental",
    "habito",
    "hábito",
    "habitos",
    "hábitos",
    "enfoque",
    "atencion",
    "atención",
    "estres",
    "estrés",
    "calma",
    "pensar",
  ],
  tiempo: [
    "tiempo",
    "hora",
    "horas",
    "dia",
    "día",
    "dias",
    "días",
    "noche",
    "manana",
    "mañana",
    "rapido",
    "rápido",
    "lento",
    "proceso",
  ],
  contraste: [
    "pero",
    "sin embargo",
    "error",
    "evitar",
    "diferencia",
    "vs",
    "cambio",
    "cambiar",
    "perder",
    "ganar",
    "falsa",
    "real",
  ],
};

function detectarTema(texto: string): TemaVisual {
  const bajo = texto.toLowerCase();

  for (const tema of Object.keys(PALABRAS_POR_TEMA) as Array<
    Exclude<TemaVisual, "general">
  >) {
    if (PALABRAS_POR_TEMA[tema].some((p) => bajo.includes(p))) {
      return tema;
    }
  }
  return "general";
}

function extraerConceptoClave(frase: string, respaldo: string): string {
  const stop = new Set([
    "el",
    "la",
    "los",
    "las",
    "un",
    "una",
    "unos",
    "unas",
    "de",
    "del",
    "al",
    "en",
    "por",
    "para",
    "con",
    "sin",
    "y",
    "o",
    "que",
    "es",
    "son",
    "su",
    "sus",
    "tu",
    "tus",
    "mi",
    "mis",
    "se",
    "te",
    "lo",
    "le",
    "una",
    "como",
    "mas",
    "más",
    "pero",
    "hay",
    "ser",
    "estar",
  ]);

  const palabras = frase
    .toLowerCase()
    .replace(/[.,;:!?¿¡"()]/g, "")
    .split(/\s+/)
    .filter((p) => p.length > 2 && !stop.has(p));

  if (palabras.length === 0) {
    return respaldo.toUpperCase();
  }

  const elegidas = palabras.slice(0, 2);
  return elegidas.join(" ").toUpperCase();
}

const GraficoTematico: React.FC<{
  tema: TemaVisual;
  frame: number;
  fps: number;
  pulso: number;
}> = ({ tema, frame, fps, pulso }) => {
  const entrada = spring({
    frame,
    fps,
    config: { damping: 13, stiffness: 130 },
  });

  const escalaBase =
    interpolate(entrada, [0, 1], [0.85, 1]) + pulso * 0.06;
  const flotar = Math.sin(frame / 10) * 6;

  return (
    <div
      style={{
        transform: `translateY(${flotar}px) scale(${escalaBase})`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg width="240" height="240" viewBox="0 0 240 240" fill="none">
        <defs>
          <radialGradient id="auraTema" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F3C64F" stopOpacity="0.28" />
            <stop offset="70%" stopColor="#F3C64F" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#F3C64F" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Anillo exterior pulsante */}
        <circle
          cx="120"
          cy="120"
          r={88 + pulso * 10}
          fill="url(#auraTema)"
        />
        <circle
          cx="120"
          cy="120"
          r="82"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="2.5"
          strokeDasharray="10 8"
        />

        {tema === "relaciones" && (
          <>
            <path
              d="M120 166C120 166 64 128 64 90C64 71 79 58 97 58C109 58 116 65 120 72C124 65 131 58 143 58C161 58 176 71 176 90C176 128 120 166 120 166Z"
              fill="rgba(243, 198, 79, 0.16)"
              stroke="#F3C64F"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <circle cx="120" cy="104" r="8" fill="#58D68D" />
          </>
        )}

        {tema === "comida" && (
          <>
            <ellipse
              cx="120"
              cy="132"
              rx="56"
              ry="24"
              fill="rgba(88, 214, 141, 0.14)"
              stroke="#58D68D"
              strokeWidth="4"
            />
            <path
              d="M68 132C68 158 91 174 120 174C149 174 172 158 172 132"
              stroke="#F3C64F"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path
              d="M96 92C92 82 102 74 98 64M120 88C116 78 126 70 122 60M144 92C140 82 150 74 146 64"
              stroke="#F3C64F"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          </>
        )}

        {tema === "deporte" && (
          <>
            <rect
              x="62"
              y="100"
              width="14"
              height="40"
              rx="6"
              fill="#F3C64F"
            />
            <rect
              x="164"
              y="100"
              width="14"
              height="40"
              rx="6"
              fill="#F3C64F"
            />
            <rect
              x="76"
              y="113"
              width="88"
              height="14"
              rx="5"
              fill="rgba(255,255,255,0.22)"
              stroke="#58D68D"
              strokeWidth="3"
            />
            <circle cx="120" cy="120" r="10" fill="#58D68D" />
          </>
        )}

        {tema === "mente" && (
          <>
            <circle
              cx="120"
              cy="120"
              r="46"
              fill="rgba(243, 198, 79, 0.12)"
              stroke="#F3C64F"
              strokeWidth="4"
            />
            <circle
              cx="120"
              cy="120"
              r="22"
              stroke="#58D68D"
              strokeWidth="3.5"
            />
            <circle cx="120" cy="120" r="8" fill="#F3C64F" />
          </>
        )}

        {tema === "tiempo" && (
          <>
            <circle
              cx="120"
              cy="120"
              r="54"
              fill="rgba(255,255,255,0.04)"
              stroke="#F3C64F"
              strokeWidth="4"
            />
            <path
              d="M120 84V120L148 136"
              stroke="#58D68D"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="120" cy="120" r="6" fill="#F3C64F" />
          </>
        )}

        {tema === "contraste" && (
          <>
            <path
              d="M68 102H154M154 102L134 82M154 102L134 122"
              stroke="#F3C64F"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M172 142H86M86 142L106 122M86 142L106 162"
              stroke="#58D68D"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {tema === "general" && (
          <>
            <polygon
              points="120,62 172,152 68,152"
              fill="rgba(243, 198, 79, 0.12)"
              stroke="#F3C64F"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <circle cx="120" cy="124" r="11" fill="#58D68D" />
          </>
        )}
      </svg>
    </div>
  );
};

export const MotorVisualGuion: React.FC<{ escena: Escena }> = ({ escena }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const tiempoActual = escena.inicioSeg + frame / fps;
  const frases = escena.subtitulosFrases || [];

  const fraseActiva = frases.find(
    (f) => tiempoActual >= f.inicioSeg && tiempoActual <= f.finSeg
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

  const textoContexto = `${escena.titulo} ${escena.subtitulo || ""} ${fraseActiva?.texto || ""}`;
  const tema = detectarTema(textoContexto);

  const conceptoActivo = extraerConceptoClave(
    fraseActiva?.texto || escena.titulo,
    escena.titulo
  );

  const cambioFraseSpring = spring({
    frame: fraseActiva
      ? Math.max(0, Math.round((tiempoActual - fraseActiva.inicioSeg) * fps))
      : frame,
    fps,
    config: { damping: 14, stiffness: 160 },
  });

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 920,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 28,
      }}
    >
      <GraficoTematico
        tema={tema}
        frame={frame}
        fps={fps}
        pulso={pulso}
      />

      <div
        style={{
          opacity: interpolate(cambioFraseSpring, [0, 1], [0.3, 1]),
          transform: `translateY(${interpolate(cambioFraseSpring, [0, 1], [14, 0])}px) scale(${1 + pulso * 0.03})`,
          padding: "12px 28px",
          borderRadius: 999,
          backgroundColor: "rgba(243, 198, 79, 0.14)",
          border: "1.5px solid rgba(243, 198, 79, 0.55)",
          color: "#FFF8E6",
          fontSize: 28,
          fontWeight: 800,
          letterSpacing: 2.2,
          textAlign: "center",
        }}
      >
        {conceptoActivo}
      </div>
    </div>
  );
};