/**
 * Anatomische 3D-Figur auf Basis des MakeHuman-Basismodells (CC0 1.0).
 * Mesh, Skelett und Gewichte werden mit scripts/build-human.py nach src/assets/human.* konvertiert.
 *
 * Koordinaten: Meter, y nach oben, Füße auf y = 0, Figur blickt nach +z, rechte Körperseite bei −x.
 * Die Knochen sind in der Bindpose achsenparallel. Weil das Modell in A-Pose modelliert ist, hat jedes
 * Arm-/Beinsegment eine Ruhe-Korrektur (`rest`), die es in die hängende Grundhaltung dreht. Posen werden in
 * dieser hängenden Grundhaltung beschrieben (siehe moves3d.ts).
 */
import * as THREE from 'three';
import type { Highlight } from '../domain/movement';
import meta from '../assets/human.json';
import binUrl from '../assets/human.bin?url';
import muscleMeta from '../assets/muscles.json';
import muscleBinUrl from '../assets/muscles.bin?url';

export type Side = 'R' | 'L';
export type JointName =
  | 'pelvis'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | `clavicle${Side}`
  | `shoulder${Side}`
  | `elbow${Side}`
  | `wrist${Side}`
  | `fingers${Side}`
  | `hip${Side}`
  | `knee${Side}`
  | `ankle${Side}`;

export interface Body3D {
  root: THREE.Group;
  joints: Record<JointName, THREE.Object3D>;
  /** Achse der Fingergrundgelenke (Zeigefinger ← kleiner Finger), im Handgelenk-System */
  knuckleAxis: Record<Side, THREE.Vector3>;
  /** Griffpunkt in der Faust (Kind der Finger); seine z-Achse liegt entlang der Fingergrundgelenke */
  grip: Record<Side, THREE.Object3D>;
  /** Ruhe-Korrektur je Segment (A-Pose → hängend), Weltorientierung */
  rest: Partial<Record<JointName, THREE.Quaternion>>;
  parentOf: Partial<Record<JointName, JointName>>;
  /** Länge des Segments, das am Gelenk beginnt (Oberarm, Unterarm bis Handgelenk, Oberschenkel, Unterschenkel) */
  length: Partial<Record<JointName, number>>;
  /** Gelenkpositionen in der Bindpose (Meter) */
  bindPos: Record<JointName, THREE.Vector3>;
  /** Höhe der Hüftgelenke und Knöchel in der Bindpose */
  bind: { ankleY: number; hipY: number };
  /** Hilfsgelenke Deltamuskel (halbe Schulterdrehung), werden in applyP3 nachgeführt */
  delt?: Record<Side, THREE.Bone>;
  setRoles: (primary: Highlight[], secondary: Highlight[]) => void;
}

/** Höhe (m, Bindpose), unter der nur noch der Hautfuß gezeigt wird – knapp über dem Knöchel */
const FOOT_TOP = 0.1;

export const COLORS = {
  skin: new THREE.Color(0xb4b4bb),
  primary: new THREE.Color(0xff5a1c),
  secondary: new THREE.Color(0x3a5cff),
};

interface Meta {
  vertices: number;
  triangles: number;
  joints: { name: JointName; parent: JointName | null; pos: number[]; end?: number[] }[];
  regions: string[];
  eyeR: number[];
  tipR: number[];
  tipL: number[];
  knuckleAxisR: number[];
  knuckleAxisL: number[];
  eyeL: number[];
}
const M = meta as unknown as Meta;

let bufferPromise: Promise<ArrayBuffer> | null = null;
const loadBuffer = () => (bufferPromise ??= fetch(binUrl).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`human.bin: ${r.status}`)))));

/** Abschnitte der Binärdatei (jeweils auf 4 Byte aufgefüllt) */
function sections(buf: ArrayBuffer) {
  const n = M.vertices;
  const t = M.triangles;
  let off = 0;
  const take = <T>(make: (o: number, len: number) => T, bytes: number, len: number) => {
    const v = make(off, len);
    off += bytes + ((4 - (bytes % 4)) % 4);
    return v;
  };
  return {
    pos: take((o, l) => new Float32Array(buf, o, l), n * 12, n * 3),
    index: take((o, l) => new Uint16Array(buf, o, l), t * 6, t * 3),
    skinIndex: take((o, l) => new Uint8Array(buf, o, l), n * 4, n * 4),
    skinWeight: take((o, l) => new Uint8Array(buf, o, l), n * 4, n * 4),
    region: take((o, l) => new Uint8Array(buf, o, l), n, n),
    strength: take((o, l) => new Uint8Array(buf, o, l), n, n),
    edge: take((o, l) => new Uint8Array(buf, o, l), n, n),
    fiber: take((o, l) => new Int16Array(buf, o, l), n * 4, n * 2),
  };
}

