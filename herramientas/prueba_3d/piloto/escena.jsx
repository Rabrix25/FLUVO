// Biblioteca mínima 3D del piloto. Lee la escena que prepara piloto.py (props) y no decide nada del guion.
// Un solo lienzo WebGL para todo el video: crear uno por toma agota los contextos del navegador.
import React, { useLayoutEffect, useMemo, useRef } from "react";
import { AbsoluteFill, Audio, Composition, registerRoot, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const FPS = 30;
const PI = Math.PI;
const rnd = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (x) => {
  const u = cl(x);
  return u * u * (3 - 2 * u);
};
const memo = (hacer) => {
  const m = new Map();
  return (...a) => {
    const k = JSON.stringify(a);
    if (!m.has(k)) m.set(k, hacer(...a));
    return m.get(k);
  };
};
const avisar = memo((txt) => console.log("PUENTE_JS=" + txt));
const geoCaja = memo((s) => new RoundedBoxGeometry(s[0], s[1], s[2], 4, Math.min(...s) * 0.24));
const material = memo((color, rough, emi) => new THREE.MeshStandardMaterial({ color, roughness: rough, emissive: emi ? color : "#000000", emissiveIntensity: emi }));
const oscuro = memo((c, k) => "#" + new THREE.Color(c).multiplyScalar(k).getHexString());

const C = ({ s, p = [0, 0, 0], c, r, rough = 0.6, emi = 0 }) => (
  <mesh geometry={geoCaja(s)} material={material(c, rough, emi)} position={p} rotation={r} castShadow receiveShadow />
);
const Bola = ({ r, p = [0, 0, 0], c, e = [1, 1, 1], rough = 0.6, emi = 0, rot }) => (
  <mesh position={p} scale={e} rotation={rot} material={material(c, rough, emi)} castShadow receiveShadow>
    <sphereGeometry args={[r, 24, 18]} />
  </mesh>
);
const Cil = ({ a, b = a, h, p = [0, 0, 0], c, r, rough = 0.6, emi = 0, n = 24 }) => (
  <mesh position={p} rotation={r} material={material(c, rough, emi)} castShadow receiveShadow>
    <cylinderGeometry args={[a, b, h, n]} />
  </mesh>
);

// ---------- texturas ----------
const lienzo = (w, h, pintar) => {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  pintar(cv.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
// [apertura del ojo, pupila, altura de ceja, inclinación de ceja, boca]
const GESTOS = {
  neutral: [27, 13, 70, 0, "linea"], feliz: [27, 14, 62, -6, "risa"], sorpresa: [38, 11, 46, -4, "o"], enfado: [19, 13, 78, 18, "mueca"],
  miedo: [36, 8, 54, -16, "onda"], cansancio: [12, 12, 74, -8, "linea"], picaro: [20, 13, 66, 10, "lado"],
};
const cara = memo((gesto, cierra, habla) =>
  lienzo(256, 256, (g) => {
    const [ap, pup, cy, inc, boca] = GESTOS[gesto] ?? GESTOS.neutral;
    for (const [x, l] of [[78, 1], [178, -1]]) {
      const h = cierra ? 3 : ap;
      g.fillStyle = "#fff"; g.strokeStyle = "#1b1230"; g.lineWidth = 6;
      g.beginPath(); g.ellipse(x, 112, 25, h, 0, 0, 7); g.fill(); g.stroke();
      if (!cierra) {
        g.fillStyle = "#1b1230"; g.beginPath(); g.arc(x, 114, Math.min(pup, h - 2), 0, 7); g.fill();
        g.fillStyle = "#fff"; g.beginPath(); g.arc(x + 5, 108, 4.5, 0, 7); g.fill();
      }
      g.lineCap = "round"; g.lineWidth = 11; g.strokeStyle = "#2b1b17";
      g.beginPath(); g.moveTo(x - 25 * l, cy - inc * 0.5); g.lineTo(x + 23 * l, cy + inc * 0.5); g.stroke();
    }
    g.fillStyle = "#6d1f30"; g.strokeStyle = "#6d1f30"; g.lineWidth = 9;
    g.beginPath();
    if (habla) { g.ellipse(128, 188, 24, 8 + habla * 7, 0, 0, 7); g.fill(); }
    else if (boca === "risa") { g.arc(128, 172, 34, 0, PI); g.fill(); }
    else if (boca === "o") { g.ellipse(128, 192, 15, 21, 0, 0, 7); g.fill(); }
    else if (boca === "mueca") { g.arc(128, 214, 28, PI * 1.15, PI * 1.85); g.stroke(); }
    else if (boca === "onda") { g.moveTo(96, 190); g.quadraticCurveTo(112, 176, 128, 190); g.quadraticCurveTo(144, 204, 160, 190); g.stroke(); }
    else if (boca === "lado") { g.moveTo(104, 194); g.quadraticCurveTo(140, 200, 160, 178); g.stroke(); }
    else { g.moveTo(106, 190); g.lineTo(150, 190); g.stroke(); }
  }),
);
const rotulo = memo((texto, fondo, tinta) =>
  lienzo(512, 256, (g, w, h) => {
    g.fillStyle = fondo; g.fillRect(0, 0, w, h);
    g.strokeStyle = tinta; g.lineWidth = 12; g.strokeRect(14, 14, w - 28, h - 28);
    g.fillStyle = tinta; g.textAlign = "center"; g.textBaseline = "middle";
    const ps = texto.toUpperCase().split(" ");
    const lineas = texto.length > 8 && ps.length > 1 ? [ps.slice(0, Math.ceil(ps.length / 2)).join(" "), ps.slice(Math.ceil(ps.length / 2)).join(" ")] : [ps.join(" ")];
    let fs = lineas.length > 1 ? 88 : 130;
    const fuente = () => (g.font = `900 ${fs}px Inter, "Segoe UI", system-ui, sans-serif`);
    fuente();
    while (fs > 30 && Math.max(...lineas.map((l) => g.measureText(l).width)) > w - 70) { fs -= 4; fuente(); }
    lineas.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lineas.length - 1) / 2) * fs * 1.05));
  }),
);

