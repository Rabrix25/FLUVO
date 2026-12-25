// Una paleta por tono narrativo. Los nombres de tono son los de exp_director.py (TONOS).
export type Paleta = { cielo: [string, string]; suelo: [string, string]; tierra: string; acento: string; nube: string };

const PALETAS: Record<string, Paleta> = {
  calido: { cielo: ["#ff9a5a", "#ffe0a8"], suelo: ["#e8b04a", "#dca23c"], tierra: "#9a5a2c", acento: "#ff6b4a", nube: "#fff3df" },
  frio: { cielo: ["#4aa8f0", "#cfeeff"], suelo: ["#e6f3fb", "#d3e8f5"], tierra: "#7fa3bd", acento: "#2f7fe0", nube: "#ffffff" },
  neon: { cielo: ["#1d0b45", "#a02fc0"], suelo: ["#3b2a78", "#33236a"], tierra: "#1d1445", acento: "#ff4fcf", nube: "#6a3fb5" },
  verde: { cielo: ["#4fb4f5", "#d8f4ff"], suelo: ["#6cc24a", "#61b340"], tierra: "#8a5a34", acento: "#ff9f1c", nube: "#ffffff" },
  oscuro: { cielo: ["#0b0a26", "#47307f"], suelo: ["#48407f", "#403872"], tierra: "#241d4c", acento: "#b197fc", nube: "#5a4a99" },
  dorado: { cielo: ["#e8932c", "#ffe9a6"], suelo: ["#e3c46e", "#d8b75d"], tierra: "#94682c", acento: "#c8501e", nube: "#fff6d8" },
  rojo: { cielo: ["#3a0a18", "#d8483c"], suelo: ["#7a3a3c", "#6e3234"], tierra: "#3c181c", acento: "#ffb02e", nube: "#8e3a3c" },
};
export const paleta = (tono: string): Paleta => PALETAS[tono] ?? PALETAS.verde;
