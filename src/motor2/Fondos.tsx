import React from "react";
import { AbsoluteFill, random } from "remotion";
import { Mundo, PartId } from "./Mundos";
import { ANCHO, ALTO, FUENTE_EMOJI, FUENTE_MONO } from "./config";
import { alfa, mezcla } from "./Util";

type P = { mundo: Mundo; f: number; amb: number };

const Estrellas: React.FC<{ f: number; n: number; vel: number; semilla: string; size?: number; color?: string }> = ({ f, n, vel, semilla, size = 3, color = "#fff" }) => (
  <AbsoluteFill>
    {Array.from({ length: n }).map((_, i) => {
      const x = random(`${semilla}x${i}`) * ANCHO;
      const y0 = random(`${semilla}y${i}`) * ALTO;
      const y = (y0 + f * vel * (0.5 + random(`${semilla}v${i}`))) % ALTO;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(f / 20 + i));
      const s = size * (0.5 + random(`${semilla}s${i}`));
      return <div key={i} style={{ position: "absolute", left: x, top: y, width: s, height: s, borderRadius: "50%", background: color, opacity: tw }} />;
    })}
  </AbsoluteFill>
);

// ───────── FÚTBOL: estadio de noche, reflectores, gradas y pasto en franjas ─────────
const Cancha: React.FC<P> = ({ mundo, f, amb }) => {
  const c = mundo.c;
  const horizonte = 640;
  const bandas = 14;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, #040a18 0%, #0a1d3a 30%, #0d2a4d ${horizonte / 19.2}%, ${c.b} ${horizonte / 19.2}%)` }}>
      {[150, 540, 930].map((x, i) => (
        <React.Fragment key={i}>
          <div style={{ position: "absolute", left: x - 150, top: -40, width: 300, height: 300, borderRadius: "50%", background: "radial-gradient(circle, #ffffff 0%, #fff9 14%, transparent 62%)", opacity: 0.8 + 0.2 * Math.sin(f / 9 + i * 2) }} />
          <div style={{ position: "absolute", left: x - 260, top: 120, width: 520, height: 700, background: "linear-gradient(180deg, rgba(255,255,255,0.22), transparent)", clipPath: "polygon(42% 0, 58% 0, 100% 100%, 0 100%)", opacity: 0.55 }} />
        </React.Fragment>
      ))}
      {/* gradas: puntitos de colores */}
      <AbsoluteFill>
        {Array.from({ length: 140 }).map((_, i) => (
          <div key={i} style={{ position: "absolute", left: random(`g${i}`) * ANCHO, top: 470 + random(`gy${i}`) * 170, width: 14, height: 14, borderRadius: "50%", background: ["#ffd60a", "#ff4d4d", "#4da6ff", "#ffffff", "#7dff7d"][i % 5], opacity: 0.35 + 0.35 * Math.abs(Math.sin(f / 12 + i)) }} />
        ))}
      </AbsoluteFill>
      {/* pasto en franjas con perspectiva */}
      {Array.from({ length: bandas }).map((_, i) => {
        const t0 = Math.pow(i / bandas, 1.7);
        const t1 = Math.pow((i + 1) / bandas, 1.7);
        return <div key={i} style={{ position: "absolute", left: 0, right: 0, top: horizonte + (ALTO - horizonte) * t0, height: (ALTO - horizonte) * (t1 - t0) + 2, background: i % 2 ? c.a : mezcla(c.a, c.b, 0.35) }} />;
      })}
      <div style={{ position: "absolute", left: 0, right: 0, top: 1210, height: 8, background: "rgba(255,255,255,0.55)" }} />
      <div style={{ position: "absolute", left: 140, top: 1090, width: 800, height: 250, borderRadius: "50%", border: "8px solid rgba(255,255,255,0.5)" }} />
      <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${0.35 * amb})` }} />
    </AbsoluteFill>
  );
};

// ───────── BALONCESTO: pabellón oscuro, conos de luz y parquet ─────────
const Parquet: React.FC<P> = ({ mundo, f, amb }) => {
  const c = mundo.c;
  return (
    <AbsoluteFill style={{ background: "linear-gradient(180deg, #07070f 0%, #14101f 38%, #1a1426 100%)" }}>
      {[230, 540, 850].map((x, i) => (
        <div key={i} style={{ position: "absolute", left: x - 300, top: 0, width: 600, height: 1100, background: `linear-gradient(180deg, ${alfa("#ffe9c2", 0.5)}, transparent)`, clipPath: "polygon(45% 0, 55% 0, 100% 100%, 0 100%)", opacity: 0.45 + 0.15 * Math.sin(f / 30 + i) }} />
      ))}
      {Array.from({ length: 120 }).map((_, i) => (
        <div key={i} style={{ position: "absolute", left: random(`pq${i}`) * ANCHO, top: 560 + random(`pqy${i}`) * 170, width: 12, height: 12, borderRadius: "50%", background: ["#ff7a1a", "#ffffff", "#ffd60a", "#ff4d4d"][i % 4], opacity: 0.25 + 0.3 * Math.abs(Math.sin(f / 14 + i)) }} />
      ))}
      {/* suelo de madera */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 760, bottom: 0, background: `repeating-linear-gradient(90deg, ${c.a} 0px, ${c.a} 96px, ${c.b} 96px, ${c.b} 100px), linear-gradient(180deg, ${c.b}, ${c.a})`, backgroundBlendMode: "multiply" }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 760, height: 340, background: "linear-gradient(180deg, rgba(0,0,0,0.65), transparent)" }} />
      {/* pintura de la zona y línea de triple */}
      <div style={{ position: "absolute", left: 300, top: 1000, width: 480, height: 640, background: alfa(c.acento, 0.55), clipPath: "polygon(12% 0, 88% 0, 100% 100%, 0 100%)", border: "6px solid #fff" }} />
      <div style={{ position: "absolute", left: 140, top: 1250, width: 800, height: 800, borderRadius: "50%", border: "8px solid rgba(255,255,255,0.7)" }} />
      <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${0.3 * amb})` }} />
    </AbsoluteFill>
  );
};

