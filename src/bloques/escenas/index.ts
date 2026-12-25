import { eob, seg } from "../../exp1/mundo/util";
import { NombreEscena, VisualBloques } from "../Datos";
import { Paleta } from "../Tema";
import { Camara, camaraDe } from "../nucleo/camara";
import { Bloque, caja } from "../nucleo/modelo";
import { cuboIcono, letrero } from "../piezas/objetos";
import { ELENCO, personaje } from "../piezas/personaje";
import { arbol, isla, nubes, sombra } from "../piezas/terreno";

export type CtxEscena = { v: VisualBloques; t: number; d: number; idx: number; p: Paleta };
export type Escena = (c: CtxEscena) => { bloques: Bloque[]; camara: Camara };

const HOJAS = ["#3f9b46", "#57a83c", "#2f8a5b"];
const escenario = (p: Paleta, t: number, idx: number): Bloque[] => [
  ...nubes(p, t),
  ...isla(p),
  ...arbol(p, -4.8, -4.4, HOJAS[idx % 3]),
  ...arbol(p, 4.9, -4.8, HOJAS[(idx + 1) % 3]),
];

const presentador: Escena = ({ v, t, d, idx, p }) => {
  const lado = idx % 2 === 0 ? 1 : -1;
  const accion = idx === 0 ? "saludar" : idx % 4 === 3 ? "celebrar" : "hablar";
  const cubos = v.emojis.slice(0, 2).map((e, i) => cuboIcono(e, i ? "#4dabf7" : p.acento, t, [lado * (1.7 - i * 3.4), 5.4 + i * 0.9, -0.4 - i], 0.12 + i * 0.25, i ? 1.5 : 2.1));
  return {
    bloques: [
      ...escenario(p, t, idx),
      sombra(p, -lado * 0.5, 0, 2),
      ...personaje(ELENCO.nova, accion, t, [-lado * 0.5, 0, 0], lado * 0.22),
      ...cubos.flat(),
    ],
    camara: camaraDe(idx, t, d, { objetivo: [0, 3.1, 0], dist: 16.5 }),
  };
};

const cartel: Escena = ({ v, t, d, idx, p }) => {
  const lineas = v.items.length ? v.items.slice(0, 4) : [{ emoji: v.emojis[0] ?? "✨", texto: "" }];
  const lado = idx % 2 === 0 ? 1 : -1;
  const alto = lineas.length === 1 ? 2.3 : lineas.length === 2 ? 1.7 : 1.35;
  return {
    bloques: [
      ...escenario(p, t, idx),
      sombra(p, 0, -1.6, 7.6, 1.2),
      sombra(p, lado * 2.2, 1.8, 1.9),
      ...letrero(lineas, p.acento, t, [0, 0, -1.6], 7, alto, 3.6),
      ...personaje(ELENCO.nova, "hablar", t, [lado * 2.2, 0, 1.8], -lado * 0.35),
    ],
    camara: camaraDe(idx, t, d, { giro: 0.2, dist: 18.5, objetivo: [0, 3.5, 0] }),
  };
};

const cifra: Escena = ({ v, t, d, idx, p }) => {
  const torres = [1.2, 2, 2.9, 3.9].map((h, i) => {
    const u = Math.max(0.02, eob(seg(t, 0.15 + i * 0.14, 0.6 + i * 0.14)));
    return caja([-3.3 + i * 2.2, (h * u) / 2, 0.6], [1.5, h * u, 1.5], ["#ffd23f", "#ff8a4c", "#4dabf7", p.acento][i]);
  });
  const linea = [{ texto: [v.dato, v.unidad].filter(Boolean).join(" ") || "✨" }];
  return {
    bloques: [
      ...escenario(p, t, idx),
      ...torres.map((_, i) => sombra(p, -3.3 + i * 2.2, 0.6, 1.9)),
      sombra(p, -2.6, 3.1, 2),
      ...letrero(linea, p.acento, t, [0, 0, -1.8], 7, 2.2, 4.6),
      ...torres,
      ...personaje(ELENCO.nova, "celebrar", t, [-2.6, 0, 3.1], 0.25),
    ],
    camara: camaraDe(idx, t, d, { giro: 0.22, dist: 18.5, objetivo: [0, 3.6, 0] }),
  };
};

const duelo: Escena = ({ v, t, d, idx, p }) => {
  const lados = [0, 1].flatMap((i) => {
    const x = i ? 2 : -2;
    const it = v.items[i];
    return [
      sombra(p, x, 0.5, 2),
      ...personaje(i ? ELENCO.rai : ELENCO.nova, "hablar", t + i * 1.7, [x, 0, 0.5], i ? -0.45 : 0.45),
      ...cuboIcono(it?.emoji || v.emojis[i] || "✨", i ? "#14b8a6" : "#8b5cf6", t, [x, 5.7, 0], 0.15 + i * 0.3, 2.1),
    ];
  });
  return { bloques: [...escenario(p, t, idx), ...lados], camara: camaraDe(idx, t, d, { giro: 0.14, objetivo: [0, 3.2, 0] }) };
};

// El tipo obliga a que cada escena de catalogo.json exista aquí, y al revés
export const ESCENAS: Record<NombreEscena, Escena> = { presentador, cartel, cifra, duelo };
