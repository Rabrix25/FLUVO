import React, { useMemo } from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
import { Cierre, Confeti, EN_HUD, Globo, Hud, Pegado, medirGlobo } from "./Elementos";
import { Escenario, INTERIORES, Luz, LuzFondo, PrimerTermino } from "./Escenarios";
import { Animal, cabezaAnimal, esAnimal, medidaAnimal, poseAnimal, zonaAnimal } from "./Animal";
import { MEDIDAS, Personaje, cabezaEn, esqueleto, mezclarPose, poseDe, zonaPersona } from "./Personaje";
import { Manta, PROPS, Prop } from "./Props";
import { Subtitulos } from "./Subtitulos";
import { FPS, H, PISO, W, XS, cl, lerp, rebote, suave } from "./util";

const SITIOS = ["izquierda", "centro", "derecha"];
const ASIENTOS = { sofa: 185, banca: 150, cama: 230, silla: 0 };
const PASO = 16; // fotogramas que tarda en cruzar de un sitio a otro

// ---------- colocación de muebles: cada uno en un sitio libre y los pequeños sobre una superficie ----------
export const colocar = (esc) => {
  const gente = new Set(esc.momentos.flatMap((m) => m.personajes.map((p) => p.posicion)));
  const puestos = [], usados = { suelo: new Set(), pared: new Set() };
  const sitio = (o, zona, evitarGente) => {
    const orden = [o.posicion, ...SITIOS.filter((s) => s !== o.posicion).sort((a, b) => (a === "centro") - (b === "centro"))];
    const libres = orden.filter((s) => !usados[zona].has(s));
    const s = (evitarGente && libres.find((x) => !gente.has(x))) || libres[0] || o.posicion;
    usados[zona].add(s);
    return s;
  };
  const poner = (o, x, y, p) => puestos.push({ o, x, y, p });
  const teclea = esc.momentos.some((m) => m.personajes.some((p) => p.pose === "teclear"));
  // quien teclea ya trae su silla: sin esto saldrían dos
  const props = esc.props.filter((o) => !(teclea && o.tipo === "silla")).map((o) => ({ o, p: PROPS[o.tipo] ?? {} }));
  for (const { o, p } of props.filter((x) => !x.p.encima && !x.p.pared && !x.p.techo)) {
    const s = sitio(o, "suelo", !(o.tipo in ASIENTOS) && p.capa !== "frente");
    const w = p.w ?? 200;
    poner(o, Math.min(W - 24 - w / 2, Math.max(24 + w / 2, XS[s])), p.capa === "frente" ? PISO + 26 : PISO - 14, p);
    // una cama o un sofá ocupan casi todo el ancho
    if (w > 600) SITIOS.forEach((z) => usados.suelo.add(z));
  }
  for (const { o, p } of props.filter((x) => x.p.pared || x.p.techo)) {
    if (p.techo) poner(o, 540, 560, p);
    else poner(o, XS[sitio(o, "pared", true)], p.tarjeta ? 900 : p.pared + 190, p);
  }
  for (const { o, p } of props.filter((x) => x.p.encima)) {
    let mesa = puestos.filter((q) => q.p.alto && (q.carga ?? 0) < (q.p.w > 300 ? 3 : 2)).sort((a, b) => Math.abs(a.x - XS[o.posicion]) - Math.abs(b.x - XS[o.posicion]))[0];
    if (!mesa) {
      const s = sitio(o, "suelo", true);
      const cama = puestos.find((q) => q.o.tipo === "cama");
      const tipo = "mesa_noche";
      poner({ tipo }, cama ? W - 118 : XS[s], cama ? PISO - 60 : PISO - 14, PROPS[tipo]);
      mesa = puestos[puestos.length - 1];
      if (cama) cama.x = Math.min(cama.x, 440);
    }
    const n = mesa.carga ?? 0;
    mesa.carga = n + 1;
    const ancho = mesa.p.w > 300;
    const dx = ancho ? [40, -140, 160][n] : [n ? -44 : 0, 44][n ? 1 : 0];
    poner(o, mesa.x + dx, mesa.y - mesa.p.alto, { ...p, capa: mesa.p.capa });
  }
  const libre = INTERIORES.includes(esc.escenario) && (esc.variante % 2 ? ["izquierda", "derecha", "centro"] : ["derecha", "izquierda", "centro"]).find((s) => !usados.pared.has(s) && !puestos.some((q) => ["nevera", "lampara_pie", "farola"].includes(q.o.tipo) && Math.abs(q.x - XS[s]) < 140));
  return { puestos, ventana: libre };
};

