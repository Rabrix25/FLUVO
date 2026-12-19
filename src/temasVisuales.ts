export type TemaClave = "espacio" | "tecnologia" | "historia" | "finanzas" | "ciencia" | "general";

export interface PaletaTema {
  clave: TemaClave;
  fondoBase: string;
  gradienteOverlay: string;
  primario: string;
  secundario: string;
  acentoTexto: string;
  pillBg: string;
  pillBorder: string;
}

const PALETAS: Record<TemaClave, PaletaTema> = {
  espacio: {
    clave: "espacio",
    fondoBase: "#050814",
    gradienteOverlay:
      "radial-gradient(circle at 50% 35%, rgba(16, 42, 96, 0.35) 0%, rgba(5, 8, 20, 0.88) 72%, rgba(2, 4, 10, 0.96) 100%)",
    primario: "#38BDF8",
    secundario: "#818CF8",
    acentoTexto: "#7DD3FC",
    pillBg: "rgba(15, 23, 42, 0.78)",
    pillBorder: "rgba(56, 189, 248, 0.6)",
  },
  tecnologia: {
    clave: "tecnologia",
    fondoBase: "#070B12",
    gradienteOverlay:
      "linear-gradient(180deg, rgba(6, 182, 212, 0.14) 0%, rgba(7, 11, 18, 0.85) 55%, rgba(2, 6, 23, 0.96) 100%)",
    primario: "#22D3EE",
    secundario: "#10B981",
    acentoTexto: "#6EE7B7",
    pillBg: "rgba(6, 20, 28, 0.8)",
    pillBorder: "rgba(34, 211, 238, 0.55)",
  },
  historia: {
    clave: "historia",
    fondoBase: "#120E0A",
    gradienteOverlay:
      "radial-gradient(circle at 50% 30%, rgba(180, 120, 50, 0.22) 0%, rgba(18, 14, 10, 0.88) 75%)",
    primario: "#F59E0B",
    secundario: "#E11D48",
    acentoTexto: "#FCD34D",
    pillBg: "rgba(28, 20, 12, 0.82)",
    pillBorder: "rgba(245, 158, 11, 0.55)",
  },
  finanzas: {
    clave: "finanzas",
    fondoBase: "#07120E",
    gradienteOverlay:
      "linear-gradient(180deg, rgba(16, 185, 129, 0.16) 0%, rgba(7, 18, 14, 0.9) 70%)",
    primario: "#34D399",
    secundario: "#FBBF24",
    acentoTexto: "#6EE7B7",
    pillBg: "rgba(6, 28, 20, 0.82)",
    pillBorder: "rgba(52, 211, 153, 0.55)",
  },
  ciencia: {
    clave: "ciencia",
    fondoBase: "#0B0718",
    gradienteOverlay:
      "radial-gradient(circle at 40% 35%, rgba(139, 92, 246, 0.28) 0%, rgba(11, 7, 24, 0.9) 78%)",
    primario: "#A78BFA",
    secundario: "#38BDF8",
    acentoTexto: "#C4B5FD",
    pillBg: "rgba(20, 12, 42, 0.82)",
    pillBorder: "rgba(167, 139, 250, 0.6)",
  },
  general: {
    clave: "general",
    fondoBase: "#0B0F19",
    gradienteOverlay:
      "linear-gradient(180deg, rgba(59, 130, 246, 0.15) 0%, rgba(11, 15, 25, 0.92) 75%)",
    primario: "#60A5FA",
    secundario: "#F59E0B",
    acentoTexto: "#FDE047",
    pillBg: "rgba(15, 23, 42, 0.8)",
    pillBorder: "rgba(96, 165, 250, 0.55)",
  },
};

const REGLAS_TEMA: Array<{ clave: TemaClave; palabras: string[] }> = [
  { clave: "espacio", palabras: ["espacio", "espacial", "nasa", "apollo", "gagarin", "luna", "marte", "cohete", "órbita", "orbita", "planeta", "satélite", "galaxia"] },
  { clave: "tecnologia", palabras: ["ia", "inteligencia artificial", "código", "software", "chip", "algoritmo", "app", "robot", "internet", "programación"] },
  { clave: "finanzas", palabras: ["dinero", "inversión", "bitcoin", "mercado", "economía", "banco", "dólar", "inflación", "negocio"] },
  { clave: "historia", palabras: ["siglo", "guerra", "imperio", "revolución", "antiguo", "historia", "1945", "romano"] },
  { clave: "ciencia", palabras: ["átomo", "adn", "cuántica", "célula", "cerebro", "física", "química", "descubrimiento"] },
];

export function obtenerPaletaPorGuion(textoCompleto: string, temaExplicito?: string): PaletaTema {
  if (temaExplicito && temaExplicito in PALETAS) {
    return PALETAS[temaExplicito as TemaClave];
  }
  const lower = textoCompleto.toLowerCase();
  for (const regla of REGLAS_TEMA) {
    if (regla.palabras.some((p) => lower.includes(p))) {
      return PALETAS[regla.clave];
    }
  }
  return PALETAS.general;
}
