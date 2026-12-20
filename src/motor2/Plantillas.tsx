import React from "react";
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ALTO, ANCHO, FUENTE, FUENTE_EMOJI } from "./config";
import { Linea, Visual } from "./Datos";
import { Mundo } from "./Mundos";
import { Sujeto } from "./Sujetos";
import { alfa, clamp, useEntrada } from "./Util";

type V<K extends Visual["tipo"]> = Extract<Visual, { tipo: K }>;
type Props<K extends Visual["tipo"]> = { v: V<K>; m: Mundo; dur: number; desde: number };

const grande = (color: string, size: number): React.CSSProperties => ({
  fontFamily: FUENTE, fontWeight: 900, fontSize: size, color: "#fff", textAlign: "center", lineHeight: 1.05,
  textShadow: `0 6px 0 rgba(0,0,0,0.32), 0 0 46px ${color}`,
});
const TARJETA = (m: Mundo): React.CSSProperties => ({
  background: "rgba(8,10,24,0.62)", border: `3px solid ${alfa(m.c.acento, 0.55)}`, borderRadius: 40,
  boxShadow: "0 24px 60px rgba(0,0,0,0.45)", backdropFilter: "blur(6px)",
});

// ─────────── 1) HÉROE: un solo protagonista que se mueve ───────────
export const Heroe: React.FC<Props<"heroe">> = ({ v, m, dur }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = useEntrada(2);
  const mov = v.movimiento ?? "flotar";
  let x = 0, y = 0, rot = 0, esc = 1, sy = 1, sombra = 1;
  if (mov === "flotar") { y = Math.sin(f / 18) * 28; rot = Math.sin(f / 28) * 5; sombra = 1 - y / 200; }
  if (mov === "rebotar") { const b = Math.abs(Math.sin(f / 11)); y = -b * 230; sy = 1 - (1 - b) * 0.12; sombra = 1 - b * 0.5; rot = f * 2; }
  if (mov === "girar") { rot = f * 3.2; y = Math.sin(f / 20) * 14; }
  if (mov === "latir") { esc = 1 + 0.09 * Math.sin(f / 6); }
  if (mov === "caer") {
    const s = spring({ frame: f - 2, fps, config: { damping: 8, stiffness: 70, mass: 1.1 } });
    y = -(1 - s) * 1300; sombra = clamp(s, 0.2, 1);
  }
  if (mov === "cruzar") {
    x = interpolate(f, [0, dur], [-760, 760], { easing: Easing.inOut(Easing.quad), extrapolateRight: "clamp" });
    const b = Math.abs(Math.sin(f / 9)); y = -b * 150; rot = f * 7; sombra = 1 - b * 0.4;
  }
  const tit = useEntrada(12);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 1400, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ width: 460 * sombra, height: 60, borderRadius: "50%", background: "rgba(0,0,0,0.38)", filter: "blur(12px)", transform: `translateX(${x}px)` }} />
      </div>
      <div style={{ position: "absolute", top: 830, left: 0, right: 0, display: "flex", justifyContent: "center", transform: `translate(${x}px, ${y}px) rotate(${rot}deg) scale(${(0.4 + 0.6 * e) * esc}, ${(0.4 + 0.6 * e) * esc * sy})`, opacity: Math.min(1, e * 1.6) }}>
        <Sujeto s={v.sujeto} size={560} glow={alfa(m.c.acento, 0.75)} />
      </div>
      {v.titulo ? (
        <div style={{ position: "absolute", top: 1480, left: 60, right: 60, ...grande(m.c.acento, 110), transform: `scale(${0.7 + 0.3 * tit})`, opacity: tit }}>{v.titulo}</div>
      ) : null}
    </AbsoluteFill>
  );
};

