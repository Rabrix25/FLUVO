import { Bloque, Vec3, caja, girar, mover } from "../nucleo/modelo";

export type Accion = "hablar" | "saludar" | "senalar" | "celebrar";
export type Ropa = { piel: string; pelo: string; camisa: string; pantalon: string };

// Elenco propio de FLUVO. Diseño original: sin caras, logos ni ropa de juegos existentes.
export const ELENCO: Record<"nova" | "rai", Ropa> = {
  nova: { piel: "#e8b58c", pelo: "#3a2352", camisa: "#8b5cf6", pantalon: "#2c2f56" },
  rai: { piel: "#a9714b", pelo: "#231815", camisa: "#14b8a6", pantalon: "#5a3b2e" },
};

const HOMBRO = 2.35;
const brazo = (lado: number, ropa: Ropa): Bloque[] => [
  caja([lado * 0.9, 1.95, 0], [0.42, 0.8, 0.5], ropa.camisa),
  caja([lado * 0.9, 1.3, 0], [0.4, 0.5, 0.46], ropa.piel),
];

// Mide unos 3,6 bloques. giro 0 = mira a la cámara.
export const personaje = (ropa: Ropa, accion: Accion, t: number, pos: Vec3 = [0, 0, 0], giro = 0): Bloque[] => {
  const salto = accion === "celebrar" ? Math.abs(Math.sin(t * 6)) * 0.55 : 0;
  const respira = Math.sin(t * 3) * 0.03;
  const boca = 0.07 + 0.12 * Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3 + 1));
  const parpadeo = t % 2.7 > 2.58 ? 0.04 : 0.2;

  // ángulo sobre z (abrir) y sobre x (adelante) de cada brazo
  const bamboleo = Math.sin(t * 4) * 0.18;
  const izq = { z: accion === "celebrar" ? 2.7 : -0.06, x: accion === "celebrar" ? 0 : bamboleo };
  const der = {
    z: accion === "saludar" ? 2.55 + Math.sin(t * 9) * 0.28 : accion === "celebrar" ? 2.7 : accion === "senalar" ? 1.75 : 0.06,
    x: accion === "hablar" ? -0.75 + bamboleo : 0,
  };
  const mover1 = (lado: number, a: { z: number; x: number }) => {
    const pivote: Vec3 = [lado * 0.8, HOMBRO - 0.1, 0];
    const abrir = lado > 0 ? a.z : -Math.abs(a.z);
    return girar(girar(brazo(lado, ropa), "x", a.x, pivote), "z", abrir, pivote);
  };

  const cabeza = girar([
    caja([0, 2.98, 0], [1.08, 1.0, 1.0], ropa.piel),
    caja([0, 3.56, -0.04], [1.2, 0.3, 1.14], ropa.pelo),
    caja([0, 3.1, -0.5], [1.18, 0.8, 0.22], ropa.pelo),
    caja([-0.25, 3.06, 0.52], [0.15, parpadeo, 0.05], "#1b1230"),
    caja([0.25, 3.06, 0.52], [0.15, parpadeo, 0.05], "#1b1230"),
    caja([0, 2.74, 0.52], [0.34, boca, 0.05], "#7a2636"),
  ], "z", Math.sin(t * 2.3) * 0.05, [0, 2.5, 0]);

  const cuerpo = [
    caja([0, 1.72, 0], [1.34, 1.36, 0.7], ropa.camisa),
    ...cabeza,
    ...mover1(-1, izq),
    ...mover1(1, der),
  ];
  const todo = [
    caja([-0.35, 0.52, 0], [0.6, 1.04, 0.62], ropa.pantalon),
    caja([0.35, 0.52, 0], [0.6, 1.04, 0.62], ropa.pantalon),
    ...mover(cuerpo, [0, respira, 0]),
  ];
  return mover(girar(todo, "y", giro), [pos[0], pos[1] + salto, pos[2]]);
};
