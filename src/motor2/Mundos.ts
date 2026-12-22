// Cada "mundo" es la identidad visual de un video: colores, fondo y partículas propias.
export type FondoId =
  | "cancha" | "parquet" | "oceano" | "espacio" | "cielo" | "tech" | "naturaleza"
  | "ciudad" | "ciencia" | "dinero" | "cocina" | "musica" | "abstracto";

export type PartId = "burbujas" | "estrellas" | "hojas" | "chispas" | "polvo" | "codigo" | "monedas" | "notas" | "vapor" | "ninguna";

export type Mundo = {
  id: string;
  fondo: FondoId;
  particulas: PartId;
  // a/b = degradado del fondo, acento/acento2 = colores de destacados
  c: { a: string; b: string; acento: string; acento2: string };
};

export const MUNDOS: Record<string, Mundo> = {
  futbol: { id: "futbol", fondo: "cancha", particulas: "chispas", c: { a: "#1f9d3a", b: "#0b5a22", acento: "#ffd60a", acento2: "#ffffff" } },
  baloncesto: { id: "baloncesto", fondo: "parquet", particulas: "chispas", c: { a: "#c98a4b", b: "#8a5528", acento: "#ff7a1a", acento2: "#ffd9a8" } },
  oceano: { id: "oceano", fondo: "oceano", particulas: "burbujas", c: { a: "#49b3ff", b: "#031a3a", acento: "#7fe9ff", acento2: "#ffb347" } },
  espacio: { id: "espacio", fondo: "espacio", particulas: "estrellas", c: { a: "#5b2a9d", b: "#05030f", acento: "#9b8cff", acento2: "#ff8ad8" } },
  cielo: { id: "cielo", fondo: "cielo", particulas: "polvo", c: { a: "#3b9cff", b: "#bfe6ff", acento: "#ffd54a", acento2: "#ff7a59" } },
  tecnologia: { id: "tecnologia", fondo: "tech", particulas: "codigo", c: { a: "#0b1030", b: "#02040f", acento: "#27f0c6", acento2: "#6c7bff" } },
  naturaleza: { id: "naturaleza", fondo: "naturaleza", particulas: "hojas", c: { a: "#7fd36b", b: "#17503a", acento: "#ffe066", acento2: "#ff9f43" } },
  ciudad: { id: "ciudad", fondo: "ciudad", particulas: "polvo", c: { a: "#ff9a55", b: "#2a1550", acento: "#ffcf5a", acento2: "#5ad0ff" } },
  ciencia: { id: "ciencia", fondo: "ciencia", particulas: "chispas", c: { a: "#1a0f4a", b: "#04141f", acento: "#4dffc3", acento2: "#ff5ad1" } },
  dinero: { id: "dinero", fondo: "dinero", particulas: "monedas", c: { a: "#0f5a3a", b: "#03150e", acento: "#ffd24a", acento2: "#5dffa0" } },
  cocina: { id: "cocina", fondo: "cocina", particulas: "vapor", c: { a: "#ff9a3c", b: "#8a2d1a", acento: "#fff1c9", acento2: "#ffd24a" } },
  musica: { id: "musica", fondo: "musica", particulas: "notas", c: { a: "#d1189a", b: "#1b0538", acento: "#ffe14a", acento2: "#5af0ff" } },
  abstracto: { id: "abstracto", fondo: "abstracto", particulas: "polvo", c: { a: "#2a2f6b", b: "#0a0b1c", acento: "#ff8a3d", acento2: "#5ad0ff" } },
};

export const mundoDe = (id?: string): Mundo => (id && MUNDOS[id]) || MUNDOS.abstracto;
