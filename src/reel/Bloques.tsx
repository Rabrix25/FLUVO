import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { T } from "./Tema";
import { Visual } from "./Datos";
import { Chispa, Engranaje, Fondo, Maquina, Play, useEntrada } from "./Componentes";

type V<K extends Visual["tipo"]> = Extract<Visual, { tipo: K }>;

// 1) HOOK: número gigante que cuenta + etiqueta
export const BloqueHook: React.FC<{ v: V<"hook"> }> = ({ v }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = useEntrada(4);
  const n = Math.round(interpolate(f, [4, fps * 1.1], [0, v.numero], { easing: Easing.out(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <AbsoluteFill>
      <Fondo color={T.peligro} y={58} />
      <div style={{ position: "absolute", top: 700, left: 0, right: 0, textAlign: "center", fontFamily: T.fuente, transform: `scale(${0.7 + 0.3 * e})`, opacity: e }}>
        <div style={{ fontSize: 260, fontWeight: 900, color: T.texto, textShadow: `0 0 80px ${T.peligro}` }}>
          {n}{v.sufijo}
        </div>
        <div style={{ fontSize: 66, fontWeight: 700, color: T.texto, opacity: 0.9, marginTop: 10 }}>{v.etiqueta}</div>
      </div>
    </AbsoluteFill>
  );
};

// 2) CHAT: tarjeta tipo interfaz con prompt que se escribe + respuesta
export const BloqueChat: React.FC<{ v: V<"chat"> }> = ({ v }) => {
  const e = useEntrada(0);
  const { fps } = useVideoConfig();
  const durPrompt = (v.prompt.length / 24) * fps;
  const eResp = useEntrada(Math.round(durPrompt + 10));
  return (
    <AbsoluteFill>
      <Fondo />
      <div style={{ position: "absolute", top: 560, left: 70, right: 70, fontFamily: T.fuente, opacity: e, transform: `translateY(${(1 - e) * 40}px)` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 26 }}>
          <span style={{ color: T.acento, fontSize: 52 }}>✻</span>
          <span style={{ color: T.texto, fontSize: 42, fontWeight: 700 }}>IA</span>
          <span style={{ color: T.gris, fontSize: 30, padding: "6px 20px", borderRadius: 99, border: `1px solid ${T.borde}`, background: T.tarjeta }}>carpeta</span>
        </div>
        <div style={{ background: T.tarjeta, border: `1px solid ${T.borde}`, borderRadius: 36, padding: 44, minHeight: 330, boxShadow: "0 30px 80px rgba(0,0,0,0.5)" }}>
          <Maquina texto={v.prompt} inicio={6} cps={24} size={50} />
        </div>
        {v.respuesta ? (
          <div style={{ marginTop: 34, background: "#33302a", borderRadius: 30, padding: 38, color: T.texto, fontSize: 44, lineHeight: 1.3, opacity: eResp, transform: `translateY(${(1 - eResp) * 30}px)` }}>
            {v.respuesta}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

// 3) CONCEPTO: icono brillante girando + título
export const BloqueConcepto: React.FC<{ v: V<"concepto"> }> = ({ v }) => {
  const f = useCurrentFrame();
  const e = useEntrada(2);
  const Icono = v.icono === "engranaje" ? <Engranaje size={420} /> : v.icono === "play" ? <Play size={420} /> : <Chispa size={420} />;
  return (
    <AbsoluteFill>
      <Fondo color={T.acento2} y={55} />
      <div style={{ position: "absolute", top: 600, left: 0, right: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 70 }}>
        <div style={{ transform: `scale(${0.5 + 0.5 * e}) rotate(${v.icono === "engranaje" ? f * 1.5 : Math.sin(f / 15) * 6}deg)`, opacity: e }}>{Icono}</div>
        {v.titulo ? (
          <div style={{ fontFamily: T.fuente, fontSize: 76, fontWeight: 900, letterSpacing: 4, color: T.texto, textAlign: "center", opacity: e, textShadow: `0 0 50px ${T.acento}` }}>{v.titulo}</div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

// 4) TARJETAS: opciones que entran una a una
export const BloqueTarjetas: React.FC<{ v: V<"tarjetas"> }> = ({ v }) => (
  <AbsoluteFill>
    <Fondo />
    <div style={{ position: "absolute", top: 560, left: 70, right: 70, display: "flex", flexDirection: "column", gap: 34, fontFamily: T.fuente }}>
      {v.items.map((it, i) => <Tarjeta key={i} i={i} titulo={it.titulo} detalle={it.detalle} />)}
    </div>
  </AbsoluteFill>
);

const Tarjeta: React.FC<{ i: number; titulo: string; detalle: string }> = ({ i, titulo, detalle }) => {
  const e = useEntrada(10 + i * 14);
  return (
    <div style={{ background: T.tarjeta, border: `1px solid ${T.borde}`, borderLeft: `10px solid ${T.acento}`, borderRadius: 30, padding: "38px 44px", opacity: e, transform: `translateX(${(1 - e) * 120}px)`, boxShadow: "0 20px 60px rgba(0,0,0,0.45)" }}>
      <div style={{ color: T.texto, fontSize: 54, fontWeight: 800 }}>{titulo}</div>
      <div style={{ color: T.gris, fontSize: 38, marginTop: 8 }}>{detalle}</div>
    </div>
  );
};

// 5) CTA: pregunta + botón que pulsa
export const BloqueCTA: React.FC<{ v: V<"cta"> }> = ({ v }) => {
  const f = useCurrentFrame();
  const e = useEntrada(2);
  const pulso = 1 + Math.sin(f / 6) * 0.04;
  return (
    <AbsoluteFill>
      <Fondo y={60} />
      <div style={{ position: "absolute", top: 700, left: 0, right: 0, textAlign: "center", fontFamily: T.fuente, opacity: e, transform: `scale(${0.8 + 0.2 * e})` }}>
        <div style={{ fontSize: 190, fontWeight: 900, color: T.texto, textShadow: `0 0 70px ${T.acento}` }}>{v.texto}</div>
        <div style={{ display: "inline-block", marginTop: 60, padding: "28px 90px", borderRadius: 99, background: T.acento, color: "#fff", fontSize: 58, fontWeight: 800, transform: `scale(${pulso})`, boxShadow: `0 0 60px ${T.acento}99` }}>{v.boton}</div>
      </div>
    </AbsoluteFill>
  );
};

export const RenderBloque: React.FC<{ v: Visual }> = ({ v }) => {
  switch (v.tipo) {
    case "hook": return <BloqueHook v={v} />;
    case "chat": return <BloqueChat v={v} />;
    case "concepto": return <BloqueConcepto v={v} />;
    case "tarjetas": return <BloqueTarjetas v={v} />;
    case "cta": return <BloqueCTA v={v} />;
  }
};