// ---------- objetos ----------
const PAN = "#e2a23c";
const Pan = ({ k = 1, p }) => (
  <group position={p} scale={k}>
    <mesh rotation={[PI / 2, 0, 0]} position={[0, 0.17, 0]} castShadow receiveShadow material={material(PAN, 0.55, 0)}>
      <torusGeometry args={[0.34, 0.17, 12, 24]} />
    </mesh>
  </group>
);
const MontanaPan = ({ n }) => {
  const ref = useRef(null);
  const N = Math.max(12, n);
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color(), R = 0.5 + Math.cbrt(N) * 0.34;
    for (let i = 0; i < N; i++) {
      const u = Math.sqrt(rnd(i + 1)), a = rnd(i + 50) * 6.283;
      o.position.set(Math.cos(a) * u * R, R * 1.25 * (1 - u) * (0.75 + rnd(i + 9) * 0.25) + 0.12, Math.sin(a) * u * R);
      o.rotation.set(PI / 2 + (rnd(i + 3) - 0.5) * 1.2, (rnd(i + 4) - 0.5) * 1.2, 0);
      o.updateMatrix();
      ref.current.setMatrixAt(i, o.matrix);
      ref.current.setColorAt(i, c.set(PAN).offsetHSL((rnd(i) - 0.5) * 0.02, 0, (rnd(i + 7) - 0.5) * 0.12));
    }
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor.needsUpdate = true;
  }, [N]);
  return (
    <instancedMesh key={N} ref={ref} args={[undefined, undefined, N]} castShadow receiveShadow frustumCulled={false}>
      <torusGeometry args={[0.27, 0.14, 8, 16]} />
      <meshStandardMaterial roughness={0.55} />
    </instancedMesh>
  );
};
const Cartel = ({ texto, w = 2.4, h = 1.2, fondo = "#fff4d6", tinta = "#3a2352" }) => (
  <group>
    <C s={[w + 0.14, h + 0.14, 0.12]} c={tinta} />
    <mesh position={[0, 0, 0.065]}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial map={rotulo(texto || "ALTO", fondo, tinta)} roughness={0.8} />
    </mesh>
  </group>
);
const Semaforo = ({ luz = 0 }) => (
  <group>
    <Cil a={0.13} h={5} p={[0, 2.5, 0]} c="#3b4252" />
    <C s={[0.95, 2.5, 0.8]} p={[0, 5.6, 0]} c="#2b303b" />
    {["#ff3b30", "#ffcc00", "#34c759"].map((c, i) => <Bola key={c} r={0.3} e={[1, 1, 0.5]} p={[0, 6.35 - i * 0.75, 0.4]} c={i === luz ? c : oscuro(c, 0.25)} emi={i === luz ? 1.4 : 0} />)}
  </group>
);
const Carro = ({ c = "#ffd23f" }) => (
  <group>
    <C s={[2.3, 0.9, 4.4]} p={[0, 0.85, 0]} c={c} rough={0.3} />
    <C s={[1.95, 0.85, 2.3]} p={[0, 1.65, -0.2]} c="#25304a" rough={0.15} />
    <C s={[1.9, 0.16, 2.1]} p={[0, 2.1, -0.2]} c={c} rough={0.3} />
    {[-0.7, 0.7].map((x) => <Bola key={x} r={0.2} e={[1, 1, 0.4]} p={[x, 0.9, 2.2]} c="#fffbe0" emi={0.7} />)}
    {[[-1.1, 1.4], [1.1, 1.4], [-1.1, -1.4], [1.1, -1.4]].map(([x, z]) => <Cil key={`${x}${z}`} a={0.46} h={0.34} p={[x, 0.46, z]} r={[0, 0, PI / 2]} c="#1c1f26" />)}
  </group>
);
// Cada objeto se apoya en y=0. `mano` = escala cuando lo sostiene alguien.
const OBJETOS = {
  pan_de_bono: { mano: 1.1, r: 0.6, f: ({ n }) => Array.from({ length: Math.min(n, 9) }, (_, i) => <Pan key={i} k={1.35} p={[((i % 3) - (Math.min(n, 3) - 1) / 2) * 0.95, Math.floor(i / 3) * 0.44, 0]} />) },
  montana_de_pan: { mano: 0.3, r: 2, f: ({ n }) => <MontanaPan n={n} /> },
  saco: { mano: 0.75, r: 1, f: () => <><Bola r={0.75} e={[1, 1.1, 0.8]} p={[0, 0.8, 0]} c="#c89b62" rough={0.95} /><Cil a={0.42} b={0.3} h={0.42} p={[0, 1.72, 0]} c="#b98a52" /><Cil a={0.34} h={0.12} p={[0, 1.55, 0]} c="#7a2f2f" /><Emblema p={[0, 0.85, 0.62]} /></> },
  semaforo: { mano: 0.2, r: 3.4, f: () => <Semaforo /> },
  barrera: { mano: 0.3, r: 1.8, f: () => <><C s={[0.5, 1.7, 0.5]} p={[-1.9, 0.85, 0]} c="#3b4252" />{Array.from({ length: 6 }, (_, i) => <C key={i} s={[0.72, 0.34, 0.24]} p={[-1.55 + i * 0.7, 1.45, 0]} c={i % 2 ? "#ffffff" : "#e63946"} />)}</> },
  cono: { mano: 0.6, r: 0.8, f: () => <><C s={[0.95, 0.12, 0.95]} p={[0, 0.06, 0]} c="#ff7a1a" /><Cil a={0.07} b={0.36} h={1.1} p={[0, 0.66, 0]} c="#ff7a1a" /><Cil a={0.2} b={0.26} h={0.22} p={[0, 0.72, 0]} c="#ffffff" /></> },
  mesa: { mano: 0.3, r: 1.5, f: () => <><C s={[3, 0.2, 1.4]} p={[0, 1.6, 0]} c="#a86b3c" />{[[-1.3, 0.5], [1.3, 0.5], [-1.3, -0.5], [1.3, -0.5]].map(([x, z]) => <C key={`${x}${z}`} s={[0.2, 1.55, 0.2]} p={[x, 0.78, z]} c="#7a4b2a" />)}</> },
  letrero: { mano: 0.6, r: 1.8, f: ({ texto }) => <><Cil a={0.1} h={4.6} p={[0, 2.3, -0.1]} c="#7a4b2a" /><group position={[0, 4.9, 0]}><Cartel texto={texto} /></group></> },
  libreta: { mano: 1, r: 0.7, f: () => <><C s={[0.7, 0.95, 0.14]} p={[0, 0.48, 0]} c="#2f5fa8" /><C s={[0.6, 0.82, 0.05]} p={[0, 0.48, 0.09]} c="#fffdf2" />{[0, 1, 2].map((i) => <C key={i} s={[0.42, 0.05, 0.03]} p={[0, 0.7 - i * 0.2, 0.12]} c="#8f9bb3" />)}</> },
  sello: { mano: 1, r: 0.7, f: () => <><C s={[0.6, 0.2, 0.5]} p={[0, 0.1, 0]} c="#7a2f2f" /><Cil a={0.12} h={0.5} p={[0, 0.45, 0]} c="#a86b3c" /><Bola r={0.2} p={[0, 0.78, 0]} c="#a86b3c" /></> },
  megafono: { mano: 1, r: 0.8, f: () => <><Cil a={0.14} b={0.46} h={0.95} p={[0, 0.5, 0.2]} r={[-PI / 2, 0, 0]} c="#ff6b4a" /><C s={[0.12, 0.4, 0.14]} p={[0, 0.22, -0.15]} c="#2b303b" /></> },
  carro: { mano: 0.15, r: 2.6, f: () => <Carro /> },
  billetes: { mano: 1, r: 0.8, f: ({ n }) => Array.from({ length: Math.min(12, Math.max(3, n)) }, (_, i) => <C key={i} s={[0.95, 0.09, 0.48]} p={[(rnd(i) - 0.5) * 0.12, 0.05 + i * 0.1, 0]} r={[0, (rnd(i + 5) - 0.5) * 0.4, 0]} c={i % 2 ? "#5dbb6d" : "#3f9b56"} />) },
  telefono: { mano: 1, r: 0.6, f: () => <><C s={[0.55, 1, 0.12]} p={[0, 0.5, 0]} c="#1c1f26" rough={0.2} /><C s={[0.46, 0.82, 0.03]} p={[0, 0.5, 0.07]} c="#6fd3ff" emi={0.5} /></> },
  canasta: { mano: 0.8, r: 0.9, f: () => <><Cil a={0.75} b={0.55} h={0.7} p={[0, 0.35, 0]} c="#b98a52" />{[0, 1, 2, 3].map((i) => <Pan key={i} k={0.9} p={[Math.cos(i * 1.57) * 0.32, 0.6, Math.sin(i * 1.57) * 0.32]} />)}</> },
  caja: { mano: 0.7, r: 0.9, f: () => <><C s={[1.3, 0.95, 1.1]} p={[0, 0.48, 0]} c="#c69a63" /><C s={[1.34, 0.12, 0.24]} p={[0, 0.94, 0]} c="#e8d3a6" /></> },
  silla: { mano: 0.4, r: 1.2, f: () => <><C s={[1.3, 0.22, 1.2]} p={[0, 0.95, 0]} c="#d6455d" /><C s={[1.3, 1.4, 0.22]} p={[0, 1.7, -0.55]} c="#d6455d" />{[[-0.5, 0.45], [0.5, 0.45], [-0.5, -0.45], [0.5, -0.45]].map(([x, z]) => <C key={`${x}${z}`} s={[0.16, 0.9, 0.16]} p={[x, 0.45, z]} c="#3b4252" />)}</> },
  maceta: { mano: 0.7, r: 1, f: () => <><Cil a={0.5} b={0.36} h={0.7} p={[0, 0.35, 0]} c="#c8643c" /><Bola r={0.6} p={[0, 1.15, 0]} c="#4fa64a" /><Bola r={0.4} p={[0.35, 1.5, 0.1]} c="#63bb56" /></> },
  corona: { mano: 0.9, r: 0.7, f: () => <><Cil a={0.5} h={0.3} p={[0, 0.15, 0]} c="#ffd23f" rough={0.25} />{[0, 1, 2, 3, 4].map((i) => <Bola key={i} r={0.13} p={[Math.cos(i * 1.257) * 0.42, 0.45, Math.sin(i * 1.257) * 0.42]} c="#ff5d73" rough={0.2} />)}</> },
};
const Receta = ({ piezas }) => piezas.map((q, i) => {
  const p = [q.x, q.y, q.z], s = [q.ancho, q.alto, q.fondo];
  if (q.forma === "caja") return <C key={i} s={s} p={p} c={q.color} />;
  if (q.forma === "esfera") return <Bola key={i} r={0.5} e={s} p={p} c={q.color} />;
  return <group key={i} position={p} scale={s}><Cil a={q.forma === "cono" ? 0.02 : 0.5} b={0.5} h={1} c={q.color} /></group>;
});
// Ala estampada: detalle que comparten el saco y la panadería
const Emblema = ({ p }) => (
  <group position={p}>{[0, 1, 2].map((i) => <Bola key={i} r={0.2} e={[1.15 - i * 0.25, 0.36, 0.3]} p={[i * 0.05, 0.14 - i * 0.15, 0]} rot={[0, 0, 0.35]} c="#ffffff" />)}</group>
);
const Objeto = ({ o, t, efecto }) => {
  const pieza = OBJETOS[o.tipo];
  const pop = 1 + Math.sin(cl(t / 0.3) * PI) * 0.12;
  const k = efecto === "crece" ? pop * (0.55 + 0.65 * suave(t / 1.4)) : efecto === "se_reduce" ? pop * (1.1 - 0.7 * suave(t / 1.4)) : pop;
  if (o.tipo === "receta") return <group scale={k}><Receta piezas={o.receta} /></group>;
  if (!pieza) { avisar(`objeto sin modelo: ${o.tipo}`); return null; }
  return <group scale={k}>{pieza.f({ n: o.cantidad, texto: o.texto })}</group>;
};
const radio = (o) => (o.tipo === "receta" ? 1.6 : o.tipo === "montana_de_pan" ? 0.9 + Math.cbrt(o.cantidad) * 0.36 : (OBJETOS[o.tipo]?.r ?? 1));