// ---------- personas y animales comparten la misma interfaz ----------
const pose = (f, nombre, t) => (esAnimal(f.especie) ? poseAnimal(f.especie, nombre, t) : poseDe(nombre, t));
const cabeza = (f, q, lado, estilo) => {
  if (!esAnimal(f.especie)) return cabezaEn(esqueleto(q, MEDIDAS[estilo]), MEDIDAS[estilo], lado);
  const [x, y] = cabezaAnimal(f.especie, q), k = medidaAnimal(f.especie).k;
  return [x * lado * k, y * k];
};
const zona = (g, f, nombre, estilo) => {
  if (!esAnimal(f.especie)) {
    const [x, y] = zonaPersona(esqueleto(g.q, MEDIDAS[estilo]), MEDIDAS[estilo], g.lado, nombre);
    return [g.x + x, PISO + y];
  }
  const [x, y] = zonaAnimal(f.especie, g.q, nombre), k = medidaAnimal(f.especie).k;
  return [g.x + (x + g.q.gx) * g.lado * k, PISO + (y - g.q.alza) * k];
};
const radio = (f, estilo) => (esAnimal(f.especie) ? medidaAnimal(f.especie).c * medidaAnimal(f.especie).k : MEDIDAS[estilo].cabeza * MEDIDAS[estilo].k);

