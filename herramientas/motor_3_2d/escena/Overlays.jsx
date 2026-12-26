// Overlays: ejemplos animados que se superponen a la escena. Cada uno se dibuja centrado en (0,0).
// s = segundos desde que aparece, d = segundos que dura en pantalla.
import React from "react";
import { Animal, esAnimal, medidaAnimal, poseAnimal } from "./Animal";
import { Sombra, Txt } from "./Elementos";
import { Escenario, LuzFondo } from "./Escenarios";
import { Icono } from "./Iconos";
import { Personaje, poseDe } from "./Personaje";
import { PISO, anchoTexto, cl, lerp, lineas, oscuro, rebote, suave, tinta } from "./util";

const FONDO = "#1b1535", PAPEL = "#ffffff", TINTA = "#2a2140", GRIS = "#8a84a6";
// Texto en varias líneas que siempre cabe en el ancho dado
const Parrafo = ({ txt, x = 0, y, ancho, fs, c = TINTA, max = 3 }) => {
  const letras = Math.max(6, Math.floor(ancho / (fs * 0.6)));
  let ls = lineas(txt, letras);
  if (ls.length > max) ls = lineas(txt, Math.ceil((txt.length / max) * 1.15) + 2);
  const f = Math.min(fs, ancho / Math.max(...ls.map((l) => anchoTexto(l, 1))));
  return ls.map((l, i) => <Txt key={i} fs={f} c={c} x={x} y={y + (i - (ls.length - 1) / 2) * f * 1.14}>{l}</Txt>);
};

// ---------- mini-escena: el mismo motor, dentro de un marco ----------
const FICHAS = [["#f0b48c", "#3a241c", "#ff6b3d", "#2f4f9a", "corto"], ["#a86b45", "#1f1a2a", "#6fbf8b", "#34344f", "rizado"], ["#f6cba8", "#c9603a", "#8b7cf6", "#3b3358", "largo"], ["#e2a77f", "#2a2233", "#f2b84b", "#40516b", "mono"]];
const ficha = (guion, especie, n) => {
  const propios = Object.values(guion.personajes).filter((p) => p.especie === especie);
  // con varias personas en el reparto, dentro del ejemplo salen otras: nadie dice algo que no le toca
  if (n < propios.length && !(especie === "persona" && propios.length > 1)) return propios[n];
  if (propios.length && especie !== "persona") return propios[0];
  const [piel, pelo, ropa, pantalon, peinado] = FICHAS[(n + 1) % 4];
  return { especie, emoji: "", nombre: "", barba: n % 4 === 1, gafas: n % 3 === 2, piel, pelo, ropa, pantalon, peinado, prenda: ["camiseta", "camisa", "chaqueta", "sueter"][n % 4], zapatos: "#2a2233" };
};
const Mini = ({ it, n, w, h, t, guion, id, boca }) => {
  const f = ficha(guion, it.especie, n), animal = esAnimal(f.especie), k = animal ? cl(330 / (medidaAnimal(f.especie).L + 180), 0.8, 1.9) : 1;
  const vh = animal ? 820 / k : 1130, vw = (vh * w) / h;
  const cy = PISO - vh * (animal ? 0.27 : 0.33);
  const q = animal ? poseAnimal(f.especie, it.pose, t) : poseDe(it.pose, t), anda = ["caminar", "correr"].includes(it.pose) ? ((t * (it.pose === "correr" ? 260 : 120)) % (vw + 260)) - vw / 2 - 130 : 0;
  return (
    <svg x={-w / 2} y={-h / 2} width={w} height={h} viewBox={`${540 - vw / 2} ${cy - vh / 2} ${vw} ${vh}`} preserveAspectRatio="xMidYMid slice">
      <Escenario tipo={it.escenario} momento={it.momento ?? "dia"} estilo={guion.estilo} id={id} t={t} variante={n * 7 + 2} />
      <LuzFondo luz={it.pose === "bailar" ? "fiesta" : "neutra"} momento="dia" t={t} />
      <g transform={`translate(${540 + anda},${PISO})`}>{React.createElement(animal ? Animal : Personaje, { f, q, estilo: guion.estilo, expr: it.expresion, boca, sostiene: it.pose === "grabar" ? "telefono" : it.pose === "leer" ? "libro" : "ninguno", lado: 1, t, id: `${id}-p` })}</g>
    </svg>
  );
};

