import React from "react";
import { Plantilla, Ctx, seg, eob, rnd, cl, emojiSeguro, anchoTexto, ajustarFs, partirTexto } from "./util";

const FONT = "Inter, Montserrat, Segoe UI, system-ui, sans-serif";
const EMO = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
const TINTA = "#140b26";

// tono = [fondo oscuro, fondo medio, color de acento]
export const TONOS: Record<string, [string, string, string]> = {
  calido: ["#190806", "#5c1e1e", "#ffb86b"],
  frio: ["#04101f", "#123a6b", "#4dabf7"],
  neon: ["#0c0420", "#42106e", "#ff5fd2"],
  verde: ["#03140d", "#0d4a33", "#63e6be"],
  oscuro: ["#080313", "#2a0e55", "#b197fc"],
  dorado: ["#150d03", "#4a3508", "#ffd23f"],
  rojo: ["#18040a", "#641027", "#ff6b81"],
};
export const CAPS = ["#ffd23f", "#ff6b81", "#4dabf7", "#b197fc", "#f783ac", "#63e6be"];
const tono = (n: string) => TONOS[n] ?? TONOS.oscuro;
const colorCapsula = (i: number, acento: string) => {
  const idx = CAPS.indexOf(acento);
  return idx >= 0 ? CAPS[(idx + i) % CAPS.length] : ["#ffd23f", "#ff6b81", "#4dabf7"][i % 3];
};
const ESTRELLAS = Array.from({ length: 30 }, (_, i) => ({
  x: 40 + rnd(i + 1) * 1000,
  y: 80 + rnd(i + 31) * 1760,
  r: 1.2 + rnd(i + 61) * 2.6,
  fase: rnd(i + 91) * Math.PI * 2,
  vel: 0.6 + rnd(i + 121) * 1.4,
}));

const lineasAjustadas = (
  texto: string,
  maxChars: number,
  maxLineas: number,
  maxW: number,
  maxFs: number,
  minFs: number,
  peso: number,
) => {
  const lineas = partirTexto(texto, maxChars, maxLineas);
  if (!lineas.length) return { lineas, fs: maxFs };
  const fs = Math.min(...lineas.map((l) => ajustarFs(l, maxW, maxFs, minFs, peso)));
  return { lineas, fs };
};

const FondoTono: React.FC<{ tn: string; t: number }> = ({ tn, t }) => {
  const [a, b, c] = tono(tn);
  const id = "tg" + a.slice(1) + b.slice(1);
  const id2 = "tr" + c.slice(1);
  const pulso = 0.86 + 0.14 * Math.sin(t * 1.8);
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="0.55" stopColor={b} />
          <stop offset="1" stopColor={a} />
        </linearGradient>
        <radialGradient id={id2} cx="50%" cy="48%" r="58%">
          <stop offset="0" stopColor={c} stopOpacity={0.42} />
          <stop offset="0.45" stopColor={c} stopOpacity={0.14} />
          <stop offset="1" stopColor={c} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={1080} height={1920} fill={`url(#${id})`} />
      <rect width={1080} height={1920} fill={`url(#${id2})`} opacity={pulso} />
      {ESTRELLAS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" opacity={0.18 + 0.38 * (0.5 + 0.5 * Math.sin(t * s.vel + s.fase))} />
      ))}
      <circle cx={540} cy={1030} r={430} fill="none" stroke={c} strokeOpacity={0.1} strokeWidth={2} />
      <circle cx={540} cy={1030} r={560} fill="none" stroke="#fff" strokeOpacity={0.05} strokeWidth={2} />
    </g>
  );
};

// Cápsula de color con texto oscuro, como los titulares de la referencia.
const Capsula: React.FC<{
  x?: number; y: number; texto: string; color: string; fs: number;
  rot?: number; maxW?: number; minFs?: number; peso?: number;
}> = ({ x = 540, y, texto, color, fs, rot = 0, maxW = 860, minFs = 24, peso = 900 }) => {
  const txt = (texto || "").trim();
  if (!txt) return null;
  const fsFinal = ajustarFs(txt, maxW - 112, fs, minFs, peso);
  const w = Math.min(maxW, Math.max(180, Math.round(anchoTexto(txt, fsFinal, peso) + 104)));
  const h = Math.round(fsFinal * 1.42);
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={Math.min(42, h * 0.32)} fill={color} />
      <text textAnchor="middle" dominantBaseline="central" y={fsFinal * 0.04} fontSize={fsFinal} fontWeight={peso} fill={TINTA} fontFamily={FONT} letterSpacing={-0.5}>
        {txt}
      </text>
    </g>
  );
};