// ---------- estado de cada personaje en un fotograma ----------
const ANDA = ["caminar", "correr"];
const lugar = (p, m, puestos, pers) => {
  let x = XS[p.posicion], lado = p.mira === "izquierda" ? -1 : 1, silla = false;
  const animal = esAnimal(pers[p.id].especie);
  const cerca = (f) => puestos.filter(f).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
  if (ANDA.includes(p.pose)) return { x: Math.min(W - 140, Math.max(140, x + lado * 110)), lado };
  if (p.pose === "frotar" || (animal && p.pose === "abrazar")) {
    // se arrima a la otra figura (primero a una persona)
    const otros = m.personajes.filter((q) => q.id !== p.id && q.pose !== "frotar");
    const o = otros.find((q) => !esAnimal(pers[q.id].especie)) ?? otros[0];
    if (o) {
      const ox = lugar(o, m, puestos, pers).x, d = x < ox || (x === ox && ox > 540) ? 1 : -1;
      const lejos = animal ? medidaAnimal(pers[p.id].especie).L * 0.95 + 76 : 130;
      return { x: ox - d * lejos, lado: d };
    }
  }
  if (animal) {
    if (p.pose === "consumir") {
      const c = cerca((q) => q.o.tipo === "comedero");
      if (c) return { x: c.x - lado * medidaAnimal(pers[p.id].especie).L * 1.15, lado };
    }
    return { x, lado };
  }
  if (p.pose === "abrazar") {
    const par = m.personajes.filter((q) => q.pose === "abrazar" && !esAnimal(pers[q.id].especie));
    if (par.length > 1) {
      const i = par.indexOf(p);
      return { x: 540 + (i ? 74 : -74), lado: i ? -1 : 1 };
    }
  }
  if (p.pose === "acostado") {
    const c = cerca((q) => q.o.tipo === "cama");
    if (c) return { x: c.x + 4, lado: 1, cama: true };
  }
  if (p.pose === "caido") x = lerp(540, x, 0.45); // tumbado ocupa medio cuadro
  if (p.pose === "sentado") {
    const c = cerca((q) => q.o.tipo in ASIENTOS);
    if (c) x = Math.min(c.x + ASIENTOS[c.o.tipo], Math.max(c.x - ASIENTOS[c.o.tipo], x));
    silla = !c || Math.abs(c.x - x) > ASIENTOS[c.o.tipo] + 5;
    if (c?.o.tipo === "silla") lado = 1;
  }
  if (p.pose === "teclear") {
    const c = cerca((q) => ["escritorio", "mesa"].includes(q.o.tipo));
    if (c) return { x: c.x - 150, lado: 1, silla: true };
  }
  return { x, lado, silla };
};
const HOLA = { izquierda: -300, centro: -300, derecha: W + 300 };
export const estado = (esc, puestos, id, f, guion) => {
  const pers = guion.personajes, ficha = pers[id];
  const j = Math.max(0, esc.momentos.findLastIndex((m) => m.desde <= f));
  const m = esc.momentos[j], ant = esc.momentos[j - 1];
  const p = m.personajes.find((q) => q.id === id), a = ant?.personajes.find((q) => q.id === id);
  if (!p && !a) return null;
  const df = f - m.desde, t = f / FPS;
  const hoy = p && lugar(p, m, puestos, pers), ayer = a && lugar(a, ant, puestos, pers);
  let x, lado, q, sale = false;
  const pb = p ?? a;
  if (!p) {
    // sale andando por el lado más cercano
    if (df >= PASO + 6) return null;
    const fuera = HOLA[a.posicion];
    x = lerp(ayer.x, fuera, df / (PASO + 6));
    lado = Math.sign(fuera - ayer.x);
    q = pose(ficha, "caminar", t);
    sale = true;
  } else {
    const anda = ANDA.includes(p.pose);
    // quien camina o corre avanza de verdad durante todo el momento
    const desde = ayer?.x ?? (ant ? HOLA[p.posicion] : anda ? hoy.x - hoy.lado * 330 : hoy.x);
    const n = anda ? Math.max(12, m.hasta - m.desde) : PASO + (ayer ? 0 : 4);
    const mueve = Math.abs(desde - hoy.x) > 60 && df < n;
    x = lerp(desde, hoy.x, anda ? cl(df / n) : suave(df / n));
    lado = mueve ? Math.sign(hoy.x - desde) : hoy.lado;
    const meta = pose(ficha, p.pose, t);
    const previa = mueve || !a ? pose(ficha, p.pose === "correr" ? "correr" : "caminar", t) : pose(ficha, a.pose, t);
    q = mueve ? previa : ant ? mezclarPose(previa, meta, suave((df - (Math.abs(desde - hoy.x) > 60 ? n : 0)) / 9)) : meta;
  }
  const [cx, cy] = cabeza(ficha, q, lado, guion.estilo);
  return { id, x, lado, q, hx: x + cx, hy: PISO + cy, r: radio(ficha, guion.estilo), animal: esAnimal(ficha.especie), expr: pb.expresion, sostiene: pb.sostiene, cama: Boolean((hoy ?? ayer).cama) && q.tum > 0.5, silla: (hoy ?? ayer).silla && q.sen > 0.6, sale };
};

