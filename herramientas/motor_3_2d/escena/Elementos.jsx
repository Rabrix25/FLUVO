// Elementos flotantes. Se dibujan en coordenadas de pantalla: no se deforman con la cámara.
import React from "react";
import { COLOR_ICONO, Icono } from "./Iconos";
import { FPS, FUENTE, H, W, anchoTexto, cl, lineas, rebote, rnd, suave, tinta } from "./util";

const COL = { violeta: "#7c5cf0", verde: "#2fb866", coral: "#ff6b57", azul: "#3f7ff0", amarillo: "#ffc93c", gris: "#5a5872" };
export const EN_HUD = { badge: 124, sello: 150, checklist: 158, contador: 172 };
const Sombra = ({ x, y, w, h, r }) => <rect x={x} y={y + 9} width={w} height={h} rx={r} fill="#1a1030" opacity={0.28} />;
const Txt = ({ fs, c, children, ...r }) => <text fontFamily={FUENTE} fontWeight={800} fontSize={fs} fill={c} textAnchor="middle" dominantBaseline="central" {...r}>{children}</text>;

// ---------- barra superior ----------
const Badge = ({ e }) => {
  const c = COL[e.color], fs = Math.min(52, 780 / anchoTexto(e.texto, 1)), w = anchoTexto(e.texto, fs) + 96;
  return <><Sombra x={-w / 2} y={-46} w={w} h={92} r={46} /><rect x={-w / 2} y={-46} width={w} height={92} rx={46} fill={c} /><Txt fs={fs} c={tinta(c)}>{e.texto}</Txt></>;
};
const Sello = ({ e }) => {
  const c = COL[e.color], fs = Math.min(66, 740 / anchoTexto(e.texto, 1)), w = anchoTexto(e.texto, fs) + 90;
  return <g transform="rotate(-4)"><Sombra x={-w / 2} y={-58} w={w} h={116} r={18} /><rect x={-w / 2} y={-58} width={w} height={116} rx={18} fill="#fff" /><rect x={-w / 2 + 11} y={-47} width={w - 22} height={94} rx={11} fill="none" stroke={c} strokeWidth={7} /><Txt fs={fs} c={c === COL.amarillo ? "#b9850a" : c}>{e.texto}</Txt></g>;
};
const Checklist = ({ e, f, antes }) => {
  const n = e.iconos.length, paso = Math.min(150, 880 / n), w = n * paso + 30;
  return (
    <>
      <Sombra x={-w / 2} y={-64} w={w} h={128} r={34} /><rect x={-w / 2} y={-64} width={w} height={128} rx={34} fill="#fff" />
      {e.iconos.map((ic, i) => {
        const u = i >= e.valor ? 0 : i < antes ? 1 : rebote((f - e.t - 8 - (i - antes) * 7) / 9);
        return <g key={i} transform={`translate(${(i - (n - 1) / 2) * paso},0)`}><circle r={50} fill={u > 0.5 ? "#dff6e6" : "#f0eef8"} /><g transform="scale(0.68)" opacity={u > 0.5 ? 1 : 0.55}><Icono tipo={ic} /></g>{u > 0 && <g transform={`translate(34,34) scale(${u})`}><circle r={24} fill="#2fb866" stroke="#fff" strokeWidth={5} /><path d="M-10,1 L-3,9 L11,-8" stroke="#fff" strokeWidth={7} fill="none" strokeLinecap="round" strokeLinejoin="round" /></g>}</g>;
      })}
    </>
  );
};
const Contador = ({ e, f }) => {
  const v = Math.round(e.valor * suave((f - e.t) / (FPS * 0.9))).toLocaleString("es-CO");
  const fs = Math.min(100, 620 / anchoTexto(v, 1)), w = Math.max(anchoTexto(v, fs) + 100, e.texto ? anchoTexto(e.texto, 36) + 80 : 0);
  return <><Sombra x={-w / 2} y={-78} w={w} h={156} r={34} /><rect x={-w / 2} y={-78} width={w} height={156} rx={34} fill="#231a45" /><Txt fs={fs} c="#fff" y={e.texto ? -20 : 0}>{v}</Txt>{e.texto && <Txt fs={36} c={e.color === "gris" ? "#cfc8ee" : COL[e.color === "violeta" ? "amarillo" : e.color]} y={48}>{e.texto}</Txt>}</>;
};
export const Hud = { badge: Badge, sello: Sello, checklist: Checklist, contador: Contador };