// Mockup de ventana oscura con barra de título y tres puntos.
const Ventana: React.FC<{ x: number; y: number; w: number; h: number; color: string; children?: React.ReactNode }> = ({
  x, y, w, h, color, children,
}) => (
  <g>
    <rect x={x} y={y + 20} width={w} height={h} rx={40} fill="#000" opacity={0.32} />
    <rect x={x} y={y} width={w} height={h} rx={40} fill="#120a24" stroke="rgba(255,255,255,0.16)" strokeWidth={3} />
    <line x1={x} y1={y + 78} x2={x + w} y2={y + 78} stroke="rgba(255,255,255,0.10)" strokeWidth={2} />
    <circle cx={x + 48} cy={y + 39} r={11} fill="#ff5f57" />
    <circle cx={x + 84} cy={y + 39} r={11} fill="#febc2e" />
    <circle cx={x + 120} cy={y + 39} r={11} fill="#28c840" />
    <circle cx={x + w - 46} cy={y + 39} r={7} fill={color} />
    {children}
  </g>
);

// EMOJI: un emoji protagonista con satélites, dentro de una esfera limpia.
const emoji_pop: Plantilla = {
  camara: "push",
  fondo: "#080313",
  mundo: ({ t, emojis, tono: tn }: Ctx) => {
    const E = (emojis.length ? emojis : ["✨"]).map((e) => emojiSeguro(e));
    const sat = E.slice(1, 5);
    const c = tono(tn)[2];
    const p = eob(seg(t, 0.05, 0.55));
    const bob = Math.sin(t * 2.2) * 14;
    const wob = Math.sin(t * 1.6) * 3;
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        {[0, 1, 2].map((i) => {
          const u = (t * 0.45 + i / 3) % 1;
          return (
            <circle key={i} cx={540} cy={1030} r={235 + u * 250} fill="none" stroke={c} strokeWidth={5 * (1 - u)} opacity={0.34 * (1 - u)} />
          );
        })}
        <circle cx={540} cy={1030} r={238} fill="#100823" fillOpacity={0.72} stroke={c} strokeOpacity={0.55} strokeWidth={5} />
        <circle cx={540} cy={1030} r={206} fill="none" stroke="#fff" strokeOpacity={0.08} strokeWidth={2} />
        <ellipse cx={540} cy={1310} rx={190} ry={24} fill="#000" opacity={0.35} />
        {sat.map((e, i) => {
          const a = t * 0.75 + (i / Math.max(1, sat.length)) * Math.PI * 2;
          const pp = eob(seg(t, 0.35 + i * 0.12, 0.8 + i * 0.12));
          const sx = 540 + Math.cos(a) * 405;
          const sy = 1030 + Math.sin(a) * 325;
          return (
            <g key={i} transform={`translate(${sx} ${sy}) scale(${pp})`}>
              <circle r={62} fill="#150c2b" stroke={c} strokeOpacity={0.55} strokeWidth={4} />
              <text textAnchor="middle" dominantBaseline="central" y={4} fontSize={92} fontFamily={EMO}>{e}</text>
            </g>
          );
        })}
        <text x={540} y={1030 + bob} textAnchor="middle" dominantBaseline="central" fontSize={320 * p} fontFamily={EMO} transform={`rotate(${wob} 540 ${1030 + bob})`}>
          {E[0]}
        </text>
      </g>
    );
  },
};

// NÚMERO: cifra enorme con el valor final exacto (sin conteo inventado) y unidad en cápsula.
const numero: Plantilla = {
  camara: "push",
  fondo: "#080313",
  mundo: ({ t, num, tono: tn, plano, unidad }: Ctx) => {
    const c = tono(tn)[2];
    const txt = plano ? String(Math.round(num)) : num.toLocaleString("es-CO");
    const fs = ajustarFs(txt, 900, 320, 110, 900);
    const p = eob(seg(t, 0, 0.4));
    const uni = (unidad || "").trim();
    const unidadY = fs * 0.44 + 122;
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        <g transform={`translate(540 1030) rotate(${t * 6})`} opacity={0.09}>
          {Array.from({ length: 14 }).map((_, i) => (
            <polygon key={i} points="0,0 -64,-900 64,-900" fill={c} transform={`rotate(${(i * 360) / 14})`} />
          ))}
        </g>
        <g transform={`translate(540 1030) scale(${p})`}>
          <text textAnchor="middle" dominantBaseline="central" y={uni ? -36 : 0} fontSize={fs} fontWeight={900} fill="#fff" stroke={c} strokeWidth={6} paintOrder="stroke" fontFamily={FONT}>
            {txt}
          </text>
          {uni ? <Capsula x={0} y={unidadY - 36} texto={uni} color={c} fs={64} maxW={760} minFs={28} /> : null}
        </g>
      </g>
    );
  },
};