// ---------- cámara ----------
const TERCIO = { tercio_izquierdo: 175, tercio_derecho: -175, centrado: 0 };
const objetivo = (esc, puestos, j, guion, f) => {
  const m = esc.momentos[j];
  const fijo = m.movimiento === "seguir" && f !== undefined ? f : m.hasta - 1;
  const gente = m.personajes.map((p) => estado(esc, puestos, p.id, fijo, guion)).filter(Boolean);
  const e = gente.find((g) => g.id === m.foco) ?? gente[0];
  if (!e) return { x: 540, y: 935, k: ZOOM.general };
  const solo = gente.every((g) => g.animal), cerca = m.plano === "primer_plano" || m.plano === "detalle";
  // un animal es más bajo que una persona: la cámara se acerca más para que llene el cuadro
  let k = e.animal && (solo || cerca) ? ZOOM_ANIMAL[m.plano] * tallaCamara(guion.personajes[e.id].especie) : ZOOM[m.plano];
  const tumbado = m.personajes.some((p) => p.pose === "acostado" || p.pose === "caido");
  // con varias figuras en cuadro no se descentra: alguna quedaría cortada
  const tercio = cerca || gente.length === 1 ? TERCIO[m.encuadre] ?? 0 : 0;
  if (m.plano === "general" && !solo) {
    if (tumbado) k = 1;
    return { x: 540 - (tercio * 0.35) / k, y: tumbado ? 960 : 935, k };
  }
  const xs = gente.map((g) => g.hx);
  if (m.plano === "primer_plano" && e.animal) {
    // si alguien está a su altura (agachado, sentado), se abre lo justo para no cortarle la cabeza
    const otro = Math.min(...gente.filter((g) => g !== e && g.hy > PISO - 480).map((g) => g.hy - g.r));
    if (otro < e.hy) k = cl(420 / (e.hy - otro), 1.3, k);
  }
  if (!cerca && xs.length > 1) k = Math.min(k, 1010 / (Math.max(...xs) - Math.min(...xs) + 340)); // que quepan todos
  let cx = cerca ? e.hx : xs.length > 1 ? (Math.max(...xs) + Math.min(...xs)) / 2 : e.hx;
  if (e.animal && (solo || cerca)) cx = lerp(e.x, cx, cerca ? 0.75 : 0.35);
  cx -= tercio / k;
  const margen = 540 / k - 330;
  const alto = m.plano === "detalle" ? 1060 : cerca ? 1010 : solo ? 1000 : 880;
  const hy = !cerca && gente.length > 1 ? Math.min(...gente.map((g) => g.hy)) : e.hy;
  return { x: cl(cx, margen, W - margen), y: Math.min(hy - (alto - 960) / k, 1760 - 960 / k + 120), k };
};
const ZOOM = { general: 1.14, medio: 1.32, primer_plano: 1.72, detalle: 2.5 };
// un ratón necesita más acercamiento que una vaca para verse igual de grande
const tallaCamara = (e) => { const { h, r, c, k } = medidaAnimal(e); return cl(295 / ((h + 2 * r + 1.5 * c) * k), 0.62, 1.5); };
const ZOOM_ANIMAL = { general: 1.55, medio: 1.9, primer_plano: 2.5, detalle: 3.5 };
const camara = (esc, puestos, f, guion) => {
  const j = Math.max(0, esc.momentos.findLastIndex((m) => m.desde <= f));
  const m = esc.momentos[j], b = objetivo(esc, puestos, j, guion, f);
  const a = j ? objetivo(esc, puestos, j - 1, guion) : b;
  const df = f - m.desde, u = suave(df / 15), p = cl(df / Math.max(1, m.hasta - m.desde)), s = df / FPS;
  const cam = { x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), k: lerp(a.k, b.k, u) };
  const mov = m.movimiento;
  if (mov === "acercar") cam.k *= 1 + 0.13 * suave(p);
  if (mov === "alejar") cam.k *= 1 + 0.13 * (1 - suave(p)) * (j ? u : 1);
  if (mov === "paneo") cam.x += (suave(p) * 2 - 1) * (55 / cam.k) * (j % 2 ? 1 : -1) * u;
  if (mov === "sacudida") {
    const g = Math.max(0, 1 - s * 1.6) * 15;
    cam.x += Math.sin(s * 60) * g / cam.k;
    cam.y += Math.cos(s * 49) * g / cam.k;
  }
  if (mov === "fijo") cam.k *= 1 + 0.02 * p;
  // al salir la tarjeta final la cámara se abre y baja la acción para dejarle sitio
  if (guion.cierre?.desde && f > guion.cierre.desde) {
    const c = suave((f - guion.cierre.desde) / 22);
    cam.k *= 1 - 0.1 * c;
    cam.y -= (150 * c) / cam.k;
  }
  // el gancho entra con un golpe de cámara, sin esperar
  if (m.desde === 0) cam.k *= 1 + 0.22 * (1 - suave(df / 13));
  return cam;
};