/** Darstellungs-Varianten der Muskulatur (zum Vergleichen; in der App gilt LOOK) */
export interface Look {
  /** Faserlinien: Stärke bei inaktiven / aktiven Muskeln */
  fiberIdle: number;
  fiberActive: number;
  /** Trennfugen (Farbe) */
  edge: number;
  /** Muskelbäuche wölben (m) und Fugen vertiefen (m) – echte Geometrie */
  bulge: number;
  groove: number;
  /** Fasern als Relief (Licht/Schatten) statt nur Farbe */
  bump: number;
  /** Farbe inaktiver Muskeln (null = Hautfarbe) und wie stark sie gegenüber der Haut abgesetzt sind */
  idleMuscle: THREE.Color | null;
  idleMix: number;
  primary: THREE.Color;
  secondary: THREE.Color;
  /** Eigenleuchten des Zielmuskels */
  glow: number;
  /** echte Muskelkörper (BodyParts3D) statt aufgemalter Regionen */
  muscles?: { idle: THREE.Color; tendon: THREE.Color };
}
/**
 * Gewählter Look („Zwischending 1“): echte Muskelkörper, inaktive Muskeln in warmem Grau,
 * Zielmuskel orange mit leichtem Leuchten, mithelfende Muskeln blau.
 * (Die Vergleichsvarianten von damals – aufgemalte Muskeln, Kontrast, Relief, Atlas, Anatomisch rot – sind im Git-Verlauf.)
 */
const DEFAULT_LOOK: Look = {
  fiberIdle: 0.16,
  fiberActive: 0.3,
  edge: 0.45,
  bulge: 0.009,
  groove: 0.007,
  bump: 0.1,
  idleMuscle: new THREE.Color(0x9d9aa6),
  idleMix: 1,
  primary: new THREE.Color(0xff5a1c),
  secondary: new THREE.Color(0x3a5cff),
  glow: 0.12,
  muscles: { idle: new THREE.Color(0xaa9d9a), tendon: new THREE.Color(0xdcd8d0) },
};
export const LOOKS: Record<string, Look> = { mitte1: DEFAULT_LOOK };
let LOOK: Look = DEFAULT_LOOK;
export const setLook = (name: string) => (LOOK = LOOKS[name] ?? DEFAULT_LOOK);

/**
 * Haut-Material mit Muskelzeichnung wie in der 2D-Figur:
 *  - Faserstränge: feine Linien in Faserrichtung (Winkel pro Vertex als cos/sin, 50 Linien pro Umdrehung)
 *  - Trennfugen zwischen den Muskeln (und Sixpack-Linien) als dunkle Rillen
 *  - optional: Muskelbäuche gewölbt, Fugen vertieft, Fasern als Relief
 * Bei kleiner Darstellung blenden die Linien aus, damit nichts flimmert.
 */
function muscleMaterial(look: Look, shrink = 0) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.03 });
  const f = (n: number) => n.toFixed(4);
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float muscle;
attribute float edge;
attribute vec2 fiber;
attribute float role;
attribute float cover;
varying float vRole;
varying float vMuscle;
varying float vEdge;
varying vec2 vFiber;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vMuscle = muscle; vEdge = edge; vFiber = fiber; vRole = role;
transformed += normal * (muscle * (1.0 - edge) * ${f(look.bulge)} - edge * ${f(look.groove)} - cover * ${f(shrink)});`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vMuscle;
varying float vEdge;
varying vec2 vFiber;
varying float vRole;
float gFib;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float a = atan(vFiber.y, vFiber.x) / 6.2831853 * 50.0;
  float w = fwidth(a);
  float fade = 1.0 - smoothstep(0.25, 0.55, w);
  float d = abs(fract(a) - 0.5) * 2.0;           // 0 = Linie, 1 = zwischen den Linien
  float line = 1.0 - smoothstep(0.0, 0.32 + w, d);
  gFib = line * fade * vMuscle * step(0.2, length(vFiber));
  diffuseColor.rgb *= 1.0 - mix(${f(look.fiberIdle)}, ${f(look.fiberActive)}, vRole) * gFib;
  diffuseColor.rgb *= 1.0 - ${f(look.edge)} * smoothstep(0.25, 0.9, vEdge);
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // Fasern als feines Relief: Höhe = -Linie, Normale über Bildschirm-Ableitungen kippen
  float h = -gFib * ${f(look.bump)} * 0.004;
  vec3 sx = dFdx(-vViewPosition);
  vec3 sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  normal = normalize(abs(det) * normal - grad);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * ${f(look.glow)} * smoothstep(0.8, 1.0, vRole) * vMuscle;`,
      );
  };
  return mat;
}