// ---------- junto a un personaje ----------
export const medirGlobo = (e) => {
  if (!e.texto) return { w: 190, h: 176, ls: [], fs: 0 };
  const ls = lineas(e.texto, 13), fs = 46;
  return { w: Math.max(150, Math.max(...ls.map((l) => anchoTexto(l, fs))) + 70), h: ls.length * 54 + 52 + (e.tipo === "pensamiento" && e.iconos.length ? 84 : 0), ls, fs };
};
// (x, y): centro del globo; (px, py): hacia dónde apunta la cola
export const Globo = ({ e, x, y, px, py }) => {
  const { w, h, ls, fs } = medirGlobo(e);
  const piensa = e.tipo === "pensamiento", ic = piensa && e.iconos[0];
  const bx = cl(px, x - w / 2 + 44, x + w / 2 - 44), by = y + h / 2;
  return (
    <g>
      <Sombra x={x - w / 2} y={y - h / 2} w={w} h={h} r={piensa ? 60 : 36} />
      {piensa ? [0.35, 0.72].map((u, i) => <circle key={u} cx={bx + (px - bx) * u} cy={by + 4 + (py - by) * u * 0.8} r={17 - i * 7} fill="#fff" />) : <path d={`M${bx - 24},${by - 8} L${bx + (px - bx) * 0.7},${by + Math.min(62, Math.max(26, (py - by) * 0.75))} L${bx + 24},${by - 8} Z`} fill="#fff" />}
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} rx={piensa ? Math.min(60, h / 2) : 36} fill="#fff" />
      {ic && <g transform={`translate(${x},${e.texto ? y - h / 2 + 68 : y}) scale(${e.texto ? 0.8 : 1.15})`}><Icono tipo={ic} /></g>}
      {ls.map((l, i) => <Txt key={i} fs={fs} c="#2a2140" x={x} y={y + (i - (ls.length - 1) / 2) * 54 + (ic ? 42 : 0)}>{l}</Txt>)}
    </g>
  );
};
// ---------- efectos sobre una zona del cuerpo. (x, y): zona; (bx, by): destino ----------
const curva = (x, y, bx, by, u) => {
  // si origen y destino están casi en vertical, el recorrido rodea a la figura en vez de cruzarle la cara
  const mx = (x + bx) / 2 + (Math.abs(bx - x) < 260 ? (x > 540 ? -1 : 1) * 460 : 0), my = Math.min(y, by) - 90 - Math.abs(bx - x) * 0.12;
  return [(1 - u) ** 2 * x + 2 * u * (1 - u) * mx + u * u * bx, (1 - u) ** 2 * y + 2 * u * (1 - u) * my + u * u * by];
};
const Efecto = ({ e, x, y, k, f, lado, destino }) => {
  const s = (f - e.t) / FPS, c = COL[e.color] ?? COL.violeta;
  const [bx, by] = destino ?? [x + lado * 330, y - 230];
  const ini = cl(s * 2.5);
  if (e.tipo === "particulas") return Array.from({ length: 30 }, (_, i) => {
    const u = (s * (0.34 + rnd(i) * 0.22) + rnd(i + 20)) % 1, a = rnd(i + 70) * 6.28;
    const [px, py] = destino ? curva(x, y, bx, by, u) : [x + Math.cos(a) * u * 300 * k ** 0.5, y + Math.sin(a) * u * 230 * k ** 0.5 - u * 60];
    const j = destino ? Math.sin(u * 3.14) * 70 : 0, r = 7 + rnd(i + 5) * 13;
    const o = Math.sin(u * Math.PI) * ini;
    const X = px + (rnd(i + 33) - 0.5) * j * 2 + Math.sin(s * 3 + i) * 8, Y = py + (rnd(i + 44) - 0.5) * j * 1.6;
    return e.iconos[0] && i % 4 === 0 ? <g key={i} transform={`translate(${X},${Y}) scale(0.5)`} opacity={o}><Icono tipo={e.iconos[0]} /></g> : <g key={i} opacity={o}><circle cx={X} cy={Y} r={r * 1.9} fill={c} opacity={0.22} /><circle cx={X} cy={Y} r={r} fill={i % 3 ? c : "#fff"} /></g>;
  });
  if (e.tipo === "rastro") return [0, 1, 2].map((i) => {
    const pts = Array.from({ length: 41 }, (_, n) => {
      const u = n / 40, [px, py] = curva(x, y, bx, by, u * 0.86);
      return `${px.toFixed(1)},${(py + (i - 1) * 40 * Math.sin(u * 3.14) + Math.sin(u * 13 - s * 5 + i * 1.7) * 24 * Math.sin(u * 3.14)).toFixed(1)}`;
    });
    return <g key={i}><polyline points={pts.join(" ")} fill="none" stroke={c} strokeWidth={34} strokeLinecap="round" opacity={0.2 * ini} strokeDasharray="1400" strokeDashoffset={1400 * (1 - suave(s * 1.2 - i * 0.12))} /><polyline points={pts.join(" ")} fill="none" stroke={i === 1 ? "#fff" : c} strokeWidth={9} strokeLinecap="round" opacity={0.9} strokeDasharray="1400" strokeDashoffset={1400 * (1 - suave(s * 1.2 - i * 0.12))} /></g>;
  });
  if (e.tipo === "aura") return [0, 1, 2].map((i) => { const u = (s * 0.5 + i / 3) % 1; return <ellipse key={i} cx={x} cy={y} rx={(120 + u * 250) * k ** 0.5} ry={(110 + u * 220) * k ** 0.5} fill={c} fillOpacity={0.12 * (1 - u)} stroke={c} strokeWidth={9 * (1 - u) + 1} opacity={(1 - u) * ini} />; });
  if (e.tipo === "ondas") return [0, 1, 2, 3].map((i) => { const u = (s * 0.8 + i / 4) % 1, r = (46 + u * 210) * k ** 0.5; return <path key={i} d={`M${x + lado * r * 0.72},${y - r * 0.7} A${r},${r} 0 0 ${lado > 0 ? 1 : 0} ${x + lado * r * 0.72},${y + r * 0.7}`} stroke={c} strokeWidth={13 - u * 6} fill="none" strokeLinecap="round" opacity={(1 - u) * ini} />; });
  // resalte: círculo que late sobre la zona y etiqueta al lado
  const u = rebote(s * 3), w = e.texto ? anchoTexto(e.texto, 42) + 64 : 0;
  const ex = cl(x + lado * (150 + w / 2), 36 + w / 2, W - 36 - w / 2), ey = y + 150;
  return <><circle cx={x} cy={y} r={(66 + Math.sin(s * 7) * 7) * u} fill={c} fillOpacity={0.24} stroke="#fff" strokeWidth={9} /><circle cx={x} cy={y} r={(66 + Math.sin(s * 7) * 7) * u + 9} fill="none" stroke={c} strokeWidth={6} />{e.texto && <g opacity={cl(s * 4 - 0.6)}><path d={`M${x + lado * 44},${y + 52} L${ex},${ey - 20}`} stroke="#fff" strokeWidth={8} strokeLinecap="round" /><Sombra x={ex - w / 2} y={ey - 38} w={w} h={76} r={22} /><rect x={ex - w / 2} y={ey - 38} width={w} height={76} rx={22} fill={c} /><Txt fs={42} c={tinta(c)} x={ex} y={ey}>{e.texto}</Txt></g>}</>;
};
export const EFECTOS = ["particulas", "rastro", "resalte", "aura", "ondas"];

