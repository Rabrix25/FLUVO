import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion";
import { ALTO, ANCHO, FPS, FUENTE, HANDLE } from "./config";
import { Camara, Escena, Fx, TransicionId, Video, palabrasDe } from "./Datos";
import { Mundo, mundoDe } from "./Mundos";
import { ConCamara, useCamara } from "./Camara";
import { Fondo, Particulas } from "./Fondos";
import { EfectoFx, Etiqueta, Transicion } from "./Efectos";
import { RenderVisual } from "./Plantillas";
import { Subtitulos } from "./Subtitulos";

const CAMARAS: Camara[] = ["empujar", "izquierda", "alejar", "derecha", "subir", "empujar", "bajar", "giro"];
const TRANSICIONES: TransicionId[] = ["zoom", "deslizar", "cortina", "giro", "destello"];
const FX_POR_EMOCION: Record<string, Fx> = { asombro: "rayos", energia: "particulas", emocion: "ondas" };

type Inner = { e: Escena; i: number; from: number; dur: number; mundo: Mundo; centros: number[]; valores: number[] };

const EscenaInterna: React.FC<Inner> = ({ e, i, from, dur, mundo, centros, valores }) => {
  const local = useCurrentFrame();
  const f = local + from; // reloj global: el fondo no se reinicia en cada corte
  const amb = centros.length > 1 ? interpolate(f, centros, valores, { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : valores[0] ?? 0;
  const camTipo = e.camara ?? CAMARAS[i % CAMARAS.length];
  const cam = useCamara(camTipo, dur);
  const fx = e.fx ?? FX_POR_EMOCION[e.emocion ?? ""] ?? "ninguno";
  const tr = e.transicion ?? TRANSICIONES[i % TRANSICIONES.length];
  const palabras = palabrasDe(e).map((p) => ({ ...p, t: p.t - e.desde }));
  return (
    <Transicion tipo={tr}>
      {/* el fondo se mueve menos que el primer plano: da sensación de profundidad */}
      <AbsoluteFill style={{ transform: `translate(${cam.x * 0.35}px, ${cam.y * 0.35}px) scale(${1 + (cam.s - 1) * 0.45 + 0.08})`, transformOrigin: "50% 58%" }}>
        <Fondo mundo={mundo} f={f} amb={amb} />
        <Particulas tipo={mundo.particulas} f={f} color={mundo.c.acento} />
      </AbsoluteFill>
      <ConCamara cam={cam}>
        <RenderVisual v={e.visual} m={mundo} dur={dur} desde={e.desde} />
      </ConCamara>
      <EfectoFx tipo={fx} mundo={mundo} f={f} />
      {e.etiqueta ? <Etiqueta texto={e.etiqueta} i={i} /> : null}
      <Subtitulos palabras={palabras} />
    </Transicion>
  );
};

export const Motor2: React.FC<{ datos: Video }> = ({ datos }) => {
  const mundo = mundoDe(datos.mundo);
  const n = datos.escenas.length;
  const centros = datos.escenas.map((e) => Math.round(((e.desde + e.hasta) / 2) * FPS));
  const valores = datos.escenas.map((e, i) => e.ambiente ?? (n > 1 ? i / (n - 1) : 0));
  return (
    <AbsoluteFill style={{ background: mundo.c.b }}>
      {datos.escenas.map((e, i) => {
        const from = Math.round(e.desde * FPS);
        const dur = Math.max(1, Math.round((e.hasta - e.desde) * FPS));
        return (
          <Sequence key={i} from={from} durationInFrames={dur}>
            <EscenaInterna e={e} i={i} from={from} dur={dur} mundo={mundo} centros={centros} valores={valores} />
          </Sequence>
        );
      })}
      <div style={{ position: "absolute", bottom: 150, left: 0, right: 0, textAlign: "center", fontFamily: FUENTE, fontSize: 38, fontWeight: 600, color: "#fff", opacity: 0.8, textShadow: "0 3px 14px rgba(0,0,0,0.6)" }}>{HANDLE}</div>
      {datos.audio ? <Audio src={staticFile(datos.audio)} /> : null}
    </AbsoluteFill>
  );
};
void ANCHO; void ALTO;