// ─────────── 2) DATO: cifra gigante que sube ───────────
export const Dato: React.FC<Props<"dato">> = ({ v, m }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const e = useEntrada(2);
  const prog = interpolate(f, [4, fps * 1.3], [0, 1], { easing: Easing.out(Easing.cubic), extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const val = v.numero * prog;
  const entero = Number.isInteger(v.numero);
  const txt = entero ? Math.round(val).toLocaleString("es-CO") : val.toFixed(v.numero < 10 ? 2 : 1).replace(".", ",");
  const pct = (v.sufijo ?? "").includes("%");
  const R = 330;
  const circ = 2 * Math.PI * R;
  const et = useEntrada(16);
  const sj = useEntrada(8);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 800, left: ANCHO / 2 - 380, width: 760, height: 760 }}>
        <svg width={760} height={760} viewBox="0 0 760 760" style={{ transform: `scale(${0.6 + 0.4 * e}) rotate(-90deg)`, opacity: e }}>
          <circle cx={380} cy={380} r={R} fill="rgba(8,10,24,0.5)" stroke={alfa("#ffffff", 0.14)} strokeWidth={34} />
          <circle cx={380} cy={380} r={R} fill="none" stroke={m.c.acento} strokeWidth={34} strokeLinecap="round"
            strokeDasharray={pct ? `${circ * clamp(val / 100)} ${circ}` : `${circ * 0.18} ${circ * 0.07}`}
            strokeDashoffset={pct ? 0 : -f * 9} style={{ filter: `drop-shadow(0 0 24px ${m.c.acento})` }} />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", ...grande(m.c.acento, v.prefijo || v.sufijo ? 190 : 230), transform: `scale(${0.7 + 0.3 * e})` }}>
          <span style={{ fontSize: 120, opacity: 0.9 }}>{v.prefijo ?? ""}</span>{txt}<span style={{ fontSize: 100, marginLeft: 8, opacity: 0.9 }}>{v.sufijo ?? ""}</span>
        </div>
      </div>
      {v.sujeto ? (
        <div style={{ position: "absolute", top: 700, right: 40, transform: `scale(${sj}) rotate(${Math.sin(f / 10) * 8}deg)` }}>
          <Sujeto s={v.sujeto} size={250} glow={alfa(m.c.acento, 0.6)} />
        </div>
      ) : null}
      <div style={{ position: "absolute", top: 1590, left: 60, right: 60, ...grande(m.c.acento, 70), opacity: et, transform: `translateY(${(1 - et) * 40}px)` }}>{v.etiqueta}</div>
    </AbsoluteFill>
  );
};