// ---------- tarjeta final: el video termina en una idea o una pregunta, no en un corte ----------
export const Cierre = ({ cierre, f, t0 }) => {
  const s = (f - t0) / FPS;
  if (s < 0 || !cierre?.pantalla) return null;
  const ls = lineas(cierre.pantalla, 17), fs = Math.min(74, 800 / Math.max(...ls.map((l) => anchoTexto(l, 1)))), h = ls.length * fs * 1.16 + 90, pregunta = cierre.tipo === "pregunta";
  return (
    <g transform={`translate(540,${330 + h / 2}) scale(${rebote(s * 3)})`}>
      <Sombra x={-470} y={-h / 2} w={940} h={h} r={44} />
      {pregunta && <path d={`M-250,${h / 2 - 8} l-34,84 l120,-84 z`} fill="#fff" />}
      <rect x={-470} y={-h / 2} width={940} height={h} rx={44} fill="#fff" />
      {ls.map((l, i) => <Txt key={i} fs={fs} c="#2a2140" y={(i - (ls.length - 1) / 2) * fs * 1.16}>{l}</Txt>)}
      {pregunta && <g transform={`translate(150,${h / 2 + 62}) scale(${rebote(s * 3 - 0.9)})`}><rect x={-250} y={-42} width={500} height={84} rx={42} fill="#7c5cf0" /><g transform="translate(-196,0) scale(0.5)"><Icono tipo="mensaje" c="#ffffff" /></g><Txt fs={40} c="#fff" x={24}>Te leo abajo</Txt></g>}
    </g>
  );
};