const v3 = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const DOWN = new THREE.Vector3(0, -1, 0);

interface MuscleMeta {
  vertices: number;
  triangles: number;
  skinVertices: number;
  parts: { fma: string; name: string; region: string }[];
}
const MM = muscleMeta as unknown as MuscleMeta;
let musclePromise: Promise<ArrayBuffer> | null = null;
const loadMuscleBuffer = () => (musclePromise ??= fetch(muscleBinUrl).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`muscles.bin: ${r.status}`)))));

function muscleSections(buf: ArrayBuffer) {
  const n = MM.vertices;
  const t = MM.triangles;
  let off = 0;
  const take = <T>(make: (o: number, len: number) => T, bytes: number, len: number) => {
    const v = make(off, len);
    off += bytes + ((4 - (bytes % 4)) % 4);
    return v;
  };
  return {
    pos: take((o, l) => new Float32Array(buf, o, l), n * 12, n * 3),
    index: take((o, l) => new Uint16Array(buf, o, l), t * 6, t * 3),
    skinIndex: take((o, l) => new Uint8Array(buf, o, l), n * 4, n * 4),
    skinWeight: take((o, l) => new Uint8Array(buf, o, l), n * 4, n * 4),
    region: take((o, l) => new Uint8Array(buf, o, l), n, n),
    part: take((o, l) => new Uint8Array(buf, o, l), n, n),
    tendon: take((o, l) => new Uint8Array(buf, o, l), n, n),
    fiber: take((o, l) => new Int16Array(buf, o, l), n * 4, n * 2),
    cover: take((o, l) => new Uint8Array(buf, o, l), MM.skinVertices, MM.skinVertices),
  };
}

/**
 * Rumpfmuskeln, die nicht am Oberarm ansetzen (Trapezius, Rautenmuskel, Serratus, Kopfwender, Rückenstrecker),
 * haben beim Übertragen von der Haut teils Oberarm-Gewichte geerbt – beim Armheben klappen sie dann hoch.
 * Diese Anteile gehen an das Schlüsselbein derselben Seite (Schultergürtel), Pec/Lat/Teres/Infraspinatus bleiben.
 */
