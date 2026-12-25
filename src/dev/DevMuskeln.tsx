/**
 * Nur in der Entwicklung: Muskelbilder der Trainingsansicht (scripts/render-muskeln.cjs).
 * Stehende Figur, der Zielmuskel leuchtet entlang seiner Fasern: t = 0 am Ansatz … 1 am Ursprung (dorthin zieht er sich zusammen).
 * Die Seite stellt `window.renderMuscle(key, wave)` bereit; `wave` 0…1 = Stand der Welle, ohne = Standbild.
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { type Highlight } from '../domain/movement';
import { loadHuman } from '../three/human3d';
import { spec3DFor } from '../three/library3d';
import { applyP3, sampleP3 } from '../three/rig';

const PX = 528;

interface Shot {
  hl: Highlight[];
  back?: boolean;
  /** Ausschnitt: Oberkörper oder Beine */
  crop: 'top' | 'legs' | 'calves';
  /** Ansatz: Punkt auf der Strecke zwischen zwei Gelenken */
  from?: [string, string, number];
  /** Verlauf nur entlang der Höhe, unten hell (Rumpf) */
  down?: boolean;
  /** Faserwinkel aus der Vorderansicht (Fächer) statt rund um die Gliedmaße */
  fan?: boolean;
  /** ab diesem Anteil der Faserlänge volle Helligkeit (Ursprung verdeckt) */
  hot?: number;
  /** nur ein Teil des Muskels: Anteil der Muskelhöhe, ab dem er leuchtet */
  part?: (h: number) => number;
}
const arm = (f: number): [string, string, number] => ['shoulder', 'elbow', f];
const step = THREE.MathUtils.smoothstep;
const SHOTS: Record<string, Shot> = {
  brust: { hl: ['chest'], crop: 'top', from: arm(0.24), fan: true },
  'brust-oben': { hl: ['chest'], crop: 'top', from: arm(0.24), fan: true, part: (h) => step(h, 0.5, 0.68) },
  'brust-unten': { hl: ['chest'], crop: 'top', from: arm(0.24), fan: true, part: (h) => 1 - step(h, 0.38, 0.6) },
  schulter: { hl: ['frontDelt', 'sideDelt'], crop: 'top', from: arm(0.5) },
  'schulter-seite': { hl: ['sideDelt'], crop: 'top', from: arm(0.5) },
  'schulter-vorn': { hl: ['frontDelt'], crop: 'top', from: arm(0.5) },
  'schulter-hinten': { hl: ['rearDelt'], back: true, crop: 'top', from: arm(0.5) },
  ruecken: { hl: ['lats'], back: true, crop: 'top', from: arm(0.15), fan: true },
  'ruecken-mitte': { hl: ['lats', 'traps'], back: true, crop: 'top', from: arm(0.15), fan: true },
  nacken: { hl: ['traps'], back: true, crop: 'top', from: arm(0), fan: true },
  bizeps: { hl: ['biceps'], crop: 'top', from: arm(1.05), hot: 0.68 },
  trizeps: { hl: ['triceps'], back: true, crop: 'top', from: arm(0.97) },
  unterarme: { hl: ['forearm'], crop: 'top', from: ['elbow', 'wrist', 1] },
  bauch: { hl: ['abs'], crop: 'top', down: true },
  'unterer-ruecken': { hl: ['lowerBack'], back: true, crop: 'top', down: true },
  quadrizeps: { hl: ['quads'], crop: 'legs', from: ['hip', 'knee', 1] },
  beinbeuger: { hl: ['hamstrings'], back: true, crop: 'legs', from: ['hip', 'knee', 1.05] },
  gesaess: { hl: ['glutes'], back: true, crop: 'legs', from: ['hip', 'knee', 0.25], fan: true },
  adduktoren: { hl: ['adductors'], crop: 'legs', from: ['hip', 'knee', 0.9] },
  abduktoren: { hl: ['abductors'], back: true, crop: 'legs', from: ['hip', 'knee', 0.1], fan: true },
  waden: { hl: ['calves'], back: true, crop: 'calves', from: ['knee', 'ankle', 0.95] },
};

const FRAG = `
  float t = vFib.x, w = vFib.y;
  float strand = 0.5 + 0.5 * sin(w * 46.0 + 2.0 * sin(t * 5.0 + w * 9.0));
  strand = mix(strand, 0.5 + 0.5 * sin(w * 97.0 + t * 3.0), 0.35);
  float g = smoothstep(0.08, 1.05, t);
  if (uWave >= 0.0) {
    float d = t - (uWave * 1.9 - 0.45);
    g = clamp(smoothstep(0.05, 1.0, t) * 0.62 + 0.42 * exp(-d * d / (d > 0.0 ? 0.012 : 0.09)), 0.0, 1.0);
  }
  vec3 fc = mix(vec3(0.16, 0.030, 0.004), vec3(0.78, 0.125, 0.008), smoothstep(0.0, 0.55, g));
  fc = mix(fc, vec3(1.0, 0.29, 0.055), smoothstep(0.5, 1.0, g) * 0.9);
  fc *= 0.72 + 0.42 * strand * (0.4 + g);
  float r = on * clamp(vRole.x, 0.0, 1.0);
  base = mix(base, fc, r); gCol = fc; gGlow = r * 0.42 * g * g;`;

type Body = Awaited<ReturnType<typeof loadHuman>>;