// ---------- personajes ----------
// hombro x (adelante), hombro z (abrir), codo; caderas; inclinación; altura; giro de cabeza
const POSES = {
  quieto: (t) => ({ i: [0.05, 0.1, 0.15], d: [0.05, 0.1, 0.15], cab: Math.sin(t * 1.4) * 0.08 }),
  hablar: (t) => ({ i: [0.1, 0.12, 0.3], d: [0.75 + Math.sin(t * 6) * 0.3, 0.25, 1.1 + Math.sin(t * 6 + 1) * 0.35], cab: Math.sin(t * 3) * 0.1 }),
  senalar: (t) => ({ i: [0.05, 0.1, 0.2], d: [1.5, 0.12, 0.05 + Math.sin(t * 8) * 0.04], inc: 0.08 }),
  detener: (t) => ({ i: [0.1, 0.35, 1.2], d: [1.65 + Math.sin(t * 9) * 0.04, 0.05, 0], inc: -0.05 }),
  saludar: (t) => ({ i: [0.05, 0.1, 0.15], d: [0, 2.5 + Math.sin(t * 9) * 0.3, 0.3] }),
  caminar: (t) => ({ i: [Math.sin(t * 7) * 0.6, 0.08, 0.4], d: [-Math.sin(t * 7) * 0.6, 0.08, 0.4], p: Math.sin(t * 7) * 0.5, y: Math.abs(Math.sin(t * 7)) * 0.08 }),
  correr: (t) => ({ i: [Math.sin(t * 13) * 1.1, 0.12, 1.4], d: [-Math.sin(t * 13) * 1.1, 0.12, 1.4], p: Math.sin(t * 13) * 0.95, inc: 0.22, y: Math.abs(Math.sin(t * 13)) * 0.22 }),
  celebrar: (t) => ({ i: [0, 2.75 + Math.sin(t * 10) * 0.2, 0.1], d: [0, 2.75 - Math.sin(t * 10) * 0.2, 0.1], y: Math.abs(Math.sin(t * 7)) * 0.5 }),
  suplicar: (t) => ({ i: [1.25 + Math.sin(t * 8) * 0.12, -0.35, 0.9], d: [1.25 + Math.sin(t * 8) * 0.12, -0.35, 0.9], rod: 1, inc: 0.12 }),
  cargar: () => ({ i: [1.0, -0.12, 0.55], d: [1.0, -0.12, 0.55], inc: -0.08 }),
  sentado: (t) => ({ i: [0.5, 0.1, 0.8], d: [0.5, 0.1, 0.8], sen: 1, cab: Math.sin(t * 2) * 0.08 }),
  asustado: (t) => ({ i: [1.9, 0.25, 1.9], d: [1.9, 0.25, 1.9], inc: -0.16, tem: Math.sin(t * 45) * 0.035 }),
  escribir: (t) => ({ i: [0.95, -0.15, 0.9], d: [0.95 + Math.sin(t * 14) * 0.07, -0.2, 0.9], inc: 0.1, cabx: 0.28 }),
  comer: (t) => ({ i: [0.9, 0.05, 1.7 + Math.sin(t * 8) * 0.2], d: [0.9, 0.05, 1.7 + Math.sin(t * 8) * 0.2], cabx: 0.1 + Math.sin(t * 8) * 0.08 }),
  volar: (t) => ({ i: [0, 1.6 + Math.sin(t * 12) * 0.6, 0.1], d: [0, 1.6 + Math.sin(t * 12) * 0.6, 0.1], y: 1.3 + Math.sin(t * 3) * 0.2, inc: 0.2 }),
};
const Pelo = ({ tipo, c }) => {
  if (tipo === "calvo") return null;
  return (
    <group>
      <C s={[1.22, 0.4, 1.16]} p={[0, 0.5, -0.03]} c={c} rough={0.35} />
      <C s={[1.22, tipo === "largo" ? 1.7 : 0.85, 0.32]} p={[0, tipo === "largo" ? -0.3 : 0.12, -0.46]} c={c} rough={0.35} />
      {tipo === "largo" && [-1, 1].map((l) => <C key={l} s={[0.24, 1.3, 0.6]} p={[l * 0.58, -0.12, -0.2]} c={c} rough={0.35} />)}
      {tipo === "mono" && <Bola r={0.36} p={[0, 0.85, -0.3]} c={c} rough={0.35} />}
      {tipo === "rizado" && Array.from({ length: 11 }, (_, i) => <Bola key={i} r={0.27} p={[Math.cos(i * 0.6) * 0.5, 0.58 + (i % 3) * 0.1, Math.sin(i * 0.6) * 0.42]} c={c} />)}
      {tipo === "corto" && [-0.4, -0.12, 0.18, 0.44].map((x, i) => <C key={x} s={[0.3, 0.46, 0.34]} p={[x, 0.7 + (i % 2) * 0.07, 0.32]} r={[0.5, 0, -x * 0.7]} c={c} rough={0.35} />)}
    </group>
  );
};
const Gorra = ({ oficial, c }) => (
  <group position={[0, 0.62, 0]}>
    <Cil a={oficial ? 0.78 : 0.6} b={0.64} h={0.36} p={[0, 0.12, 0]} c={oficial ? "#1f2f5c" : c} />
    <C s={[0.95, 0.1, 0.6]} p={[0, -0.04, 0.68]} c={oficial ? "#10182f" : oscuro(c, 0.7)} rough={0.25} />
    {oficial && <Bola r={0.16} e={[1, 1, 0.4]} p={[0, 0.12, 0.72]} c="#ffd23f" rough={0.2} />}
  </group>
);
const Gafas = () => (
  <group position={[0, 0.07, 0.57]}>
    {[-0.22, 0.22].map((x) => <mesh key={x} position={[x, 0, 0]} material={material("#1b1230", 0.3, 0)}><torusGeometry args={[0.18, 0.035, 8, 24]} /></mesh>)}
    <C s={[0.12, 0.05, 0.05]} c="#1b1230" />
  </group>
);
const EnMano = ({ tipo }) => {
  const o = OBJETOS[tipo];
  return o ? <group position={[0, -0.78, 0.3]} rotation={[-0.9, 0, 0]} scale={o.mano * 0.85}>{o.f({ n: 1, texto: "" })}</group> : null;
};
const Brazo = ({ l, a, ropa, piel, mano }) => (
  <group position={[l * 0.86, 2.42, 0]} rotation={[-a[0], 0, l * a[1]]}>
    <C s={[0.46, 0.86, 0.52]} p={[0, -0.32, 0]} c={ropa} />
    <group position={[0, -0.68, 0]} rotation={[-a[2], 0, 0]}>
      <C s={[0.42, 0.66, 0.46]} p={[0, -0.26, 0]} c={ropa} />
      <Bola r={0.25} p={[0, -0.68, 0]} c={piel} />
      {mano ? <EnMano tipo={mano} /> : null}
    </group>
  </group>
);
const Pierna = ({ l, a, rod, ropa }) => (
  <group position={[l * 0.33, 1.2, 0]} rotation={[-a, 0, 0]}>
    <C s={[0.58, 0.68, 0.62]} p={[0, -0.26, 0]} c={ropa} />
    <group position={[0, -0.55, 0]} rotation={[rod, 0, 0]}>
      <C s={[0.52, 0.6, 0.56]} p={[0, -0.24, 0]} c={ropa} />
      <C s={[0.6, 0.26, 0.86]} p={[0, -0.53, 0.12]} c="#f4f4f8" />
    </group>
  </group>
);
const Humano = ({ f, x, t }) => {
  const q = (POSES[x.pose] ?? POSES.quieto)(t);
  const tiene = (a) => f.accesorios.includes(a);
  const cierra = t % 2.9 > 2.78;
  const habla = x.pose === "hablar" ? 1 + (Math.floor(t * 9) % 3) : 0;
  const base = (q.rod ? -0.62 : 0) + (q.sen ? -0.1 : 0) + (q.y ?? 0);
  const pasos = q.sen ? [1.5, 1.5] : [q.p ?? 0, -(q.p ?? 0)];
  return (
    <group position={[q.tem ?? 0, base, 0]}>
      {[-1, 1].map((l, i) => <Pierna key={l} l={l} a={pasos[i]} rod={q.rod ? 1.5 : q.sen ? 1.5 : Math.max(0, -pasos[i]) * 0.9} ropa={f.abajo} />)}
      <group position={[0, 1.2, 0]} rotation={[q.inc ?? 0, 0, 0]}>
        <group position={[0, -1.2, 0]}>
          <C s={[1.34, 1.42, 0.78]} p={[0, 1.92, 0]} c={f.arriba} />
          <C s={[1.36, 0.16, 0.8]} p={[0, 1.27, 0]} c={oscuro(f.abajo, 0.6)} />
          <C s={[0.5, 0.2, 0.5]} p={[0, 2.68, 0]} c={f.piel} />
          {tiene("chaleco") && <><C s={[1.42, 1.1, 0.86]} p={[0, 1.98, 0]} c="#ff8a1f" /><C s={[1.44, 0.16, 0.88]} p={[0, 1.85, 0]} c="#f6ff8f" emi={0.25} /></>}
          {tiene("delantal") && <C s={[1.05, 1.35, 0.1]} p={[0, 1.7, 0.42]} c="#fffaf0" />}
          {tiene("corbata") && <C s={[0.22, 0.85, 0.08]} p={[0, 2.08, 0.43]} c="#d6293e" />}
          {tiene("bufanda") && <C s={[1.0, 0.3, 0.9]} p={[0, 2.62, 0]} c="#e63946" />}
          {tiene("mochila") && <C s={[1.1, 1.3, 0.55]} p={[0, 1.95, -0.65]} c="#ff6b4a" />}
          <Brazo l={-1} a={q.i} ropa={f.arriba} piel={f.piel} />
          <Brazo l={1} a={q.d} ropa={f.arriba} piel={f.piel} mano={x.sostiene} />
          <group position={[0, 3.24, 0]} rotation={[q.cabx ?? 0, q.cab ?? 0, 0]}>
            <C s={[1.14, 1.06, 1.04]} c={f.piel} />
            <mesh position={[0, -0.02, 0.526]}><planeGeometry args={[1, 1]} /><meshBasicMaterial map={cara(x.expresion, cierra, habla)} transparent /></mesh>
            {tiene("gorra") || tiene("gorra_oficial") ? <><C s={[1.2, 0.5, 0.3]} p={[0, 0.2, -0.46]} c={f.pelo} /><Gorra oficial={tiene("gorra_oficial")} c={f.arriba} /></> : <Pelo tipo={f.peinado} c={f.pelo} />}
            {tiene("gafas") && <Gafas />}
          </group>
        </group>
      </group>
    </group>
  );
};
const PARPADO = { enfado: [0.32, 0.4], cansancio: [0.5, 0], picaro: [0.36, 0.25], sorpresa: [0, 0], miedo: [0, -0.3], feliz: [0.14, -0.15], neutral: [0.2, 0] };
const Paloma = ({ f, x, t }) => {
  const q = (POSES[x.pose] ?? POSES.quieto)(t);
  const tiene = (a) => f.accesorios.includes(a);
  const cabeceo = ["caminar", "correr", "hablar"].includes(x.pose) ? Math.max(0, Math.sin(t * 9)) * 0.18 : Math.max(0, Math.sin(t * 2.2)) * 0.05;
  const pico = x.pose === "hablar" || x.pose === "comer" ? Math.abs(Math.sin(t * 11)) * 0.35 : 0.02;
  const [cae, giro] = PARPADO[x.expresion] ?? PARPADO.neutral;
  const ala = (a) => Math.max(0.08, a[1], a[0] * 0.75);
  const cuello = oscuro(f.piel, 0.72);
  return (
    <group position={[q.tem ?? 0, (q.y ?? 0) + (q.rod ? -0.25 : 0), 0]}>
      {[-1, 1].map((l) => (
        <group key={l} position={[l * 0.28, 0.72, 0]} rotation={[-(q.p ?? 0) * l, 0, 0]}>
          <Cil a={0.07} h={0.72} p={[0, -0.34, 0]} c="#f0736a" />
          {[-0.5, 0, 0.5].map((r) => <C key={r} s={[0.09, 0.08, 0.42]} p={[Math.sin(r) * 0.16, -0.68, 0.16]} r={[0, r, 0]} c="#f0736a" />)}
        </group>
      ))}
      <group position={[0, 1.35, 0]} rotation={[(q.inc ?? 0) - 0.28, 0, 0]}>
        <Bola r={0.78} e={[0.95, 0.92, 1.2]} c={f.piel} />
        <C s={[0.72, 0.14, 1.1]} p={[0, 0.08, -1.15]} r={[-0.25, 0, 0]} c={oscuro(f.piel, 0.6)} />
        {tiene("chaleco") && <><Bola r={0.8} e={[1.0, 0.9, 0.95]} p={[0, 0, 0.14]} c="#ff8a1f" /><mesh rotation={[0, 0, 0]} position={[0, 0, 0.3]} material={material("#f6ff8f", 0.5, 0.3)}><torusGeometry args={[0.74, 0.06, 8, 32]} /></mesh></>}
        {[-1, 1].map((l) => {
          const a = l > 0 ? q.d : q.i;
          return (
            <group key={l} position={[l * 0.68, 0.25, 0.1]} rotation={[0, -l * Math.min(0.9, a[0] * 0.5), l * ala(a)]}>
              <Bola r={0.6} e={[0.22, 1.05, 0.9]} p={[l * 0.06, -0.45, -0.15]} c={oscuro(f.piel, 0.86)} />
              <Bola r={0.42} e={[0.2, 1.15, 0.8]} p={[l * 0.08, -0.85, -0.3]} c={oscuro(f.piel, 0.55)} />
              {l > 0 && x.sostiene && OBJETOS[x.sostiene] ? <group position={[0.1, -1.1, 0.25]} scale={OBJETOS[x.sostiene].mano * 0.75}>{OBJETOS[x.sostiene].f({ n: 1, texto: "" })}</group> : null}
            </group>
          );
        })}
      </group>
      <group position={[0, 1.95, 0.5 + cabeceo]}>
        <Cil a={0.3} b={0.5} h={0.8} p={[0, -0.05, -0.05]} r={[0.18, 0, 0]} c="#3f8f7a" rough={0.25} />
        <Cil a={0.36} b={0.44} h={0.26} p={[0, -0.18, -0.02]} r={[0.18, 0, 0]} c="#7d4fa3" rough={0.25} />
        {tiene("corbata") && <C s={[0.2, 0.7, 0.08]} p={[0, -0.42, 0.5]} r={[-0.15, 0, 0]} c="#d6293e" />}
        {tiene("bufanda") && <Cil a={0.46} h={0.26} p={[0, -0.12, 0]} c="#e63946" />}
        <group position={[0, 0.55, 0.08]} rotation={[q.cabx ?? 0, q.cab ?? 0, 0]}>
          <Bola r={0.47} c={cuello} />
          {[-1, 1].map((l) => (
            <group key={l} position={[l * 0.27, 0.12, 0.31]} rotation={[0, l * 0.5, 0]}>
              <Bola r={0.2} c="#ffffff" rough={0.2} />
              <Bola r={x.expresion === "miedo" ? 0.07 : 0.11} p={[0, -0.01, 0.13]} c="#1b1230" rough={0.15} />
              {cae > 0 && <group rotation={[0, 0, -l * giro]}><C s={[0.44, 0.44 * cae + 0.06, 0.4]} p={[0, 0.24 - cae * 0.2, 0.03]} c={oscuro(f.piel, 0.6)} /></group>}
            </group>
          ))}
          <mesh position={[0, -0.05, 0.58]} rotation={[PI / 2 - pico * 0.4, 0, 0]} material={material("#f2a33a", 0.4, 0)} castShadow><coneGeometry args={[0.14, 0.42, 12]} /></mesh>
          <mesh position={[0, -0.14, 0.53]} rotation={[PI / 2 + pico, 0, 0]} material={material("#d98520", 0.4, 0)}><coneGeometry args={[0.1, 0.32, 12]} /></mesh>
          <Bola r={0.1} e={[1.4, 0.8, 0.8]} p={[0, 0.03, 0.46]} c="#fff" />
          {(tiene("gorra") || tiene("gorra_oficial")) && <group scale={0.72} position={[0, 0.02, -0.02]}><Gorra oficial={tiene("gorra_oficial")} c={f.arriba} /></group>}
          {tiene("gafas") && <group position={[0, 0.08, 0]}><Gafas /></group>}
        </group>
      </group>
    </group>
  );
};
const RIG = { humano: Humano, paloma: Paloma };
const ALTURA = { humano: 3.2, paloma: 2.5 };