const NO_ARM = new Set([
  'trapezius (descending)',
  'trapezius (transverse)',
  'trapezius (ascending)',
  'rhomboid major',
  'serratus anterior',
  'sternocleidomastoid',
  'longissimus thoracis',
  'iliocostalis lumborum',
  'external oblique',
  'rectus abdominis',
]);
function fixShoulderWeights<T extends { skinIndex: Uint8Array; skinWeight: Uint8Array; part: Uint8Array; pos: Float32Array }>(ms: T): T {
  const jn: string[] = M.joints.map((j) => j.name);
  const chest = jn.indexOf('chest');
  const clavs = new Set([jn.indexOf('clavicleR'), jn.indexOf('clavicleL')]);
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const armOf = new Map<number, number>();
  for (const S of ['R', 'L'] as const) for (const b of ['shoulder', 'elbow', 'wrist', 'fingers']) armOf.set(jn.indexOf(`${b}${S}`), jn.indexOf(`clavicle${S}`));
  const noArm = new Set(MM.parts.map((p, i) => (NO_ARM.has(p.name) ? i : -1)).filter((i) => i >= 0));
  const si = new Uint8Array(ms.skinIndex);
  const sw = new Uint8Array(ms.skinWeight);
  // Deltamuskel nach Lage binden: Ursprung (Schlüsselbein, Schulterhöhe, Schulterblattgräte) bleibt am Schultergürtel,
  // nur der Teil entlang des Oberarms folgt dem Arm – sonst schwingt der Ursprung beim Armheben als „Klappe“ hoch
  const delt = new Set(MM.parts.map((p, i) => (p.name.startsWith('deltoid') ? i : -1)).filter((i) => i >= 0));
  // Hilfsgelenke hängen hinter den Gelenken aus human.json im Skelett (R, dann L)
  const iHalf = { R: M.joints.length, L: M.joints.length + 1 };
  const jp = (name: string) => M.joints.find((j) => j.name === name)!.pos;
  for (const S of ['R', 'L'] as const) {
    const sh = jp(`shoulder${S}`);
    const el = jp(`elbow${S}`);
    const ax = [el[0] - sh[0], el[1] - sh[1], el[2] - sh[2]];
    const len = Math.hypot(ax[0], ax[1], ax[2]);
    const iArm = jn.indexOf(`shoulder${S}`);
    const iCl = jn.indexOf(`clavicle${S}`);
    for (let v = 0; v < ms.part.length; v++) {
      if (!delt.has(ms.part[v])) continue;
      const x = ms.pos[v * 3];
      if ((S === 'R') !== x < 0) continue;
      const t = ((x - sh[0]) * ax[0] + (ms.pos[v * 3 + 1] - sh[1]) * ax[1] + (ms.pos[v * 3 + 2] - sh[2]) * ax[2]) / len;
      // drei Zonen: Ansatz am Oberarm → Arm; Kappe über dem Oberarmkopf → Hilfsgelenk (halbe Drehung);
      // Ursprung zur Körpermitte hin (Schlüsselbein, Schulterblattgräte) → Schultergürtel
      const medial = (sh[0] - x) * (S === 'R' ? -1 : 1);
      const wArm = smooth(0.02, 0.09, t);
      const wCl = (1 - wArm) * smooth(0.035, 0.08, medial);
      const a = Math.round(255 * wArm);
      const c = Math.round(255 * wCl);
      si.set([iArm, iCl, iHalf[S], 0], v * 4);
      sw.set([a, c, 255 - a - c, 0], v * 4);
    }
  }
  for (let v = 0; v < ms.part.length; v++) {
    if (!noArm.has(ms.part[v])) continue;
    for (let c = 0; c < 4; c++) {
      const cl = armOf.get(si[v * 4 + c]);
      if (cl === undefined || sw[v * 4 + c] === 0) continue;
      // gleiche Gelenk-ID schon vorhanden? dann dort aufaddieren
      const same = [0, 1, 2, 3].find((d) => d !== c && si[v * 4 + d] === cl && sw[v * 4 + d] > 0);
      if (same !== undefined) {
        sw[v * 4 + same] += sw[v * 4 + c];
        sw[v * 4 + c] = 0;
      } else si[v * 4 + c] = cl;
    }
    // Schlüsselbein-Anteil nur seitlich (Richtung Schulterhöhe); zur Halsmitte hin bleibt der Muskel am Brustkorb
    const keep = smooth(0.07, 0.17, Math.abs(ms.pos[v * 3]));
    for (let c = 0; c < 4; c++) {
      if (!clavs.has(si[v * 4 + c]) || sw[v * 4 + c] === 0) continue;
      const moved = Math.round(sw[v * 4 + c] * (1 - keep));
      if (!moved) continue;
      sw[v * 4 + c] -= moved;
      const tgt = [0, 1, 2, 3].find((d) => si[v * 4 + d] === chest && sw[v * 4 + d] > 0) ?? [0, 1, 2, 3].find((d) => sw[v * 4 + d] === 0);
      if (tgt === undefined) sw[v * 4 + c] += moved;
      else {
        si[v * 4 + tgt] = chest;
        sw[v * 4 + tgt] += moved;
      }
    }
  }
  return { ...ms, skinIndex: si, skinWeight: sw };
}

