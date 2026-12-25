import { mezcla, rnd } from "../../exp1/mundo/util";
import { Paleta } from "../Tema";
import { Bloque, CAPA, Vec3, caja, mover } from "../nucleo/modelo";

const N = 6; // la isla mide (2N+1) x (2N+1) losas

export const isla = (p: Paleta): Bloque[] => {
  const lado = 2 * N + 1;
  const out = [
    caja([0, -2.9, 0], [lado * 0.55, 1.6, lado * 0.55], mezcla(p.tierra, "#000000", 0.18), CAPA.tierra),
    caja([0, -1.35, 0], [lado * 0.85, 1.5, lado * 0.85], p.tierra, CAPA.tierra),
  ];
  for (let x = -N; x <= N; x++) for (let z = -N; z <= N; z++) out.push(caja([x, -0.3, z], [1, 0.6, 1], p.suelo[(x + z) & 1], CAPA.suelo));
  return out;
};

export const sombra = (p: Paleta, x: number, z: number, ancho: number, fondo = ancho): Bloque =>
  caja([x, 0.01, z], [ancho, 0.02, fondo], mezcla(p.suelo[1], "#140b2e", 0.42), CAPA.sombra);

export const arbol = (p: Paleta, x: number, z: number, hoja: string): Bloque[] => [
  sombra(p, x, z, 1.7),
  ...mover([
    caja([0, 0.8, 0], [0.5, 1.6, 0.5], mezcla(p.tierra, "#3a2010", 0.35)),
    caja([0, 2.1, 0], [1.9, 1.1, 1.9], hoja),
    caja([0, 3.0, 0], [1.2, 0.8, 1.2], mezcla(hoja, "#ffffff", 0.12)),
  ], [x, 0, z]),
];

export const nubes = (p: Paleta, t: number): Bloque[] =>
  [0, 1, 2].flatMap((i) => {
    const o: Vec3 = [-9 + i * 8 + t * 0.25 + rnd(i + 3) * 2, 8.6 + rnd(i + 9) * 2.6, -9];
    return mover([caja([0, 0, 0], [3.4, 0.8, 1.2], p.nube, CAPA.tierra), caja([0.3, 0.65, 0], [1.8, 0.7, 1.1], p.nube, CAPA.tierra)], o);
  });
