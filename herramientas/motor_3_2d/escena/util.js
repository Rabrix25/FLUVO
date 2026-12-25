export const FPS = 30;
export const W = 1080;
export const H = 1920;
export const PISO = 1400; // línea donde apoyan los pies
export const ZOCALO = 1290; // unión de pared y suelo
export const XS = { izquierda: 285, centro: 540, derecha: 795 };
export const FUENTE = "Montserrat, 'Segoe UI', system-ui, sans-serif";

export const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const suave = (x) => {
  const u = cl(x);
  return u * u * (3 - 2 * u);
};
// Entrada con rebote: 0 -> 1 pasándose un poco
export const rebote = (x) => {
  const u = cl(x);
  return u >= 1 ? 1 : 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2);
};
export const rnd = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mezcla = (a, b, u) => {
  const [x, y] = [rgb(a), rgb(b)];
  return "#" + x.map((v, i) => Math.round(lerp(v, y[i], u)).toString(16).padStart(2, "0")).join("");
};
export const claro = (c, u = 0.2) => mezcla(c, "#ffffff", u);
export const oscuro = (c, u = 0.2) => mezcla(c, "#1a1030", u);
export const tinta = (c) => {
  const [r, g, b] = rgb(c);
  return r * 0.3 + g * 0.59 + b * 0.11 > 150 ? "#2a2140" : "#ffffff";
};
const avisados = new Set();
export const avisar = (t) => {
  if (!avisados.has(t)) console.log("AVISO_M3=" + t);
  avisados.add(t);
};
// Parte un texto en líneas de hasta `max` letras sin cortar palabras
export const lineas = (txt, max) => {
  const out = [""];
  for (const p of txt.split(" ")) {
    const u = out[out.length - 1];
    if (u && (u + " " + p).length > max) out.push(p);
    else out[out.length - 1] = u ? u + " " + p : p;
  }
  return out;
};
export const anchoTexto = (t, fs) => [...t].reduce((a, c) => a + (/[ilj.,;:!'|]/.test(c) ? 0.33 : /[mwMW]/.test(c) ? 0.92 : /[A-ZÁÉÍÓÚÑ]/.test(c) ? 0.74 : c === " " ? 0.3 : 0.62), 0) * fs;