// ---------- elementos ----------
const huella = (e) => `${e.tipo}|${e.texto}|${e.iconos.join()}|${e.de}`;
// Lado de la cabeza con sitio libre. Se decide por momento, no por fotograma, para que nada salte de lado.
const ladoLibre = (g, finales) => {
  const yo = finales.find((q) => q.id === g.id) ?? g;
  const cerca = (d) => finales.some((q) => q.id !== g.id && (q.x - yo.x) * d > 0 && Math.abs(q.x - yo.x) < 340);
  const d = yo.x <= 545 ? 1 : -1;
  return cerca(d) && !cerca(-d) ? -d : d;
};
const vivos = (esc, f) => {
  const out = [];
  esc.momentos.forEach((m, j) => m.elementos.forEach((e) => {
    const sigue = esc.momentos[j + 1]?.elementos.some((x) => huella(x) === huella(e));
    const antes = esc.momentos[j - 1]?.elementos.find((x) => huella(x) === huella(e));
    const ini = antes ? m.desde : e.t;
    const fin = sigue ? m.hasta : Math.min(esc.hasta, Math.max(m.hasta, e.t + 30));
    if (f < ini || f >= fin) return;
    const sale = sigue || fin === esc.hasta ? 1 : cl((fin - f) / 5);
    out.push({ e: antes ? { ...e, t: Math.max(ini, e.t - 8) } : e, ap: (antes ? 1 : rebote((f - ini) / 10)) * sale, antes: antes?.valor ?? 0, clave: `${j}-${huella(e)}` });
  }));
  return out;
};