/** Muskel-Shader der Figur um Faserverlauf und Leuchten ergänzen (nur in dieser Ansicht) */
function patchMaterial(mat: THREE.Material, uWave: { value: number }) {
  if (mat.userData.fibres) return;
  mat.userData.fibres = true;
  const old = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    old.call(mat, sh, renderer);
    sh.uniforms.uWave = uWave;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 fib;\nvarying vec2 vFib;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFib = fib;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFib;\nuniform float uWave;\nfloat gGlow = 0.0;\nvec3 gCol = vec3(0.0);')
      .replace(/base = mix\(base, vec3\([^)]*\), on \* step\(0\.5, vRole\.x\)\);/, FRAG)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gCol * gGlow;');
  };
  mat.customProgramCacheKey = () => 'fibres';
  mat.needsUpdate = true;
}

/** Faserlage je Ecke: Abstand vom Ansatz (0…1) und Lage quer zur Faser (−1…1) */
function setFibres(mesh: THREE.SkinnedMesh, s: Shot) {
  const g = mesh.geometry;
  const P = g.attributes.position.array;
  const R = g.attributes.role.array as Float32Array;
  const n = R.length / 2;
  const F = new Float32Array(n * 2);
  const sk = mesh.skeleton;
  const at = (b: string) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[sk.bones.findIndex((x) => x.name === b)].clone().invert());
  const quantile = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor(k * (a.length - 1))];
  for (const S of ['R', 'L']) {
    const sg = Math.sign(at(`shoulder${S}`).x);
    const from = s.from ? at(s.from[0] + S).lerp(at(s.from[1] + S), s.from[2]) : new THREE.Vector3();
    const ids: number[] = [];
    const T: number[] = [];
    const W: number[] = [];
    const p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (!(R[i * 2] > 0) || (Math.sign(P[i * 3]) || 1) !== sg) continue;
      p.fromArray(P, i * 3).sub(from);
      ids.push(i);
      T.push(s.down ? -p.y : p.length());
      W.push(s.down ? p.x * 12 : s.fan ? Math.atan2(p.y, -p.x * sg) : Math.atan2(p.z, p.x * sg));
    }
    if (!ids.length) continue;
    const [t0, t1, w0, w1] = [quantile(T, 0.02), quantile(T, 0.98 * (s.hot ?? 1)), quantile(W, 0.03), quantile(W, 0.97)];
    ids.forEach((i, k) => {
      F[i * 2] = (T[k] - t0) / (t1 - t0);
      F[i * 2 + 1] = ((W[k] - w0) / (w1 - w0)) * 2 - 1;
    });
  }
  g.setAttribute('fib', new THREE.BufferAttribute(F, 2));
  if (!s.part) return;
  const ys: number[] = [];
  for (let i = 0; i < n; i++) if (R[i * 2]) ys.push(P[i * 3 + 1]);
  const lo = quantile(ys, 0);
  const hi = quantile(ys, 1);
  for (let i = 0; i < n; i++) if (R[i * 2]) R[i * 2] = 0.07 + 0.93 * s.part((P[i * 3 + 1] - lo) / (hi - lo));
  g.attributes.role.needsUpdate = true;
}

function draw(renderer: THREE.WebGLRenderer, body: Body, s: Shot, uWave: { value: number }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x141416);
  scene.add(body.root);
  const az = s.back ? Math.PI : 0;
  const el = THREE.MathUtils.degToRad(3);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const right = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2a2e, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position
    .copy(dir)
    .multiplyScalar(3)
    .addScaledVector(right, 1.6)
    .add(new THREE.Vector3(0, 2.4, 0));
  scene.add(key);
  body.setRoles(s.hl, []);
  body.root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.geometry?.attributes.role) return;
    setFibres(m, s);
    patchMaterial(m.material as THREE.Material, uWave);
  });
  // entspannter Stand: Arme leicht vom Körper weg, offene Hand
  applyP3(body, { ...sampleP3(spec3DFor(['lateral-raise'])!.frames, 0), fist: 12 });
  body.root.updateMatrixWorld(true);
  const mid = (n: 'shoulder' | 'hip' | 'knee' | 'ankle') =>
    body.joints[`${n}R`].getWorldPosition(new THREE.Vector3()).add(body.joints[`${n}L`].getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
  const [c, span] =
    s.crop === 'top'
      ? [mid('shoulder').add(new THREE.Vector3(0, -0.12, 0)), 0.92]
      : s.crop === 'legs'
        ? [mid('hip').lerp(mid('knee'), 0.42), 0.86]
        : [mid('knee').lerp(mid('ankle'), 0.4), 0.8];
  const h = span / 2;
  const cam = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 20);
  cam.position.copy(c).addScaledVector(dir, 6);
  cam.lookAt(c);
  renderer.render(scene, cam);
}

export default function DevMuskeln() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(PX, PX);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.92;
    el.appendChild(renderer.domElement);
    const uWave = { value: -1 };
    loadHuman().then((body) => {
      (window as unknown as { renderMuscle: (key: string, wave?: number) => string }).renderMuscle = (key, wave = -1) => {
        uWave.value = wave;
        draw(renderer, body, SHOTS[key], uWave);
        return renderer.domElement.toDataURL('image/png');
      };
      el.dataset.ready = '1';
    });
    return () => {
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);
  return <div ref={host} />;
}