export const Pegado = ({ e, x, y, k, f, lado, destino }) => {
  const s = (f - e.t) / FPS;
  if (e.zona) return <Efecto {...{ e, x, y, k, f, lado, destino }} />;
  if (e.tipo === "icono") return e.iconos.slice(0, 3).map((ic, i) => <g key={i} transform={`translate(${x + lado * (150 + i * 20) * k},${y - (50 + i * 100) * k + Math.sin(s * 3 + i) * 9}) scale(${rebote((f - e.t - i * 5) / 9) * 1.15})`}><circle r={62} fill="#fff" /><g transform="scale(0.85)"><Icono tipo={ic} /></g></g>);
  if (e.tipo === "orbita") return e.iconos.map((ic, i) => {
    const a = s * 1.5 + (i * Math.PI * 2) / e.iconos.length;
    return <g key={i} transform={`translate(${x + Math.cos(a) * 235 * Math.min(1.25, k)},${y + Math.sin(a) * 130 * k}) scale(${rebote((f - e.t - i * 3) / 9) * (0.92 + Math.sin(a) * 0.14)})`}><circle r={56} fill="#fff" /><g transform="scale(0.75)"><Icono tipo={ic} /></g></g>;
  });
  if (e.tipo === "gotas") return Array.from({ length: 5 }, (_, i) => {
    const u = (s * 1.3 + i * 0.2) % 1, d = i % 2 ? 1 : -1;
    return <g key={i} transform={`translate(${x + d * (92 + u * 70) * k},${y + (-80 + i * 14 - Math.sin(u * 3) * 40 + u * u * 90) * k}) rotate(${d * 34}) scale(${0.42 * k})`} opacity={1 - u * u}><Icono tipo="gota" /></g>;
  });
  if (e.tipo === "zzz") return [0, 1, 2].map((i) => {
    const u = (s * 0.45 + i / 3) % 1;
    return <text key={i} x={x + (60 + u * 130 + Math.sin(u * 7) * 16) * k} y={y - (70 + u * 210) * k} fontFamily={FUENTE} fontWeight={900} fontSize={(44 + u * 56) * k} fill="#fff" stroke="#6d5bd0" strokeWidth={9} paintOrder="stroke" opacity={Math.sin(u * Math.PI)}>Z</text>;
  });
  if (e.tipo === "ondas") return [1, -1].map((d) => [0, 1, 2].map((i) => <path key={`${d}${i}`} d={`M${x + d * (100 + i * 38) * k},${y - (34 + i * 16) * k} q${d * 26 * k},${(34 + i * 16) * k} 0,${(68 + i * 32) * k}`} stroke="#ff5a4a" strokeWidth={11} fill="none" strokeLinecap="round" opacity={0.25 + 0.75 * Math.max(0, Math.sin(s * 11 - i * 0.9))} />));
  if (e.tipo === "destello") return Array.from({ length: 12 }, (_, i) => <path key={i} d={`M0,${-(150 + (i % 2) * 24) * k} v${-(40 + 40 * suave(s * 4)) * k}`} stroke="#ffd23f" strokeWidth={12} strokeLinecap="round" opacity={cl(1.4 - s * 0.8)} transform={`translate(${x},${y}) rotate(${i * 30 + s * 12})`} />);
  return null;
};
export const Confeti = ({ e, f }) => Array.from({ length: 90 }, (_, i) => {
  const s = (f - e.t) / FPS - rnd(i + 7) * 0.5;
  if (s < 0) return null;
  const y = -60 + s * (420 + rnd(i) * 480) + 160 * s * s;
  return y > H ? null : <rect key={i} x={-11} y={-7} width={22} height={14 * Math.abs(Math.cos(s * 6 + i))} rx={3} fill={Object.values(COLOR_ICONO)[(i * 5) % 28]} transform={`translate(${rnd(i + 200) * W + Math.sin(s * 3 + i) * 40},${y}) rotate(${s * 200 + i * 40})`} />;
});