// ---------- lugares ----------
const Edificio = ({ x, z, w, h, c, giro = 0 }) => (
  <group position={[x, 0, z]} rotation={[0, giro, 0]}>
    <C s={[w, h, 4]} p={[0, h / 2, 0]} c={c} rough={0.85} />
    {Array.from({ length: Math.floor(h / 2.4) * 2 }, (_, i) => <C key={i} s={[w * 0.26, 1.2, 0.12]} p={[(i % 2 ? 1 : -1) * w * 0.22, 2 + Math.floor(i / 2) * 2.4, 2.02]} c={rnd(i + x) > 0.6 ? "#ffe9a6" : "#7fb2d8"} rough={0.2} emi={rnd(i + x) > 0.6 ? 0.25 : 0} />)}
  </group>
);
const Suelo = ({ c, y = 0, w = 160, d = 160, p = [0, 0] }) => (
  <mesh rotation={[-PI / 2, 0, 0]} position={[p[0], y, p[1]]} receiveShadow material={material(c, 0.95, 0)}><planeGeometry args={[w, d]} /></mesh>
);
const Arbol = ({ p, k = 1 }) => <group position={p} scale={k}><Cil a={0.24} b={0.32} h={2} p={[0, 1, 0]} c="#7a4b2a" /><Bola r={1.3} p={[0, 2.8, 0]} c="#4fa64a" /><Bola r={0.9} p={[0.8, 3.4, 0.2]} c="#63bb56" /></group>;
const CIELOS = { cruce: ["#3f9bea", "#d8f0ff"], azotea: ["#ff9a5c", "#ffe3b8"], local: ["#c98d5a", "#f0cfa0"], plaza: ["#4fb4f5", "#e2f7ff"] };
const LUGARES = {
  cruce: ({ t }) => (
    <>
      <Suelo c="#4a505c" />
      {[-1, 1].map((l) => <C key={l} s={[16, 0.3, 60]} p={[l * 14.5, 0.15, -10]} c="#b9bec8" />)}
      {Array.from({ length: 9 }, (_, i) => <Suelo key={i} c="#f4f5f7" y={0.015} w={0.95} d={4.4} p={[-6 + i * 1.5, 1]} />)}
      {Array.from({ length: 6 }, (_, i) => <Suelo key={i} c="#ffd23f" y={0.012} w={0.25} d={2.2} p={[0, -5 - i * 4]} />)}
      <group position={[-3.7, 0, -3.6]} rotation={[0, 0.25, 0]}><Semaforo luz={0} /></group>
      <group position={[3.7, 0, -3.6]} rotation={[0, -0.25, 0]}><Semaforo luz={0} /></group>
      {[["#4dabf7", -1.7, 0], ["#e8590c", 2.6, 1], ["#f4f5f7", -2.6, 2], ["#69b34c", 2.6, 3]].map(([c, x, i]) => <group key={i} position={[x, Math.abs(Math.sin(t * 9 + i)) * 0.03, -8 - Math.floor(i / 2) * 5.6]}><Carro c={c} /></group>)}
      <Edificio x={-14} z={-12} w={8} h={14} c="#e07a5f" giro={0.3} /><Edificio x={14} z={-12} w={8} h={17} c="#6d8ab5" giro={-0.3} />
      <Edificio x={-9} z={-27} w={9} h={21} c="#d9b26a" /><Edificio x={2} z={-31} w={9} h={16} c="#8a6fb0" /><Edificio x={12} z={-28} w={8} h={23} c="#5aa09a" />
    </>
  ),
  azotea: ({ t }) => (
    <>
      {Array.from({ length: 16 }, (_, i) => <Edificio key={i} x={-26 + (i % 8) * 7.4} z={-24 - Math.floor(i / 8) * 11} w={6} h={5 + rnd(i) * 11} c={["#c96f4a", "#a9634f", "#7d6a9c", "#d18f56"][i % 4]} />)}
      <C s={[20, 1, 15]} p={[0, -0.5, -1.5]} c="#b5673f" rough={0.95} />
      {Array.from({ length: 10 }, (_, i) => <Suelo key={i} c={i % 2 ? "#c47a4e" : "#bb7046"} y={0.012} w={1.96} d={15} p={[-9 + i * 2, -1.5]} />)}
      <C s={[20, 1.3, 0.5]} p={[0, 0.65, -8.6]} c="#e8c9a0" />{[-1, 1].map((l) => <C key={l} s={[0.5, 1.3, 15]} p={[l * 9.8, 0.65, -1.5]} c="#e8c9a0" />)}
      <group position={[-6, 0, -6]}><Cil a={1.5} h={2.7} p={[0, 2.9, 0]} c="#3d6fa3" /><Cil a={0.3} b={1.55} h={0.7} p={[0, 4.55, 0]} c="#335d8a" />{[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <C key={`${x}${z}`} s={[0.2, 1.7, 0.2]} p={[x, 0.8, z]} c="#3b4252" />)}</group>
      {[2.5, 8].map((x) => <Cil key={x} a={0.08} h={3.8} p={[x, 1.9, -6.5]} c="#3b4252" />)}<Cil a={0.03} h={5.5} p={[5.25, 3.6, -6.5]} r={[0, 0, PI / 2]} c="#fff" />
      {["#ff6b6b", "#fff4d6", "#4dabf7"].map((c, i) => <C key={c} s={[1.1, 1.35, 0.06]} p={[3.8 + i * 1.45, 2.85, -6.5]} r={[Math.sin(t * 2 + i) * 0.16, 0, 0]} c={c} />)}
    </>
  ),
  local: () => (
    <>
      <Suelo c="#d8b48a" />
      {Array.from({ length: 24 }, (_, i) => <Suelo key={i} c="#c9a074" y={0.012} w={2} d={2} p={[-7 + (i % 4) * 4 + (Math.floor(i / 4) % 2) * 2, 5 - Math.floor(i / 4) * 2]} />)}
      <C s={[22, 11, 0.5]} p={[0, 5.5, -7]} c="#f2d5a7" />{[-1, 1].map((l) => <C key={l} s={[0.5, 11, 18]} p={[l * 10, 5.5, 1]} c="#e6c08c" />)}
      <C s={[9, 1.9, 1.5]} p={[0, 0.95, -4]} c="#a5673a" /><C s={[9.3, 0.2, 1.8]} p={[0, 1.95, -4]} c="#f7ead2" />
      {[3.8, 5.6].map((y) => <C key={y} s={[8.6, 0.18, 1]} p={[0, y, -6.4]} c="#8a5a34" />)}
      {Array.from({ length: 14 }, (_, i) => <Pan key={i} k={1.3} p={[-3.7 + (i % 7) * 1.22, i < 7 ? 3.9 : 5.7, -6.3]} />)}
      <group position={[0, 8, -6.6]}><C s={[4.6, 1.5, 0.2]} c="#7a2f2f" /><group scale={2} position={[-0.1, 0, 0.18]}><Emblema p={[0, 0, 0]} /></group></group>
    </>
  ),
  plaza: () => (
    <>
      <Suelo c="#8fce6a" /><mesh rotation={[-PI / 2, 0, 0]} position={[0, 0.012, 0]} receiveShadow material={material("#e6d3ae", 0.95, 0)}><circleGeometry args={[7.5, 48]} /></mesh>
      <group position={[0, 0, -6]}><Cil a={2.2} h={0.7} p={[0, 0.35, 0]} c="#c4c9d4" /><Cil a={1.95} h={0.1} p={[0, 0.7, 0]} c="#6fc8ee" rough={0.1} /><Cil a={0.3} h={2} p={[0, 1.4, 0]} c="#c4c9d4" /></group>
      {[[-6, -4], [6.4, -4.6], [-8.5, -9], [8.8, -10], [-3.6, -12], [4, -13]].map(([x, z], i) => <Arbol key={i} p={[x, 0, z]} k={1 + rnd(i) * 0.5} />)}
      <Edificio x={-12} z={-20} w={8} h={9} c="#e59a6b" /><Edificio x={0} z={-24} w={9} h={12} c="#c9b26a" /><Edificio x={12} z={-20} w={8} h={10} c="#7ea6cf" />
    </>
  ),
};