// ─────────── 3) VERSUS: dos opciones frente a frente ───────────
export const Versus: React.FC<Props<"versus">> = ({ v, m }) => {
  const f = useCurrentFrame();
  const a = useEntrada(2);
  const b = useEntrada(10);
  const vs = useEntrada(20);
  const lado = (item: { sujeto: string; texto: string }, e: number, dir: number, color: string) => (
    <div style={{ ...TARJETA(m), width: 460, height: 760, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 30, padding: 24, transform: `translateX(${(1 - e) * dir * 600}px) rotate(${dir * -2}deg)`, borderColor: color }}>
      <div style={{ transform: `translateY(${Math.sin(f / 14 + dir) * 14}px)` }}><Sujeto s={item.sujeto} size={290} /></div>
      <div style={{ ...grande(color, 56), lineHeight: 1.12 }}>{item.texto}</div>
    </div>
  );
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", top: 800, left: 40, right: 40, display: "flex", justifyContent: "space-between" }}>
        {lado(v.izq, a, -1, m.c.acento)}
        {lado(v.der, b, 1, m.c.acento2)}
      </div>
      <div style={{ position: "absolute", top: 1070, left: ANCHO / 2 - 105, width: 210, height: 210, borderRadius: "50%", background: "#e11d48", border: "10px solid #fff", display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${vs}) rotate(${(1 - vs) * 180 + Math.sin(f / 5) * 3}deg)`, boxShadow: "0 0 70px rgba(225,29,72,0.8)" }}>
        <span style={{ fontFamily: FUENTE, fontWeight: 900, fontSize: 96, color: "#fff" }}>VS</span>
      </div>
    </AbsoluteFill>
  );
};

// ─────────── 4) LISTA: elementos que van entrando ───────────
export const Lista: React.FC<Props<"lista">> = ({ v, m }) => {
  const f = useCurrentFrame();
  const items = v.items.slice(0, 4);
  const alto = items.length > 3 ? 205 : 235;
  return (
    <AbsoluteFill>
      {items.map((it, i) => {
        const e = spring({ frame: f - (6 + i * 13), fps: 30, config: { damping: 12, stiffness: 140, mass: 0.7 } });
        const check = spring({ frame: f - (16 + i * 13), fps: 30, config: { damping: 9, stiffness: 200 } });
        const dir = i % 2 ? 1 : -1;
        return (
          <div key={i} style={{ ...TARJETA(m), position: "absolute", top: 790 + i * (alto + 24), left: 60, right: 60, height: alto, display: "flex", alignItems: "center", gap: 30, padding: "0 36px", transform: `translateX(${(1 - e) * dir * 700}px)`, opacity: clamp(e * 2) }}>
            <div style={{ width: 150, height: 150, borderRadius: "50%", background: alfa(m.c.acento, 0.22), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Sujeto s={it.sujeto} size={110} />
            </div>
            <div style={{ fontFamily: FUENTE, fontWeight: 800, fontSize: 58, color: "#fff", lineHeight: 1.1, flex: 1 }}>{it.texto}</div>
            <div style={{ width: 70, height: 70, borderRadius: "50%", background: m.c.acento, color: "#101010", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 46, fontWeight: 900, fontFamily: FUENTE, transform: `scale(${check})` }}>✓</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ─────────── 5) PROCESO: pasos conectados con flechas ───────────
export const Proceso: React.FC<Props<"proceso">> = ({ v, m }) => {
  const f = useCurrentFrame();
  const pasos = v.pasos.slice(0, 4);
  const sep = pasos.length > 3 ? 215 : 255;
  return (
    <AbsoluteFill>
      {pasos.map((p, i) => {
        const ini = 6 + i * 16;
        const e = spring({ frame: f - ini, fps: 30, config: { damping: 11, stiffness: 150, mass: 0.7 } });
        const y = 800 + i * sep;
        const lin = clamp((f - (ini + 8)) / 12);
        return (
          <React.Fragment key={i}>
            {i < pasos.length - 1 ? (
              <div style={{ position: "absolute", left: 175, top: y + 160, width: 10, height: (sep - 160) * lin + 12, background: m.c.acento, borderRadius: 6, boxShadow: `0 0 20px ${m.c.acento}` }} />
            ) : null}
            <div style={{ position: "absolute", left: 90, top: y, width: 190, height: 190, borderRadius: "50%", background: "rgba(8,10,24,0.7)", border: `8px solid ${m.c.acento}`, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${e})`, boxShadow: `0 0 40px ${alfa(m.c.acento, 0.6)}` }}>
              <Sujeto s={p.sujeto} size={120} />
            </div>
            <div style={{ position: "absolute", left: 320, right: 50, top: y + 20, height: 150, display: "flex", alignItems: "center", fontFamily: FUENTE, fontWeight: 800, fontSize: 60, color: "#fff", lineHeight: 1.1, textShadow: "0 4px 20px rgba(0,0,0,0.6)", opacity: clamp(e * 1.5), transform: `translateX(${(1 - e) * 120}px)` }}>{p.texto}</div>
          </React.Fragment>
        );
      })}
    </AbsoluteFill>
  );
};

// ─────────── 6) ÓRBITA: un concepto con elementos girando alrededor ───────────
export const Orbita: React.FC<Props<"orbita">> = ({ v, m }) => {
  const f = useCurrentFrame();
  const e = useEntrada(2);
  const n = Math.max(1, v.satelites.length);
  const sats = v.satelites.slice(0, 6).map((s, i) => {
    const ang = (i / n) * Math.PI * 2 + f * 0.035;
    return { s, x: Math.cos(ang) * 400, y: Math.sin(ang) * 150, z: Math.sin(ang) };
  }).sort((a, b) => a.z - b.z);
  const tit = useEntrada(14);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: ANCHO / 2 - 430, top: 1160 - 175, width: 860, height: 350, borderRadius: "50%", border: `5px dashed ${alfa(m.c.acento, 0.45)}`, transform: `scale(${e})` }} />
      {sats.map((s, i) => {
        const sc = 0.72 + 0.28 * ((s.z + 1) / 2);
        const pop = clamp(e * 1.2);
        return (
          <div key={i} style={{ position: "absolute", left: ANCHO / 2 - 80 + s.x * pop, top: 1160 - 80 + s.y * pop, transform: `scale(${sc * pop})`, opacity: 0.6 + 0.4 * ((s.z + 1) / 2), zIndex: s.z > 0 ? 3 : 1 }}>
            <Sujeto s={s.s} size={160} />
          </div>
        );
      })}
      <div style={{ position: "absolute", left: ANCHO / 2 - 230, top: 1160 - 230 - 30, transform: `scale(${e}) rotate(${Math.sin(f / 25) * 4}deg)`, zIndex: 2 }}>
        <Sujeto s={v.centro} size={460} glow={alfa(m.c.acento, 0.7)} />
      </div>
      {v.titulo ? <div style={{ position: "absolute", top: 1480, left: 60, right: 60, ...grande(m.c.acento, 104), transform: `scale(${0.7 + 0.3 * tit})`, opacity: tit }}>{v.titulo}</div> : null}
    </AbsoluteFill>
  );
};

