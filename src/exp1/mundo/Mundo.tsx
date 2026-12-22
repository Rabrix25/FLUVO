import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { Escenario } from "./Escenario";
import { Item } from "./util";

export type VMundo = { tipo: "mundo"; pack: string; escena: string; idx?: number; etiqueta?: string; dato?: string; unidad?: string; items?: Item[] };

// dur = duración de esta escena en segundos
export const Mundo: React.FC<{ v: VMundo; dur: number }> = ({ v, dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Escenario pack={v.pack} escena={v.escena} idx={v.idx} etiqueta={v.etiqueta} dato={v.dato} unidad={v.unidad} items={v.items} t={f / fps} d={dur} />
    </AbsoluteFill>
  );
};