// ---------- efectos ----------
const Efecto = ({ tipo, t, foco, cae }) => {
  if (tipo === "chispas" || tipo === "impacto") {
    const u = cl(t / 0.55);
    return u >= 1 ? null : Array.from({ length: 18 }, (_, i) => { const a = i * 0.698, d = u * (1.6 + rnd(i) * 1.6); return <Bola key={i} r={0.13 * (1 - u)} e={[1, 1, 1]} p={[foco[0] + Math.cos(a) * d, foco[1] + Math.sin(a) * d - u * u, foco[2] + 0.9]} c={i % 2 ? "#ffd23f" : "#ff7a1a"} emi={1.2} />; });
  }
  if (tipo === "lluvia_objetos") return Array.from({ length: 46 }, (_, i) => <group key={i} position={[(rnd(i) - 0.5) * 13, 12 - ((rnd(i + 5) * 12 + t * 7) % 12), (rnd(i + 9) - 0.6) * 8]} rotation={[t * 3 + i, t * 2, i]} scale={0.8}>{OBJETOS[cae].f({ n: 1, texto: "" })}</group>);
  if (tipo === "humo") return Array.from({ length: 9 }, (_, i) => { const u = (t * 0.7 + rnd(i)) % 1; return <mesh key={i} position={[foco[0] + (rnd(i + 2) - 0.5) * 2.4, 0.3 + u * 3, foco[2] - 0.6]}><sphereGeometry args={[0.35 + u * 0.5, 12, 10]} /><meshStandardMaterial color="#e8e8ee" transparent opacity={0.5 * (1 - u)} depthWrite={false} /></mesh>; });
  if (tipo === "brillo") return Array.from({ length: 7 }, (_, i) => <Bola key={i} r={0.1 * Math.abs(Math.sin(t * 5 + i * 1.7))} p={[foco[0] + Math.cos(i * 0.9) * 1.7, foco[1] + Math.sin(i * 0.9) * 1.7, foco[2] + 0.7]} c="#fff6b0" emi={1.5} />);
  return null;
};

