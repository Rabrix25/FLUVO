import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Escena } from "../guionData";
import { obtenerPaletaPorGuion, PaletaTema } from "../temasVisuales";

type IconoVisual =
  | "cohete"
  | "orbita"
  | "satelite"
  | "estrella"
  | "relaciones"
  | "comida"
  | "deporte"
  | "mente"
  | "tiempo"
  | "contraste"
  | "finanzas"
  | "ciencia"
  | "tecnologia"
  | "brujula";

const PALABRAS_POR_ICONO: Record<IconoVisual, string[]> = {
  cohete: ["cohete", "lanzamiento", "despegue", "apollo", "gagarin", "misión", "mision", "propulsión", "nasa"],
  orbita: ["órbita", "orbita", "planeta", "marte", "luna", "tierra", "gravedad", "espacio", "espacial"],
  satelite: ["satélite", "satelite", "sputnik", "señal", "estación", "estacion", "telescopio", "sonda"],
  estrella: ["estrella", "galaxia", "universo", "cosmos", "luz", "futuro", "constelación"],
  tecnologia: ["ia", "inteligencia artificial", "código", "software", "chip", "algoritmo", "robot", "internet"],
  finanzas: ["dinero", "inversión", "bitcoin", "mercado", "economía", "banco", "dólar", "negocio", "inflación"],
  ciencia: ["átomo", "atomo", "adn", "cuántica", "célula", "física", "química", "descubrimiento"],
  relaciones: ["pareja", "corazon", "corazón", "conexion", "conexión", "cultura", "respeto", "vinculo", "vínculo"],
  comida: ["comida", "comer", "cocina", "plato", "receta", "ingrediente", "sabor", "dieta", "nutricion", "agua"],
  deporte: ["deporte", "entrenar", "gimnasio", "correr", "fuerza", "musculo", "músculo", "fisico", "físico"],
  mente: ["mente", "mental", "habito", "hábito", "enfoque", "atencion", "estres", "estrés", "calma", "pensar"],
  tiempo: ["tiempo", "hora", "horas", "dia", "día", "noche", "rapido", "rápido", "lento", "proceso", "1957", "1969"],
  contraste: ["pero", "sin embargo", "error", "evitar", "diferencia", "vs", "cambio", "perder", "ganar"],
  brujula: [],
};

const POOL_ESPACIO: IconoVisual[] = ["cohete", "orbita", "satelite", "estrella"];
const POOL_GENERAL: IconoVisual[] = ["brujula", "orbita", "estrella", "contraste", "mente", "tiempo"];

function detectarIcono(texto: string, idx: number, paletaClave: string): IconoVisual {
  const bajo = texto.toLowerCase();

  for (const icono of Object.keys(PALABRAS_POR_ICONO) as IconoVisual[]) {
    if (PALABRAS_POR_ICONO[icono].some((p) => bajo.includes(p))) {
      // Si es un tema espacial, alterna entre los 4 íconos del pool para no repetir siempre el mismo
      if (paletaClave === "espacio" && ["orbita", "cohete", "satelite"].includes(icono)) {
        return POOL_ESPACIO[(idx + POOL_ESPACIO.indexOf(icono)) % POOL_ESPACIO.length];
      }
      return icono;
    }
  }

  if (paletaClave === "espacio") {
    return POOL_ESPACIO[idx % POOL_ESPACIO.length];
  }
  return POOL_GENERAL[idx % POOL_GENERAL.length];
}