// los adornos de cabeza se ajustan al tamaño de quien los lleva
const escalaCabeza = (g) => (g ? g.r / 93 : 1);
const Escena = ({ esc, i, f, guion }) => {
  const { estilo } = guion;
  const { puestos, ventana } = useMemo(() => colocar(esc), [esc]);
  const t = f / FPS, id = `e${i}`;
  const cam = camara(esc, puestos, f, guion);
  const pant = (x, y) => [(x - cam.x) * cam.k + W / 2, (y - cam.y) * cam.k + H / 2];
  const gente = Object.keys(guion.personajes).map((p) => estado(esc, puestos, p, f, guion)).filter(Boolean);
  const j = Math.max(0, esc.momentos.findLastIndex((m) => m.desde <= f));
  const finales = esc.momentos[j].personajes.map((p) => estado(esc, puestos, p.id, esc.momentos[j].hasta - 1, guion)).filter(Boolean);
  const foco = gente.find((g) => g.id === esc.momentos[j].foco) ?? gente[0];
  const boca = guion.boca[f] ?? 0;
  const focos = puestos.filter((q) => q.p.luz).map((q) => [q.x, q.y + q.p.luz]);
  const dibujar = (q, k) => <g key={k} transform={`translate(${q.x},${q.y})`}><Prop o={q.o} t={t} /></g>;
  const persona = (g) => (
    <g key={g.id}>
      {!g.cama && <ellipse cx={g.x} cy={PISO + 6} rx={(g.animal ? medidaAnimal(guion.personajes[g.id].especie).L * 0.5 + 62 : 92) - Math.min(40, g.q.alza * 0.3) + g.q.tum * 150} ry={15} fill="#1a1030" opacity={0.25} />}
      {g.silla && <g transform={`translate(${g.x},${PISO - 4})`}><Prop o={{ tipo: "silla" }} t={t} /></g>}
      <g transform={`translate(${g.x},${PISO})`}>{React.createElement(g.animal ? Animal : Personaje, { f: guion.personajes[g.id], q: g.q, estilo, expr: g.expr, boca, sostiene: g.sostiene, lado: g.lado, t, id: `${id}-${g.id}` })}</g>
    </g>
  );
  const cama = puestos.find((q) => q.o.tipo === "cama");
  const t0 = guion.cierre?.desde ?? 1e9;
  const els = f >= t0 - 4 ? [] : vivos(esc, f); // la tarjeta final sale limpia
  let yHud = 500;
  const hud = els.filter(({ e }) => EN_HUD[e.tipo]).slice(0, 2).map((v) => {
    const y = yHud + EN_HUD[v.e.tipo] / 2;
    yHud += EN_HUD[v.e.tipo] + 14;
    return { ...v, y };
  });
  const cajas = [];
  const globos = els.filter(({ e }) => e.tipo === "globo" || e.tipo === "pensamiento").map((v) => {
    const g = gente.find((q) => q.id === v.e.de);
    if (!g || g.sale) return null;
    const [hx, hy] = pant(g.hx, g.hy), { w, h } = medirGlobo(v.e), R = g.r * cam.k * 1.18;
    // hacia el lado con más sitio, por encima de la cabeza y sin pisar la barra superior ni otro globo
    const d = ladoLibre(g, finales);
    const x = cl(hx + d * (R * 0.6 + w * 0.42), 40 + w / 2, W - 40 - w / 2);
    let y = Math.max(yHud + h / 2, hy - R - h / 2 - 46);
    for (const c of cajas) if (Math.abs(c.x - x) < (c.w + w) / 2 + 10 && Math.abs(c.y - y) < (c.h + h) / 2 + 10) y = Math.max(yHud + h / 2, c.y - (c.h + h) / 2 - 24);
    cajas.push({ x, y, w, h });
    // si no cabe encima, se aparta hacia el borde para no tapar la cara
    const tapa = y + h / 2 > hy - R && Math.abs(x - hx) < w / 2 + R;
    const xf = tapa ? (d > 0 ? Math.min(W - 24 - w / 2, hx + R + w / 2 + 20) : Math.max(24 + w / 2, hx - R - w / 2 - 20)) : x;
    return { ...v, x: xf, y, px: hx + d * R * 0.55, py: hy - R * 0.75 };
  }).filter(Boolean);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
      <g transform={`translate(${W / 2},${H / 2}) scale(${cam.k}) translate(${-cam.x},${-cam.y})`}>
        <Escenario tipo={esc.escenario} momento={esc.momento_dia} estilo={estilo} id={id} t={t} ventana={ventana} variante={esc.variante ?? 0} />
        {puestos.filter((q) => q.p.capa !== "frente").map(dibujar)}
        <LuzFondo luz={esc.luz} momento={esc.momento_dia} t={t} />
        {gente.filter((g) => g.cama).map(persona)}
        {cama && gente.some((g) => g.cama) && <g transform={`translate(${cama.x},${cama.y})`}><Manta /></g>}
        {gente.filter((g) => !g.cama && !g.animal && g !== foco).map(persona)}
        {foco && !foco.cama && !foco.animal && persona(foco)}
        {puestos.filter((q) => q.p.capa === "frente").map(dibujar)}
        {gente.filter((g) => g.animal).map(persona)}
        <Luz luz={esc.luz} momento={esc.momento_dia} focos={focos} x={foco?.hx ?? 540} y={foco ? foco.hy + 140 : 1000} id={id} />
      </g>
      {els.filter(({ e }) => !EN_HUD[e.tipo] && !["globo", "pensamiento", "confeti"].includes(e.tipo)).map(({ e, ap, clave }) => {
        const fuente = e.tipo === "ondas" && puestos.find((q) => ["despertador", "televisor"].includes(q.o.tipo));
        const g = gente.find((q) => q.id === e.de) ?? foco;
        if (!fuente && !g) return null;
        if (e.zona) {
          // efecto anclado a una parte del cuerpo y, si hay destino, dirigido a otro personaje
          const d = gente.find((q) => q.id === e.hacia && q.id !== g.id);
          const [zx, zy] = pant(...zona(g, guion.personajes[g.id], e.zona, estilo));
          const destino = d && pant(...zona(d, guion.personajes[d.id], d.animal || e.tipo === "rastro" ? "cabeza" : "pecho", estilo));
          return <g key={clave} opacity={cl(ap)}><Pegado e={e} x={zx} y={zy} k={cam.k} f={f} lado={d ? Math.sign(d.x - g.x) || 1 : e.tipo === "ondas" ? g.lado : zx < 540 ? 1 : -1} destino={destino} /></g>;
        }
        const [x, y] = fuente ? pant(fuente.x, fuente.y - 55) : pant(g.hx, g.hy);
        return <g key={clave} opacity={cl(ap)}><Pegado e={e} x={x} y={y} k={(cam.k * escalaCabeza(g)) || cam.k} f={f} lado={g ? ladoLibre(g, finales) : 1} /></g>;
      })}
      {esc.primer_termino ? <g transform={`translate(${(540 - cam.x) * 0.5},${Math.max(0, cam.k - 1) * 60})`}><PrimerTermino tipo={esc.escenario} lado={esc.primer_termino} t={t} noche={esc.momento_dia === "noche"} /></g> : null}
      {globos.map((v) => <g key={v.clave} transform={`translate(${v.px},${v.py}) scale(${v.ap}) translate(${-v.px},${-v.py})`}><Globo {...v} /></g>)}
      {hud.map((v) => {
        const C = Hud[v.e.tipo];
        return <g key={v.clave} transform={`translate(540,${v.y}) scale(${v.ap})`}><C e={v.e} f={f} antes={v.antes} /></g>;
      })}
      {els.filter(({ e }) => e.tipo === "confeti").map(({ e, clave }) => <Confeti key={clave} e={e} f={f} />)}
      <Cierre cierre={guion.cierre} f={f} t0={t0} />
    </svg>
  );
};

