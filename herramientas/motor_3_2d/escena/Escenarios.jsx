// Fondos por capas: cielo, pared o calle, ventana, suelo, alfombra y luz.
// El mundo se dibuja más ancho que la pantalla para que la cámara pueda moverse.
import React from "react";
import { H, PISO, W, XS, ZOCALO, claro, oscuro, rnd } from "./util";

const X0 = -400, AN = W + 800;
const CIELOS = {
  dia: ["#7cc8f5", "#d9f1ff"], atardecer: ["#6d4fa3", "#ffb27a"], noche: ["#171338", "#443a80"],
};
// pared, suelo, alfombra. `var` elige la combinación: dos videos seguidos no comparten la misma
const TONOS = {
  comico: {
    dormitorio: [["#f4b38a", "#b9764a", "#8b7cf6"], ["#a7c7f0", "#a98a6a", "#ff8f7a"], ["#c9b2ee", "#8d6a86", "#f2c14e"]],
    sala: [["#8fd0c5", "#c48a5a", "#f2b84b"], ["#f3cf86", "#a8623f", "#4fa3a5"], ["#f2a59a", "#8f6b5a", "#5d79c9"]],
    oficina: [["#a9c1ee", "#8f7a6c", "#5d79c9"], ["#b9d9b0", "#7b6a58", "#e88a5f"], ["#e6c9a8", "#6d6f86", "#8b7cf6"]],
    cocina: [["#ffe0a3", "#c96f4a", "#6fb7a8"], ["#bfe3e8", "#d9a066", "#ef7f6d"], ["#f6b9b0", "#7f8aa8", "#fff0d6"]],
    aula: [["#cfe3b4", "#b98a5e", "#f2b84b"], ["#ffd9a0", "#8f7a6c", "#5d79c9"], ["#b8d8ee", "#a9784f", "#ff8f7a"]],
    gimnasio: [["#8fa2c8", "#4a4f6b", "#ff6b57"], ["#f0a06a", "#5a4f55", "#3f7ff0"], ["#9fc9b4", "#4d5a66", "#ffc93c"]],
    cafeteria: [["#e2b48a", "#8a5a3c", "#5f9a78"], ["#c9d6b8", "#7d5a44", "#d9714a"], ["#f0c6b4", "#6b4a4a", "#7f93bd"]],
    tienda: [["#ffe3b8", "#c9b8a8", "#ef7f6d"], ["#c9e6e0", "#b0a89e", "#7c5cf0"], ["#f6cfd6", "#b8b0c4", "#2fb866"]],
    hospital: [["#d6ecf0", "#b8cdd6", "#4fb0a8"], ["#e6e9f6", "#bcc3da", "#5d8fe0"], ["#e3f1e3", "#bfd0c4", "#ef8f8f"]],
    estudio_creador: [["#5a4b9a", "#3a3160", "#ff6bb0"], ["#2f5f78", "#2a3f55", "#ffc93c"], ["#7a3f6e", "#42284a", "#5de0d0"]],
    escenario: [["#8a2f4a", "#7a4b2f", "#ffc93c"], ["#3f3a8a", "#5a3a3a", "#ff8f7a"], ["#2f6b5f", "#6b452c", "#ffe27a"]],
  },
  editorial: {
    dormitorio: [["#8a7bc0", "#5c4a86", "#c98aa8"], ["#6f93a8", "#3f5570", "#e0a880"], ["#c08a86", "#6b4452", "#8fa0d8"]],
    sala: [["#b98fb0", "#6e4f78", "#e0a880"], ["#7fa89c", "#405f5c", "#e3b27a"], ["#d3a37c", "#7a4d40", "#7f93bd"]],
    oficina: [["#7f93bd", "#4f5680", "#a795d6"], ["#a89a8c", "#5a4f55", "#7fb0a8"], ["#8f86b8", "#3f3d66", "#e39a86"]],
    cocina: [["#d9b48a", "#7d5146", "#7fa89c"], ["#8fb0b8", "#4a5f74", "#e8b07e"], ["#b79ac0", "#5f4872", "#f0cfa0"]],
    aula: [["#8fa88f", "#5f5148", "#e3b27a"], ["#b8a58a", "#564a52", "#7f93bd"], ["#8298b0", "#4c4a60", "#d98f78"]],
    gimnasio: [["#66718f", "#33364d", "#e07a5f"], ["#8f6f68", "#3d3340", "#7fa8d8"], ["#6a8a82", "#33424a", "#e3b27a"]],
    cafeteria: [["#a8846c", "#54392f", "#8fb09a"], ["#7f8a72", "#47392f", "#d99a70"], ["#9a7480", "#453040", "#c9b8e0"]],
    tienda: [["#c4a98f", "#6b5a58", "#c98a78"], ["#8fb0ac", "#54606a", "#a795d6"], ["#b894a4", "#5a4a60", "#8fbf9f"]],
    hospital: [["#a9c0c8", "#6a7f8c", "#6fb0a8"], ["#b0b6cf", "#666d8c", "#8fa8e0"], ["#abc0b0", "#66786e", "#d99a9a"]],
    estudio_creador: [["#4a3f80", "#282244", "#c77fb0"], ["#33566a", "#22303f", "#e0b870"], ["#5f3a5a", "#30203a", "#7fc9c0"]],
    escenario: [["#6b2f46", "#4a3028", "#e3b27a"], ["#38356e", "#3a2a38", "#d98f78"], ["#2f574f", "#443028", "#e0c98a"]],
  },
};
const NOCHE = { dia: 0, atardecer: 0.22, noche: 0.5 };