// ───────── OCÉANO: del azul claro de la superficie al negro de las profundidades (amb) ─────────
const Oceano: React.FC<P> = ({ mundo, f, amb }) => {
  const arriba = mezcla("#55c0ff", "#041a38", amb);
  const abajo = mezcla("#0c63b4", "#01060f", amb);
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${arriba}, ${abajo})` }}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} style={{ position: "absolute", left: 60 + i * 190 + Math.sin(f / 50 + i) * 60, top: -200, width: 150 + (i % 3) * 40, height: 1700, background: "linear-gradient(180deg, rgba(190,235,255,0.38), transparent 85%)", transform: `rotate(${-14 + Math.sin(f / 70 + i) * 4}deg)`, transformOrigin: "50% 0%", opacity: Math.max(0, 1 - amb * 1.15) }} />
      ))}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 700, background: "linear-gradient(180deg, transparent, rgba(0,0,0,0.55))" }} />
      <Estrellas f={f} n={30} vel={-0.6} semilla="plancton" size={5} color={alfa(mundo.c.acento, 0.7)} />
    </AbsoluteFill>
  );
};

// ───────── ESPACIO ─────────
const Espacio: React.FC<P> = ({ mundo, f, amb }) => (
  <AbsoluteFill style={{ background: `radial-gradient(ellipse at ${30 + Math.sin(f / 200) * 10}% ${30 + amb * 30}%, ${alfa(mundo.c.a, 0.85)} 0%, transparent 55%), radial-gradient(ellipse at 80% 75%, ${alfa(mundo.c.acento2, 0.35)} 0%, transparent 50%), ${mundo.c.b}` }}>
    <Estrellas f={f} n={70} vel={0.15} semilla="e1" size={3} />
    <Estrellas f={f} n={40} vel={0.45} semilla="e2" size={4} color="#cfd8ff" />
    <Estrellas f={f} n={14} vel={1.0} semilla="e3" size={6} color="#ffffff" />
    <div style={{ position: "absolute", left: 640, top: 1560, width: 760, height: 760, borderRadius: "50%", background: `radial-gradient(circle at 30% 30%, ${mundo.c.acento}, ${mundo.c.a} 55%, #05030f 100%)`, opacity: 0.55 }} />
  </AbsoluteFill>
);