const CORTE = 14; // fotogramas que dura el paso entre escenas
const BANDAS = ["#7c5cf0", "#ff6b57", "#ffc93c"];
// Devuelve el estilo de la escena que sale, el de la que entra y si la nueva va encima
const paso = (tipo, u) => {
  const x = (n) => `translateX(${n}px)`, y = (n) => `translateY(${n}px)`, AX = W + 90, AY = H + 90;
  if (tipo === "subir") return [{ transform: y(-AY * u) }, { transform: y(AY * (1 - u)) }];
  if (tipo === "zoom") return [{ transform: `scale(${1 + u * 1.5})`, opacity: 1 - u }, { transform: `scale(${0.82 + 0.18 * u})`, opacity: cl(u * 1.6) }];
  if (tipo === "circulo") return [{}, { clipPath: `circle(${u * 1180}px at 540px 1040px)` }];
  if (tipo === "fundido") return [{}, { opacity: u }];
  if (tipo === "bandas") return [{ visibility: u < 0.5 ? "visible" : "hidden" }, { visibility: u < 0.5 ? "hidden" : "visible" }];
  return [{ transform: x(-AX * u) }, { transform: x(AX * (1 - u)) }];
};
export const Video = (guion) => {
  const f = useCurrentFrame();
  const i = Math.max(0, guion.escenas.findLastIndex((e) => e.desde <= f));
  const esc = guion.escenas[i], df = f - esc.desde;
  const u = i && df < CORTE ? suave((df + 1) / CORTE) : 1;
  const [sale, entra] = paso(esc.transicion, u), capa = { position: "absolute", inset: 0 };
  return (
    <AbsoluteFill style={{ background: "#1d1438", overflow: "hidden" }}>
      {u < 1 && <div style={{ ...capa, ...sale }}><Escena esc={guion.escenas[i - 1]} i={i - 1} f={esc.desde - 1} guion={guion} /></div>}
      <div key={i} style={{ ...capa, ...(u < 1 ? entra : {}) }}><Escena esc={esc} i={i} f={f} guion={guion} /></div>
      {u < 1 && esc.transicion === "bandas" && BANDAS.map((c, n) => <div key={c} style={{ position: "absolute", left: 0, right: 0, top: (n * H) / 3 - 2, height: H / 3 + 4, background: c, transform: `translateX(${lerp(-1.55 - n * 0.18, 1.55 - n * 0.18 + 0.36, u) * W}px) scaleX(1.5)` }} />)}
      <Subtitulos palabras={guion.palabras} frame={f} estilo={guion.estilo} fin={guion.cierre?.desde} />
      {guion.audio && <Audio src={staticFile(guion.audio)} />}
    </AbsoluteFill>
  );
};