// LISTA: tarjetas blancas numeradas con check verde, sin desbordes.
const lista: Plantilla = {
  camara: "pull",
  fondo: "#080313",
  mundo: ({ t, d, items, tono: tn }: Ctx) => {
    const c = tono(tn)[2];
    const its = items.slice(0, 4);
    const n = Math.max(1, its.length);
    const filaH = 158;
    const gap = 26;
    const total = n * filaH + Math.max(0, n - 1) * gap;
    const top = 1015 - total / 2;
    const paso = Math.min(0.7, Math.max(0.25, (Math.max(d, 0.6) - 1) / n));
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        {its.map((it, i) => {
          const p = eob(seg(t, 0.25 + i * paso, 0.65 + i * paso));
          const y = top + i * (filaH + gap);
          const { lineas, fs } = lineasAjustadas((it.b || "").trim(), 20, 2, 580, 52, 28, 800);
          const lh = fs * 1.12;
          return (
            <g key={i} transform={`translate(${(1 - p) * 620} ${y})`} opacity={cl(p * 1.5)}>
              <rect x={70} y={10} width={940} height={filaH} rx={34} fill="#000" opacity={0.28} />
              <rect x={70} y={0} width={940} height={filaH} rx={34} fill="#ffffff" />
              <circle cx={146} cy={filaH / 2} r={42} fill={c} />
              <text x={146} y={filaH / 2 + 3} textAnchor="middle" dominantBaseline="central" fontSize={46} fontWeight={900} fill={TINTA} fontFamily={FONT}>{i + 1}</text>
              {lineas.map((ln, k) => (
                <text key={k} x={214} y={filaH / 2 + 3 - ((lineas.length - 1) * lh) / 2 + k * lh} dominantBaseline="central" fontSize={fs} fontWeight={800} fill="#1b1230" fontFamily={FONT}>
                  {ln}
                </text>
              ))}
              <circle cx={930} cy={filaH / 2} r={30} fill="#22c55e" />
              <path d={`M 916 ${filaH / 2} l 10 11 l 19 -22`} fill="none" stroke="#fff" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        })}
      </g>
    );
  },
};

// VERSUS: dos tarjetas de cristal oscuro con etiqueta en cápsula y badge VS central.
const versus: Plantilla = {
  camara: "push",
  fondo: "#080313",
  mundo: ({ t, items, tono: tn }: Ctx) => {
    const c = tono(tn)[2];
    const A = items[0] ?? { a: "❓", b: "" };
    const B = items[1] ?? { a: "❓", b: "" };
    const pl = eob(seg(t, 0.1, 0.6));
    const vs = eob(seg(t, 0.7, 1.1));
    const lado = (it: { a: string; b: string }, x: number, dx: number, i: number) => (
      <g transform={`translate(${x + dx} 1025)`} opacity={cl(pl * 1.6)}>
        <rect x={-195} y={-330} width={390} height={660} rx={46} fill="#140b2b" fillOpacity={0.85} stroke="rgba(255,255,255,0.14)" strokeWidth={3} />
        <circle cx={0} cy={-125} r={126} fill="#1e1340" stroke={colorCapsula(i + 3, c)} strokeOpacity={0.5} strokeWidth={4} />
        <text textAnchor="middle" dominantBaseline="central" y={-115} fontSize={210} fontFamily={EMO}>{emojiSeguro(it.a, "❓")}</text>
        <Capsula x={0} y={150} texto={(it.b || "").toUpperCase()} color={colorCapsula(i + 3, c)} fs={54} maxW={320} minFs={26} />
      </g>
    );
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        {lado(A, 240, (1 - pl) * -260, 0)}
        {lado(B, 840, (1 - pl) * 260, 1)}
        <g transform={`translate(540 1025) scale(${vs}) rotate(${Math.sin(t * 8) * 2})`}>
          <circle r={82} fill={c} stroke="#fff" strokeWidth={6} />
          <text textAnchor="middle" dominantBaseline="central" y={4} fontSize={72} fontWeight={900} fill={TINTA} fontFamily={FONT}>VS</text>
        </g>
      </g>
    );
  },
};

