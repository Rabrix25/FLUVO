import { eio, cl, lerp } from "../../exp1/mundo/util";
import { Vec3 } from "./modelo";

export type Camara = { objetivo: Vec3; giro: number; altura: number; dist: number; focal: number };

// Movimientos lentos que alternan según el número de toma, para que dos tomas iguales no se vean iguales
export const camaraDe = (idx: number, t: number, d: number, base: Partial<Camara> = {}): Camara => {
  const u = eio(cl(t / Math.max(0.1, d)));
  const lado = idx % 2 === 0 ? 1 : -1;
  const dist = base.dist ?? 17;
  return {
    objetivo: base.objetivo ?? [0, 2.6, 0],
    giro: (base.giro ?? 0.3) * lado * lerp(1, 0.55, u),
    altura: base.altura ?? 0.24,
    dist: idx % 3 === 2 ? lerp(dist * 0.93, dist, u) : lerp(dist, dist * 0.93, u),
    focal: base.focal ?? 1900,
  };
};