// ───────── CIELO: del día al atardecer (amb) ─────────
const Cielo: React.FC<P> = ({ f, amb }) => {
  const arriba = mezcla("#2f86f0", "#2b1d5e", amb);
  const abajo = mezcla("#c7ebff", "#ff9a55", amb);
  const nubes = [
    { y: 330, s: 1.3, v: 0.5 }, { y: 760, s: 1.0, v: 0.35 }, { y: 1150, s: 1.6, v: 0.6 }, { y: 1500, s: 1.1, v: 0.4 }, { y: 950, s: 0.8, v: 0.8 },
  ];
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${arriba}, ${abajo})` }}>
      <div style={{ position: "absolute", left: 640, top: 380 + amb * 700, width: 420, height: 420, borderRadius: "50%", background: `radial-gradient(circle, ${mezcla("#fffbd0", "#ffd0a0", amb)} 0%, ${alfa("#ffd54a", 0.55)} 30%, transparent 68%)` }} />
      {nubes.map((n, i) => {
        const x = ((random(`nx${i}`) * (ANCHO + 700) + f * n.v) % (ANCHO + 700)) - 350;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: n.y, transform: `scale(${n.s})`, opacity: 0.92 - amb * 0.25 }}>
            <div style={{ position: "relative", width: 340, height: 130 }}>
              {[[0, 40, 90], [70, 0, 130], [160, 24, 110], [220, 50, 80]].map(([l, t, w], k) => (
                <div key={k} style={{ position: "absolute", left: l, top: t, width: w, height: w * 0.8, borderRadius: "50%", background: mezcla("#ffffff", "#ffd9c7", amb) }} />
              ))}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// ───────── TECNOLOGÍA: rejilla neón ─────────
const Tech: React.FC<P> = ({ mundo, f, amb }) => {
  const c = mundo.c;
  const paso = 90;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% ${35 + amb * 20}%, ${alfa(c.acento2, 0.35)} 0%, transparent 55%), linear-gradient(180deg, ${c.a}, ${c.b})` }}>
      <div style={{ position: "absolute", inset: 0, backgroundImage: `linear-gradient(${alfa(c.acento, 0.14)} 2px, transparent 2px), linear-gradient(90deg, ${alfa(c.acento, 0.14)} 2px, transparent 2px)`, backgroundSize: `${paso}px ${paso}px`, backgroundPosition: `0 ${(f * 1.5) % paso}px` }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 420, background: "linear-gradient(180deg, rgba(0,0,0,0.65), transparent)" }} />
    </AbsoluteFill>
  );
};

// ───────── NATURALEZA: colinas en capas ─────────
const colina = (base: number, amp: number, freq: number, fase: number) => {
  const pts: string[] = [`0,${ALTO}`];
  for (let x = 0; x <= ANCHO; x += 30) pts.push(`${x},${base + Math.sin(x / freq + fase) * amp}`);
  pts.push(`${ANCHO},${ALTO}`);
  return pts.join(" ");
};
const Naturaleza: React.FC<P> = ({ mundo, f, amb }) => (
  <AbsoluteFill style={{ background: `linear-gradient(180deg, ${mezcla("#7fd0ff", "#ff9a55", amb)}, ${mezcla("#e9f9c9", "#ffd9a0", amb)} 55%)` }}>
    <div style={{ position: "absolute", left: 120, top: 380 + amb * 350, width: 300, height: 300, borderRadius: "50%", background: `radial-gradient(circle, #fff6b8, ${alfa("#ffd54a", 0.4)} 45%, transparent 70%)` }} />
    <svg width={ANCHO} height={ALTO} style={{ position: "absolute", inset: 0 }}>
      <polygon points={colina(900, 70, 150, f / 160)} fill={mezcla("#4faa5a", "#2a4a46", amb)} />
      <polygon points={colina(1130, 90, 110, 2 + f / 120)} fill={mezcla("#2f8a47", "#1d3a36", amb)} />
      <polygon points={colina(1400, 80, 90, 4 + f / 90)} fill={mezcla("#1d6b3a", "#12302b", amb)} />
      <polygon points={colina(1680, 60, 70, 1 + f / 70)} fill={mezcla("#124d2c", "#0a2420", amb)} />
    </svg>
  </AbsoluteFill>
);