/** `buffer` nur für Tests/Skripte (sonst wird human.bin geladen) */
// ---------- Hals und Schultergürtel nach der Anatomie ----------
// Maße der Bindpose (m): Hals ~12 cm breit, ~11 cm tief, Mitte vor der Wirbelsäule; Drosselgrube ~1,45 m hoch.
const ramp = (a: number, b: number, v: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
/** Halsmitte (x = 0, z) in Höhe y – der Hals neigt sich nach vorne zum Kinn */
const neckZ = (y: number) => 0.03 + (y - 1.5) * 0.12;

/**
 * Wo die Haut trotz Muskeldaten außen bleibt (0 = Unterlage, 1 = volle Haut):
 *  - Hals: ein voller Körper (Wirbelsäule, Kehlkopf, tiefe Halsmuskeln), auf dem Kopfwender und oberer Trapezius liegen
 *  - Brustbein: liegt direkt unter der Haut zwischen den Brustmuskeln (flache Rinne statt schwarzer Spalt)
 */
function openSkin(x: number, y: number, z: number) {
  const r = Math.hypot(x / 1.1, z - neckZ(y));
  const neck = ramp(1.445, 1.48, y) * (1 - ramp(0.066, 0.09, r));
  const sternum = z > 0 ? 0.55 * ramp(1.2, 1.25, y) * (1 - ramp(1.41, 1.445, y)) * (1 - ramp(0.012, 0.03, Math.abs(x))) : 0;
  // Handgelenk: Sehnen unter dünner Haut – die Unterarmmuskeln enden vorher, die Haut bleibt außen
  const wrist = Math.max(...WRISTS.map((w) => 1 - ramp(0.045, 0.075, Math.hypot(x - w[0], y - w[1], z - w[2]))));
  return Math.max(neck, sternum, wrist);
}
const WRISTS = (['wristR', 'wristL'] as const).map((n) => M.joints.find((j) => j.name === n)!.pos);
/** Rumpfhaut zwischen den Muskeln (Leiste, Flanken): Faszie im Muskelton statt grauer Haut */
const trunkFascia = (x: number, y: number) => ramp(0.78, 0.84, y) * (1 - ramp(1.42, 1.46, y)) * (1 - ramp(0.2, 0.24, Math.abs(x)));

/** Schulterhöhe: der Trapezius deckt sie bis zum Schulterdach – die Haut darunter liegt innen (keine Hautbuckel) */
const shoulderCap = (x: number, y: number) => ramp(0.085, 0.1, Math.abs(x)) * (1 - ramp(0.17, 0.2, Math.abs(x))) * ramp(1.4, 1.43, y) * (1 - ramp(1.49, 1.51, y));

/**
 * Kopfwender (M. sternocleidomastoideus): zieht vom Warzenfortsatz hinter dem Ohr schräg nach vorne unten zum
 * Brustbein-Schlüsselbein-Gelenk – zusammen bilden beide das V am Hals. Das Modellteil war ein dünner, fast senkrechter
 * Streifen, der vom Hals abstand; er wird stattdessen als Wulst auf der Halshaut geformt. Rückgabe: Stärke 0..1.
 */
function scmBand(x: number, y: number, z: number) {
  const sx = Math.sign(x) || 1;
  const A = [0.052 * sx, 1.575, 0.0]; // Warzenfortsatz
  const B = [0.02 * sx, 1.452, 0.08]; // Brustbein-/Schlüsselbeinansatz
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  const t = Math.min(1, Math.max(0, ((x - A[0]) * d[0] + (y - A[1]) * d[1] + (z - A[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
  const dist = Math.hypot(x - A[0] - t * d[0], y - A[1] - t * d[1], z - A[2] - t * d[2]);
  // breiter Bauch in der Mitte, schmale Sehnen an beiden Enden
  const half = 0.009 + 0.006 * Math.sin(Math.PI * t);
  return 1 - ramp(half * 0.6, half, dist);
}

/** Halshaut formen: Kopfwender als Wulst nach außen (Kopie der Positionen, der Puffer bleibt unverändert) */
function sculptNeck(pos: Float32Array, open: Float32Array) {
  const out = Float32Array.from(pos);
  for (let i = 0; i < open.length; i++) {
    if (open[i] <= 0) continue;
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    const k = scmBand(x, y, z) * open[i] * 0.007;
    if (k <= 0) continue;
    const dx = x;
    const dz = z - neckZ(y);
    const r = Math.hypot(dx, dz) || 1;
    out[i * 3] += (dx / r) * k;
    out[i * 3 + 2] += (dz / r) * k;
  }
  return out;
}

/**
 * Oberer Trapezius liegt dem Nacken an (Hinterhaupt → Schulterdach). Seine Oberkante stand als Zacken ab: Punkte,
 * die in ihrer Richtung weiter als die Haut (+ Muskeldicke) von der Halsmitte entfernt sind, werden darauf gezogen.
 */
function hugNeck(skinPos: Float32Array, open: Float32Array, ms: { pos: Float32Array; part: Uint8Array }) {
  const TRAP = MM.parts.findIndex((p) => p.name === 'trapezius (descending)');
  const Y0 = 1.47;
  const STEP = 0.01;
  const N = 14;
  const SECT = 12;
  const rad = new Float64Array(N * SECT);
  const slice = (y: number) => Math.round((y - Y0) / STEP);
  const sector = (dx: number, dz: number) => Math.floor(((Math.atan2(dz, dx) / (2 * Math.PI) + 1) % 1) * SECT) % SECT;
  for (let i = 0; i < open.length; i++) {
    const y = skinPos[i * 3 + 1];
    const k = slice(y);
    if (open[i] < 0.9 || k < 0 || k >= N) continue;
    const dx = skinPos[i * 3];
    const dz = skinPos[i * 3 + 2] - neckZ(y);
    const j = k * SECT + sector(dx, dz);
    rad[j] = Math.max(rad[j], Math.hypot(dx, dz));
  }
  const pos = Float32Array.from(ms.pos);
  for (let v = 0; v < ms.part.length; v++) {
    if (ms.part[v] !== TRAP) continue;
    const y = pos[v * 3 + 1];
    const k = slice(y);
    if (k < 0 || k >= N) continue;
    const dx = pos[v * 3];
    const dz = pos[v * 3 + 2] - neckZ(y);
    const s0 = sector(dx, dz);
    // Nachbarsektoren mitnehmen (die Haut ist am Hals grob aufgelöst)
    const skin = Math.max(rad[k * SECT + s0], rad[k * SECT + ((s0 + 1) % SECT)], rad[k * SECT + ((s0 + SECT - 1) % SECT)]);
    if (!skin) continue;
    const r = Math.hypot(dx, dz);
    const max = skin + 0.005;
    if (r <= max) continue;
    const f = 1 + (max / r - 1) * ramp(Y0, Y0 + 0.03, y);
    pos[v * 3] = dx * f;
    pos[v * 3 + 2] = neckZ(y) + dz * f;
  }
  return pos;
}

export async function loadHuman(buffer?: ArrayBuffer, muscleBuffer?: ArrayBuffer): Promise<Body3D> {
  const look = LOOK;
  const s = sections(buffer ?? (await loadBuffer()));
  const ms0 = look.muscles ? muscleSections(muscleBuffer ?? (await loadMuscleBuffer())) : null;
  const ms = ms0 && !(globalThis as { HT_NOFIX?: boolean }).HT_NOFIX ? fixShoulderWeights(ms0) : ms0;
  const g = new THREE.BufferGeometry();
  const P = s.pos;
  const open = ms ? Float32Array.from({ length: M.vertices }, (_, i) => openSkin(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])) : new Float32Array(M.vertices);
  const skinPos = ms ? sculptNeck(P, open) : P;
  g.setAttribute('position', new THREE.BufferAttribute(skinPos, 3));
  g.setIndex(new THREE.BufferAttribute(s.index, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(s.skinIndex), 4));
  g.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute(
      Array.from(s.skinWeight, (w) => w / 255),
      4,
    ),
  );
  g.computeVertexNormals();
  g.setAttribute('muscle', new THREE.BufferAttribute(new Float32Array(Array.from(s.strength, (v) => v / 255)), 1));
  g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(Array.from(s.edge, (v) => v / 255)), 1));
  // 0 = inaktiv, 0,6 = hilft mit, 1 = Zielmuskel (steuert, wie deutlich die Fasern gezeichnet werden)
  const roles = new Float32Array(M.vertices);
  g.setAttribute('role', new THREE.BufferAttribute(roles, 1));
  g.setAttribute('fiber', new THREE.BufferAttribute(new Float32Array(Array.from(s.fiber, (v) => v / 32767)), 2));
  const colors = new Float32Array(M.vertices * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // Skelett
  const root = new THREE.Group();
  const joints = {} as Record<JointName, THREE.Bone>;
  const bones: THREE.Bone[] = [];
  const rest: Body3D['rest'] = {};
  const parentOf: Body3D['parentOf'] = {};
  for (const j of M.joints) {
    const b = new THREE.Bone();
    b.name = j.name;
    b.rotation.order = 'XZY';
    const pos = v3(j.pos);
    if (j.parent) {
      b.position.copy(pos.clone().sub(v3(M.joints.find((p) => p.name === j.parent)!.pos)));
      joints[j.parent].add(b);
      parentOf[j.name] = j.parent;
    } else {
      b.position.copy(pos);
      root.add(b);
    }
    if (j.end) rest[j.name] = new THREE.Quaternion().setFromUnitVectors(v3(j.end).sub(pos).normalize(), DOWN);
    joints[j.name] = b;
    bones.push(b);
  }
  // Hand folgt dem Unterarm ohne eigene Verdrehung
  for (const S of ['R', 'L'] as const) rest[`wrist${S}`] = rest[`elbow${S}`]!.clone();
  // Hilfsgelenk für den Deltamuskel: sitzt im Schultergelenk und macht die halbe Armdrehung mit
  // (Kappe über dem Oberarmkopf bleibt zwischen Schultergürtel und Arm – kein Einknicken, kein Eintauchen)
  const delt = {} as Record<Side, THREE.Bone>;
  for (const S of ['R', 'L'] as const) {
    const h = new THREE.Bone();
    h.name = `delt${S}`;
    h.position.copy(joints[`shoulder${S}`].position);
    joints[`clavicle${S}`].add(h);
    delt[S] = h;
    bones.push(h);
  }

  // Füße: Haut in voller Größe (die Sehnen darüber werden unten am Knöchel abgeschnitten), zum Unterschenkel weich überblenden
  const footFade = (y: number) => Math.min(1, Math.max(0, (y - FOOT_TOP) / 0.05));
  const cover = ms
    ? Float32Array.from(ms.cover, (v, i) => Math.max((v / 255) * footFade(P[i * 3 + 1]) * (1 - open[i]), 0.85 * shoulderCap(P[i * 3], P[i * 3 + 1])))
    : new Float32Array(M.vertices);
  g.setAttribute('cover', new THREE.BufferAttribute(cover, 1));
  // Mit echten Muskeln: Haut nur noch als Unterlage (Kopf, Hände, Füße, Gelenke), unter den Muskeln nach innen versetzt
  const skinLook: Look = ms ? { ...look, fiberIdle: 0, fiberActive: 0, edge: 0, bulge: 0, groove: 0, bump: 0, idleMix: 0, glow: 0 } : look;
  const mat = muscleMaterial(skinLook, ms ? 0.035 : 0);
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  if ((globalThis as { HT_NOSKIN?: boolean }).HT_NOSKIN) mesh.visible = false;

  // ---------- echte Muskelkörper ----------
  let muscleRoles: ((primary: Highlight[], secondary: Highlight[]) => void) | null = null;
  if (ms && look.muscles) {
    const mg = new THREE.BufferGeometry();
    const n = MM.vertices;
    mg.setAttribute('position', new THREE.BufferAttribute(hugNeck(P, open, ms), 3));
    // nur in der Entwicklung: nur Muskeln zeigen, deren Name passt (Fehlersuche)
    const only = (globalThis as { HT_ONLY?: string }).HT_ONLY;
    if (only) {
      const re = new RegExp(only);
      const keep = MM.parts.map((p) => re.test(p.name));
      const idx = Array.from(ms.index).filter((_, i, a) => keep[ms.part[a[i - (i % 3)]]]);
      mg.setIndex(idx);
    } else {
      // Sehnen auf dem Fußrücken (Schienbein-/Zehenstrecker) nicht zeichnen – sie ragten als „Krallen“ über die Zehen
      const tri = ms.index;
      const keep: number[] = [];
      // Kopfwender wird auf der Halshaut geformt (sculptNeck), das Modellteil entfällt
      const scm = MM.parts.findIndex((p) => p.name === 'sternocleidomastoid');
      const trap = MM.parts.findIndex((p) => p.name === 'trapezius (descending)');
      for (let i = 0; i < tri.length; i += 3) {
        if (ms.part[tri[i]] === scm) continue;
        // Trapezius setzt am Hinterhauptshöcker an – darüber nur ausgefranste Kanten
        if (ms.part[tri[i]] === trap && Math.min(ms.pos[tri[i] * 3 + 1], ms.pos[tri[i + 1] * 3 + 1], ms.pos[tri[i + 2] * 3 + 1]) > 1.565) continue;
        const low = Math.min(ms.pos[tri[i] * 3 + 1], ms.pos[tri[i + 1] * 3 + 1], ms.pos[tri[i + 2] * 3 + 1]);
        if (low >= FOOT_TOP - 0.02) keep.push(tri[i], tri[i + 1], tri[i + 2]);
      }
      mg.setIndex(keep);
    }
    mg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(ms.skinIndex), 4));
    mg.setAttribute(
      'skinWeight',
      new THREE.Float32BufferAttribute(
        Array.from(ms.skinWeight, (w) => w / 255),
        4,
      ),
    );
    mg.computeVertexNormals();
    mg.setAttribute('muscle', new THREE.BufferAttribute(new Float32Array(Array.from(ms.tendon, (v) => 1 - v / 255)), 1));
    mg.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(n), 1));
    mg.setAttribute('cover', new THREE.BufferAttribute(new Float32Array(n), 1));
    mg.setAttribute('fiber', new THREE.BufferAttribute(new Float32Array(Array.from(ms.fiber, (v) => v / 32767)), 2));
    const mRoles = new Float32Array(n);
    mg.setAttribute('role', new THREE.BufferAttribute(mRoles, 1));
    const mColors = new Float32Array(n * 3);
    mg.setAttribute('color', new THREE.BufferAttribute(mColors, 3));
    const mm = new THREE.SkinnedMesh(mg, muscleMaterial({ ...look, edge: 0, bulge: 0, groove: 0 }));
    mm.castShadow = true;
    mm.receiveShadow = true;
    mm.frustumCulled = false;
    root.add(mm);
    mm.bind(skeleton, mesh.bindMatrix);
    const L = look.muscles;
    muscleRoles = (primary, secondary) => {
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const name = M.regions[ms.region[i]] as Highlight;
        const tendon = ms.tendon[i] / 255;
        c.copy(L.idle);
        mRoles[i] = 0;
        if (primary.includes(name)) {
          c.copy(look.primary);
          mRoles[i] = 1;
        } else if (secondary.includes(name)) {
          c.copy(look.secondary);
          mRoles[i] = 0.6;
        }
        c.lerp(L.tendon, tendon * 0.85);
        mColors[i * 3] = c.r;
        mColors[i * 3 + 1] = c.g;
        mColors[i * 3 + 2] = c.b;
      }
      mg.attributes.color.needsUpdate = true;
      mg.attributes.role.needsUpdate = true;
    };
  }

  // Augen (dezent, damit das Gesicht nicht leer wirkt)
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.25 });
  const headPos = v3(M.joints.find((j) => j.name === 'head')!.pos);
  for (const e of [M.eyeR, M.eyeL]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 16, 12), eyeMat);
    eye.position.copy(v3(e).sub(headPos));
    joints.head.add(eye);
  }

  const knuckleAxis = { R: v3(M.knuckleAxisR), L: v3(M.knuckleAxisL) };
  const grip = {} as Record<Side, THREE.Object3D>;
  for (const S of ['R', 'L'] as const) {
    const o = new THREE.Object3D();
    // Mitte der Faust: ein Stück vom Fingergrundgelenk Richtung Fingerspitze; dreht mit den Fingern ein
    o.position.copy(
      v3(S === 'R' ? M.tipR : M.tipL)
        .sub(v3(M.joints.find((j) => j.name === `fingers${S}`)!.pos))
        .multiplyScalar(0.42),
    );
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), knuckleAxis[S]);
    joints[`fingers${S}`].add(o);
    grip[S] = o;
  }

  const setRoles = (primary: Highlight[], secondary: Highlight[]) => {
    muscleRoles?.(primary, secondary);
    const c = new THREE.Color();
    if (ms) {
      // Unter den Muskeln: dunkles Tiefengewebe (liest sich als Spalt), sonst Haut (Kopf, Hände, Füße)
      const deep = new THREE.Color(0x5e5251);
      for (let i = 0; i < M.vertices; i++) {
        c.copy(COLORS.skin).lerp(deep, Math.min(1, cover[i] * 1.4));
        // Hals im Muskelton: Kopfwender hell, tiefe Halsmuskeln dazwischen etwas dunkler
        if (open[i] > 0 && look.muscles) {
          c.lerp(look.muscles.idle, open[i] * 0.85);
          c.lerp(deep, open[i] * 0.22 * (1 - scmBand(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])));
        }
        // Schulterhöhe unter dem Trapezius im Muskelton (sonst ein dunkler „Schatten“ zwischen Hals und Schulter)
        const cap = shoulderCap(P[i * 3], P[i * 3 + 1]);
        if (cap > 0 && look.muscles) c.lerp(look.muscles.idle, cap * 0.8);
        const fascia = trunkFascia(P[i * 3], P[i * 3 + 1]) * (1 - cover[i]);
        if (fascia > 0 && look.muscles) c.lerp(look.muscles.idle, fascia * 0.75);
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      g.attributes.color.needsUpdate = true;
      return;
    }
    for (let i = 0; i < M.vertices; i++) {
      const name = M.regions[s.region[i]] as Highlight;
      const k = s.strength[i] / 255;
      c.copy(COLORS.skin);
      if (look.idleMuscle && (name as string) !== 'none') c.lerp(look.idleMuscle, k * look.idleMix);
      roles[i] = 0;
      if (primary.includes(name)) {
        c.lerp(look.primary, k);
        roles[i] = 1;
      } else if (secondary.includes(name)) {
        c.lerp(look.secondary, k * 0.9);
        roles[i] = 0.6;
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.attributes.color.needsUpdate = true;
    g.attributes.role.needsUpdate = true;
  };
  setRoles([], []);

  const y = (n: JointName) => M.joints.find((j) => j.name === n)!.pos[1];
  const bindPos = Object.fromEntries(M.joints.map((j) => [j.name, v3(j.pos)])) as Record<JointName, THREE.Vector3>;
  const length: Body3D['length'] = {};
  for (const S of ['R', 'L'] as const) {
    length[`shoulder${S}`] = bindPos[`shoulder${S}`].distanceTo(bindPos[`elbow${S}`]);
    length[`elbow${S}`] = bindPos[`elbow${S}`].distanceTo(bindPos[`wrist${S}`]);
    length[`hip${S}`] = bindPos[`hip${S}`].distanceTo(bindPos[`knee${S}`]);
    length[`knee${S}`] = bindPos[`knee${S}`].distanceTo(bindPos[`ankle${S}`]);
  }
  return { root, joints, grip, knuckleAxis, rest, parentOf, length, bindPos, bind: { ankleY: y('ankleR'), hipY: y('hipR') }, setRoles, delt };
}
