import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { Escenario } from "./Escenario";
import { Item } from "./util";

export type VMundo = { tipo: "mundo"; pack: string; escena: string; idx?: number; etiqueta?: string; dato?: string; unidad?: string; items?: Item[]; emojis?: string[]; tono?: string; transicion?: string };

// dur = duración de esta escena en segundos
export const Mundo: React.FC<{ v: VMundo; dur: number }> = ({ v, dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Escenario pack={v.pack} escena={v.escena} idx={v.idx} etiqueta={v.etiqueta} dato={v.dato} unidad={v.unidad} items={v.items} emojis={v.emojis} tono={v.tono} t={f / fps} d={dur} />
    </AbsoluteFill>
  );
};