// ───────── CIUDAD: skyline con ventanas ─────────
const Skyline: React.FC<{ f: number; base: number; color: string; semilla: string; ventanas: boolean; ancho: number; alto: number }> = ({ f, base, color, semilla, ventanas, ancho, alto }) => {
  const n = Math.ceil(ANCHO / ancho) + 1;
  return (
    <>
      {Array.from({ length: n }).map((_, i) => {
        const h = alto * (0.45 + random(`${semilla}${i}`) * 0.9);
        return (
          <div key={i} style={{ position: "absolute", left: i * ancho - 20, top: base - h, width: ancho - 6, height: h + 900, background: color }}>
            {ventanas &&
              Array.from({ length: Math.floor(h / 46) * 2 }).map((_, k) => (
                <div key={k} style={{ position: "absolute", left: 14 + (k % 2) * ((ancho - 6) / 2 - 8), top: 16 + Math.floor(k / 2) * 46, width: 14, height: 20, background: "#ffe08a", opacity: random(`${semilla}w${i}-${k}`) > 0.45 ? 0.35 + 0.5 * Math.abs(Math.sin(f / 40 + k + i)) : 0.04 }} />
              ))}
          </div>
        );
      })}
    </>
  );
};
const Ciudad: React.FC<P> = ({ mundo, f, amb }) => (
  <AbsoluteFill style={{ background: `linear-gradient(180deg, ${mezcla("#2a1550", "#050414", amb)} 0%, ${mezcla("#ff7a59", "#3a1a58", amb)} 62%, ${mezcla("#ffcf5a", "#ff7a59", amb)} 100%)` }}>
    <div style={{ position: "absolute", left: 300, top: 740 + amb * 200, width: 480, height: 480, borderRadius: "50%", background: `radial-gradient(circle, ${alfa("#ffe9a8", 0.9)}, transparent 65%)` }} />
    <Skyline f={f} base={1300} color={mezcla("#3a2260", "#12091f", amb)} semilla="far" ventanas={false} ancho={90} alto={520} />
    <Skyline f={f} base={1560} color="#0d0720" semilla="near" ventanas ancho={130} alto={620} />
  </AbsoluteFill>
);

