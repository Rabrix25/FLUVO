import { cl, eob, seg } from "../../exp1/mundo/util";

// Modelo de datos del motor: todo es una lista de bloques. No sabe cómo se dibuja,
// así que se puede cambiar Render.tsx (p. ej. por three.js) sin tocar piezas ni escenas.
// Ejes: x derecha, y arriba, z hacia la cámara. Unidad = 1 bloque.
export type Vec3 = [number, number, number];
export type Bloque = {
  v: Vec3[]; // 8 vértices, en el orden de caja()
  color: string;
  capa: number; // las capas menores se dibujan antes; dentro de una capa manda la distancia
  rotulos?: Rotulo[]; // se pintan justo después del bloque, en coordenadas finales (no se transforman)
};
export const CAPA = { tierra: 0, suelo: 1, sombra: 2, objetos: 3 };

// Texto o emoji pegado a una cara vertical orientada según `giro`
export type Rotulo = {
  p: Vec3;
  texto: string;
  tipo: "texto" | "emoji";
  alto: number; // altura máxima de letra, en bloques
  ancho: number; // ancho máximo, en bloques
  color?: string;
  giro?: number;
  escala?: number;
};

export const caja = (centro: Vec3, tam: Vec3, color: string, capa = CAPA.objetos): Bloque => {
  const [x, y, z] = centro;
  const [a, b, c] = [tam[0] / 2, tam[1] / 2, tam[2] / 2];
  return {
    color,
    capa,
    v: [
      [x - a, y - b, z - c], [x + a, y - b, z - c], [x + a, y + b, z - c], [x - a, y + b, z - c],
      [x - a, y - b, z + c], [x + a, y - b, z + c], [x + a, y + b, z + c], [x - a, y + b, z + c],
    ],
  };
};

export const transformar = (bs: Bloque[], f: (p: Vec3) => Vec3): Bloque[] => bs.map((b) => ({ ...b, v: b.v.map(f) }));

export const mover = (bs: Bloque[], d: Vec3) => transformar(bs, ([x, y, z]) => [x + d[0], y + d[1], z + d[2]]);

export const girarPunto = (p: Vec3, eje: "x" | "y" | "z", ang: number, o: Vec3 = [0, 0, 0]): Vec3 => {
  const [x, y, z] = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  const c = Math.cos(ang), s = Math.sin(ang);
  const r: Vec3 = eje === "x" ? [x, y * c - z * s, y * s + z * c] : eje === "y" ? [x * c + z * s, y, -x * s + z * c] : [x * c - y * s, x * s + y * c, z];
  return [r[0] + o[0], r[1] + o[1], r[2] + o[2]];
};
export const girar = (bs: Bloque[], eje: "x" | "y" | "z", ang: number, pivote: Vec3 = [0, 0, 0]) =>
  transformar(bs, (p) => girarPunto(p, eje, ang, pivote));

export const escalar = (bs: Bloque[], k: number, pivote: Vec3 = [0, 0, 0]) =>
  transformar(bs, (p) => [0, 1, 2].map((i) => pivote[i] + (p[i] - pivote[i]) * k) as Vec3);

export const aparicion = (t: number, inicio: number, dur = 0.35) => cl(eob(seg(t, inicio, inicio + dur)), 0, 1.2);