// Llueve lo que haya en la toma; lo grande no cae del cielo
const llueve = (toma) => {
  const c = [...toma.objetos.map((o) => o.tipo), ...toma.personajes.map((x) => x.sostiene)];
  if (c.includes("montana_de_pan")) return "pan_de_bono";
  return c.find((x) => OBJETOS[x] && OBJETOS[x].r < 1) ?? "pan_de_bono";
};

// ---------- puesta en escena ----------
const HUECOS = { 1: [[0, 0]], 2: [[-1.45, 0], [1.45, 0]], 3: [[-1.9, 0.2], [0.1, -0.9], [2.0, 0.2]], 4: [[-2.4, 0.4], [-0.8, -0.9], [0.9, -0.9], [2.5, 0.4]] };
const SITIO = { izquierda: [-1.75, 1.6], derecha: [1.75, 1.6], delante: [0, 2.2], fondo: [0, -3.4] };
const MESAS = { mesa: 1.7 };
const colocar = (toma) => {
  const hs = HUECOS[Math.max(1, toma.personajes.length)];
  const gente = toma.personajes.map((x, i) => ({ x, p: [hs[i][0], 0, hs[i][1]], giro: toma.personajes.length > 1 ? -Math.sign(hs[i][0]) * 0.5 : 0.15 }));
  const usados = {};
  const mesa = toma.objetos.find((o) => MESAS[o.tipo]);
  let encima = 0;
  const cosas = toma.objetos.map((o) => {
    const [x, z] = SITIO[o.posicion] ?? SITIO.derecha;
    // Lo pequeño va sobre la mesa si la hay
    if (mesa && o !== mesa && radio(o) < 1) return { o, p: [(encima++ - 0.5) * 1.1, MESAS.mesa, -1.5], sobre: true };
    const n = (usados[o.posicion] = (usados[o.posicion] ?? -1) + 1);
    const lado = Math.sign(x) || (n % 2 ? 1 : -1);
    if (o === mesa) return { o, p: [0, 0, -1.5] };
    // Lo grande va detrás: delante taparía a los personajes
    if (radio(o) > 1.3) return { o, p: [x * 1.25 + (x ? 0 : n * lado * 2), 0, Math.min(z, -2.4) - n * 1.5] };
    return { o, p: [x + n * lado * 1.2, 0, z - n * 0.5] };
  });
  // Con mesa, la gente queda detrás de ella
  if (mesa) for (const g of gente) g.p = [g.p[0], 0, g.p[2] - 2.9];
  return { gente, cosas };
};
const encuadre = (toma, elenco, sitio) => {
  const { gente, cosas } = sitio;
  const g = gente[0];
  const h = g ? ALTURA[elenco[g.x.id].especie] : 1.5;
  const centro = g ? [g.p[0], h, g.p[2]] : cosas[0] ? [cosas[0].p[0], radio(cosas[0].o), cosas[0].p[2]] : [0, 2, 0];
  const manos = gente.find((q) => q.x.sostiene);
  if (toma.plano === "primer_plano") return { m: centro, d: 5.2, dy: 0.1, dx: 0.7, fov: 42 };
  if (toma.plano === "detalle") {
    // El detalle busca lo pequeño: primero un objeto suelto, luego lo que alguien sostiene, y al final lo grande
    const chico = cosas.filter((q) => radio(q.o) < 1.3)[0];
    const q = chico ?? (manos ? null : cosas[0]);
    if (q) { const r = radio(q.o); return { m: [q.p[0], q.p[1] + r * 0.8, q.p[2]], d: 2.8 + r * 2.5, dy: 1.1, dx: -0.6, fov: 40 }; }
    if (manos) return { m: [manos.p[0] + 0.5, ALTURA[elenco[manos.x.id].especie] * 0.62, manos.p[2] + 0.6], d: 4, dy: 0.5, dx: 0.4, fov: 40 };
    return { m: centro, d: 4.2, dy: 0, dx: 0.3, fov: 38 };
  }
  if (toma.plano === "contrapicado") return { m: [centro[0] * 0.5, 3.3, 0], d: 7.6, dy: -2.7, dx: 1, fov: 58 };
  if (toma.plano === "cenital") return { m: [0, 0.6, -0.4], d: 6, dy: 11, dx: 0.4, fov: 50 };
  if (toma.plano === "general") return { m: [0, 3.1, -1], d: 15, dy: 2.4, dx: -1.8, fov: 52 };
  return { m: [0, 2.35, 0], d: 10, dy: 0.7, dx: 0.9, fov: 48 };
};
// Aleja la cámara hasta que quepa todo (solo planos medio y general) y avisa de lo que aun así no se ve
const caber = (toma, e, sitio, elenco, idx) => {
  const lado = idx % 2 ? -1 : 1;
  const cam = new THREE.PerspectiveCamera(e.fov, 1080 / 1920, 0.1, 200);
  const puntos = [
    ...sitio.gente.map((g) => ({ n: `personaje ${g.x.id}`, p: [g.p[0], ALTURA[elenco[g.x.id].especie] * 0.8, g.p[2]], w: 0.7 })),
    ...sitio.cosas.map((q) => ({ n: `objeto ${q.o.nombre || q.o.tipo}`, p: [q.p[0], q.o.tipo === "letrero" ? 4.9 : q.p[1] + radio(q.o) * 0.7, q.p[2]], w: radio(q.o) * 0.6, entero: q.o.tipo === "letrero" })),
  ];
  const fuera = (k) => {
    cam.position.set(e.m[0] + e.dx * lado, Math.max(0.45, e.m[1] + e.dy), e.m[2] + e.d * k);
    cam.lookAt(...e.m);
    cam.updateMatrixWorld();
    return puntos.filter((q) => [-q.w, q.w].some((dx) => { const v = new THREE.Vector3(q.p[0] + dx, q.p[1], q.p[2]).project(cam); return Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1; }));
  };
  let k = 1;
  if (["medio", "general", "contrapicado"].includes(toma.plano)) while (k < 1.5 && fuera(k).length) k += 0.05;
  for (const q of fuera(k)) {
    const v = new THREE.Vector3(...q.p).project(cam);
    if (q.entero || Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) avisar(`${toma.siembra && q.n.startsWith("objeto") ? "GRAVE, toma de siembra: " : ""}toma ${idx + 1} (${toma.plano}): ${q.n} queda fuera de cuadro`);
  }
  return { ...e, d: e.d * k };
};
const Camara = ({ e, mov, t, d, idx }) => {
  const { camera, gl } = useThree();
  const frame = useCurrentFrame();
  useLayoutEffect(() => {
    if (frame !== 0) return;
    const ctx = gl.getContext(), ext = ctx.getExtension("WEBGL_debug_renderer_info");
    console.log("GPU_USADA=" + ctx.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : ctx.RENDERER));
  }, [frame, gl]);
  const u = suave(t / Math.max(0.3, d));
  const lado = idx % 2 ? -1 : 1;
  const dist = e.d * (mov === "acercar" ? 1.06 - 0.16 * u : mov === "alejar" ? 0.88 + 0.18 * u : 1 - 0.03 * u);
  const pan = mov === "paneo" ? (u - 0.5) * 2.4 : mov === "seguimiento" ? (u - 0.5) * 1.3 : 0;
  const tem = mov === "temblor" ? 0.11 * Math.max(0, 1 - t / 0.8) : 0;
  camera.position.set(e.m[0] + e.dx * lado + pan + Math.sin(t * 60) * tem, Math.max(0.45, e.m[1] + e.dy + Math.cos(t * 53) * tem), e.m[2] + dist);
  camera.fov = e.fov;
  camera.near = 0.1;
  camera.far = 200;
  camera.lookAt(e.m[0] + pan * 0.6, e.m[1], e.m[2]);
  camera.updateProjectionMatrix();
  return null;
};
const Multitud = ({ f, x, t, base }) =>
  Array.from({ length: x.cantidad - 1 }, (_, i) => {
    const Rig = RIG[f.especie], fila = Math.floor(i / 6);
    const px = base[0] + ((i % 6) - 2.5) * 1.75 + (rnd(i + 2) - 0.5) * 0.5;
    return <group key={i} position={[px, 0, base[2] - 2.3 - fila * 1.9 - rnd(i) * 0.4]} rotation={[0, (rnd(i + 7) - 0.5) * 0.5, 0]} scale={0.92}><Rig f={f} x={{ ...x, sostiene: "" }} t={t + rnd(i) * 3} /></group>;
  });