// ───────── CIENCIA: puntos, moléculas ─────────
const Ciencia: React.FC<P> = ({ mundo, f, amb }) => {
  const c = mundo.c;
  const nodos = Array.from({ length: 9 }).map((_, i) => ({
    x: 120 + random(`cx${i}`) * 840 + Math.sin(f / 40 + i) * 30,
    y: 700 + random(`cy${i}`) * 900 + Math.cos(f / 50 + i * 2) * 30,
    r: 18 + random(`cr${i}`) * 26,
  }));
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% ${40 + amb * 15}%, ${alfa(c.acento2, 0.28)} 0%, transparent 55%), linear-gradient(180deg, ${c.a}, ${c.b})` }}>
      <div style={{ position: "absolute", inset: 0, backgroundImage: `radial-gradient(${alfa(c.acento, 0.35)} 2.5px, transparent 3px)`, backgroundSize: "64px 64px" }} />
      <svg width={ANCHO} height={ALTO} style={{ position: "absolute", inset: 0 }}>
        {nodos.map((a, i) => {
          const b = nodos[(i + 3) % nodos.length];
          return <line key={`l${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={alfa(c.acento, 0.3)} strokeWidth={3} />;
        })}
        {nodos.map((n, i) => (
          <circle key={i} cx={n.x} cy={n.y} r={n.r} fill={i % 2 ? alfa(c.acento, 0.55) : alfa(c.acento2, 0.55)} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};

// ───────── DINERO: gráfica que sube ─────────
const Dinero: React.FC<P> = ({ mundo, f, amb }) => {
  const c = mundo.c;
  const pts = Array.from({ length: 28 }).map((_, i) => {
    const x = (i / 27) * ANCHO;
    const y = 1500 - i * 26 - Math.sin(i * 0.9 + f / 25) * 50 - random(`d${i}`) * 40;
    return `${x},${y}`;
  });
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 60%, ${alfa(c.acento, 0.2)} 0%, transparent 55%), linear-gradient(180deg, ${c.a}, ${c.b})` }}>
      <div style={{ position: "absolute", inset: 0, backgroundImage: `linear-gradient(${alfa(c.acento, 0.1)} 2px, transparent 2px)`, backgroundSize: "100% 120px" }} />
      <svg width={ANCHO} height={ALTO} style={{ position: "absolute", inset: 0 }}>
        <polyline points={pts.join(" ")} fill="none" stroke={alfa(c.acento2, 0.6)} strokeWidth={10} strokeLinejoin="round" />
        <polygon points={`0,${ALTO} ${pts.join(" ")} ${ANCHO},${ALTO}`} fill={alfa(c.acento2, 0.12)} />
      </svg>
    </AbsoluteFill>
  );
};

// ───────── COCINA ─────────
const Cocina: React.FC<P> = ({ mundo, f, amb }) => {
  const c = mundo.c;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${c.a}, ${c.b})` }}>
      <div style={{ position: "absolute", inset: 0, backgroundImage: `linear-gradient(45deg, ${alfa("#ffffff", 0.07)} 25%, transparent 25%, transparent 75%, ${alfa("#ffffff", 0.07)} 75%), linear-gradient(45deg, ${alfa("#ffffff", 0.07)} 25%, transparent 25%, transparent 75%, ${alfa("#ffffff", 0.07)} 75%)`, backgroundSize: "120px 120px", backgroundPosition: `0 0, 60px 60px` }} />
      {Array.from({ length: 6 }).map((_, i) => {
        const y = 1800 - ((f * 1.6 + i * 330) % 1500);
        return <div key={i} style={{ position: "absolute", left: 120 + i * 150 + Math.sin(f / 25 + i) * 40, top: y, width: 200, height: 260, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,255,255,0.28), transparent 70%)", filter: "blur(14px)" }} />;
      })}
      <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${0.3 * amb})` }} />
    </AbsoluteFill>
  );
};

// ───────── MÚSICA: ecualizador y ondas ─────────
const Musica: React.FC<P> = ({ mundo, f, amb }) => {
  const c = mundo.c;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 55%, ${alfa(c.a, 0.9)} 0%, ${c.b} 70%)` }}>
      {[0, 1, 2].map((i) => {
        const t = ((f + i * 25) % 75) / 75;
        return <div key={i} style={{ position: "absolute", left: 540 - 300 - t * 520, top: 1100 - 300 - t * 520, width: 600 + t * 1040, height: 600 + t * 1040, borderRadius: "50%", border: `6px solid ${alfa(c.acento, 0.45 * (1 - t))}` }} />;
      })}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 560, display: "flex", alignItems: "flex-end", gap: 10, padding: "0 20px" }}>
        {Array.from({ length: 22 }).map((_, i) => {
          const h = 80 + 380 * Math.abs(Math.sin(f / 7 + i * 0.7) * Math.cos(f / 13 + i));
          return <div key={i} style={{ flex: 1, height: h, borderRadius: 14, background: `linear-gradient(180deg, ${c.acento}, ${c.acento2})`, opacity: 0.8 }} />;
        })}
      </div>
    </AbsoluteFill>
  );
};