// ─────────── 7) LLUVIA: muchos elementos que caen y se apilan ───────────
export const Lluvia: React.FC<Props<"lluvia">> = ({ v, m }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = Math.min(40, v.cantidad ?? 24);
  const cols = 6;
  const tit = useEntrada(4);
  return (
    <AbsoluteFill>
      {Array.from({ length: n }).map((_, i) => {
        const col = i % cols;
        const fila = Math.floor(i / cols);
        const x = 70 + col * 160 + (fila % 2) * 40;
        const yFinal = 1640 - fila * 150;
        const ini = 3 + i * 2.2;
        const s = spring({ frame: f - ini, fps, config: { damping: 10, stiffness: 80, mass: 1 } });
        return (
          <div key={i} style={{ position: "absolute", left: x, top: yFinal - (1 - s) * 1500, opacity: f >= ini ? 1 : 0, transform: `rotate(${(1 - s) * 300 + ((i * 37) % 30) - 15}deg)` }}>
            <Sujeto s={v.sujeto} size={140} />
          </div>
        );
      })}
      {v.titulo ? <div style={{ position: "absolute", top: 820, left: 40, right: 40, ...grande(m.c.acento, 190), transform: `scale(${0.6 + 0.4 * tit}) rotate(${Math.sin(f / 7) * 2}deg)`, opacity: tit }}>{v.titulo}</div> : null}
    </AbsoluteFill>
  );
};

// ─────────── 8) PREGUNTA: gancho con signo gigante ───────────
export const Pregunta: React.FC<Props<"pregunta">> = ({ v, m }) => {
  const f = useCurrentFrame();
  const e = useEntrada(2);
  const t = useEntrada(8);
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: 760, textAlign: "center", fontFamily: FUENTE, fontWeight: 900, fontSize: 1100, lineHeight: 1, color: alfa(m.c.acento, 0.2), transform: `rotate(${Math.sin(f / 40) * 5}deg) scale(${0.7 + 0.3 * e})` }}>?</div>
      {v.sujeto ? (
        <div style={{ position: "absolute", top: 820, left: 0, right: 0, display: "flex", justifyContent: "center", transform: `scale(${e}) rotate(${Math.sin(f / 9) * 7}deg)` }}>
          <Sujeto s={v.sujeto} size={360} glow={alfa(m.c.acento, 0.7)} />
        </div>
      ) : null}
      <div style={{ position: "absolute", top: 1260, left: 50, right: 50, ...grande(m.c.acento, v.texto.length > 34 ? 96 : 124), transform: `scale(${0.75 + 0.25 * t})`, opacity: t }}>{v.texto}</div>
    </AbsoluteFill>
  );
};

