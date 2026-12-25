// Fase 3a · Mide cuánto tarda three.js en este PC. Desde la raíz del proyecto:
//   npm install --prefix herramientas/prueba_3d --legacy-peer-deps --no-package-lock
//   node herramientas/prueba_3d/medir.mjs
// --legacy-peer-deps evita instalar otra copia de React: se usa la del proyecto.
// Opciones: --gl=angle (por defecto) · --rapido (menos fotogramas)
// Escribe solo en out/prueba_3d/. No toca public/ ni los motores.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, "..", "..");
const SALIDA = path.join(RAIZ, "out", "prueba_3d");
const CLI = path.join(RAIZ, "node_modules", "@remotion", "cli", "remotion-cli.js");
const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) ?? `--${n}=${d}`).split("=").slice(1).join("=");
const GL = arg("gl", "angle");
const NAVEGADOR = arg("navegador", "");
const N = process.argv.includes("--rapido") ? 30 : 150;
const VIDEO_S = 60;

if (!existsSync(path.join(AQUI, "node_modules", "three"))) {
  console.error("Falta instalar three. Ejecuta:  npm install --prefix herramientas/prueba_3d --legacy-peer-deps --no-package-lock");
  process.exit(1);
}
rmSync(SALIDA, { recursive: true, force: true });
mkdirSync(SALIDA, { recursive: true });

const remotion = (...a) => {
  const t0 = performance.now();
  const extra = NAVEGADOR ? [`--browser-executable=${NAVEGADOR}`] : [];
  const r = spawnSync(process.execPath, [CLI, ...a, ...extra], { cwd: RAIZ, encoding: "utf8", maxBuffer: 1 << 28 });
  return { ok: r.status === 0, seg: (performance.now() - t0) / 1000, log: `${r.stdout ?? ""}\n${r.stderr ?? ""}` };
};
const fallar = (que, log) => {
  writeFileSync(path.join(SALIDA, "error.log"), log);
  console.error(`\nFalló: ${que}\n${log.trim().split("\n").slice(-12).join("\n")}\n\nDetalle completo en out/prueba_3d/error.log`);
  process.exit(1);
};
const smi = () => {
  const r = spawnSync("nvidia-smi", ["--query-gpu=name,driver_version,memory.total,memory.used", "--format=csv,noheader"], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim() : "nvidia-smi no disponible";
};

console.log(`Preparando la escena (gl=${GL})...`);
const PAQUETE = path.join(SALIDA, "paquete");
const b = remotion("bundle", path.join("herramientas", "prueba_3d", "escena.jsx"), `--out-dir=${PAQUETE}`);
if (!b.ok) fallar("empaquetar la escena", b.log);

const render = (comp, frames, conc, destino) =>
  remotion("render", PAQUETE, comp, destino, `--frames=0-${frames - 1}`, `--concurrency=${conc}`, `--gl=${GL}`, "--log=verbose");

// La primera pasada calienta el navegador y dice qué GPU se usa
const calentar = render("Abierto", 2, 1, path.join(SALIDA, "calentar.mp4"));
if (!calentar.ok) fallar(`renderizar con gl=${GL}`, calentar.log);
const gpu = /GPU_USADA=([^\n\r]+)/.exec(calentar.log)?.[1].trim() ?? "no detectada";
const esCpu = /swiftshader|llvmpipe|basic render/i.test(gpu);
console.log(`GPU usada por el navegador: ${gpu}`);

const nucleos = os.cpus().length;
const filas = [];
for (const [comp, conc] of [["Abierto", 1], ["Abierto", 2], ["Abierto", 4], ["Abierto", 6], ["Cerca", 1], ["Cerca", 4]]) {
  if (conc > nucleos) continue;
  const base = render(comp, conc, conc, path.join(SALIDA, "base.mp4")); // arranque: se descuenta
  const destino = path.join(SALIDA, `${comp}_c${conc}.mp4`);
  const r = render(comp, N, conc, destino);
  if (!base.ok || !r.ok) {
    filas.push({ comp, conc, error: true });
    writeFileSync(path.join(SALIDA, `error_${comp}_c${conc}.log`), r.log);
    console.log(`${comp} · concurrencia ${conc}: falló`);
    continue;
  }
  const porFrame = Math.max(0.001, (r.seg - base.seg) / (N - conc));
  const minutos = (porFrame * VIDEO_S * 30 + base.seg) / 60;
  filas.push({ comp, conc, porFrame, minutos });
  console.log(`${comp} · concurrencia ${conc}: ${porFrame.toFixed(3)} s/fotograma -> ${minutos.toFixed(1)} min por video de ${VIDEO_S} s`);
}

const buenas = filas.filter((f) => !f.error && f.comp === "Abierto");
const mejor = buenas.sort((x, y) => x.minutos - y.minutos)[0];
let veredicto = "No se pudo medir: revisa los error_*.log.";
if (mejor) {
  const m = mejor.minutos;
  const nivel = m <= 8 ? "ADELANTE con three.js tal cual." : m <= 20 ? "VIABLE; conviene aligerar multitudes y sombras." : "LENTO; hay que aligerar la escena o renderizar a 720p antes de seguir.";
  veredicto = `${nivel} Mejor caso: ${m.toFixed(1)} min con concurrencia ${mejor.conc}.`;
}
if (esCpu) veredicto += " OJO: se usó la CPU, no la tarjeta gráfica.";
else if (/intel|radeon|\bamd\b/i.test(gpu) && !/nvidia/i.test(gpu)) veredicto += " OJO: se usó la gráfica integrada, no la NVIDIA.";

const version = JSON.parse(readFileSync(path.join(RAIZ, "node_modules", "remotion", "package.json"), "utf8")).version;
const informe = [
  "# Fase 3a: three.js en este PC", "",
  `- **Veredicto:** ${veredicto}`,
  `- GPU usada: ${gpu}`,
  `- nvidia-smi: ${smi()}`,
  `- CPU: ${os.cpus()[0]?.model.trim()} (${nucleos} hilos) · RAM ${Math.round(os.totalmem() / 2 ** 30)} GB`,
  `- Remotion ${version} · Node ${process.version} · gl=${GL} · 1080x1920 · ${N} fotogramas por prueba`, "",
  "| Plano | Concurrencia | s/fotograma | Video de 60 s |", "|---|---|---|---|",
  ...filas.map((f) => (f.error ? `| ${f.comp} | ${f.conc} | falló | |` : `| ${f.comp} | ${f.conc} | ${f.porFrame.toFixed(3)} | ${f.minutos.toFixed(1)} min |`)), "",
].join("\n");
writeFileSync(path.join(SALIDA, "informe.md"), informe);
rmSync(PAQUETE, { recursive: true, force: true });
for (const f of ["calentar.mp4", "base.mp4"]) rmSync(path.join(SALIDA, f), { force: true });
console.log(`\n${informe}\nGuardado en out/prueba_3d/ (informe.md y los videos de muestra).`);