function extraerConceptoClave(frase: string, respaldo: string): string {
  const limpiar = (s: string) =>
    s.replace(/\[?\s*l[íi]ne[ao]\s+(en\s+)?blanco\s*\]?\.?/gi, "").trim();

  const base = limpiar(frase) || limpiar(respaldo);

  const stop = new Set([
    "el", "la", "los", "las", "un", "una", "unos", "unas",
    "de", "del", "al", "en", "por", "para", "con", "sin",
    "y", "o", "que", "es", "son", "su", "sus", "tu", "tus",
    "mi", "mis", "se", "te", "lo", "le", "como", "mas", "más",
    "pero", "hay", "ser", "estar",
  ]);

  const palabras = base
    .toLowerCase()
    .replace(/[.,;:!?¿¡"()]/g, "")
    .split(/\s+/)
    .filter((p) => p.length > 2 && !stop.has(p));

  if (palabras.length === 0) {
    return base ? base.slice(0, 22).toUpperCase() : "FLUVO";
  }

  return palabras.slice(0, 2).join(" ").toUpperCase();
}

const GraficoTematico: React.FC<{
  icono: IconoVisual;
  paleta: PaletaTema;
  frame: number;
  fps: number;
  pulso: number;
}> = ({ icono, paleta, frame, fps, pulso }) => {
  const entrada = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 135 },
  });

  const escalaBase = interpolate(entrada, [0, 1], [0.8, 1]) + pulso * 0.06;
  const flotar = Math.sin(frame / 9) * 7;
  const rotacionAnillo = (frame * 0.6) % 360;

  return (
    <div
      style={{
        transform: `translateY(${flotar}px) scale(${escalaBase})`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg width="248" height="248" viewBox="0 0 240 240" fill="none">
        <defs>
          <radialGradient id={`aura-${icono}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={paleta.primario} stopOpacity="0.34" />
            <stop offset="65%" stopColor={paleta.secundario} stopOpacity="0.1" />
            <stop offset="100%" stopColor={paleta.primario} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Aura pulsante con color del tema */}
        <circle cx="120" cy="120" r={92 + pulso * 10} fill={`url(#aura-${icono})`} />

        {/* Anillo exterior giratorio */}
        <g transform={`rotate(${rotacionAnillo} 120 120)`}>
          <circle
            cx="120"
            cy="120"
            r="84"
            stroke={`${paleta.primario}55`}
            strokeWidth="2.5"
            strokeDasharray="12 10"
          />
          <circle cx="204" cy="120" r="4.5" fill={paleta.secundario} />
        </g>

        {icono === "cohete" && (
          <>
            <path
              d="M120 56C136 74 144 98 144 128L120 144L96 128C96 98 104 74 120 56Z"
              fill={`${paleta.primario}26`}
              stroke={paleta.primario}
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path d="M96 116L76 138L96 134" fill={`${paleta.secundario}44`} stroke={paleta.secundario} strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M144 116L164 138L144 134" fill={`${paleta.secundario}44`} stroke={paleta.secundario} strokeWidth="3.5" strokeLinejoin="round" />
            <circle cx="120" cy="100" r="10" fill={paleta.acentoTexto} />
            <path d="M110 148L120 176L130 148" fill={`${paleta.acentoTexto}88`} stroke={paleta.acentoTexto} strokeWidth="3" strokeLinejoin="round" />
          </>
        )}

        {icono === "orbita" && (
          <>
            <circle cx="120" cy="120" r="36" fill={`${paleta.primario}28`} stroke={paleta.primario} strokeWidth="4" />
            <ellipse
              cx="120"
              cy="120"
              rx="70"
              ry="24"
              transform="rotate(-24 120 120)"
              stroke={paleta.secundario}
              strokeWidth="3.5"
            />
            <circle cx="176" cy="96" r="9" fill={paleta.acentoTexto} />
          </>
        )}

        {icono === "satelite" && (
          <>
            <rect x="98" y="98" width="44" height="44" rx="8" fill={`${paleta.primario}26`} stroke={paleta.primario} strokeWidth="4" />
            <rect x="52" y="104" width="38" height="32" rx="4" fill={`${paleta.secundario}33`} stroke={paleta.secundario} strokeWidth="3.5" />
            <rect x="150" y="104" width="38" height="32" rx="4" fill={`${paleta.secundario}33`} stroke={paleta.secundario} strokeWidth="3.5" />
            <path d="M90 120H98M142 120H150" stroke={paleta.acentoTexto} strokeWidth="4" />
            <path d="M120 142V162M106 168C114 176 126 176 134 168" stroke={paleta.acentoTexto} strokeWidth="3.5" strokeLinecap="round" />
          </>
        )}

        {icono === "estrella" && (
          <>
            <path
              d="M120 58L134 106L182 120L134 134L120 182L106 134L58 120L106 106L120 58Z"
              fill={`${paleta.primario}28`}
              stroke={paleta.primario}
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <circle cx="120" cy="120" r="10" fill={paleta.acentoTexto} />
          </>
        )}

        {icono === "tecnologia" && (
          <>
            <rect x="82" y="82" width="76" height="76" rx="14" fill={`${paleta.primario}20`} stroke={paleta.primario} strokeWidth="4" />
            <rect x="102" y="102" width="36" height="36" rx="6" fill={`${paleta.secundario}35`} stroke={paleta.secundario} strokeWidth="3.5" />
            <path d="M104 66V82M136 66V82M104 158V174M136 158V174M66 104H82M66 136H82M158 104H174M158 136H174" stroke={paleta.acentoTexto} strokeWidth="4" strokeLinecap="round" />
          </>
        )}

        {icono === "ciencia" && (
          <>
            <ellipse cx="120" cy="120" rx="64" ry="22" stroke={paleta.primario} strokeWidth="3.5" />
            <ellipse cx="120" cy="120" rx="64" ry="22" transform="rotate(60 120 120)" stroke={paleta.secundario} strokeWidth="3.5" />
            <ellipse cx="120" cy="120" rx="64" ry="22" transform="rotate(-60 120 120)" stroke={paleta.acentoTexto} strokeWidth="3.5" />
            <circle cx="120" cy="120" r="10" fill={paleta.primario} />
          </>
        )}

        {icono === "finanzas" && (
          <>
            <path d="M68 156L100 124L126 142L172 90" stroke={paleta.primario} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M150 90H172V112" stroke={paleta.acentoTexto} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="70" y="164" width="100" height="8" rx="4" fill={`${paleta.secundario}66`} />
          </>
        )}

        {icono === "relaciones" && (
          <>
            <path
              d="M120 166C120 166 64 128 64 90C64 71 79 58 97 58C109 58 116 65 120 72C124 65 131 58 143 58C161 58 176 71 176 90C176 128 120 166 120 166Z"
              fill={`${paleta.primario}26`}
              stroke={paleta.primario}
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <circle cx="120" cy="104" r="8" fill={paleta.secundario} />
          </>
        )}

        {icono === "comida" && (
          <>
            <ellipse cx="120" cy="132" rx="56" ry="24" fill={`${paleta.secundario}24`} stroke={paleta.secundario} strokeWidth="4" />
            <path d="M68 132C68 158 91 174 120 174C149 174 172 158 172 132" stroke={paleta.primario} strokeWidth="4" strokeLinecap="round" />
            <path d="M96 92C92 82 102 74 98 64M120 88C116 78 126 70 122 60M144 92C140 82 150 74 146 64" stroke={paleta.acentoTexto} strokeWidth="3.5" strokeLinecap="round" />
          </>
        )}

        {icono === "deporte" && (
          <>
            <rect x="62" y="100" width="14" height="40" rx="6" fill={paleta.primario} />
            <rect x="164" y="100" width="14" height="40" rx="6" fill={paleta.primario} />
            <rect x="76" y="113" width="88" height="14" rx="5" fill="rgba(255,255,255,0.22)" stroke={paleta.secundario} strokeWidth="3" />
            <circle cx="120" cy="120" r="10" fill={paleta.acentoTexto} />
          </>
        )}

        {icono === "mente" && (
          <>
            <circle cx="120" cy="120" r="46" fill={`${paleta.primario}20`} stroke={paleta.primario} strokeWidth="4" />
            <circle cx="120" cy="120" r="22" stroke={paleta.secundario} strokeWidth="3.5" />
            <circle cx="120" cy="120" r="8" fill={paleta.acentoTexto} />
          </>
        )}

        {icono === "tiempo" && (
          <>
            <circle cx="120" cy="120" r="54" fill={`${paleta.primario}14`} stroke={paleta.primario} strokeWidth="4" />
            <path d="M120 84V120L148 136" stroke={paleta.secundario} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="120" cy="120" r="6" fill={paleta.acentoTexto} />
          </>
        )}

        {icono === "contraste" && (
          <>
            <path d="M68 102H154M154 102L134 82M154 102L134 122" stroke={paleta.primario} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M172 142H86M86 142L106 122M86 142L106 162" stroke={paleta.secundario} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {icono === "brujula" && (
          <>
            <circle cx="120" cy="120" r="52" fill={`${paleta.primario}18`} stroke={paleta.primario} strokeWidth="4" />
            <polygon points="120,76 134,120 120,164 106,120" fill={`${paleta.secundario}44`} stroke={paleta.acentoTexto} strokeWidth="3" strokeLinejoin="round" />
            <circle cx="120" cy="120" r="6" fill="#FFFFFF" />
          </>
        )}
      </svg>
    </div>
  );
};

export const MotorVisualGuion: React.FC<{
  escena: Escena;
  idx?: number;
  paleta?: PaletaTema;
}> = ({ escena, idx = 0, paleta }) => {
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
  const paletaFinal = paleta ?? obtenerPaletaPorGuion(textoContexto);
  const icono = detectarIcono(textoContexto, idx, paletaFinal.clave);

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
        icono={icono}
        paleta={paletaFinal}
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
          backgroundColor: paletaFinal.pillBg,
          border: `1.5px solid ${paletaFinal.pillBorder}`,
          color: "#F8FAFC",
          boxShadow: `0 8px 28px ${paletaFinal.primario}26`,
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
