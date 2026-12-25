import React from "react";
import { ajustarFs, emojiSeguro, mezcla } from "../../exp1/mundo/util";
import { Paleta } from "../Tema";
import { Camara } from "./camara";
import { Bloque, Rotulo, Vec3, girarPunto } from "./modelo";

// Dibujante SVG: proyección en perspectiva, caras ocultas fuera y orden de lejos a cerca.
// Determinista y sin GPU. Es el único archivo que sabe cómo se pinta un bloque.
const FUENTE = "Inter, Montserrat, 'Segoe UI', system-ui, sans-serif";
const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const CX = 540, CY = 1080;
const LUZ: Vec3 = [0.42, 0.8, 0.43];
// Caras de caja(), con vértices en sentido antihorario vistas desde fuera
const CARAS = [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]];

const resta = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const punto = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const largo = (a: Vec3) => Math.sqrt(punto(a, a)) || 1;

const aCamara = (p: Vec3, c: Camara): Vec3 => girarPunto(girarPunto(resta(p, c.objetivo), "y", -c.giro), "x", c.altura);
const proyectar = (p: Vec3, c: Camara) => {
  const [x, y, z] = aCamara(p, c);
  const k = c.focal / Math.max(0.5, c.dist - z);
  return { x: CX + x * k, y: CY - y * k };
};

const sombrear = (color: string, luz: number) =>
  luz >= 0.72 ? mezcla(color, "#ffffff", (luz - 0.72) * 0.55) : mezcla(color, "#140b2e", (0.72 - luz) * 0.62);

const carasDe = (b: Bloque, c: Camara, clave: number) => {
  const w = b.v.map((p) => aCamara(p, c));
  const ojo: Vec3 = [0, 0, c.dist];
  return CARAS.flatMap((ids, k) => {
    const normalCam = cruz(resta(w[ids[1]], w[ids[0]]), resta(w[ids[3]], w[ids[0]]));
    if (punto(normalCam, resta(ojo, w[ids[0]])) <= 0) return [];
    const n = cruz(resta(b.v[ids[1]], b.v[ids[0]]), resta(b.v[ids[3]], b.v[ids[0]]));
    const luz = 0.38 + 0.62 * Math.max(0, punto(n, LUZ) / largo(n));
    const fill = sombrear(b.color, luz);
    const pts = ids.map((i) => proyectar(b.v[i], c)).map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");
    return [<polygon key={`${clave}-${k}`} points={pts} fill={fill} stroke={fill} strokeWidth={1.2} strokeLinejoin="round" />];
  });
};

const distancia = (b: Bloque, c: Camara) => {
  const m = b.v.reduce<Vec3>((a, p) => [a[0] + p[0] / 8, a[1] + p[1] / 8, a[2] + p[2] / 8], [0, 0, 0]);
  return largo(resta([0, 0, c.dist], aCamara(m, c)));
};

const RotuloSvg: React.FC<{ r: Rotulo; c: Camara }> = ({ r, c }) => {
  const k = (r.escala ?? 1) / 100; // se escribe a 100 px por bloque y se proyecta sobre la cara
  if (k <= 0.0001) return null;
  const giro = r.giro ?? 0;
  const o = proyectar(r.p, c);
  const ex = proyectar([r.p[0] + Math.cos(giro) * 0.5, r.p[1], r.p[2] - Math.sin(giro) * 0.5], c);
  const ey = proyectar([r.p[0], r.p[1] - 0.5, r.p[2]], c);
  const m = [ex.x - o.x, ex.y - o.y, ey.x - o.x, ey.y - o.y].map((n) => n * 2 * k);
  const emoji = r.tipo === "emoji";
  const texto = emoji ? emojiSeguro(r.texto) : r.texto;
  const fs = emoji ? r.alto * 100 : ajustarFs(texto, r.ancho * 100, r.alto * 100, 12, 900);
  return (
    <text transform={`matrix(${m.join(" ")} ${o.x} ${o.y})`} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight={900} fontFamily={emoji ? EMOJI : FUENTE} fill={r.color ?? "#1b1230"}>
      {texto}
    </text>
  );
};

export const Render: React.FC<{ bloques: Bloque[]; camara: Camara; p: Paleta }> = ({ bloques, camara: c, p }) => {
  const orden = bloques
    .map((b) => ({ b, d: distancia(b, c) }))
    .sort((a, z) => a.b.capa - z.b.capa || z.d - a.d);
  return (
    <svg viewBox="0 0 1080 1920" width="100%" height="100%" style={{ display: "block" }}>
      <defs>
        <linearGradient id="cieloBloques" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.cielo[0]} />
          <stop offset="0.75" stopColor={p.cielo[1]} />
        </linearGradient>
      </defs>
      <rect width={1080} height={1920} fill="url(#cieloBloques)" />
      {orden.map(({ b }, i) => (
        <React.Fragment key={i}>
          {carasDe(b, c, i)}
          {b.rotulos?.map((r, k) => <RotuloSvg key={k} r={r} c={c} />)}
        </React.Fragment>
      ))}
    </svg>
  );
};