const Degradado = ({ id, c }) => <linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={c[0]} /><stop offset="1" stopColor={c[1]} /></linearGradient>;
const Edificios = ({ x, y, w, h, n, c, noche, semilla = 1 }) => Array.from({ length: n }, (_, i) => {
  const an = w / n, al = h * (0.45 + 0.55 * rnd(i * 3 + semilla));
  return (
    <g key={i} transform={`translate(${x + i * an},${y - al})`}>
      <rect width={an - 4} height={al} fill={i % 2 ? c : oscuro(c, 0.14)} rx={3} />
      {Array.from({ length: Math.floor(al / (an * 0.38)) }, (_, k) => [0.2, 0.58].map((u) => <rect key={u + k * 9} x={an * u} y={an * 0.16 + k * an * 0.38} width={an * 0.2} height={an * 0.2} rx={2} fill={noche && rnd(i * 31 + k * 7 + u * 10 + semilla) > 0.45 ? "#ffd98a" : claro(c, 0.28)} opacity={0.85} />))}
    </g>
  );
});
const Astro = ({ momento, x, y, r }) => momento === "noche" ? <g><circle cx={x} cy={y} r={r} fill="#fff3cf" /><circle cx={x - r * 0.3} cy={y - r * 0.2} r={r * 0.2} fill="#e8d9a8" /><circle cx={x + r * 0.3} cy={y + r * 0.3} r={r * 0.13} fill="#e8d9a8" /></g> : <g><circle cx={x} cy={y} r={r * 1.6} fill="#fff3c4" opacity={0.35} /><circle cx={x} cy={y} r={r} fill={momento === "atardecer" ? "#ffd08a" : "#ffe27a"} /></g>;
const Estrellas = ({ n, h, t }) => Array.from({ length: n }, (_, i) => <circle key={i} cx={X0 + rnd(i) * AN} cy={rnd(i + 90) * h} r={2 + rnd(i + 40) * 4} fill="#fff" opacity={0.35 + 0.5 * Math.abs(Math.sin(t * 1.4 + i))} />);
const Nube = ({ x, y, k, c = "#ffffff", o = 0.9 }) => <g transform={`translate(${x},${y}) scale(${k})`} fill={c} opacity={o}><ellipse rx={130} ry={42} /><circle cx={-46} cy={-30} r={52} /><circle cx={32} cy={-44} r={66} /><circle cx={86} cy={-14} r={40} /></g>;

const Ventana = ({ x, momento, id, t }) => (
  <g transform={`translate(${x},760)`}>
    <rect x={-172} y={-212} width={344} height={424} rx={14} fill={momento === "noche" ? "#cfc6ea" : "#ffffff"} />
    <clipPath id={`v-${id}`}><rect x={-152} y={-192} width={304} height={384} rx={6} /></clipPath>
    <g clipPath={`url(#v-${id})`}>
      <rect x={-152} y={-192} width={304} height={384} fill={`url(#cielo-${id})`} />
      <Astro momento={momento} x={76} y={-112} r={34} />
      {momento === "noche" ? [0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={-130 + rnd(i) * 180} cy={-180 + rnd(i + 5) * 150} r={3} fill="#fff" opacity={0.4 + 0.5 * Math.abs(Math.sin(t + i))} />) : <Nube x={-60 + Math.sin(t * 0.2) * 20} y={-70} k={0.55} />}
      <Edificios x={-156} y={196} w={316} h={210} n={6} c={momento === "noche" ? "#3a3270" : momento === "atardecer" ? "#8d5a94" : "#9fb8d8"} noche={momento === "noche"} />
    </g>
    <path d="M0,-192 V192 M-152,20 H152" stroke={momento === "noche" ? "#cfc6ea" : "#ffffff"} strokeWidth={13} />
    <rect x={-190} y={206} width={380} height={24} rx={8} fill={momento === "noche" ? "#b7acd8" : "#f3e9e0"} />
  </g>
);