// TÍTULO CINÉTICO: hasta 3 cápsulas de color apiladas y ligeramente rotadas.
const titulo_cinetico: Plantilla = {
  camara: "push",
  fondo: "#080313",
  mundo: ({ t, d, items, tono: tn }: Ctx) => {
    const c = tono(tn)[2];
    const its = items.slice(0, 3).map((it) => (it.a || "").toUpperCase()).filter(Boolean);
    const fsBase = 96;
    const paso = Math.min(0.55, Math.max(0.2, (Math.max(d, 0.8) - 0.8) / Math.max(1, its.length)));
    const alturas = its.map((txt) => Math.round(ajustarFs(txt, 860 - 112, fsBase, 42, 900) * 1.42));
    const gap = 26;
    const total = alturas.reduce((a, b) => a + b, 0) + Math.max(0, its.length - 1) * gap;
    let cursor = 1015 - total / 2;
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        {its.map((txt, i) => {
          const p = eob(seg(t, 0.2 + i * paso, 0.55 + i * paso));
          const h = alturas[i];
          const y = cursor + h / 2;
          cursor += h + gap;
          const rot = [-2.2, 1.6, -1.2][i % 3];
          return (
            <g key={i} transform={`translate(0 ${(1 - p) * 40})`} opacity={cl(p * 2)}>
              <g transform={`translate(540 ${y}) rotate(${rot}) scale(${0.84 + 0.16 * p})`}>
                <Capsula x={0} y={0} texto={txt} color={colorCapsula(i, c)} fs={fsBase} maxW={860} minFs={42} />
              </g>
            </g>
          );
        })}
      </g>
    );
  },
};

// LÍNEA DE TIEMPO vertical con nodos, año en cápsula y descripción ajustada.
const linea_tiempo: Plantilla = {
  camara: "push",
  fondo: "#080313",
  mundo: ({ t, d, items, tono: tn }: Ctx) => {
    const c = tono(tn)[2];
    const its = items.slice(0, 4);
    const n = Math.max(1, its.length);
    const y0 = n === 4 ? 670 : n === 3 ? 730 : 830;
    const paso = n > 1 ? (n === 4 ? 198 : n === 3 ? 230 : 0) : 0;
    const x0 = 140;
    const t_i = (i: number) => 0.45 + (i * Math.max(0.5, d - 1.8)) / Math.max(1, n);
    let idx = 0;
    its.forEach((_, i) => { if (t >= t_i(i)) idx = i; });
    const prog = (i: number) => seg(t, t_i(i), t_i(i) + 0.45);
    const ultimoY = y0 + Math.max(0, n - 1) * paso;
    const ballY = y0 + idx * paso + 42;
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        <line x1={x0} y1={y0 + 42 - 46} x2={x0} y2={ultimoY + 42 + 118} stroke="#fff" strokeOpacity={0.14} strokeWidth={10} strokeLinecap="round" />
        <line x1={x0} y1={y0 + 42 - 46} x2={x0} y2={ballY} stroke={c} strokeWidth={10} strokeLinecap="round" />
        <circle cx={x0} cy={ballY} r={20} fill="#fff" stroke={c} strokeWidth={7} />
        {its.map((it, i) => {
          const p = eob(prog(i));
          const y = y0 + i * paso;
          const anio = (it.a || "").toUpperCase();
          const { lineas, fs } = lineasAjustadas((it.b || "").trim(), 24, 2, 720, 42, 28, 600);
          const wAnio = Math.max(140, Math.round(anchoTexto(anio, 52, 900) + 58));
          return (
            <g key={i} opacity={cl(p)} transform={`translate(${(1 - p) * 60} 0)`}>
              <circle cx={x0} cy={y + 42} r={23 * Math.min(1, p)} fill={c} stroke="#080313" strokeWidth={7} />
              <g transform={`translate(205 ${y})`}>
                <rect x={0} y={0} width={wAnio} height={80} rx={24} fill={colorCapsula(i, c)} />
                <text x={wAnio / 2} y={43} textAnchor="middle" dominantBaseline="central" fontSize={52} fontWeight={900} fill={TINTA} fontFamily={FONT}>{anio}</text>
              </g>
              {lineas.map((ln, k) => (
                <text key={k} x={215} y={y + 124 + k * fs * 1.1} fontSize={fs} fontWeight={600} fill="#f3efff" fontFamily={FONT}>{ln}</text>
              ))}
            </g>
          );
        })}
      </g>
    );
  },
};