const Telefono = ({ o, s, d, guion, id, boca, acento }) => {
  const n = o.items.length, paso = d / n, i = Math.min(n - 1, Math.floor(s / paso)), en = s - i * paso;
  const u = i ? suave(en / 0.28) : 1, W = 456, H = 900, gusta = rebote((en - paso * 0.45) * 4);
  const video = (k, y) => <g key={k} transform={`translate(0,${y})`}><Mini it={o.items[k]} n={k} w={W} h={H} t={s + k * 2.3} guion={guion} id={`${id}-m${k}`} boca={boca} /><rect x={-W / 2} y={150} width={W} height={300} fill={`url(#${id}-som)`} /></g>;
  return (
    <>
      <defs><clipPath id={`${id}-pan`}><rect x={-W / 2} y={-H / 2} width={W} height={H} rx={44} /></clipPath><linearGradient id={`${id}-som`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.6" /></linearGradient></defs>
      <Sombra x={-254} y={-476} w={508} h={960} r={68} /><rect x={-254} y={-480} width={508} height={960} rx={68} fill="#120e26" /><rect x={-250} y={-476} width={500} height={952} rx={64} fill="none" stroke="#4b4570" strokeWidth={4} />
      <g clipPath={`url(#${id}-pan)`}>
        {u < 1 && video(i - 1, -H * u)}{video(i, H * (1 - u))}
        {[["corazon", 0], ["mensaje", 1], ["compartir", 2]].map(([ic, k]) => <g key={ic} transform={`translate(176,${40 + k * 104}) scale(${k ? 0.52 : 0.52 + 0.14 * Math.max(0, gusta) * (en < paso * 0.45 + 0.5 ? 1.4 : 0.5)})`}><Icono tipo={ic} c={k || gusta <= 0 ? "#ffffff" : "#ff4d67"} /></g>)}
        {gusta > 0 && [0, 1, 2, 3].map((k) => { const v = cl((en - paso * 0.45) * 1.1 - k * 0.12); return v > 0 && v < 1 ? <g key={k} transform={`translate(${170 - Math.sin(v * 5 + k) * 26 - k * 12},${20 - v * 260}) scale(${0.36 * (1 - v * 0.4)})`} opacity={1 - v}><Icono tipo="corazon" /></g> : null; })}
        {o.items[i].texto && <g transform={`translate(-26,${312}) scale(${rebote(en * 4)})`}><Parrafo txt={o.items[i].texto} y={0} ancho={350} fs={44} c="#ffffff" max={2} /></g>}
        <rect x={-196} y={400} width={392} height={8} rx={4} fill="#ffffff" opacity={0.35} /><rect x={-196} y={400} width={392 * cl(en / paso)} height={8} rx={4} fill={acento} />
        {i < n - 1 && en > paso - 0.35 && <circle cx={40} cy={lerp(230, 20, (en - paso + 0.35) / 0.35)} r={30} fill="#ffffff" opacity={0.5} />}
      </g>
      <rect x={-62} y={-446} width={124} height={26} rx={13} fill="#120e26" />
    </>
  );
};
const Marco = ({ w, h, titulo, children, id }) => (
  <>
    <Sombra x={-w / 2} y={-h / 2} w={w} h={h} r={34} /><rect x={-w / 2} y={-h / 2} width={w} height={h} rx={34} fill={PAPEL} />
    <clipPath id={`${id}-marco`}><rect x={-w / 2} y={-h / 2} width={w} height={h} rx={34} /></clipPath>
    <g clipPath={`url(#${id}-marco)`}><rect x={-w / 2} y={-h / 2} width={w} height={72} fill={FONDO} />{["#ff6b5e", "#ffc93c", "#3fd07a"].map((c, i) => <circle key={c} cx={-w / 2 + 44 + i * 38} cy={-h / 2 + 36} r={12} fill={c} />)}{titulo && <Txt fs={Math.min(32, (w - 330) / anchoTexto(titulo, 1))} c="#fff" x={60} y={-h / 2 + 37}>{titulo}</Txt>}{children}</g>
  </>
);
const Ventana = ({ o, s, d, guion, id, boca, acento }) => {
  const n = o.items.length, paso = d / n, i = Math.min(n - 1, Math.floor(s / paso)), en = s - i * paso, it = o.items[i];
  return (
    <Marco w={540} h={800} titulo={o.titulo} id={id}>
      {[i - 1, i].filter((k) => k >= 0 && (k === i || en < 0.3)).map((k) => <g key={k} transform={`translate(${k === i && i ? 540 * (1 - suave(en / 0.3)) : k < i ? -540 * suave(en / 0.3) : 0},-14)`}><Mini it={o.items[k]} n={k} w={540} h={630} t={s} guion={guion} id={`${id}-v${k}`} boca={boca} /></g>)}
      <rect x={-270} y={296} width={540} height={110} fill={acento} />{it.texto && <Parrafo txt={it.texto} y={348} ancho={480} fs={42} c={tinta(acento)} max={2} />}
    </Marco>
  );
};
const Interfaz = ({ o, s, d, id, acento }) => {
  const [entrada, boton, ...res] = o.items, tEsc = Math.min(1.1, d * 0.3), tClic = tEsc + Math.min(0.5, d * 0.14), tCarga = tClic + Math.min(0.6, d * 0.16);
  const txt = entrada.texto.slice(0, Math.ceil(entrada.texto.length * cl((s - 0.25) / (tEsc - 0.25)))), fs = Math.min(38, 740 / anchoTexto(entrada.texto || "x", 1));
  const clic = s > tClic && s < tClic + 0.16, bt = boton?.texto || "Crear", bw = anchoTexto(bt, 38) + 90, sale = Math.max(1, res.length), cw = Math.min(270, 820 / sale - 16);
  const cur = [lerp(330, 40, suave((s - tEsc * 0.8) / 0.45)), lerp(260, -38, suave((s - tEsc * 0.8) / 0.45))];
  return (
    <Marco w={920} h={530} titulo={o.titulo} id={id}>
      <rect x={-410} y={-170} width={820} height={88} rx={22} fill="#f1eff9" stroke={s < tEsc ? acento : "#dcd8ec"} strokeWidth={5} />
      <text x={-380} y={-126} fontSize={fs} fontWeight={700} fill={TINTA} dominantBaseline="central" fontFamily="Montserrat, 'Segoe UI', sans-serif">{txt}{s < tEsc + 0.3 && s % 0.5 < 0.28 ? "|" : ""}</text>
      <g transform={`translate(0,-22) scale(${clic ? 0.92 : 1})`}><rect x={-bw / 2} y={-38} width={bw} height={76} rx={38} fill={s > tClic ? oscuro(acento, 0.12) : acento} /><Txt fs={38} c={tinta(acento)}>{bt}</Txt></g>
      {s > tClic && s < tCarga + 0.1 && <><rect x={-300} y={110} width={600} height={24} rx={12} fill="#e6e2f4" /><rect x={-300} y={110} width={600 * suave((s - tClic) / (tCarga - tClic))} height={24} rx={12} fill={acento} /></>}
      {res.map((r, i) => <g key={i} transform={`translate(${(i - (sale - 1) / 2) * (cw + 18)},146) scale(${rebote((s - tCarga - i * 0.22) * 3.4)})`}><rect x={-cw / 2} y={-92} width={cw} height={184} rx={24} fill="#f6f4fd" stroke="#dcd8ec" strokeWidth={4} /><g transform="translate(0,-30) scale(0.8)"><Icono tipo={r.icono} /></g><Parrafo txt={r.texto} y={54} ancho={cw - 26} fs={29} max={2} /></g>)}
      {s < tCarga && s > tEsc * 0.7 && <path d="M0,0 L0,46 L12,35 L20,54 L30,50 L22,31 L38,30 Z" fill={FONDO} stroke="#fff" strokeWidth={5} strokeLinejoin="round" transform={`translate(${cur[0]},${cur[1]})`} />}
    </Marco>
  );
};
const Comparacion = ({ o, s, d }) => o.items.slice(0, 2).map((it, i) => {
  const lado = i ? 1 : -1, c = i ? "#2fb866" : "#ef5b5b", u = rebote((s - i * Math.min(0.8, d * 0.28)) * 2.8), gana = i ? 1 + 0.05 * suave((s - d * 0.55) * 3) : 1 - 0.05 * suave((s - d * 0.55) * 3);
  return (
    <g key={i} transform={`translate(${lado * lerp(420, 232, cl(u))},0) rotate(${lado * -1.5}) scale(${cl(u, 0, 1.1) * gana})`}>
      <Sombra x={-216} y={-244} w={432} h={488} r={40} /><rect x={-216} y={-244} width={432} height={488} rx={40} fill={PAPEL} /><path d="M-216,-204 a40,40 0 0 1 40,-40 h352 a40,40 0 0 1 40,40 v196 h-432 Z" fill={c} opacity={0.18} />
      <g transform={`translate(0,-118) scale(1.7) rotate(${Math.sin(s * 3 + i) * 4})`}><Icono tipo={it.icono} /></g><Parrafo txt={it.texto} y={94} ancho={370} fs={48} max={3} />
      <g transform={`translate(${lado * 176},-224) scale(${rebote((s - i * 0.6 - 0.5) * 4)})`}><circle r={46} fill={c} stroke="#fff" strokeWidth={9} /><g transform="scale(0.62)"><Icono tipo={i ? "check" : "equis"} c="#ffffff" /></g></g>
    </g>
  );
});
const Pasos = ({ o, s, d, acento }) => {
  const n = o.items.length, w = Math.min(290, (930 - (n - 1) * 46) / n), activo = Math.min(n - 1, Math.floor(s / ((d * 0.85) / n)));
  return o.items.map((it, i) => {
    const t0 = (i * d * 0.85) / n, u = rebote((s - t0) * 3), x = (i - (n - 1) / 2) * (w + 46), on = i === activo;
    return s < t0 ? null : (
      <g key={i}>
        {i > 0 && <path d={`M${x - w / 2 - 38},0 h${26 * cl(u)} m-13,-13 l13,13 l-13,13`} stroke="#fff" strokeWidth={10} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        <g transform={`translate(${x},0) scale(${u * (on ? 1.05 : 0.97)})`}><Sombra x={-w / 2} y={-190} w={w} h={380} r={34} /><rect x={-w / 2} y={-190} width={w} height={380} rx={34} fill={PAPEL} stroke={on ? acento : "none"} strokeWidth={9} /><circle cy={-190} r={38} fill={acento} stroke="#fff" strokeWidth={7} /><Txt fs={40} c={tinta(acento)} y={-190}>{i + 1}</Txt><g transform="translate(0,-54) scale(1.25)"><Icono tipo={it.icono} /></g><Parrafo txt={it.texto} y={96} ancho={w - 34} fs={36} max={3} /></g>
      </g>
    );
  });
};
const Grafica = ({ o, s, d, id, acento }) => {
  const n = o.items.length, max = Math.max(...o.items.map((i) => i.valor), 1), paso = 800 / n, w = Math.min(130, paso * 0.62);
  return (
    <Marco w={920} h={540} titulo={o.titulo} id={id}>
      {[0, 1, 2].map((i) => <path key={i} d={`M-410,${-120 + i * 100} H410`} stroke="#ebe8f5" strokeWidth={5} />)}<path d="M-410,180 H410" stroke="#cfc9e2" strokeWidth={6} />
      {o.items.map((it, i) => {
        const u = suave((s - 0.2 - (i * d * 0.4) / n) / 0.6), h = 290 * (it.valor / max) * u, x = (i - (n - 1) / 2) * paso, top = it.valor === max;
        return <g key={i}><rect x={x - w / 2} y={180 - h} width={w} height={h} rx={14} fill={top ? acento : "#b9b2d6"} /><Txt fs={40} c={top ? TINTA : GRIS} x={x} y={180 - h - 32}>{Math.round(it.valor * u).toLocaleString("es-CO")}</Txt><Parrafo txt={it.texto} x={x} y={222} ancho={paso - 16} fs={30} max={2} /></g>;
      })}
    </Marco>
  );
};
const Chat = ({ o, s, d, id, acento }) => {
  const n = o.items.length, paso = (d * 0.8) / n;
  return (
    <Marco w={840} h={560} titulo={o.titulo} id={id}>
      {o.items.map((it, i) => {
        const e = s - i * paso, yo = i % 2, fs = Math.min(40, 560 / anchoTexto(it.texto, 1)), w = anchoTexto(it.texto, fs) + 70, y = -150 + i * 108;
        if (e < 0) return null;
        const escribe = e < Math.min(0.45, paso * 0.4), bw = escribe ? 130 : w;
        return <g key={i} transform={`translate(${yo ? 385 - bw / 2 : -385 + bw / 2},${y}) scale(${rebote(e * 5)})`}><rect x={-bw / 2} y={-40} width={bw} height={80} rx={34} fill={yo ? acento : "#eceaf6"} />{escribe ? [-28, 0, 28].map((x, k) => <circle key={x} cx={x} cy={Math.sin(s * 14 + k) * 6} r={9} fill={yo ? tinta(acento) : GRIS} />) : <Txt fs={fs} c={yo ? tinta(acento) : TINTA}>{it.texto}</Txt>}</g>;
      })}
    </Marco>
  );
};
const TIPOS = { telefono: Telefono, ventana: Ventana, interfaz: Interfaz, comparacion: Comparacion, pasos: Pasos, grafica: Grafica, chat: Chat };
const ACENTOS = ["#7c5cf0", "#ff6b57", "#2fb8a0", "#3f7ff0", "#ffb52e"];
export const esLateral = (o) => o.tipo === "telefono" || o.tipo === "ventana";
// El overlay visible y cuánto pesa (0-1): la cámara y los demás elementos se apartan según ese valor
export const overlayEn = (esc, f) => {
  const o = (esc.overlays ?? []).find((x) => f >= x.desde && f < x.hasta);
  return o ? { o, peso: Math.min(suave((f - o.desde) / 11), suave((o.hasta - f) / 9)) } : { o: null, peso: 0 };
};
export const Overlay = ({ o, f, fps, guion, id, boca }) => {
  const T = TIPOS[o.tipo], s = (f - o.desde) / fps, d = (o.hasta - o.desde) / fps, u = rebote(s * 2.6), fuera = suave((f - o.hasta + 8) / 8), lat = esLateral(o);
  return (
    <g transform={`translate(${lat ? 748 : 540},${(lat ? 985 : 775) + (1 - cl(u)) * 260 + fuera * 200 + Math.sin(s * 1.7) * 5}) scale(${cl(0.6 + 0.4 * u, 0, 1.06) * (1 - fuera * 0.25)}) rotate(${lat ? 2 - (1 - cl(u)) * 9 : 0})`} opacity={cl(s * 7) * (1 - fuera)}>
      <T o={o} s={s} d={d} guion={guion} id={id} boca={boca} acento={ACENTOS[o.acento % ACENTOS.length]} />
    </g>
  );
};