const redondo = (x, momento, id, t) => (
  <g transform={`translate(${x},790)`}>
    <circle r={186} fill={momento === "noche" ? "#cfc6ea" : "#ffffff"} /><clipPath id={`vr-${id}`}><circle r={164} /></clipPath>
    <g clipPath={`url(#vr-${id})`}><rect x={-170} y={-170} width={340} height={340} fill={`url(#cielo-${id})`} /><Astro momento={momento} x={50} y={-50} r={38} />{momento !== "noche" && <Nube x={-60 + S(t * 0.2) * 18} y={10} k={0.6} />}<path d="M-170,90 Q-60,20 40,86 T180,70 V180 H-170 Z" fill={momento === "noche" ? "#3a3270" : "#7fb58a"} /></g>
    <path d="M0,-164 V164 M-164,0 H164" stroke={momento === "noche" ? "#cfc6ea" : "#ffffff"} strokeWidth={11} />
  </g>
);
const S = Math.sin;
const Pared = ({ patron, c }) => {
  const k = claro(c, 0.12), o = oscuro(c, 0.12);
  if (patron === 0) return Array.from({ length: 15 }, (_, i) => <rect key={i} x={X0 + i * 130} y={-300} width={64} height={ZOCALO + 300} fill={k} opacity={0.5} />);
  if (patron === 1) return <><rect x={X0} y={1010} width={AN} height={ZOCALO - 1010} fill={o} /><path d={`M${X0},1008 H${X0 + AN}`} stroke={k} strokeWidth={10} /></>;
  if (patron === 2) return Array.from({ length: 9 }, (_, j) => Array.from({ length: 13 }, (_, i) => <circle key={`${i}-${j}`} cx={X0 + i * 160 + (j % 2) * 80} cy={40 + j * 140} r={13} fill={k} opacity={0.75} />));
  if (patron === 3) return Array.from({ length: 6 }, (_, i) => <rect key={i} x={X0 + 40 + i * 320} y={360} width={250} height={830} rx={8} fill="none" stroke={o} strokeWidth={7} />);
  return <path d={`M${X0},980 H${X0 + AN}`} stroke={o} strokeWidth={6} />;
};
const Interior = ({ tipo, momento, estilo, id, t, ventana, variante }) => {
  const n = NOCHE[momento];
  const tonos = TONOS[estilo][tipo], [pared, suelo, alfombra] = tonos[variante % tonos.length].map((c) => oscuro(c, n));
  const patron = tipo === "cocina" || DECORADO[tipo] ? 5 : Math.floor(variante / 3) % 5, redonda = Math.floor(variante / 5) % 3 === 1, tapete = Math.floor(variante / 2) % 3;
  return (
    <>
      <rect x={X0} y={-300} width={AN} height={ZOCALO + 300} fill={pared} />
      {patron < 5 && <Pared patron={patron} c={pared} />}
      {DECORADO[tipo] && DECORADO[tipo]({ pared, suelo, acento: alfombra, t, variante, noche: momento === "noche" })}
      {ventana && (redonda ? redondo(XS[ventana], momento, id, t) : <Ventana x={XS[ventana]} momento={momento} id={id} t={t} />)}
      {tipo === "cocina" && (
        <>
          <rect x={X0} y={900} width={AN} height={170} fill={claro(pared, 0.35)} />{Array.from({ length: 30 }, (_, i) => <path key={i} d={`M${X0 + i * 64},900 v170`} stroke={oscuro(pared, 0.1)} strokeWidth={4} />)}<path d={`M${X0},985 h${AN}`} stroke={oscuro(pared, 0.1)} strokeWidth={4} />
          <rect x={X0} y={1070} width={AN} height={ZOCALO - 1050} fill={oscuro(alfombra, 0.08)} />{Array.from({ length: 10 }, (_, i) => <g key={i}><rect x={X0 + 14 + i * 190} y={1110} width={164} height={160} rx={8} fill={claro(alfombra, 0.12)} /><circle cx={X0 + 156 + i * 190} cy={1135} r={8} fill="#fff" opacity={0.8} /></g>)}
          <rect x={X0} y={1056} width={AN} height={28} fill={claro(suelo, 0.55)} />
        </>
      )}
      {ventana && momento !== "noche" && tipo !== "cocina" && <path d={`M${XS[ventana] - 150},${ZOCALO} L${XS[ventana] + 150},${ZOCALO} L${XS[ventana] + 60},${ZOCALO + 230} L${XS[ventana] - 330},${ZOCALO + 230} Z`} fill={momento === "dia" ? "#fff6d8" : "#ffb27a"} opacity={0.3} />}
      <rect x={X0} y={ZOCALO} width={AN} height={H - ZOCALO + 400} fill={suelo} />
      {tipo === "cocina" ? Array.from({ length: 16 }, (_, i) => <path key={i} d={`M${540 + (i - 7.5) * 130},${ZOCALO} L${540 + (i - 7.5) * 420},${H + 400}`} stroke={claro(suelo, 0.18)} strokeWidth={5} opacity={0.7} />) : null}
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${X0},${ZOCALO + 44 + i * i * 26 + i * 36} H${X0 + AN}`} stroke={tipo === "cocina" ? claro(suelo, 0.18) : oscuro(suelo, 0.18)} strokeWidth={4 + i} opacity={0.5} />)}
      {tipo !== "cocina" && !DECORADO[tipo] && tapete === 0 && <><ellipse cx={540} cy={PISO + 22} rx={500} ry={74} fill={alfombra} /><ellipse cx={540} cy={PISO + 22} rx={440} ry={56} fill="none" stroke={claro(alfombra, 0.3)} strokeWidth={6} /></>}
      {tipo !== "cocina" && !DECORADO[tipo] && tapete === 1 && <><path d={`M130,${PISO - 34} H950 L1040,${PISO + 84} H40 Z`} fill={alfombra} /><path d={`M176,${PISO - 18} H904 L968,${PISO + 66} H112 Z`} fill="none" stroke={claro(alfombra, 0.35)} strokeWidth={7} /></>}
      <rect x={X0} y={ZOCALO - 30} width={AN} height={32} fill={claro(pared, 0.35)} />
    </>
  );
};
// Lo que distingue a cada interior: se pinta sobre la pared, detrás de muebles y personajes
const DECORADO = {
  aula: ({ pared, t }) => (
    <><rect x={150} y={620} width={780} height={400} rx={12} fill="#a8703f" /><rect x={172} y={642} width={736} height={356} fill="#2f6b57" />
      <path d="M230,720 H470 M230,770 H400 M230,820 H440 M600,900 L680,740 L760,860 L840,700" stroke="#e8f5ee" strokeWidth={9} fill="none" strokeLinecap="round" opacity={0.85} /><circle cx={560} cy={760} r={46} fill="none" stroke="#ffe27a" strokeWidth={7} strokeDasharray="290" strokeDashoffset={290 * Math.max(0, 1 - t % 6)} />
      {[-330, -40, 940, 1230].map((x) => <g key={x}><rect x={x} y={1130} width={210} height={18} rx={6} fill={oscuro(pared, 0.35)} /><path d={`M${x + 20},1148 V1290 M${x + 190},1148 V1290`} stroke={oscuro(pared, 0.35)} strokeWidth={12} /></g>)}</>
  ),
  gimnasio: ({ pared, acento }) => (
    <>{[-360, 40, 440, 840].map((x) => <g key={x}><rect x={x} y={560} width={360} height={560} rx={10} fill={claro(pared, 0.35)} /><path d={`M${x + 60},1080 L${x + 240},600 M${x + 130},1080 L${x + 300},640`} stroke="#fff" strokeWidth={16} opacity={0.28} /></g>)}<rect x={X0} y={1130} width={AN} height={20} fill={acento} />
      {[-300, 20, 700, 1080].map((x, i) => <g key={x} transform={`translate(${x},1240)`}><rect x={-10} y={26} width={250} height={16} rx={6} fill="#33324a" />{[0, 1, 2].map((k) => <g key={k} transform={`translate(${36 + k * 78},4)`}><rect x={-26} y={-5} width={52} height={10} fill="#8b90a8" /><rect x={-32} y={-20} width={15} height={40} rx={5} fill={(i + k) % 2 ? acento : "#26243d"} /><rect x={17} y={-20} width={15} height={40} rx={5} fill={(i + k) % 2 ? acento : "#26243d"} /></g>)}</g>)}</>
  ),
  cafeteria: ({ pared, acento, t }) => (
    <><rect x={X0} y={1060} width={AN} height={ZOCALO - 1060} fill={oscuro(pared, 0.3)} />{Array.from({ length: 24 }, (_, i) => <path key={i} d={`M${X0 + i * 80},1060 V${ZOCALO}`} stroke={oscuro(pared, 0.42)} strokeWidth={5} />)}<rect x={X0} y={1046} width={AN} height={20} fill={claro(pared, 0.35)} />
      {[70, 540, 1010].map((x, i) => <g key={x} transform={`rotate(${S(t * 0.9 + i) * 1.4},${x},-100)`}><path d={`M${x},-100 V500`} stroke="#33284a" strokeWidth={6} /><path d={`M${x - 74},570 C${x - 60},500 ${x + 60},500 ${x + 74},570 Z`} fill={acento} /><ellipse cx={x} cy={574} rx={34} ry={14} fill="#ffe9b0" /><circle cx={x} cy={600} r={150} fill="#ffe2a0" opacity={0.14} /></g>)}</>
  ),
  tienda: ({ pared, acento, variante }) => (
    <>{[-380, 20, 420, 820].map((x, i) => <g key={x}><rect x={x} y={640} width={360} height={650} rx={8} fill={claro(pared, 0.3)} />{[0, 1, 2, 3].map((r) => <g key={r}>{Array.from({ length: 6 }, (_, k) => { const q = i * 31 + r * 7 + k + variante; return <rect key={k} x={x + 18 + k * 56} y={776 + r * 148 - 60 - rnd(q) * 34} width={42} height={60 + rnd(q) * 34} rx={rnd(q + 3) > 0.5 ? 16 : 5} fill={["#ef5b5b", "#4a7fe0", "#f5b820", "#5dbb6d", "#8b7cf6", acento][q % 6]} />; })}<rect x={x} y={776 + r * 148} width={360} height={14} fill={oscuro(pared, 0.25)} /></g>)}</g>)}<path d={`M${X0},560 H${X0 + AN} V600 ${Array.from({ length: 18 }, (_, i) => `q-50,60 -104,0`).join(" ")} Z`} fill={acento} /></>
  ),
  hospital: ({ pared, acento, t }) => (
    <><rect x={X0} y={1020} width={AN} height={ZOCALO - 1020} fill={claro(acento, 0.35)} /><rect x={X0} y={1010} width={AN} height={14} fill={acento} />
      <g transform="translate(200,800)"><rect x={-130} y={-100} width={260} height={190} rx={16} fill="#33405a" /><rect x={-114} y={-84} width={228} height={158} rx={8} fill="#13263a" /><path d="M-110,0 H-50 L-34,-50 L-12,54 L6,-16 L18,0 H110" stroke="#5de0a0" strokeWidth={7} fill="none" strokeDasharray="420" strokeDashoffset={420 - ((t * 260) % 840)} /></g>
      <path d="M900,420 H1500 M930,420 V1240 M1010,420 V1240 M1090,420 V1240" stroke={oscuro(pared, 0.12)} strokeWidth={10} /><rect x={900} y={426} width={600} height={800} fill={claro(acento, 0.55)} opacity={0.75} /></>
  ),
  estudio_creador: ({ pared, acento, t }) => (
    <>{Array.from({ length: 7 }, (_, i) => Array.from({ length: 4 }, (_, j) => <g key={`${i}${j}`} transform={`translate(${X0 + 40 + i * 260},${420 + j * 210})`}><rect width={180} height={180} rx={10} fill={oscuro(pared, 0.22)} />{[36, 76, 116].map((y) => <path key={y} d={`M16,${y + 14} H164`} stroke={claro(pared, 0.1)} strokeWidth={10} opacity={0.6} />)}</g>))}
      <path d="M250,600 H830 a40,40 0 0 1 40,40 V900 a40,40 0 0 1 -40,40 H250 a40,40 0 0 1 -40,-40 V640 a40,40 0 0 1 40,-40 Z" fill="none" stroke={acento} strokeWidth={13} opacity={0.75 + S(t * 3) * 0.2} /><path d="M250,600 H830 a40,40 0 0 1 40,40 V900 a40,40 0 0 1 -40,40 H250 a40,40 0 0 1 -40,-40 V640 a40,40 0 0 1 40,-40 Z" fill={acento} fillOpacity={0.07} stroke={acento} strokeWidth={44} opacity={0.2} /></>
  ),
  escenario: ({ pared, acento, t }) => (
    <><rect x={X0} y={-300} width={AN} height={ZOCALO + 300} fill={oscuro(pared, 0.55)} />{[0, 1, 2].map((i) => <path key={i} d="M0,0 L-170,1250 H170 Z" fill={acento} opacity={0.16} transform={`translate(${200 + i * 340},120) rotate(${S(t * 0.9 + i * 2) * 16})`} />)}
      {[-1, 1].map((d) => <g key={d} transform={`translate(${d < 0 ? -20 : 1100},0) scale(${d},1)`}>{[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${-i * 84 + 60},-300 C${-i * 84 + 130 + S(t + i) * 8},400 ${-i * 84 + 20},900 ${-i * 84 + 90},${ZOCALO} H${-i * 84 - 30} V-300 Z`} fill={i % 2 ? pared : claro(pared, 0.1)} />)}</g>)}<path d={`M${X0},300 H${X0 + AN} V470 ${Array.from({ length: 12 }, () => "q-78,90 -157,0").join(" ")} Z`} fill={claro(pared, 0.06)} /></>
  ),
};
const Playa = ({ momento, t }) => {
  const n = NOCHE[momento], v = (c) => oscuro(c, n);
  return (
    <>{momento === "noche" && <Estrellas n={40} h={760} t={t} />}<Astro momento={momento} x={800} y={640} r={76} />{momento !== "noche" && [0, 1].map((i) => <Nube key={i} x={((i * 820 + t * 13) % (AN + 300)) + X0 - 150} y={520 + i * 100} k={0.8 + i * 0.2} o={0.85} />)}
      <rect x={X0} y={960} width={AN} height={400} fill={v("#2f9fc8")} />{[0, 1, 2].map((i) => <path key={i} d={`M${X0 - 100 + S(t * 0.9 + i) * 40},${1010 + i * 84} ${Array.from({ length: 12 }, () => "q45,-26 90,0 t90,0").join(" ")}`} stroke="#ffffff" strokeWidth={8} fill="none" opacity={0.5} />)}
      <path d={`M${X0},${ZOCALO - 30 + S(t) * 8} Q200,${ZOCALO - 90} 640,${ZOCALO - 20} T${X0 + AN},${ZOCALO - 50} V2300 H${X0} Z`} fill={v("#fff3d6")} /><path d={`M${X0},${ZOCALO + 4} Q200,${ZOCALO - 56} 640,${ZOCALO + 14} T${X0 + AN},${ZOCALO - 16} V2300 H${X0} Z`} fill={v("#f0d49a")} />
      {[-60, 1130].map((x, i) => <g key={x} transform={`translate(${x},${ZOCALO + 30}) scale(${i ? -1 : 1},1)`}><path d="M0,0 C20,-200 50,-380 120,-520" stroke={v("#9a6a3f")} strokeWidth={38} fill="none" strokeLinecap="round" />{[-150, -105, -50, 5, 45].map((a, k) => <path key={a} d="M0,0 C70,-60 170,-50 230,30 C150,-4 70,0 0,0 Z" fill={v(k % 2 ? "#4f9d5d" : "#5fb06c")} transform={`translate(120,-520) rotate(${a + S(t * 1.2 + k) * 3})`} />)}</g>)}</>
  );
};
const Montana = ({ momento, t }) => {
  const n = NOCHE[momento], v = (c) => oscuro(c, n);
  return (
    <>{momento === "noche" && <Estrellas n={60} h={760} t={t} />}<Astro momento={momento} x={240} y={560} r={62} />{[0, 1].map((i) => <Nube key={i} x={((i * 760 + t * 10) % (AN + 300)) + X0 - 150} y={700 + i * 90} k={0.9} o={momento === "noche" ? 0.25 : 0.8} />)}
      {[[-140, 1.0, "#8f9cc4"], [560, 1.35, "#7a88b5"], [1160, 1.05, "#8f9cc4"]].map(([x, k, c]) => <g key={x} transform={`translate(${x},${ZOCALO}) scale(${k})`}><path d="M-420,0 L-60,-500 L60,-420 L420,0 Z" fill={v(c)} /><path d="M-60,-500 L60,-420 L116,-354 L60,-320 L16,-372 L-40,-300 L-90,-376 L-140,-388 Z" fill={v("#ffffff")} /><path d="M-60,-500 L60,-420 L420,0 H90 Z" fill="#1a1030" opacity={0.13} /></g>)}
      <rect x={X0} y={ZOCALO - 8} width={AN} height={1100} fill={v("#7fae8c")} /><path d={`M300,2300 Q420,1700 520,${PISO + 60} T560,${ZOCALO} H620 Q640,${PISO} 700,${PISO + 90} T980,2300 Z`} fill={v("#d9c49a")} />
      {[-240, -90, 930, 1080, 1280].map((x, i) => <g key={x} transform={`translate(${x},${ZOCALO + 26}) scale(${0.85 + rnd(i) * 0.4})`}><rect x={-10} y={-40} width={20} height={44} fill={v("#7d5537")} />{[0, 1, 2].map((k) => <path key={k} d={`M${-84 + k * 18},${-34 - k * 66} L0,${-160 - k * 62} L${84 - k * 18},${-34 - k * 66} Z`} fill={v(k % 2 ? "#3f8f6a" : "#357d5c")} />)}</g>)}</>
  );
};
const Colinas = ({ y, c, a, f }) => <path d={`M${X0},${y} ${Array.from({ length: 8 }, (_, i) => `Q${X0 + 118 + i * 236},${y - a * (0.5 + rnd(i + f))} ${X0 + 236 + i * 236},${y}`).join(" ")} V2300 H${X0} Z`} fill={c} />;
const Parque = ({ momento, t, variante }) => {
  const n = NOCHE[momento], v = (c) => oscuro(c, n);
  const otono = variante % 3 === 1;
  return (
    <>
      {momento === "noche" && <Estrellas n={46} h={760} t={t} />}
      <Astro momento={momento} x={variante % 2 ? 240 : 850} y={600} r={62} />
      {momento !== "noche" && [0, 1].map((i) => <Nube key={i} x={((i * 800 + t * 16) % (AN + 300)) + X0 - 150} y={560 + i * 110} k={0.9 + i * 0.2} o={momento === "dia" ? 0.95 : 0.5} />)}
      <Colinas y={1160} c={v(otono ? "#d9b26a" : "#9fd0a0")} a={300} f={variante} /><Colinas y={1240} c={v(otono ? "#c98f4e" : "#74b87c")} a={190} f={variante + 7} />
      {[-300, -60, 220, 860, 1130, 1360].map((x, i) => <g key={x} transform={`translate(${x + rnd(i + variante) * 90},1290) scale(${0.62 + rnd(i) * 0.3})`}><rect x={-14} y={-150} width={28} height={160} fill={v("#7d5537")} /><g transform={`rotate(${S(t + i) * 1.2})`}><circle cy={-230} r={104} fill={v(otono ? "#e08a3e" : "#4f9d5d")} /><circle cx={-46} cy={-180} r={72} fill={v(otono ? "#cf6f33" : "#5cab69")} /></g></g>)}
      <rect x={X0} y={ZOCALO - 10} width={AN} height={1100} fill={v(otono ? "#b9a057" : "#6cb46f")} /><path d={`M${X0},${PISO + 24} Q540,${PISO - 60} ${X0 + AN},${PISO + 40} V${PISO + 150} Q540,${PISO + 40} ${X0},${PISO + 140} Z`} fill={v("#e6cfa0")} />
      {Array.from({ length: 26 }, (_, i) => <path key={i} d={`M${X0 + rnd(i) * AN},${ZOCALO + 30 + rnd(i + 50) * 560} q-8,-26 -14,-30 m14,30 q0,-30 2,-36 m-2,36 q8,-24 15,-28`} stroke={v(otono ? "#93803f" : "#4c9152")} strokeWidth={6} fill="none" strokeLinecap="round" />)}
    </>
  );
};
const Mar = ({ momento, t }) => (
  <>
    <rect x={X0} y={-300} width={AN} height={H + 700} fill="url(#agua)" />
    {[0, 1, 2, 3].map((i) => <path key={i} d={`M${-100 + i * 330},-300 L${40 + i * 330},-300 L${-140 + i * 330 + S(t * 0.5 + i) * 50},1500 L${-400 + i * 330},1500 Z`} fill="#fff" opacity={momento === "noche" ? 0.04 : 0.1} />)}
    <path d={`M${X0},${ZOCALO + 60} Q100,${ZOCALO - 50} 540,${ZOCALO + 30} T${X0 + AN},${ZOCALO + 10} V2300 H${X0} Z`} fill={oscuro("#e8cf9a", NOCHE[momento])} />
    {[-40, 190, 900, 1120].map((x, i) => <g key={x} transform={`translate(${x},${ZOCALO + 60})`}>{[0, 1, 2].map((j) => <path key={j} d={`M${j * 26},0 C${j * 26 - 40},-90 ${j * 26 + 46 + S(t * 1.6 + i + j) * 22},-170 ${j * 26 + S(t * 1.6 + i + j) * 34},${-230 - j * 50}`} stroke={i % 2 ? "#ff8f7a" : "#3fae85"} strokeWidth={22 - j * 3} fill="none" strokeLinecap="round" />)}</g>)}
    {Array.from({ length: 24 }, (_, i) => { const u = (t * 0.09 * (1 + rnd(i)) + rnd(i + 9)) % 1; return <circle key={i} cx={rnd(i + 3) * 1080 + S(t * 2 + i) * 14} cy={1500 - u * 1300} r={5 + rnd(i) * 13} fill="none" stroke="#fff" strokeWidth={3} opacity={0.6 * (1 - u)} />; })}
  </>
);
const Espacio = ({ t, variante }) => (
  <>
    <rect x={X0} y={-300} width={AN} height={H + 700} fill="url(#cosmos)" /><Estrellas n={110} h={1300} t={t} />
    <g transform={`translate(${variante % 2 ? 230 : 850},640)`}><circle r={120} fill={["#ff9d6c", "#6cc5ff", "#b98bff"][variante % 3]} /><path d="M-112,-40 q110,34 224,0 M-118,24 q118,40 236,0" stroke="#fff" strokeWidth={16} opacity={0.25} fill="none" /><ellipse rx={196} ry={42} fill="none" stroke="#ffe0b0" strokeWidth={13} transform="rotate(-18)" opacity={0.85} /></g>
    <circle cx={variante % 2 ? 860 : 220} cy={920} r={46} fill="#8fe0c8" />
    <path d={`M${X0},${ZOCALO + 60} Q540,${ZOCALO - 60} ${X0 + AN},${ZOCALO + 60} V2300 H${X0} Z`} fill="#8d88b5" />{[[120, 1450, 70], [820, 1500, 100], [480, 1640, 130], [1000, 1390, 44]].map(([x, y, r]) => <ellipse key={x} cx={x} cy={y} rx={r} ry={r * 0.32} fill="#746fa0" />)}
  </>
);
const LAMINA = { comico: [["#ffd76a", "#ff9f6b"], ["#8fe3d0", "#5fb7e8"], ["#ffb3c7", "#b79bff"]], editorial: [["#3a2f6b", "#7a5aa8"], ["#1f4a5c", "#4f8f94"], ["#5c2f4f", "#c0736e"]] };
const Abstracto = ({ momento, estilo, t, variante, id }) => {
  const [a, b] = LAMINA[estilo][variante % 3].map((c) => oscuro(c, NOCHE[momento] * 0.6));
  return (
    <>
      <defs><Degradado id={`lam-${id}`} c={[a, b]} /></defs><rect x={X0} y={-300} width={AN} height={H + 700} fill={`url(#lam-${id})`} />
      {variante % 2 ? [0, 1, 2, 3].map((i) => <circle key={i} cx={540} cy={1060} r={250 + i * 210 + S(t * 1.2 - i) * 16} fill="none" stroke="#fff" strokeWidth={34} opacity={0.11 - i * 0.018} />) : [0, 1, 2, 3, 4, 5].map((i) => <path key={i} d="M0,-190 C130,-200 210,-90 180,30 C150,170 20,210 -90,170 C-210,120 -200,-20 -150,-110 C-110,-170 -60,-186 0,-190 Z" fill="#fff" opacity={0.09} transform={`translate(${60 + rnd(i) * 960 + S(t * 0.5 + i) * 26},${380 + i * 210}) scale(${0.7 + rnd(i + 4) * 0.9}) rotate(${t * 5 + i * 60})`} />)}
      <ellipse cx={540} cy={PISO + 66} rx={560} ry={92} fill={oscuro(b, 0.3)} opacity={0.55} /><ellipse cx={540} cy={PISO + 26} rx={520} ry={80} fill={claro(b, 0.28)} />
    </>
  );
};
// Objeto desenfocado muy cerca de la cámara: da profundidad y cambia la composición
export const PrimerTermino = ({ tipo, lado, t, noche }) => {
  const c = noche ? "#120c2e" : "#2a2150";
  const hojas = ["parque", "sala", "dormitorio", "cielo", "cafeteria", "playa", "montana"].includes(tipo);
  return (
    <g transform={`translate(${lado > 0 ? W + 20 : -20},${H + 20}) scale(${-lado},1)`} fill={c} opacity={0.5}>
      {hojas ? [-6, 18, 42, 68].map((a, i) => <path key={a} d="M0,0 C-70,-150 -56,-330 0,-440 C56,-330 70,-150 0,0 Z" transform={`rotate(${a + S(t * 1.1 + i) * 1.8}) scale(${0.8 + (i % 2) * 0.2})`} />) : tipo === "mar" ? [0, 70, 150].map((x, i) => <path key={x} d={`M${x},0 C${x - 50},-150 ${x + 80 + S(t * 1.4 + i) * 26},-260 ${x + S(t * 1.4 + i) * 36},-${430 - i * 90}`} stroke={c} strokeWidth={48 - i * 8} fill="none" strokeLinecap="round" />) : <path d="M0,0 V-300 C110,-330 170,-240 180,-160 C270,-150 330,-70 340,0 Z" />}
    </g>
  );
};
const Calle = ({ momento, t }) => {
  const n = NOCHE[momento];
  const noche = momento === "noche";
  return (
    <>
      {noche && <Estrellas n={46} h={760} t={t} />}
      <Astro momento={momento} x={850} y={560} r={62} />
      {!noche && [0, 1, 2].map((i) => <Nube key={i} x={((i * 620 + t * 14) % (AN + 300)) + X0 - 150} y={520 + i * 90} k={0.8 + i * 0.2} o={momento === "dia" ? 0.95 : 0.5} />)}
      <Edificios x={X0} y={ZOCALO} w={AN} h={700} n={12} c={oscuro("#a9bfe0", n)} noche={noche} semilla={4} />
      <Edificios x={X0 - 60} y={ZOCALO} w={AN + 120} h={430} n={9} c={oscuro("#e0a07c", n)} noche={noche} semilla={11} />
      <rect x={X0} y={ZOCALO - 6} width={AN} height={210} fill={oscuro("#d3cfd8", n)} />
      {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${X0 + i * 170},${ZOCALO - 6} l-60,210`} stroke={oscuro("#aaa5b4", n)} strokeWidth={5} />)}
      <rect x={X0} y={ZOCALO + 204} width={AN} height={26} fill={oscuro("#f0edf4", n)} />
      <rect x={X0} y={ZOCALO + 230} width={AN} height={800} fill={oscuro("#5b5f75", n)} />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={X0 + i * 250} y={ZOCALO + 370} width={140} height={20} rx={6} fill="#fff" opacity={0.7} />)}
    </>
  );
};
const Cielo = ({ momento, t }) => (
  <>
    {momento !== "dia" && <Estrellas n={80} h={1500} t={t} />}
    <Astro momento={momento} x={830} y={640} r={92} />
    {[[80, 900, 1.2], [960, 1050, 1.4], [260, 1180, 1.6]].map(([x, y, k], i) => <Nube key={i} x={x + Math.sin(t * 0.4 + i) * 24} y={y} k={k} o={0.5} />)}
    {Array.from({ length: 9 }, (_, i) => <Nube key={i} x={X0 + i * 230} y={PISO + 90 + (i % 2) * 40} k={1.9} c={momento === "noche" ? "#8f83c9" : "#ffffff"} o={1} />)}
    <rect x={X0} y={PISO + 110} width={AN} height={900} fill={momento === "noche" ? "#8f83c9" : "#ffffff"} />
  </>
);
const FUERA = { calle: Calle, playa: Playa, montana: Montana, parque: Parque, mar: Mar, espacio: Espacio, cielo: Cielo, abstracto: Abstracto };
// lugares donde cabe una ventana en la pared
export const INTERIORES = ["dormitorio", "sala", "oficina", "cafeteria", "hospital"];
export const Escenario = ({ tipo, momento, estilo, id, t, ventana, variante = 0 }) => (
  <>
    <defs><Degradado id={`cielo-${id}`} c={CIELOS[momento]} /><Degradado id="agua" c={momento === "noche" ? ["#123a6b", "#0a1f45"] : ["#5cc8e8", "#1f6fb0"]} /><Degradado id="cosmos" c={["#0d0a2e", "#3b2470"]} /></defs>
    {["calle", "cielo", "parque", "playa", "montana"].includes(tipo) && <rect x={X0} y={-300} width={AN} height={H + 700} fill={`url(#cielo-${id})`} />}
    {tipo in TONOS.comico ? <Interior {...{ tipo, momento, estilo, id, t, ventana, variante }} /> : React.createElement(FUERA[tipo] ?? Cielo, { momento, estilo, id, t, variante })}
  </>
);

const velo = (c, o) => <rect x={X0} y={-300} width={AN} height={H + 700} fill={c} opacity={o} />;
// Luz del decorado: va detrás de los personajes, que así se leen siempre
export const LuzFondo = ({ luz, momento, t }) => (
  <>
    {momento === "noche" && velo("#241a5c", luz === "calida" ? 0.1 : 0.2)}
    {luz === "fria" && velo("#3f7be0", 0.16)}
    {luz === "sombria" && velo("#1a1238", 0.24)}
    {luz === "fiesta" && ["#ff5d9e", "#5b8def", "#ffd23f", "#5de0a0", "#b06cff"].map((c, i) => <path key={c} d="M0,0 L-190,1700 H190 Z" fill={c} opacity={0.26} transform={`translate(540,420) rotate(${Math.sin(t * 1.6 + i * 1.3) * 62})`} />)}
  </>
);
// Luz por encima de todo. `focos`: lámparas encendidas; `x`, `y`: a quién ilumina el foco.
export const Luz = ({ luz, momento, focos, x, y, id }) => (
  <>
    <defs>
      <radialGradient id={`lamp-${id}`}><stop offset="0" stopColor="#ffe2a0" stopOpacity={0.42} /><stop offset="1" stopColor="#ffc56e" stopOpacity={0} /></radialGradient>
      <radialGradient id={`spot-${id}`}><stop offset="0.3" stopColor="#0f0a26" stopOpacity={0} /><stop offset="1" stopColor="#0f0a26" stopOpacity={0.74} /></radialGradient>
    </defs>
    {momento === "noche" && velo("#241a5c", 0.08)}
    {luz === "calida" && velo("#ffb45e", 0.08)}
    {(luz === "foco" || luz === "sombria") && <circle cx={x} cy={y} r={2200} fill={`url(#spot-${id})`} opacity={luz === "foco" ? 1 : 0.5} />}
    {focos.map(([a, b], i) => <circle key={i} cx={a} cy={b} r={440} fill={`url(#lamp-${id})`} opacity={momento === "dia" ? 0.45 : 1} />)}
  </>
);
