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

// Defensa en render: si el JSON trae un glifo no emoji (p. ej. caracteres CJK), usa un emoji seguro.
export const emojiSeguro = (s: string | undefined, fallback = "✨"): string => {
  const t = (s ?? "").trim();
  if (!t) return fallback;
  const cps = Array.from(t);
  if (cps.length > 16) return fallback;
  let tienePicto = false;
  for (const ch of cps) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= 0x2e80 && cp <= 0x9fff) return fallback;
    if (cp >= 0xac00 && cp <= 0xd7af) return fallback;
    if (cp >= 0x3040 && cp <= 0x30ff) return fallback;
    const picto = (cp >= 0x1f000 && cp <= 0x1faff) || (cp >= 0x2300 && cp <= 0x2bff) || (cp >= 0x2600 && cp <= 0x27bf);
    if (picto) tienePicto = true;
    const valido = picto || [0xfe0f, 0x200d, 0x20e3].includes(cp) || (cp >= 0x1f3fb && cp <= 0x1f3ff);
    if (!valido) return fallback;
  }
  return tienePicto ? t : fallback;
};

// Ancho aproximado de un texto en px para ajustar tipografía dentro de un límite fijo.
export const anchoTexto = (txt: string, fs: number, peso = 800): number => {
  const factor = peso >= 850 ? 0.66 : peso >= 750 ? 0.61 : 0.56;
  return Array.from(txt || "").reduce((acc, ch) => {
    if (ch === " ") return acc + fs * 0.3;
    const ancho = /[A-ZÁÉÍÓÚÑ0-9]/.test(ch) ? factor : factor * 0.94;
    return acc + fs * ancho;
  }, 0);
};

export const ajustarFs = (txt: string, maxW: number, maxFs: number, minFs = 24, peso = 800): number => {
  const w100 = anchoTexto(txt, 100, peso);
  if (w100 <= 0) return maxFs;
  return Math.max(minFs, Math.min(maxFs, Math.floor((maxW / w100) * 100)));
};

// Parte un texto en como máximo `maxLineas`; la última línea absorbe el resto para no perder palabras.
export const partirTexto = (txt: string, maxChars: number, maxLineas = 2): string[] => {
  const s = (txt || "").trim().replace(/\s+/g, " ");
  if (!s) return [];
  const words = s.split(" ");
  const lines: string[] = [];
  let i = 0;
  while (i < words.length && lines.length < maxLineas) {
    if (lines.length === maxLineas - 1) {
      lines.push(words.slice(i).join(" "));
      break;
    }
    let line = words[i++];
    while (i < words.length && (line + " " + words[i]).length <= maxChars) {
      line += " " + words[i++];
    }
    lines.push(line);
  }
  return lines;
};

export type Item = { a: string; b: string };
export type Ctx = { t: number; d: number; num: number; items: Item[]; emojis: string[]; tono: string; plano: boolean; unidad: string };
export type Camara = "push" | "pull" | "panIzq" | "panDer" | "quieta";
export type Plantilla = { mundo: (c: Ctx) => React.ReactElement; camara: Camara; impactos?: number[]; fondo: string };
