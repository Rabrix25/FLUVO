import type React from "react";
export const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a)); // progreso 0..1 entre a y b
export const eo = (x: number) => 1 - Math.pow(1 - x, 3);
export const eio = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const eob = (x: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
export const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const arco = (a: { x: number; y: number }, b: { x: number; y: number }, alto: number, u: number) =>
  ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) - 4 * alto * u * (1 - u) });
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mezcla = (a: string, b: string, u: number) => {
  const A = hex(a), B = hex(b);
  return "#" + A.map((v, i) => Math.round(lerp(v, B[i], u)).toString(16).padStart(2, "0")).join("");
};

export type Item = { a: string; b: string };
export type Ctx = { t: number; d: number; num: number; items: Item[]; emojis: string[]; tono: string; plano: boolean; unidad: string };
export type Camara = "push" | "pull" | "panIzq" | "panDer" | "quieta";
export type Plantilla = { mundo: (c: Ctx) => React.ReactElement; camara: Camara; impactos?: number[]; fondo: string };