const Mundo = ({ toma, elenco, t, tg, idx }) => {
  const sitio = useMemo(() => colocar(toma), [toma]);
  const e = useMemo(() => caber(toma, encuadre(toma, elenco, sitio), sitio, elenco, idx), [toma, elenco, sitio, idx]);
  const Lugar = LUGARES[toma.lugar] ?? LUGARES.plaza;
  const tarde = toma.lugar === "azotea";
  return (
    <>
      <Camara e={e} mov={toma.camara} t={t} d={(toma.hasta - toma.desde) / FPS} idx={idx} />
      <hemisphereLight args={[tarde ? "#ffe2c2" : "#e6f4ff", tarde ? "#8a5a4a" : "#8a9a7a", 1.5]} />
      <directionalLight position={tarde ? [-10, 9, 9] : [-8, 15, 11]} color={tarde ? "#ffd2a0" : "#ffffff"} intensity={2.7} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-15} shadow-camera-right={15} shadow-camera-top={15} shadow-camera-bottom={-15} shadow-camera-far={60} shadow-bias={-0.0006} shadow-normalBias={0.03} />
      <Lugar t={tg} />
      {sitio.gente.map(({ x, p, giro }, i) => {
        const f = elenco[x.id], Rig = RIG[f.especie];
        return (
          <React.Fragment key={i}>
            <group position={p} rotation={[0, giro, 0]}><Rig f={f} x={x} t={tg + i * 0.7} /></group>
            {x.cantidad > 1 && <Multitud f={f} x={x} t={tg} base={p} />}
          </React.Fragment>
        );
      })}
      {sitio.cosas.map(({ o, p }, i) => <group key={i} position={p}><Objeto o={o} t={t} efecto={toma.efecto} /></group>)}
      <Efecto tipo={toma.efecto} t={t} foco={e.m} cae={llueve(toma)} />
    </>
  );
};

