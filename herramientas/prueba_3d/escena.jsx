// Escena de carga para la fase 3a: 12.000 billetes, 27 personajes, sombras y texturas de cara.
// Es .jsx a propósito: así `npx tsc` del proyecto no la revisa ni necesita three.
import React, { useLayoutEffect, useMemo, useRef } from "react";
import { AbsoluteFill, Composition, getInputProps, registerRoot, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const N = Number(getInputProps().n ?? 12000);
const rnd = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const geos = new Map();
const geo = (s) => {
  const k = s.join();
  if (!geos.has(k)) geos.set(k, new RoundedBoxGeometry(s[0], s[1], s[2], 4, Math.min(...s) * 0.2));
  return geos.get(k);
};
const C = ({ s, p, c, r, brillo = 0.45 }) => (
  <mesh geometry={geo(s)} position={p} rotation={r} castShadow receiveShadow>
    <meshStandardMaterial color={c} roughness={brillo} />
  </mesh>
);
const caras = new Map();
const cara = (e) => {
  if (caras.has(e)) return caras.get(e);
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const g = cv.getContext("2d");
  const ojo = (x) => {
    const h = e === "sorpresa" ? 36 : e === "feliz" ? 27 : 17;
    g.fillStyle = "#fff";
    g.beginPath();
    g.ellipse(x, 110, 25, h, 0, 0, 7);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = "#1b1230";
    g.stroke();
    g.fillStyle = "#1b1230";
    g.beginPath();
    g.arc(x, 112, e === "sorpresa" ? 12 : 14, 0, 7);
    g.fill();
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(x + 5, 105, 5, 0, 7);
    g.fill();
  };
  ojo(80);
  ojo(176);
  g.lineCap = "round";
  g.lineWidth = 11;
  g.strokeStyle = "#3a2352";
  const y = e === "sorpresa" ? 52 : 68,
    k = e === "enfado" ? 16 : -6;
  g.beginPath();
  g.moveTo(56, y);
  g.lineTo(104, y + k);
  g.moveTo(200, y);
  g.lineTo(152, y + k);
  g.stroke();
  g.fillStyle = "#6d1f30";
  g.strokeStyle = "#6d1f30";
  g.beginPath();
  if (e === "sorpresa") {
    g.ellipse(128, 190, 17, 23, 0, 0, 7);
    g.fill();
  } else if (e === "feliz") {
    g.arc(128, 170, 36, 0, Math.PI);
    g.fill();
  } else {
    g.moveTo(104, 194);
    g.lineTo(152, 188);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  caras.set(e, t);
  return t;
};
const Persona = ({ p, giro = 0, camisa, piel, pelo, e, brazos, k = 1 }) => (
  <group position={p} rotation={[0, giro, 0]} scale={k}>
    {[-1, 1].map((l) => (
      <React.Fragment key={l}>
        <C s={[0.62, 1.05, 0.66]} p={[l * 0.34, 0.66, 0]} c="#2c2f56" />
        <C s={[0.66, 0.26, 0.86]} p={[l * 0.34, 0.13, 0.08]} c="#f4f4f8" />
      </React.Fragment>
    ))}
    <C s={[1.4, 1.4, 0.76]} p={[0, 1.85, 0]} c={camisa} />
    <mesh position={[0, 1.95, 0.386]}>
      <circleGeometry args={[0.3, 32]} />
      <meshStandardMaterial color="#ffd23f" />
    </mesh>
    {[-1, 1].map((l, i) => (
      <group key={l} position={[l * 0.95, 2.4, 0]} rotation={[0, 0, l * brazos[i]]}>
        <C s={[0.5, 0.8, 0.6]} p={[0, -0.3, 0]} c={camisa} />
        <C s={[0.46, 0.62, 0.54]} p={[0, -0.92, 0]} c={piel} />
      </group>
    ))}
    <C s={[1.16, 1.08, 1.06]} p={[0, 3.12, 0]} c={piel} />
    <mesh position={[0, 3.1, 0.536]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={cara(e)} transparent />
    </mesh>
    <C s={[1.3, 0.42, 1.22]} p={[0, 3.7, -0.03]} c={pelo} brillo={0.25} />
    <C s={[1.28, 0.9, 0.34]} p={[0, 3.35, -0.5]} c={pelo} brillo={0.25} />
    {[-0.4, -0.1, 0.22, 0.48].map((x, i) => (
      <C key={i} s={[0.3, 0.5, 0.34]} p={[x, 3.92 + (i % 2) * 0.08, 0.3]} r={[0.5, 0, -x * 0.7]} c={pelo} brillo={0.25} />
    ))}
  </group>
);
const Billetes = ({ t }) => {
  const ref = useRef(null);
  const lluvia = 160;
  useLayoutEffect(() => {
    const o = new THREE.Object3D(),
      c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      if (i < lluvia) {
        o.position.set((rnd(i) - 0.5) * 18, 14 - ((rnd(i + 5) * 14 + t * 4) % 14), rnd(i + 9) * 12 - 5);
        o.rotation.set(t * 3 + i, t * 2 + i, i);
      } else {
        const u = Math.sqrt(rnd(i)),
          a = rnd(i + 0.5) * 6.283,
          R = 13;
        o.position.set(
          Math.cos(a) * u * R,
          11.5 * Math.pow(Math.cos(u * 1.5708), 1.25) - 0.1 + rnd(i + 2) * 0.25,
          -17 + Math.sin(a) * u * R,
        );
        o.rotation.set(rnd(i + 3) * 1.5 - 0.4, rnd(i + 4) * 6, rnd(i + 6) - 0.5);
      }
      o.updateMatrix();
      ref.current.setMatrixAt(i, o.matrix);
      ref.current.setColorAt(i, c.setHSL(0.38 + rnd(i + 7) * 0.04, 0.5, 0.36 + rnd(i + 8) * 0.2));
    }
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} castShadow receiveShadow frustumCulled={false}>
      <boxGeometry args={[0.95, 0.04, 0.46]} />
      <meshStandardMaterial roughness={0.7} />
    </instancedMesh>
  );
};
const Camara = ({ plano, u }) => {
  const { camera, gl } = useThree();
  const frame = useCurrentFrame();
  useLayoutEffect(() => {
    if (frame !== 0) return;
    // medir.mjs lee esta línea para saber si se usó la NVIDIA, la integrada o la CPU
    const ctx = gl.getContext(),
      ext = ctx.getExtension("WEBGL_debug_renderer_info");
    console.log("GPU_USADA=" + ctx.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : ctx.RENDERER));
  }, [frame, gl]);
  const c = camera;
  const [p, m, f] = plano === "abierto" ? [[-4 + u, 1.5, 15 - u], [0, 4.6, 0], 58] : [[-0.9, 2.6, 5.4 - u * 0.8], [0, 2.95, 0], 44];
  c.position.set(...p);
  c.fov = f;
  c.lookAt(...m);
  c.updateProjectionMatrix();
  return null;
};
const CIELO = { background: "linear-gradient(#1f7be0 0%, #7cc4f7 55%, #d9f1ff 75%)" };
const Tres = ({ plano }) => {
  const f = useCurrentFrame(),
    t = f / 30,
    u = Math.min(1, f / 240);
  const gente = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        p: [(rnd(i) - 0.5) * 17, 0, -1.5 - rnd(i + 40) * 4],
        c: ["#ff6b4a", "#ffd23f", "#14b8a6", "#f783ac", "#4dabf7"][i % 5],
        g: (rnd(i + 3) - 0.5) * 1.2,
        piel: ["#e8b58c", "#a9714b", "#7b4b30"][i % 3],
      })),
    [],
  );
  return (
    <AbsoluteFill style={CIELO}>
      <ThreeCanvas width={1080} height={1920} shadows={{ type: THREE.PCFShadowMap }} gl={{ antialias: true, alpha: true }}>
        <Camara plano={plano} u={u} />
        <hemisphereLight args={["#dff1ff", "#7aa35a", 1.5]} />
        <directionalLight
          position={[-9, 15, 11]}
          intensity={2.8}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-20}
          shadow-camera-right={20}
          shadow-camera-top={20}
          shadow-camera-bottom={-20}
          shadow-camera-far={70}
          shadow-bias={-0.0006}
        />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[140, 140]} />
          <meshStandardMaterial color="#79c653" roughness={1} />
        </mesh>
        {[
          [-11, "#ff8a5c", "#c0392b"],
          [10.5, "#8ecdf5", "#2f5fa8"],
        ].map(([x, a, b], i) => (
          <group key={i} position={[x, 0, -7]}>
            <C s={[5, 5, 5]} p={[0, 2.5, 0]} c={a} />
            <mesh position={[0, 6.2, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
              <coneGeometry args={[4.3, 2.6, 4]} />
              <meshStandardMaterial color={b} flatShading />
            </mesh>
            <C s={[1.2, 2.3, 0.2]} p={[0, 1.15, 2.5]} c="#6b3f22" />
          </group>
        ))}
        <Billetes t={t} />
        {gente.map((g, i) => (
          <Persona
            key={i}
            p={[g.p[0], Math.abs(Math.sin(t * 6 + i)) * 0.4, g.p[2]]}
            giro={g.g}
            camisa={g.c}
            piel={g.piel}
            pelo="#231815"
            e="feliz"
            brazos={[2.6, 2.6]}
            k={0.85}
          />
        ))}
        <Persona p={[0, 0, 0]} giro={0.12} camisa="#8b5cf6" piel="#e8b58c" pelo="#3a2352" e="sorpresa" brazos={[0.5, 2.3]} />
      </ThreeCanvas>
    </AbsoluteFill>
  );
};
const c = { durationInFrames: 240, fps: 30, width: 1080, height: 1920 };
registerRoot(() => (
  <>
    <Composition id="Abierto" component={Tres} defaultProps={{ plano: "abierto" }} {...c} />
    <Composition id="Cerca" component={Tres} defaultProps={{ plano: "cerca" }} {...c} />
  </>
));
