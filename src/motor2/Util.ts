import { random, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const aleatorio = (semilla: string | number) => random(semilla);

// Aparición con resorte. "rebote" se pasa un poco y vuelve; "suave" casi no rebota.
export const useEntrada = (retraso = 0, tipo: "rebote" | "suave" = "rebote") => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({
    frame: f - retraso,
    fps,
    config: tipo === "rebote" ? { damping: 11, stiffness: 150, mass: 0.7 } : { damping: 22, stiffness: 120, mass: 0.8 },
  });
};

const aRgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
};

// Mezcla dos colores hex (t=0 → a, t=1 → b)
export const mezcla = (a: string, b: string, t: number) => {
  const x = aRgb(a);
  const y = aRgb(b);
  const k = clamp(t);
  return `rgb(${Math.round(lerp(x[0], y[0], k))},${Math.round(lerp(x[1], y[1], k))},${Math.round(lerp(x[2], y[2], k))})`;
};

// Color hex con transparencia (alpha 0..1)
export const alfa = (hex: string, a: number) => {
  const [r, g, b] = aRgb(hex);
  return `rgba(${r},${g},${b},${clamp(a)})`;
};