// ---------- subtítulos: una o dos palabras, bajo el centro ----------
const Subtitulo = ({ palabras, seg }) => {
  const grupos = useMemo(() => {
    const out = [];
    for (const p of palabras) {
      const g = out[out.length - 1];
      if (g && g.w.length < 2 && (g.w[0].length <= 3 || p.w.length <= 2) && !/[.,;:?!]$/.test(g.w[0])) g.w.push(p.w);
      else out.push({ t: p.t, w: [p.w] });
    }
    return out;
  }, [palabras]);
  let g = null;
  for (const x of grupos) if (x.t <= seg + 0.02) g = x;
  if (!g) return null;
  const k = 0.8 + 0.2 * suave((seg - g.t) / 0.1);
  const txt = g.w.join(" ").replace(/[.,;:]$/, "").toUpperCase();
  return (
    <div style={{ position: "absolute", top: 1290, left: 40, right: 40, textAlign: "center", transform: `scale(${k})`, fontFamily: "Inter, Montserrat, 'Segoe UI', system-ui, sans-serif", fontWeight: 900, fontSize: Math.min(118, 1500 / Math.max(8, txt.length)), lineHeight: 1, color: "#ffe14a", WebkitTextStroke: "18px #14091f", paintOrder: "stroke fill" }}>{txt}</div>
  );
};
const Piloto = ({ elenco, tomas, palabras, audio }) => {
  const f = useCurrentFrame();
  const idx = Math.max(0, tomas.findIndex((t) => f < t.hasta));
  const toma = tomas[idx];
  const [a, b] = CIELOS[toma.lugar] ?? CIELOS.plaza;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(${a}, ${b} 62%)` }}>
      <ThreeCanvas width={1080} height={1920} shadows={{ type: THREE.PCFShadowMap }} gl={{ antialias: true, alpha: true }}>
        <Mundo toma={toma} elenco={elenco} t={(f - toma.desde) / FPS} tg={f / FPS} idx={idx} />
      </ThreeCanvas>
      <Subtitulo palabras={palabras} seg={f / FPS} />
      {audio ? <Audio src={staticFile(audio)} /> : null}
    </AbsoluteFill>
  );
};
registerRoot(() => (
  <Composition id="Piloto" component={Piloto} fps={FPS} width={1080} height={1920} durationInFrames={30} defaultProps={{ elenco: {}, tomas: [], palabras: [], audio: "", frames: 30 }} calculateMetadata={({ props }) => ({ durationInFrames: props.frames })} />
));