// TARJETA: palabra clave literal en una ventana oscura limpia con emoji y cápsula.
const tarjeta: Plantilla = {
  camara: "push",
  fondo: "#080313",
  mundo: ({ t, items, emojis, tono: tn }: Ctx) => {
    const c = tono(tn)[2];
    const it = items[0] ?? { a: "", b: "" };
    const p = eob(seg(t, 0.05, 0.5));
    const txt = (it.a || "").toUpperCase();
    const emo = emojiSeguro(it.b || emojis[0] || "✨");
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        <g transform={`translate(540 1010) scale(${0.88 + 0.12 * p})`} opacity={cl(p * 1.5)}>
          <Ventana x={-400} y={-370} w={800} h={740} color={c}>
            <circle cx={0} cy={-95} r={150} fill="#1c1138" stroke={c} strokeOpacity={0.45} strokeWidth={4} />
            <circle cx={0} cy={-95} r={172} fill="none" stroke={c} strokeOpacity={0.16} strokeWidth={10} />
            <text textAnchor="middle" dominantBaseline="central" y={-86} fontSize={196} fontFamily={EMO}>{emo}</text>
            <Capsula x={0} y={225} texto={txt} color={c} fs={76} maxW={660} minFs={34} />
          </Ventana>
        </g>
      </g>
    );
  },
};

// ICONOS: 2 a 4 iconos en rejilla segura con etiqueta en cápsula blanca.
const iconos: Plantilla = {
  camara: "pull",
  fondo: "#080313",
  mundo: ({ t, items, tono: tn }: Ctx) => {
    const c = tono(tn)[2];
    const its = items.slice(0, 4);
    const n = Math.max(2, its.length);
    const centros = n === 4
      ? [[300, 790], [780, 790], [300, 1210], [780, 1210]]
      : n === 3
        ? [[225, 1010], [540, 1010], [855, 1010]]
        : [[315, 1010], [765, 1010]];
    const maxLabelW = n === 3 ? 280 : n === 4 ? 350 : 390;
    return (
      <g>
        <FondoTono tn={tn} t={t} />
        {its.map((it, i) => {
          const p = eob(seg(t, 0.08 + i * 0.12, 0.45 + i * 0.12));
          const [cx, cy] = centros[i] ?? [540, 1010];
          const label = (it.b || "").toUpperCase();
          const { lineas, fs } = lineasAjustadas(label, n === 4 ? 13 : 14, 2, maxLabelW - 56, 40, 26, 800);
          const labelW = lineas.length
            ? Math.min(maxLabelW, Math.max(160, Math.round(Math.max(...lineas.map((l) => anchoTexto(l, fs, 800))) + 56)))
            : 0;
          const rot = i % 2 === 0 ? -1.5 : 1.5;
          return (
            <g key={i} transform={`translate(${cx} ${cy}) scale(${p})`} opacity={cl(p * 2)}>
              <circle r={112} fill="#1a1034" fillOpacity={0.82} stroke={c} strokeWidth={5} />
              <circle r={124} fill="none" stroke={c} strokeOpacity={0.2} strokeWidth={6} />
              <text textAnchor="middle" dominantBaseline="central" y={4} fontSize={116} fontFamily={EMO}>{emojiSeguro(it.a)}</text>
              {lineas.length ? (
                <g transform={`translate(0 172) rotate(${rot})`}>
                  <rect x={-labelW / 2} y={lineas.length > 1 ? -49 : -34} width={labelW} height={lineas.length > 1 ? 98 : 68} rx={26} fill="#fff" />
                  {lineas.map((ln, k) => (
                    <text key={k} textAnchor="middle" dominantBaseline="central" x={0} y={lineas.length > 1 ? -20 + k * fs * 1.12 : 2} fontSize={fs} fontWeight={800} fill={TINTA} fontFamily={FONT}>
                      {ln}
                    </text>
                  ))}
                </g>
              ) : null}
            </g>
          );
        })}
      </g>
    );
  },
};

export const GENERAL: Record<string, Plantilla> = { emoji_pop, tarjeta, iconos, numero, lista, versus, titulo_cinetico, linea_tiempo };
