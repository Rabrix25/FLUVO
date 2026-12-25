import { mezcla } from "../../exp1/mundo/util";
import { Bloque, Rotulo, Vec3, aparicion, caja, escalar, girar, girarPunto, mover } from "../nucleo/modelo";

// Cubo flotante con un emoji en la cara frontal
export const cuboIcono = (emoji: string, color: string, t: number, pos: Vec3, inicio = 0.15, tam = 2): Bloque[] => {
  const k = aparicion(t, inicio);
  if (k <= 0) return [];
  const giro = Math.sin(t * 1.3) * 0.16;
  const p: Vec3 = [pos[0], pos[1] + Math.sin(t * 2.1) * 0.14, pos[2]];
  const cara = girarPunto([0, 0, (tam / 2) * k + 0.08 * k], "y", giro);
  const bs = [caja([0, 0, 0], [tam, tam, tam], color), caja([0, 0, tam / 2 + 0.03], [tam * 0.82, tam * 0.82, 0.06], mezcla(color, "#ffffff", 0.72))];
  const [cubo, panel] = mover(girar(escalar(bs, k), "y", giro), p);
  return [cubo, { ...panel, rotulos: [{ p: [p[0] + cara[0], p[1] + cara[1], p[2] + cara[2]], texto: emoji, tipo: "emoji", alto: tam * 0.56, ancho: tam, giro, escala: k }] }];
};

export type Linea = { emoji?: string; texto: string };

// Letrero de madera con hasta 4 líneas. `pos` es el centro de su base.
export const letrero = (lineas: Linea[], acento: string, t: number, pos: Vec3, ancho = 7.2, altoLinea = 1.35, base = 1.1): Bloque[] => {
  const n = Math.max(1, lineas.length);
  const alto = n * altoLinea + 0.7;
  const k = aparicion(t, 0.05, 0.4);
  if (k <= 0) return [];
  const cy = base + alto / 2;
  const [posteA, posteB, marco, panel] = mover(escalar([
    caja([-ancho * 0.36, cy / 2, -0.2], [0.45, cy, 0.4], "#7a4b2a"),
    caja([ancho * 0.36, cy / 2, -0.2], [0.45, cy, 0.4], "#7a4b2a"),
    caja([0, cy, 0.1], [ancho + 0.4, alto + 0.4, 0.4], acento),
    caja([0, cy, 0.35], [ancho, alto, 0.14], "#fff8ea"),
  ], k), pos);
  const rotulos = lineas.flatMap((l, i): Rotulo[] => {
    const e = aparicion(t, 0.3 + i * 0.16);
    const y = pos[1] + base + alto - 0.35 - altoLinea * (i + 0.5);
    const z = pos[2] + 0.44;
    const conEmoji = !!l.emoji && !!l.texto;
    const letra = altoLinea * 0.68;
    const texto: Rotulo[] = l.texto
      ? [{ p: [pos[0] + (conEmoji ? 0.75 : 0), y, z], texto: l.texto, tipo: "texto", alto: letra, ancho: ancho - (conEmoji ? 2.3 : 0.8), escala: e }]
      : [];
    const icono: Rotulo[] = l.emoji
      ? [{ p: [pos[0] + (conEmoji ? -ancho / 2 + 0.95 : 0), y, z], texto: l.emoji, tipo: "emoji", alto: letra, ancho: 1.4, escala: e }]
      : [];
    return [...icono, ...texto];
  });
  return [posteA, posteB, marco, { ...panel, rotulos }];
};
