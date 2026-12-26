import React, { useMemo } from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
import { Confeti, EN_HUD, Globo, Hud, Pegado, medirGlobo } from "./Elementos";
import { Escenario, INTERIORES, Luz, LuzFondo, PrimerTermino } from "./Escenarios";
import { Animal, cabezaAnimal, esAnimal, medidaAnimal, poseAnimal, zonaAnimal } from "./Animal";
import { MEDIDAS, Personaje, cabezaEn, esqueleto, mezclarPose, poseDe, zonaPersona } from "./Personaje";
import { Overlay, esLateral, overlayEn } from "./Overlays";
import { Manta, PROPS, Prop } from "./Props";
import { Subtitulos } from "./Subtitulos";
import { FPS, H, PISO, W, XS, ZOCALO, cl, lerp, rebote, suave } from "./util";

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
  // con una cama o un sofá en escena, lo demás va detrás y a los lados: nunca delante de quien descansa
  const grande = props.some((x) => (x.p.w ?? 0) > 600);
  for (const { o, p } of props.filter((x) => !x.p.encima && !x.p.pared && !x.p.techo).sort((a, b) => (a.p.w > 600) - (b.p.w > 600))) {
    if (o.tipo === "puerta") {
      poner(o, XS[sitio(o, "pared", false)], ZOCALO + 20, p); // pegada a la pared
      continue;
    }
    if (grande && (p.w ?? 200) <= 600 && p.capa !== "frente") {
      const lado = usados.suelo.has("derecha") || (o.posicion === "izquierda" && !usados.suelo.has("izquierda")) ? "izquierda" : "derecha";
      usados.suelo.add(lado);
      poner(o, lado === "derecha" ? W - 24 - p.w / 2 : 24 + p.w / 2, ZOCALO + 34, p);
      continue;
    }
    if (gente.has("izquierda") && gente.has("derecha") && o.tipo === "lampara_pie") {
      // entre dos personas parecería que la tocan: al fondo, contra la pared
      usados.suelo.add("centro");
      puestos.push({ o, x: XS.centro, y: ZOCALO + 16, p, s: 0.74 });
      continue;
    }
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
    // con alguien tecleando, nada se apoya delante de su cara
    const dx = ancho ? (teclea ? [30, 178, 110] : [40, -140, 160])[n] : [n ? -44 : 0, 44][n ? 1 : 0];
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
const zona = (g, f, nombre, estilo) => { // en coordenadas del mundo
  if (!esAnimal(f.especie)) {
    const [x, y] = zonaPersona(esqueleto(g.q, MEDIDAS[estilo]), MEDIDAS[estilo], g.lado, nombre);
    return [g.x + x * g.prof, g.y + y * g.prof];
  }
  const [x, y] = zonaAnimal(f.especie, g.q, nombre), k = medidaAnimal(f.especie).k;
  return [g.x + (x + g.q.gx) * g.lado * k * g.prof, g.y + (y - g.q.alza) * k * g.prof];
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
    if (c) return { x: c.x + 4, lado: 1, cama: true, mueble: c };
  }
  if (p.pose === "meditar") {
    // se sienta encima de la cama o el sofá si los hay; si no, en el suelo
    const c = cerca((q) => q.o.tipo === "cama" || q.o.tipo === "sofa");
    if (c) return { x: Math.min(c.x + 190, Math.max(c.x - 120, x)), lado, sube: c.o.tipo === "cama" ? 158 : 176, cama: false, mueble: c };
  }
  if (p.pose === "caido") x = lerp(540, x, 0.45); // tumbado ocupa medio cuadro
  if (p.pose === "sentado") {
    const c = cerca((q) => q.o.tipo in ASIENTOS);
    if (c) x = Math.min(c.x + ASIENTOS[c.o.tipo], Math.max(c.x - ASIENTOS[c.o.tipo], x));
    silla = !c || Math.abs(c.x - x) > ASIENTOS[c.o.tipo] + 5;
    if (c?.o.tipo === "silla") lado = 1;
    if (c && !silla) return { x, lado, silla, mueble: c };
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
  let x, lado, q, sale = false, y = PISO - ((hoy ?? ayer).sube ?? 0), prof = 1, op = 1;
  const pb = p ?? a;
  if (!p) {
    // sale andando por el lado más cercano
    if (df >= PASO + 6) return null;
    const fuera = HOLA[a.posicion];
    x = lerp(ayer.x, fuera, df / (PASO + 6));
    lado = Math.sign(fuera - ayer.x);
    q = pose(ficha, "caminar", t);
    sale = true;
  } else if (p.entra && !a && puestos.some((o) => o.o.tipo === "puerta")) {
    // entra por la puerta: aparece en el umbral, más lejos, y camina hasta su sitio
    const d = puestos.find((o) => o.o.tipo === "puerta"), e = df;
    const u = suave((e - 7) / 30), n = 7 + 30;
    x = lerp(d.x, hoy.x, u);
    prof = lerp(0.84, 1, u);
    y = lerp(ZOCALO + 22, y, u);
    op = cl((e + 1) / 5);
    lado = e < n && Math.abs(d.x - hoy.x) > 20 ? Math.sign(hoy.x - d.x) : hoy.lado;
    q = e < n ? mezclarPose(pose(ficha, "de_pie", t), pose(ficha, "caminar", t), cl((e - 3) / 6)) : mezclarPose(pose(ficha, "caminar", t), pose(ficha, p.pose, t), suave((e - n) / 9));
  } else if (ayer && hoy.mueble && ayer.mueble === hoy.mueble) {
    // se incorpora o se tumba sin levantarse del mueble
    const u = suave(df / 15);
    x = lerp(ayer.x, hoy.x, u);
    y = PISO - lerp(ayer.sube ?? 0, hoy.sube ?? 0, u);
    lado = u < 0.5 ? ayer.lado : hoy.lado;
    q = mezclarPose(pose(ficha, a.pose, t), pose(ficha, p.pose, t), u);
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
    const llega = suave((df - (Math.abs(desde - hoy.x) > 60 ? n : 0)) / 9);
    q = mueve ? previa : ant ? mezclarPose(previa, meta, llega) : meta;
    // sube al mueble al llegar, no mientras camina
    y = PISO - lerp(ant ? (mueve ? 0 : ayer?.sube ?? 0) : hoy.sube ?? 0, hoy.sube ?? 0, mueve ? 0 : llega);
  }
  if (pb.pose === "meditar" && ["cielo", "espacio"].includes(esc.escenario)) q = { ...q, alza: 110 + Math.sin(t * 2) * 13 };
  const [cx, cy] = cabeza(ficha, q, lado, guion.estilo);
  return { id, x, y, prof, op, lado, q, hx: x + cx * prof, hy: y + cy * prof, r: radio(ficha, guion.estilo) * prof, habla: Boolean(m.habla) && m.habla === id, animal: esAnimal(ficha.especie), expr: pb.expresion, sostiene: pb.sostiene, cama: Boolean((hoy ?? ayer).cama) && q.tum > 0.5, silla: (hoy ?? ayer).silla && q.sen > 0.6, sale };
};

// ---------- quién sale en cada plano ----------
// Regla: en cuadro, entero; si no cabe, fuera. Nadie queda cortado por el borde.
const CERCA = ["primer_plano", "detalle"], JUNTOS = ["frotar", "abrazar", "agachado"], MARGEN = 26;
const llega = (esc, j, p) => p.entra && !esc.momentos[j - 1]?.personajes.some((q) => q.id === p.id);
export const planoDe = (esc, j) => {
  const m = esc.momentos[j];
  if (!CERCA.includes(m.plano) || m.personajes.length < 2) return m.plano;
  if (m.personajes.some((p) => llega(esc, j, p))) return "general";
  // bajo un overlay ancho se ve a la pareja: abrir y cerrar el plano a mitad de frase marea
  const tapado = (esc.overlays ?? []).filter((o) => !esLateral(o)).reduce((n, o) => n + Math.max(0, Math.min(o.hasta, m.hasta) - Math.max(o.desde, m.desde)), 0);
  return tapado > 0.35 * (m.hasta - m.desde) ? "medio" : m.plano;
};
const focoDe = (m) => (m.personajes.some((p) => p.id === m.foco) ? m.foco : m.personajes[0]?.id);
// en un plano cercano solo queda el protagonista y quien lo toca o recibe algo suyo
const apartados = (esc, j) => {
  const m = esc.momentos[j];
  if (m.personajes.length < 2 || !CERCA.includes(planoDe(esc, j))) return [];
  const yo = m.personajes.find((p) => p.id === focoDe(m));
  const unido = (p) => JUNTOS.includes(p.pose) || JUNTOS.includes(yo.pose) || m.elementos.some((e) => e.de === p.id || (e.hacia === p.id && e.de === yo.id));
  return m.personajes.filter((p) => p !== yo && !unido(p)).map((p) => p.id);
};
// de la mano más lejana a la otra, contando el peinado, en coordenadas del mundo
export const anchura = (g, ficha, estilo) => {
  if (g.animal) {
    const { L, k } = medidaAnimal(ficha.especie), w = (L * 0.75 + 70) * k;
    return [Math.min(g.x - w, g.hx - g.r * 1.2), Math.max(g.x + w, g.hx + g.r * 1.2)];
  }
  const m = MEDIDAS[estilo], e = esqueleto(g.q, m), xs = [...e.a, ...e.b, ...e.p, ...e.l].map((p) => g.x + p[0] * g.lado * m.k * g.prof);
  const nuca = g.r * (["cola", "largo", "mono", "rizado"].includes(ficha.peinado) ? 2 : 1.35), cara = g.r * 1.2;
  return [Math.min(...xs.map((x) => x - 34), g.hx - (g.lado > 0 ? nuca : cara)), Math.max(...xs.map((x) => x + 34), g.hx + (g.lado > 0 ? cara : nuca))];
};
// franja que tiene que caber en el momento j, o null si es un plano cercano de una sola figura
const franja = (esc, puestos, j, guion, f, todos, solo) => {
  const m = esc.momentos[j], fuera = todos ? [] : apartados(esc, j), ps = m.personajes.filter((p) => !fuera.includes(p.id) && (!solo || p.id === solo));
  if (ps.length < 2 && !todos && CERCA.includes(planoDe(esc, j))) return null;
  // el gesto se mide en varios instantes: al alzar o abrir los brazos se ocupa más que al terminar
  const instantes = [m.desde + 4, m.desde + 8, m.desde + 13, (m.desde + m.hasta) >> 1, m.hasta - 7, m.hasta - 1].filter((t) => t >= m.desde && t < m.hasta);
  const xs = ps.filter((p) => p.pose !== "acostado" && p.pose !== "caido").flatMap((p) => {
    const mide = (t) => anchura(estado(esc, puestos, p.id, t, guion), guion.personajes[p.id], guion.estilo);
    const estaba = esc.momentos[j - 1]?.personajes.some((q) => q.id === p.id);
    const quieto = estado(esc, puestos, p.id, m.hasta - 1, guion).x;
    const gestos = instantes.flatMap((t) => { const x = estado(esc, puestos, p.id, t, guion).x; return mide(t).map((v) => v - x + quieto); });
    const puerta = llega(esc, j, p) && puestos.find((o) => o.o.tipo === "puerta");
    return [...gestos, ...(ANDA.includes(p.pose) && (estaba || !j) ? mide(f) : []), ...(puerta ? [puerta.x - 150, puerta.x + 150] : [])];
  });
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
};
const encajar = (cam, fr) => {
  if (!fr) return cam;
  const k = Math.max(0.96, Math.min(cam.k, (W - 2 * MARGEN) / (fr[1] - fr[0]))), medio = (540 - MARGEN) / k;
  return { ...cam, k, x: cl(cam.x, fr[1] - medio, Math.max(fr[1] - medio, fr[0] + medio)) };
};

// ---------- cámara ----------
const TERCIO = { tercio_izquierdo: 175, tercio_derecho: -175, centrado: 0 };
const objetivo = (esc, puestos, j, guion, f) => {
  const m = esc.momentos[j], plano = planoDe(esc, j), fuera = apartados(esc, j);
  const fijo = m.movimiento === "seguir" ? f : m.hasta - 1;
  const gente = m.personajes.filter((p) => !fuera.includes(p.id)).map((p) => estado(esc, puestos, p.id, fijo, guion)).filter(Boolean);
  const e = gente.find((g) => g.id === m.foco) ?? gente[0];
  if (!e) return { x: 540, y: 935, k: ZOOM.general };
  const solo = gente.every((g) => g.animal), cerca = CERCA.includes(plano);
  // un animal es más bajo que una persona: la cámara se acerca más para que llene el cuadro
  let k = e.animal && (solo || cerca) ? ZOOM_ANIMAL[plano] * tallaCamara(guion.personajes[e.id].especie) : ZOOM[plano];
  const tumbado = m.personajes.some((p) => p.pose === "acostado" || p.pose === "caido");
  // con varias figuras en cuadro no se descentra: alguna quedaría cortada
  const tercio = cerca || gente.length === 1 ? TERCIO[m.encuadre] ?? 0 : 0;
  if (plano === "general" && !solo) {
    if (tumbado) k = 1;
    return { x: 540 - (tercio * 0.35) / k, y: tumbado ? 960 : 935, k };
  }
  const xs = gente.map((g) => g.hx);
  if (plano === "primer_plano" && e.animal) {
    // si alguien está a su altura (agachado, sentado), se abre lo justo para no cortarle la cabeza
    const otro = Math.min(...gente.filter((g) => g !== e && g.hy > PISO - 480).map((g) => g.hy - g.r));
    if (otro < e.hy) k = cl(420 / (e.hy - otro), 1.3, k);
  }
  let cx = cerca ? e.hx : xs.length > 1 ? (Math.max(...xs) + Math.min(...xs)) / 2 : e.hx;
  if (e.animal && (solo || cerca)) cx = lerp(e.x, cx, cerca ? 0.75 : 0.35);
  cx -= tercio / k;
  const margen = 540 / k - 330;
  const alto = plano === "detalle" ? 1060 : cerca ? 1010 : solo ? 1000 : 880;
  const hy = !cerca && gente.length > 1 ? Math.min(...gente.map((g) => g.hy)) : e.hy;
  return { x: cl(cx, margen, W - margen), y: Math.min(hy - (alto - 960) / k, 1760 - 960 / k + 120), k };
};
const ZOOM = { general: 1.14, medio: 1.32, primer_plano: 1.72, detalle: 2.5 };
// un ratón necesita más acercamiento que una vaca para verse igual de grande
const tallaCamara = (e) => { const { h, r, c, k } = medidaAnimal(e); return cl(295 / ((h + 2 * r + 1.5 * c) * k), 0.62, 1.5); };
const ZOOM_ANIMAL = { general: 1.55, medio: 1.9, primer_plano: 2.5, detalle: 3.5 };
// el plano del momento j con su movimiento, ya encajado
const toma = (esc, puestos, j, guion, f) => {
  const m = esc.momentos[j], cam = { ...objetivo(esc, puestos, j, guion, f) }, mov = m.movimiento;
  const df = f - m.desde, p = cl(df / Math.max(1, m.hasta - m.desde)), s = df / FPS;
  if (mov === "acercar") cam.k *= 1 + 0.13 * suave(p);
  if (mov === "alejar") cam.k *= 1 + 0.13 * (1 - suave(p));
  if (mov === "paneo") cam.x += (suave(p) * 2 - 1) * (55 / cam.k) * (j % 2 ? 1 : -1);
  if (mov === "sacudida") {
    const g = Math.max(0, 1 - s * 1.6) * 15;
    cam.x += Math.sin(s * 60) * g / cam.k;
    cam.y += Math.cos(s * 49) * g / cam.k;
  }
  if (mov === "fijo") cam.k *= 1 + 0.02 * p;
  // con la última palabra la cámara no se detiene: sigue acercándose mientras el personaje termina su gesto
  if (guion.cierre?.fin && f > guion.cierre.fin) cam.k *= 1 + 0.05 * suave((f - guion.cierre.fin) / 34);
  // el gancho entra con un golpe de cámara, sin esperar
  if (m.desde === 0) cam.k *= 1 + 0.22 * (1 - suave(df / 13));
  return encajar(cam, franja(esc, puestos, j, guion, f));
};
// Si cambia quién sale en cuadro, se corta de un plano a otro: deslizar la cámara partiría a alguien con el borde
const hayCorte = (esc, j) => {
  if (!j) return false;
  const a = apartados(esc, j - 1), b = apartados(esc, j), antes = esc.momentos[j - 1].personajes, m = esc.momentos[j];
  return m.personajes.some((p) => llega(esc, j, p) || (antes.some((q) => q.id === p.id) && a.includes(p.id) !== b.includes(p.id)))
    || antes.some((q) => a.includes(q.id) && !m.personajes.some((p) => p.id === q.id));
};
const mezclaCam = (a, b, u) => ({ x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u), k: lerp(a.k, b.k, u) });
// Con un overlay, el protagonista se aparta: a un lado si es vertical (solo él), abajo si es ancho (todos)
const sobreimpresion = (esc, f) => {
  const { o, peso } = overlayEn(esc, f);
  if (!o) return { o, peso, w: 0 };
  const j = Math.max(0, esc.momentos.findLastIndex((m) => m.desde <= f)), m = esc.momentos[j];
  const inicio = esc.momentos[Math.max(0, esc.momentos.findLastIndex((x) => x.desde <= o.desde + 8))];
  const foco = m.personajes.some((p) => p.id === focoDe(inicio)) ? focoDe(inicio) : focoDe(m);
  // si detrás espera un plano cercano distinto, se corta al terminar el overlay en vez de deslizarse hasta él
  const corta = apartados(esc, j).length > 0 && (!esLateral(o) || foco !== focoDe(m));
  return { o, peso, foco, w: corta ? 1 : peso };
};
const camaraOverlay = (esc, puestos, j, guion, o, foco) => {
  const m = esc.momentos[j], lat = esLateral(o), fin = (id) => id && estado(esc, puestos, id, m.hasta - 1, guion);
  const g = fin(foco) || fin(focoDe(m));
  if (!g || g.sale) return null;
  const k = g.animal ? 1.5 * tallaCamara(guion.personajes[g.id].especie) : 1.18, tx = lat ? 250 : 540, ty = lat ? 1010 : 1240;
  const dos = lat ? [] : m.personajes.map((p) => fin(p.id)?.x).filter((x) => x !== undefined);
  const centro = dos.length > 1 ? (Math.max(...dos) + Math.min(...dos)) / 2 : lerp(g.x, g.hx, 0.5);
  const cam = { x: cl(centro - (tx - 540) / k, 540 / k - 390, 1470 - 540 / k), y: g.hy - (ty - 960) / k, k };
  // junto a un teléfono, los brazos pueden pasar por detrás de él, pero no salirse por el otro lado
  if (lat) return { ...cam, x: Math.min(cam.x, (franja(esc, puestos, j, guion, m.hasta - 1, true, g.id)?.[0] ?? cam.x) + (540 - MARGEN) / k) };
  return encajar(cam, franja(esc, puestos, j, guion, m.hasta - 1, true));
};
export const camara = (esc, puestos, f, guion) => {
  const j = Math.max(0, esc.momentos.findLastIndex((m) => m.desde <= f)), m = esc.momentos[j], u = suave((f - m.desde) / 15);
  let cam = toma(esc, puestos, j, guion, f);
  if (j && u < 1 && !hayCorte(esc, j)) {
    cam = mezclaCam(toma(esc, puestos, j - 1, guion, m.desde - 1), cam, u);
    // mientras se pasa de un plano a otro, los gestos a medio hacer tampoco se salen
    if (franja(esc, puestos, j, guion, f) && franja(esc, puestos, j - 1, guion, m.desde - 1)) {
      const fuera = apartados(esc, j), siguen = m.personajes.filter((p) => !fuera.includes(p.id) && !["acostado", "caido"].includes(p.pose) && esc.momentos[j - 1].personajes.some((q) => q.id === p.id && !["acostado", "caido"].includes(q.pose)));
      const xs = siguen.flatMap((p) => anchura(estado(esc, puestos, p.id, f, guion), guion.personajes[p.id], guion.estilo));
      if (xs.length) cam = encajar(cam, [Math.min(...xs), Math.max(...xs)]);
    }
  }
  const { o, w, foco } = sobreimpresion(esc, f);
  let sobre = o && camaraOverlay(esc, puestos, j, guion, o, foco);
  if (!sobre) return cam;
  if (j && u < 1 && o.desde < m.desde) sobre = mezclaCam(camaraOverlay(esc, puestos, j - 1, guion, o, foco) ?? sobre, sobre, u);
  return mezclaCam(cam, sobre, w);
};
// Personajes visibles en un fotograma, con la opacidad que les toca según el plano y el overlay
export const enCuadro = (esc, puestos, f, guion) => {
  const j = Math.max(0, esc.momentos.findLastIndex((m) => m.desde <= f)), fuera = apartados(esc, j), { o, w, foco } = sobreimpresion(esc, f);
  const deja = (g) => {
    if (o && esLateral(o)) return g.id === foco ? 1 : fuera.length ? 0 : 1 - w;
    if (o && fuera.length) return 1; // overlay ancho: se ve a todos hasta que termina
    return fuera.includes(g.id) || (fuera.length && g.sale) ? 0 : 1;
  };
  return Object.keys(guion.personajes).map((id) => estado(esc, puestos, id, f, guion)).filter(Boolean).map((g) => ({ ...g, op: g.op * deja(g) })).filter((g) => g.op > 0.01);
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
const DETRAS = ["particulas", "aura", "ondas", "destello", "corazones"];
const escalaCabeza = (g) => (g ? g.r / 93 : 1);
const Escena = ({ esc, i, f, guion }) => {
  const { estilo } = guion;
  const { puestos, ventana } = useMemo(() => colocar(esc), [esc]);
  const t = f / FPS, id = `e${i}`;
  const cam = camara(esc, puestos, f, guion);
  const pant = (x, y) => [(x - cam.x) * cam.k + W / 2, (y - cam.y) * cam.k + H / 2];
  const gente = enCuadro(esc, puestos, f, guion);
  const j = Math.max(0, esc.momentos.findLastIndex((m) => m.desde <= f));
  const finales = esc.momentos[j].personajes.filter((p) => gente.some((g) => g.id === p.id)).map((p) => estado(esc, puestos, p.id, esc.momentos[j].hasta - 1, guion)).filter(Boolean);
  const foco = gente.find((g) => g.id === esc.momentos[j].foco) ?? gente[0];
  const boca = guion.boca[f] ?? 0;
  const focos = puestos.filter((q) => q.p.luz).map((q) => [q.x, q.y + q.p.luz * (q.s ?? 1)]);
  // la puerta se abre justo antes de que alguien entre y se cierra detrás
  const abre = Math.max(0, ...esc.momentos.map((m, k) => {
    if (!m.personajes.some((p) => p.entra && !esc.momentos[k - 1]?.personajes.some((a) => a.id === p.id))) return 0;
    const t0 = m.desde;
    return suave((f - t0 + 9) / 9) * (1 - suave((f - t0 - 32) / 12));
  }));
  const dibujar = (q, k) => <g key={k} transform={`translate(${q.x},${q.y}) scale(${q.s ?? 1})`}><Prop o={q.o} t={t} abre={abre} /></g>;
  const persona = (g) => (
    <g key={g.id} opacity={g.op}>
      {!g.cama && <ellipse cx={g.x} cy={g.y + 6} rx={(g.animal ? medidaAnimal(guion.personajes[g.id].especie).L * 0.5 + 62 : 92) - Math.min(40, g.q.alza * 0.3) + g.q.tum * 150} ry={15} fill="#1a1030" opacity={0.25} />}
      {g.silla && <g transform={`translate(${g.x},${PISO - 4})`}><Prop o={{ tipo: "silla" }} t={t} /></g>}
      <g transform={`translate(${g.x},${g.y}) scale(${g.prof})`}>{React.createElement(g.animal ? Animal : Personaje, { f: guion.personajes[g.id], q: g.q, estilo, expr: g.expr, boca, habla: g.habla, sostiene: g.sostiene, lado: g.lado, t, id: `${id}-${g.id}` })}</g>
    </g>
  );
  const cama = puestos.find((q) => q.o.tipo === "cama");
  const { o: sobre, peso } = overlayEn(esc, f);
  // mientras hay un overlay, él es el protagonista: los demás rótulos esperan
  const els = vivos(esc, f).filter(({ e }) => !sobre || !(EN_HUD[e.tipo] || ["globo", "pensamiento", "orbita", "icono", "resalte"].includes(e.tipo)));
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
  const MUNDO = `translate(${W / 2},${H / 2}) scale(${cam.k}) translate(${-cam.x},${-cam.y})`;
  const pegado = ({ e, ap, clave }) => {
    const fuente = e.tipo === "ondas" && puestos.find((q) => ["despertador", "televisor"].includes(q.o.tipo));
    const g = gente.find((q) => q.id === e.de) ?? (guion.personajes[e.de] ? null : foco); // si su dueño no está en cuadro, el efecto tampoco
    if (!fuente && !g) return null;
    if (e.zona) {
      // efecto anclado a una parte del cuerpo y, si hay destino, dirigido a otro personaje
      const d = gente.find((q) => q.id === e.hacia && q.id !== g.id);
      const [zx, zy] = pant(...zona(g, guion.personajes[g.id], e.zona, estilo));
      const destino = d && pant(...zona(d, guion.personajes[d.id], d.animal || e.tipo === "rastro" ? "cabeza" : "pecho", estilo));
      return <g key={clave} opacity={cl(ap)}><Pegado e={e} x={zx} y={zy} k={cam.k} f={f} lado={d ? Math.sign(d.x - g.x) || 1 : e.tipo === "ondas" ? g.lado : zx < 540 ? 1 : -1} destino={destino} /></g>;
    }
    const [x, y] = fuente ? pant(fuente.x, fuente.y - 55) : pant(g.hx, g.hy);
    return <g key={clave} opacity={cl(ap)}><Pegado e={e} x={x} y={y} k={cam.k * escalaCabeza(g)} f={f} lado={g ? ladoLibre(g, finales) : 1} /></g>;
  };
  const sueltos = els.filter(({ e }) => !EN_HUD[e.tipo] && !["globo", "pensamiento", "confeti"].includes(e.tipo));
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0 }}>
      <g transform={MUNDO}>
        <Escenario tipo={esc.escenario} momento={esc.momento_dia} estilo={estilo} id={id} t={t} ventana={ventana} variante={esc.variante ?? 0} />
        {puestos.filter((q) => q.o.tipo === "puerta").map(dibujar)}
        {puestos.filter((q) => q.p.capa !== "frente" && q.o.tipo !== "puerta").map(dibujar)}
        <LuzFondo luz={esc.luz} momento={esc.momento_dia} t={t} />
        {sobre && <rect x={-600} y={-500} width={2300} height={3000} fill="#140d2e" opacity={0.34 * peso} />}
      </g>
      {/* los efectos ambientales van detrás de la gente: nunca tapan una cara */}
      {sueltos.filter(({ e }) => DETRAS.includes(e.tipo)).map(pegado)}
      {els.filter(({ e }) => e.tipo === "confeti").map(({ e, clave }) => <Confeti key={clave} e={e} f={f} />)}
      <g transform={MUNDO}>
        {gente.filter((g) => g.cama).map(persona)}
        {cama && gente.some((g) => g.cama) && <g transform={`translate(${cama.x},${cama.y})`}><Manta /></g>}
        {gente.filter((g) => !g.cama && !g.animal && g !== foco).map(persona)}
        {foco && !foco.cama && !foco.animal && persona(foco)}
        {puestos.filter((q) => q.p.capa === "frente").map(dibujar)}
        {gente.filter((g) => g.animal).map(persona)}
        <Luz luz={esc.luz} momento={esc.momento_dia} focos={focos} x={foco?.hx ?? 540} y={foco ? foco.hy + 140 : 1000} id={id} />
      </g>
      {sueltos.filter(({ e }) => !DETRAS.includes(e.tipo)).map(pegado)}
      {esc.primer_termino ? <g transform={`translate(${(540 - cam.x) * 0.5},${Math.max(0, cam.k - 1) * 60})`}><PrimerTermino tipo={esc.escenario} lado={esc.primer_termino} t={t} noche={esc.momento_dia === "noche"} /></g> : null}
      {globos.map((v) => <g key={v.clave} transform={`translate(${v.px},${v.py}) scale(${v.ap}) translate(${-v.px},${-v.py})`}><Globo {...v} /></g>)}
      {hud.map((v) => {
        const C = Hud[v.e.tipo];
        return <g key={v.clave} transform={`translate(540,${v.y}) scale(${v.ap})`}><C e={v.e} f={f} antes={v.antes} /></g>;
      })}
      {sobre && <Overlay o={sobre} f={f} fps={FPS} guion={guion} id={`${id}-o${sobre.desde}`} boca={boca} />}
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
  if (tipo === "diagonal") return [{}, { clipPath: `polygon(${120 - 150 * u}% 0, 130% 0, 130% 100%, ${150 - 150 * u}% 100%)` }];
  if (tipo === "persianas") return [{}, { WebkitMaskImage: `repeating-linear-gradient(0deg, #000 0 ${160 * u}px, transparent ${160 * u}px 160px)`, maskImage: `repeating-linear-gradient(0deg, #000 0 ${160 * u}px, transparent ${160 * u}px 160px)` }];
  if (tipo === "latigazo") return [{ transform: x(AX * u * 1.5), filter: `blur(${u * 26}px)` }, { transform: x(-AX * (1 - u) * 1.5), filter: `blur(${(1 - u) * 26}px)` }];
  if (tipo === "puertas") return [{}, { clipPath: `inset(0 ${50 - 50 * u}% 0 ${50 - 50 * u}%)` }];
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
      <Subtitulos palabras={guion.palabras} frame={f} estilo={guion.estilo} fin={guion.cierre?.fin} personajes={guion.personajes} />
      {guion.audio && <Audio src={staticFile(guion.audio)} />}
    </AbsoluteFill>
  );
};