// ───────── ABSTRACTO ─────────
const Abstracto: React.FC<P> = ({ mundo, f, amb }) => {
  const c = mundo.c;
  return (
    <AbsoluteFill style={{ background: `radial-gradient(circle at ${50 + Math.sin(f / 40) * 8}% ${55 + amb * 10}%, ${alfa(c.acento, 0.4)} 0%, transparent 55%), radial-gradient(circle at 20% 15%, ${alfa(c.acento2, 0.25)} 0%, transparent 45%), linear-gradient(180deg, ${c.a}, ${c.b})` }} />
  );
};

const FONDOS: Record<string, React.FC<P>> = {
  cancha: Cancha, parquet: Parquet, oceano: Oceano, espacio: Espacio, cielo: Cielo, tech: Tech,
  naturaleza: Naturaleza, ciudad: Ciudad, ciencia: Ciencia, dinero: Dinero, cocina: Cocina, musica: Musica, abstracto: Abstracto,
};

export const Fondo: React.FC<P> = (p) => {
  const C = FONDOS[p.mundo.fondo] ?? Abstracto;
  return <C {...p} />;
};

// ───────── PARTÍCULAS del ambiente (burbujas, hojas, código, monedas...) ─────────
export const Particulas: React.FC<{ tipo: PartId; f: number; n?: number; color: string }> = ({ tipo, f, n = 26, color }) => {
  if (tipo === "ninguna") return null;
  if (tipo === "estrellas") return null; // el fondo del espacio ya las trae
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: n }).map((_, i) => {
        const x0 = random(`px${tipo}${i}`) * ANCHO;
        const vel = 0.6 + random(`pv${tipo}${i}`) * 1.4;
        const size = 14 + random(`ps${tipo}${i}`) * 40;
        const ciclo = ALTO + 300;
        const sube = tipo === "burbujas" || tipo === "chispas" || tipo === "notas" || tipo === "vapor";
        const avance = (random(`pf${tipo}${i}`) * ciclo + f * vel * 3) % ciclo;
        const y = sube ? ALTO + 120 - avance : avance - 150;
        const x = x0 + Math.sin(f / 22 + i * 1.7) * 28;
        const base: React.CSSProperties = { position: "absolute", left: x, top: y };
        if (tipo === "burbujas") return <div key={i} style={{ ...base, width: size, height: size, borderRadius: "50%", border: `3px solid ${color}`, background: "rgba(255,255,255,0.08)", opacity: 0.7 }} />;
        if (tipo === "chispas") return <div key={i} style={{ ...base, width: size * 0.3, height: size * 0.3, borderRadius: "50%", background: color, boxShadow: `0 0 ${size * 0.6}px ${color}`, opacity: 0.8 }} />;
        if (tipo === "polvo") return <div key={i} style={{ ...base, width: size * 0.4, height: size * 0.4, borderRadius: "50%", background: "rgba(255,255,255,0.4)", filter: "blur(2px)" }} />;
        if (tipo === "codigo") return <div key={i} style={{ ...base, fontFamily: FUENTE_MONO, fontSize: size * 0.7, color, opacity: 0.55, lineHeight: 1.1, whiteSpace: "pre" }}>{Array.from({ length: 4 }).map((__, k) => (random(`b${i}${k}${Math.floor(f / 6)}`) > 0.5 ? "1" : "0")).join("\n")}</div>;
        const emoji = tipo === "hojas" ? "🍃" : tipo === "monedas" ? "🪙" : tipo === "notas" ? "🎵" : "☁️";
        return <div key={i} style={{ ...base, fontFamily: FUENTE_EMOJI, fontSize: size * 1.3, transform: `rotate(${f * (i % 2 ? 2 : -2)}deg)`, opacity: tipo === "vapor" ? 0.25 : 0.85 }}>{emoji}</div>;
      })}
    </AbsoluteFill>
  );
};