// ─────────── 9) DIÁLOGO: burbujas de dos personajes ───────────
export const Dialogo: React.FC<Props<"dialogo">> = ({ v, m, desde }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ahora = f / fps;
  const lineas: Linea[] = v.lineas.slice(0, 4);
  const tiempos = lineas.map((l, i) => (l.t !== undefined ? l.t - desde : i * 1.6));
  const activa = tiempos.reduce((acc, t, i) => (ahora >= t - 0.05 ? i : acc), -1);
  return (
    <AbsoluteFill>
      {lineas.map((l, i) => {
        const e = spring({ frame: f - Math.round(tiempos[i] * fps), fps, config: { damping: 11, stiffness: 160, mass: 0.6 } });
        const derecha = v.personajes.length > 1 && l.quien === "B";
        const avatar = v.personajes[derecha ? 1 : 0] ?? "🙂";
        const habla = i === activa;
        return (
          <div key={i} style={{ position: "absolute", top: 790 + i * 215, left: 40, right: 40, display: "flex", flexDirection: derecha ? "row-reverse" : "row", alignItems: "center", gap: 24, opacity: clamp(e * 2), transform: `translateY(${(1 - e) * 60}px) scale(${0.85 + 0.15 * e})` }}>
            <div style={{ width: 170, height: 170, borderRadius: "50%", flexShrink: 0, background: alfa(derecha ? m.c.acento2 : m.c.acento, 0.3), border: `7px solid ${derecha ? m.c.acento2 : m.c.acento}`, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${habla ? 1 + 0.07 * Math.sin(f / 3) : 1})` }}>
              <Sujeto s={avatar} size={110} />
            </div>
            <div style={{ background: derecha ? m.c.acento2 : "#ffffff", color: "#111", fontFamily: FUENTE, fontWeight: 700, fontSize: 50, lineHeight: 1.12, padding: "26px 38px", borderRadius: derecha ? "44px 44px 8px 44px" : "44px 44px 44px 8px", maxWidth: 700, boxShadow: "0 16px 40px rgba(0,0,0,0.4)" }}>
              {l.texto}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ─────────── 10) CTA: cierre con botón y corazones ───────────
export const Cta: React.FC<Props<"cta">> = ({ v, m }) => {
  const f = useCurrentFrame();
  const e = useEntrada(2);
  const t = useEntrada(8);
  const pulso = 1 + Math.sin(f / 5) * 0.045;
  return (
    <AbsoluteFill>
      {Array.from({ length: 9 }).map((_, i) => {
        const ciclo = 70;
        const p = ((f + i * 9) % ciclo) / ciclo;
        return <div key={i} style={{ position: "absolute", left: 560 + Math.sin(i * 2.1 + f / 12) * 260, top: 1750 - p * 760, fontSize: 70 + (i % 3) * 18, fontFamily: FUENTE_EMOJI, opacity: 1 - p, transform: `rotate(${Math.sin(i + f / 9) * 18}deg)` }}>{["❤️", "🔥", "👏"][i % 3]}</div>;
      })}
      {v.sujeto ? (
        <div style={{ position: "absolute", top: 780, left: 0, right: 0, display: "flex", justifyContent: "center", transform: `scale(${e}) rotate(${Math.sin(f / 10) * 6}deg)` }}>
          <Sujeto s={v.sujeto} size={330} glow={alfa(m.c.acento, 0.7)} />
        </div>
      ) : null}
      <div style={{ position: "absolute", top: 1150, left: 50, right: 50, ...grande(m.c.acento, 124), transform: `scale(${0.7 + 0.3 * t})`, opacity: t }}>{v.texto}</div>
      <div style={{ position: "absolute", top: 1500, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
        <div style={{ padding: "30px 100px", borderRadius: 999, background: m.c.acento, color: "#111", fontFamily: FUENTE, fontWeight: 900, fontSize: 66, transform: `scale(${pulso * t})`, boxShadow: `0 0 70px ${alfa(m.c.acento, 0.7)}, 0 14px 0 rgba(0,0,0,0.25)` }}>{v.boton}</div>
      </div>
    </AbsoluteFill>
  );
};

export const RenderVisual: React.FC<{ v: Visual; m: Mundo; dur: number; desde: number }> = ({ v, m, dur, desde }) => {
  switch (v.tipo) {
    case "heroe": return <Heroe v={v} m={m} dur={dur} desde={desde} />;
    case "dato": return <Dato v={v} m={m} dur={dur} desde={desde} />;
    case "versus": return <Versus v={v} m={m} dur={dur} desde={desde} />;
    case "lista": return <Lista v={v} m={m} dur={dur} desde={desde} />;
    case "proceso": return <Proceso v={v} m={m} dur={dur} desde={desde} />;
    case "orbita": return <Orbita v={v} m={m} dur={dur} desde={desde} />;
    case "lluvia": return <Lluvia v={v} m={m} dur={dur} desde={desde} />;
    case "pregunta": return <Pregunta v={v} m={m} dur={dur} desde={desde} />;
    case "dialogo": return <Dialogo v={v} m={m} dur={dur} desde={desde} />;
    case "cta": return <Cta v={v} m={m} dur={dur} desde={desde} />;
  }
};
void ALTO;
