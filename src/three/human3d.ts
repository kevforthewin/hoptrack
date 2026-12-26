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
import handsMeta from '../assets/hands.json';
import binUrl from '../assets/human.bin?url';
import { loadFile } from './loadFile';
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
  /** Zehen (Gelenk am Ballen) */
  toes?: Record<Side, THREE.Bone>;
  /** Fingerglieder (Daumen = 1, Zeige- bis kleiner Finger = 2–5; Glied 1–3) mit Beugeachse – werden in applyP3 aus `fist` gebeugt */
  phalanges?: Record<Side, { bone: THREE.Bone; axis: THREE.Vector3; finger: number; k: number }[]>;
  setRoles: (primary: Highlight[], secondary: Highlight[], side?: 'R' | 'L') => void;
}

/** Höhe (m, Bindpose), unter der nur noch der Hautfuß gezeigt wird – knapp über dem Knöchel */
const FOOT_TOP = 0.1;

export const COLORS = {
  skin: new THREE.Color(0xb4b4bb),
  primary: new THREE.Color(0xff6a08),
  secondary: new THREE.Color(0xffb176),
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

const loadBuffer = () => loadFile(binUrl);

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
  /** Haut (Kopf, Hände, Füße), Tiefengewebe in den Fugen, Faszien/Sehnenplatten (Brustbein, Linea alba, Lendenfaszie) */
  skin?: THREE.Color;
  deep?: THREE.Color;
  fascia?: THREE.Color;
}
/**
 * Gewählter Look (nach der Anatomie-Tafel): echte Muskelkörper, inaktive Muskeln in warmem Grau, weiße Sehnen und
 * Faszien, Zielmuskel rot mit leichtem Leuchten, mithelfende Muskeln blau.
 * (Frühere Varianten – orange Zielmuskel, Atlas mit roten Muskeln u. a. – sind im Git-Verlauf.)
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
  primary: new THREE.Color(0xff6a08),
  secondary: new THREE.Color(0xffb176),
  glow: 0.12,
  muscles: { idle: new THREE.Color(0x968885), tendon: new THREE.Color(0xf6f3ee) },
  fascia: new THREE.Color(0xf2efea),
};
export const LOOKS: Record<string, Look> = { tafel: DEFAULT_LOOK };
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
varying vec3 vBind;
varying float vRole;
varying float vMuscle;
varying float vEdge;
varying vec2 vFiber;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vMuscle = muscle; vEdge = edge; vFiber = fiber; vRole = role; vBind = position;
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
varying vec3 vBind;
float gFib;
${look.fascia ? fasciaGLSL() : ''}`,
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
${
  look.fascia
    ? `  diffuseColor.rgb *= 1.0 - neckGroove(vBind);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${[look.fascia.r, look.fascia.g, look.fascia.b].map(f).join(', ')}), 0.9 * fasciaAt(vBind));`
    : ''
}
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
/** Drehung der Arme zwischen Skelett und Muskelfigur (Grad), gemessen an der Originalhaltung der Figur */
export const ARM_ROLL = 57;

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
  // Schlüsselbein: Knochen direkt unter der Haut – deckt die ausgefransten Ursprünge von Brust-, Delta- und Kapuzenmuskel ab
  const ax = Math.abs(x);
  const ct = Math.min(1, Math.max(0, (ax - 0.022) / 0.143));
  const cd = Math.abs(y - clavicleY(ax));
  const clav = ax < 0.175 && z > 0.07 * (1 - ct) - 0.015 ? 0.9 * (1 - ramp(0.012, 0.02, cd)) : 0;
  return Math.max(neck, sternum, wrist, clav);
}
/**
 * Handgröße: die MakeHuman-Hand hat Durchschnittsmaße (~20 cm bei 1,77 m). An Galans Kraftsportler-Unterarmen wirkt sie
 * damit schmächtig – Handgelenk so breit wie die Hand. Etwas größer passt sie zur Statur.
 */
const HAND_SCALE = 1.12;
/** Zehengrundgelenke relativ zum Sprunggelenk (y, z) – an der Figur gemessen */
export const TOE_JOINT: [number, number] = [-0.053, 0.13];
const bindPos0 = (n: JointName) => v3(M.joints.find((j) => j.name === n)!.pos);
const WRISTS = (['wristR', 'wristL'] as const).map((n) => M.joints.find((j) => j.name === n)!.pos);
/**
 * Sehnen, Faszien und Bänder, die beim Menschen weiß durchscheinen (Vorlage: Anatomie-Tafel) – pro Bildpunkt im Shader
 * aus der Bindpose-Position berechnet, damit die Linien scharf sind (Eckpunktfarben verschmierten sie):
 *  Rumpf: Brustbein, Linea alba, Rektusscheide mit drei Zwischensehnen (Sixpack), Leistenband („V“), Lendenfaszie (Raute)
 *  Beine/Arme: Iliotibialtrakt, Kniescheibe mit Quadrizepssehne und Kniescheibenband, Halte-Bänder an Hand- und Fußgelenk
 */
function fasciaGLSL() {
  const f = (n: number) => n.toFixed(4);
  const v = (p: number[]) => `vec3(${p.map(f).join(', ')})`;
  const J = (n: JointName) => M.joints.find((j) => j.name === n)!.pos;
  const limb = (['R', 'L'] as const)
    .map((S) => {
      const [hip, knee, ankle, shoulder, elbow, wrist] = (['hip', 'knee', 'ankle', 'shoulder', 'elbow', 'wrist'] as const).map((n) => J(`${n}${S}` as JointName));
      const side = Math.sign(hip[0]);
      return `
  if (p.x * ${f(side)} > 0.0) {
    // Iliotibialtrakt: Außenseite des Oberschenkels bis unters Knie
    float k = rampf(${f(hip[1])}, ${f(knee[1])}, p.y);
    vec2 ax = mix(vec2(${f(hip[0])}, ${f(hip[2])}), vec2(${f(knee[0])}, ${f(knee[2])}), k);
    float outv = (p.x - ax.x) * ${f(side)};
    float inThigh = rampf(${f(hip[1] - 0.04)}, ${f(hip[1] - 0.12)}, p.y) * (1.0 - rampf(${f(knee[1] + 0.02)}, ${f(knee[1] - 0.03)}, p.y));
    w = max(w, rampf(0.04, 0.05, outv) * (1.0 - rampf(0.016, 0.026, abs(p.z - ax.y))) * inThigh);
    // Kniescheibe, Quadrizepssehne und Kniescheibenband
    // (Die Kniescheibe sitzt am Modell etwas unter dem Gelenkpunkt der Haut: dort enden die Schenkelmuskeln vorne.)
    vec3 pat = ${v(knee)} + vec3(0.0, -0.012, 0.045);
    float fr = rampf(${f(knee[2] + 0.015)}, ${f(knee[2] + 0.035)}, p.z);
    float dx = abs(p.x - pat.x);
    w = max(w, fr * (1.0 - rampf(0.021, 0.028, length(vec2(dx, (p.y - pat.y) * 0.75)))));
    // Quadrizepssehne über und Kniescheibenband unter der Kniescheibe: schmal, nach oben breiter auslaufend
    float lig = mix(0.009, 0.016, rampf(pat.y, pat.y + 0.06, p.y));
    w = max(w, fr * (1.0 - rampf(lig, lig + 0.005, dx)) * rampf(pat.y - 0.08, pat.y - 0.06, p.y) * (1.0 - rampf(pat.y + 0.05, pat.y + 0.07, p.y)));
    // Halte-Bänder seitlich der Kniescheibe (innen und außen), leicht durchscheinend
    w = max(w, 0.4 * fr * rampf(0.018, 0.024, dx) * (1.0 - rampf(0.034, 0.042, dx)) * rampf(pat.y - 0.045, pat.y - 0.025, p.y) * (1.0 - rampf(pat.y + 0.01, pat.y + 0.03, p.y)));
    // Schienbein: liegt vorne innen direkt unter der Haut – heller Streifen vom Knie bis zum Innenknöchel
    float ks = rampf(${f(knee[1])}, ${f(ankle[1])}, p.y);
    vec2 sh = mix(vec2(${f(knee[0])}, ${f(knee[2])}), vec2(${f(ankle[0])}, ${f(ankle[2])}), ks);
    float tib = (p.x - sh.x) * ${f(side)} + 0.012;
    w = max(w, 0.7 * bandf(tib, mix(0.016, 0.01, ks)) * rampf(sh.y + 0.01, sh.y + 0.03, p.z) * rampf(${f(ankle[1] + 0.03)}, ${f(ankle[1] + 0.06)}, p.y) * (1.0 - rampf(${f(knee[1] - 0.09)}, ${f(knee[1] - 0.06)}, p.y)));
    w = max(w, fr * (1.0 - rampf(0.011, 0.016, dx)) * rampf(pat.y - 0.085, pat.y - 0.06, p.y) * (1.0 - rampf(pat.y + 0.06, pat.y + 0.085, p.y)));
    // Achillessehne: hinten vom Fersenbein bis zur Wade
    float back = rampf(${f(ankle[2] - 0.02)}, ${f(ankle[2] - 0.035)}, p.z);
    // nach oben breiter: geht in der Wadenmitte flächig in Zwillingswaden- und Schollenmuskel über (V-Form)
    float ah = rampf(${f(ankle[1])}, ${f(ankle[1] + 0.22)}, p.y);
    float acx = mix(${f(ankle[0])}, ${f(knee[0])}, ah * 0.5);
    float aw = mix(0.011, 0.034, ah * ah);
    w = max(w, back * (1.0 - rampf(aw, aw + 0.005, abs(p.x - acx))) * rampf(${f(ankle[1] - 0.04)}, ${f(ankle[1] - 0.02)}, p.y) * (1.0 - rampf(0.0, 0.02, p.y - ${f(ankle[1] + 0.25)} + 3.2 * abs(p.x - acx))));
    // Trizepssehne: breite Sehnenplatte hinten auf der unteren Oberarmhälfte, endet am Ellenbogen
    vec3 dU = normalize(${v(elbow)} - ${v(shoulder)});
    float tu = dot(p - ${v(shoulder)}, dU) / ${f(Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1], elbow[2] - shoulder[2]))};
    vec3 au = ${v(shoulder)} + dU * tu * ${f(Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1], elbow[2] - shoulder[2]))};
    vec3 nU = normalize(vec3(-dU.y, dU.x, 0.0));
    float tw2 = mix(0.012, 0.02, rampf(0.55, 0.85, tu));
    w = max(w, 0.85 * rampf(-0.012, -0.022, p.z - au.z) * (1.0 - rampf(tw2, tw2 + 0.006, abs(dot(p - au, nU)))) * rampf(0.5, 0.62, tu) * (1.0 - rampf(1.04, 1.08, tu)));
    // Kniekehle: Sehnen von Halbsehnen- und zweiköpfigem Schenkelmuskel links und rechts
    float kb = rampf(${f(knee[2] - 0.025)}, ${f(knee[2] - 0.045)}, p.z) * rampf(${f(knee[1] - 0.03)}, ${f(knee[1] + 0.0)}, p.y) * (1.0 - rampf(${f(knee[1] + 0.08)}, ${f(knee[1] + 0.12)}, p.y));
    w = max(w, 0.8 * kb * max(bandf(p.x - ${f(knee[0] + 0.038)}, 0.01), bandf(p.x - ${f(knee[0] - 0.038)}, 0.01)));
    // Gänsefuß: gemeinsame Sehnenplatte von Schneider-, Schlank- und Halbsehnenmuskel innen unter dem Knie
    vec2 pa = vec2((p.x - ${f(knee[0])}) * ${f(side)} + 0.03, p.y - ${f(knee[1] - 0.065)});
    w = max(w, 0.55 * (1.0 - rampf(0.012, 0.022, length(vec2(pa.x * 1.3, pa.y * 0.6)))) * rampf(${f(knee[2] - 0.01)}, ${f(knee[2] + 0.015)}, p.z));
    // Unterarm: am Ellenbogen die gemeinsamen Beuger-/Streckersehnen, im unteren Drittel die langen Sehnen zur Hand
    vec3 dF = normalize(${v(wrist)} - ${v(elbow)});
    float tf = dot(p - ${v(elbow)}, dF) / ${f(Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]))};
    float nearF = 1.0 - rampf(0.045, 0.06, length(p - ${v(elbow)} - dF * clamp(tf, 0.0, 1.0) * ${f(Math.hypot(wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]))}));
    w = max(w, 0.55 * nearF * rampf(0.6, 0.75, tf) * (1.0 - rampf(0.98, 1.02, tf)));
    w = max(w, 0.4 * nearF * rampf(-0.02, 0.02, tf) * (1.0 - rampf(0.08, 0.14, tf)));
    // Bizepssehne in der Ellenbeuge, mit der Sehnenplatte (Aponeurose) schräg nach innen
    w = max(w, 0.75 * rampf(0.012, 0.022, p.z - au.z) * (1.0 - rampf(0.006, 0.01, abs(dot(p - au, nU)))) * rampf(0.84, 0.9, tu) * (1.0 - rampf(1.02, 1.06, tu)));
    // Gemeinsame Streckersehne am äußeren Ellenbogenknorren
    w = max(w, 0.5 * (1.0 - rampf(0.012, 0.02, distance(p, ${v(elbow)} + vec3(${f(side * 0.025)}, -0.005, -0.005)))));
    // Halte-Bänder kurz über Hand- und Fußgelenk
    vec3 dA = normalize(${v(wrist)} - ${v(elbow)});
    vec3 cA = ${v(wrist)} - dA * 0.03;
    if (distance(p, cA) < 0.07) w = max(w, 0.75 * bandf(dot(p - cA, dA), 0.009));
    vec3 dL = normalize(${v(ankle)} - ${v(knee)});
    vec3 cL = ${v(ankle)} - dL * 0.045;
    if (distance(p, cL) < 0.08) w = max(w, 0.75 * bandf(dot(p - cL, dL), 0.011));
  }`;
    })
    .join('');
  return `
float rampf(float a, float b, float v) { return clamp((v - a) / (b - a), 0.0, 1.0); }
float bandf(float d, float w) { return 1.0 - rampf(w * 0.5, w, abs(d)); }
/** Kopfwender: Abstand zur Achse Warzenfortsatz → Brustbein (x = Lage 0..1, y = Abstand minus halbe Breite) */
vec2 scmAt(vec3 p) {
  float sx = p.x < 0.0 ? -1.0 : 1.0;
  vec3 A = vec3(0.052 * sx, 1.575, 0.0), B = vec3(0.02 * sx, 1.452, 0.08);
  float t = clamp(dot(p - A, B - A) / dot(B - A, B - A), 0.0, 1.0);
  float hw = 0.009 + 0.006 * sin(3.14159 * t);
  return vec2(t, length(p - A - t * (B - A)) - hw);
}
/** Muskelfugen am Hals (Ränder des Kopfwenders), 0..1 abdunkeln */
float neckGroove(vec3 p) {
  if (p.y < 1.44 || p.y > 1.6) return 0.0;
  vec2 s = scmAt(p);
  return 0.25 * bandf(s.y, 0.004) * rampf(0.3, 0.45, s.x) * (1.0 - rampf(0.8, 0.9, s.x));
}
float fasciaAt(vec3 p) {
  float ax = abs(p.x);
  float w = 0.0;
  if (p.y > 1.44 && p.y < 1.6) {
    vec2 s = scmAt(p);
    // Schlüsselbein: liegt direkt unter der Haut, vom Brustbein leicht S-förmig zum Schulterdach
    vec2 C0 = vec2(0.022, 1.428), C1 = vec2(0.165, 1.45);
    vec2 cq = vec2(abs(p.x), p.y);
    float ct = clamp(dot(cq - C0, C1 - C0) / dot(C1 - C0, C1 - C0), 0.0, 1.0);
    float cd = length(cq - C0 - ct * (C1 - C0));
    w = max(w, 0.65 * bandf(cd, 0.012) * rampf(0.0, 0.015, p.z - mix(0.07, 0.01, ct)));
    // Sehniger Ursprung des Kopfwenders am Brustbein (das V über der Drosselgrube)
    w = max(w, 0.7 * (1.0 - rampf(-0.006, -0.001, s.y)) * rampf(0.88, 0.95, s.x));
  }
  if (p.z > 0.0) {
    w = max(w, rampf(1.2, 1.25, p.y) * (1.0 - rampf(1.41, 1.445, p.y)) * (1.0 - rampf(0.012, 0.026, ax)));       // Brustbein
    // Linea alba: über dem Nabel breiter, darunter schmal
    float alba = mix(0.0035, 0.0075, rampf(1.0, 1.08, p.y));
    w = max(w, 0.85 * rampf(0.9, 0.95, p.y) * (1.0 - rampf(1.2, 1.25, p.y)) * (1.0 - rampf(alba, alba + 0.004, ax)));
    // Rektusscheide: gebogener Seitenrand, am Rippenbogen am breitesten, unten zum Schambein hin schmal
    float xs = 0.03 + 0.062 * sin(3.14159 * 0.5 * rampf(0.9, 1.08, p.y)) - 0.012 * rampf(1.12, 1.22, p.y);
    float inAbs = rampf(0.9, 0.93, p.y) * (1.0 - rampf(1.2, 1.23, p.y)) * rampf(0.0, 0.03, p.z);
    w = max(w, 0.7 * bandf(ax - xs, 0.006) * inAbs);
    // drei Zwischensehnen über dem Nabel: leicht gewellt, nach außen ansteigend
    float yy = p.y - 0.18 * ax * ax / 0.08 - 0.003 * sin(ax * 140.0);
    float iy = min(min(abs(yy - 1.195), abs(yy - 1.13)), abs(yy - 1.068));
    w = max(w, 0.6 * bandf(iy, 0.0055) * (1.0 - rampf(xs - 0.01, xs - 0.003, ax)) * inAbs);
    // Sehnenplatte des äußeren schrägen Bauchmuskels: neben der Rektusscheide, unten zur Leiste hin breiter
    float ob = mix(0.03, 0.008, rampf(0.93, 1.1, p.y));
    w = max(w, 0.45 * rampf(xs, xs + 0.004, ax) * (1.0 - rampf(xs + ob, xs + ob + 0.008, ax)) * rampf(0.92, 0.95, p.y) * (1.0 - rampf(1.08, 1.12, p.y)) * rampf(0.0, 0.03, p.z));
    vec2 A = vec2(0.125, 0.985), B = vec2(0.025, 0.9), q = vec2(ax, p.y);
    float t = clamp(dot(q - A, B - A) / dot(B - A, B - A), 0.0, 1.0);
    w = max(w, bandf(length(q - A - t * (B - A)), 0.011) * rampf(0.0, 0.03, p.z));                            // Leistenband
  } else if (p.z < -0.03) {
    // Sehnenspiegel des Kapuzenmuskels: Raute um den 7. Halswirbel
    float tw = max(0.0, 0.035 - abs(p.y - 1.425) * 0.75);
    if (tw > 0.002) w = max(w, 0.8 * (1.0 - rampf(tw * 0.6, tw + 0.003, ax)));
    // Lendenfaszie: Raute vom Kreuzbein bis zur unteren Brustwirbelsäule, am Beckenkamm am breitesten
    float lw = p.y < 1.0 ? max(0.0, 0.095 - (1.0 - p.y) * 0.9) : max(0.0, 0.095 - (p.y - 1.0) * 0.48);
    // Gesäßfaszie über dem mittleren Gesäßmuskel (oben außen)
    w = max(w, 0.4 * rampf(0.06, 0.09, ax) * (1.0 - rampf(0.15, 0.17, ax)) * rampf(0.93, 0.96, p.y) * (1.0 - rampf(1.0, 1.03, p.y)));
    w = max(w, (1.0 - rampf(lw * 0.75, lw + 0.004, ax)) * rampf(0.9, 0.94, p.y) * (1.0 - rampf(1.18, 1.2, p.y)));
  }${limb}
  return w;
}`;
}

/** Rumpfhaut zwischen den Muskeln (Leiste, Flanken): Faszie im Muskelton statt grauer Haut */
const trunkFascia = (x: number, y: number) => ramp(0.78, 0.84, y) * (1 - ramp(1.42, 1.46, y)) * (1 - ramp(0.2, 0.24, Math.abs(x)));

/** Schlüsselbeinlinie (Bindpose, an den Ursprüngen von Brust- und Deltamuskel gemessen): vom Brustbein (x 2 cm) zum Schulterdach (x 16,5 cm) leicht ansteigend */
const clavicleY = (ax: number) => {
  const ct = Math.min(1, Math.max(0, (ax - 0.022) / 0.143));
  return 1.428 + 0.022 * ct;
};
const aboveClavicle = (pos: Float32Array, v: number) => {
  const x = Math.abs(pos[v * 3]);
  const ct = Math.min(1, Math.max(0, (x - 0.022) / 0.143));
  return x < 0.17 && pos[v * 3 + 2] > 0.07 * (1 - ct) - 0.03 && pos[v * 3 + 1] > clavicleY(x) - 0.006;
};
const KNEES = (['kneeR', 'kneeL'] as const).map((n) => M.joints.find((j) => j.name === n)!.pos);
/** Kniegelenk (Bindpose): 1 im Gelenkbereich, nach außen weich auslaufend */
const kneeCap = (x: number, y: number, z: number) => Math.max(...KNEES.map((k) => 1 - ramp(0.045, 0.075, Math.hypot((x - k[0]) * 1.2, (y - k[1] + 0.02) * 0.8, z - k[2]))));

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
    // ab Höhe des Hinterhaupts knapp unter die Halshaut: die ausgefranste Oberkante bleibt verdeckt
    const max = skin + 0.005 - 0.01 * ramp(1.52, 1.55, y);
    if (r <= max) continue;
    const f = 1 + (max / r - 1) * ramp(Y0, Y0 + 0.03, y);
    pos[v * 3] = dx * f;
    pos[v * 3 + 2] = neckZ(y) + dz * f;
  }
  return pos;
}

export async function loadHuman(buffer?: ArrayBuffer, muscleBuffer?: ArrayBuffer): Promise<Body3D> {
  const look = LOOK;
  // Muskelfigur: „Ecorche“ von Galan (CC BY 4.0) – im Browser Standard; Tests/Skripte (mit `buffer`) und ?eco=old nutzen die Hautfigur mit BodyParts3D-Muskeln
  const eco = (globalThis as { HT_ECO?: string }).HT_ECO;
  const galan = eco ? eco === 'galan' : !buffer;
  // beide Dateien gleichzeitig holen (nacheinander dauert bei schwachem Netz doppelt so lang)
  const galanReady = galan ? import('./galan').then(async (g) => (await g.loadGalanFiles(), g)) : null;
  galanReady?.catch(() => {}); // Fehler kommt unten beim await an
  const s = sections(buffer ?? (await loadBuffer()));
  const ms0 = look.muscles && !galan ? muscleSections(muscleBuffer ?? (await loadMuscleBuffer())) : null;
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
    // Die Muskelfigur hängt mit gedrehten Armen am Skelett: ohne Ausgleich lägen Bizeps und Ellenbogen seitlich statt vorn und hinten
    if (/^(shoulder|elbow)[RL]$/.test(j.name))
      rest[j.name]!.premultiply(new THREE.Quaternion().setFromAxisAngle(DOWN, THREE.MathUtils.degToRad(j.name.endsWith('L') ? ARM_ROLL : -ARM_ROLL)));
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
  // Fingerglieder (MakeHuman-Skelett): jedes Glied beugt für sich – die Hand umgreift Stange und Griffe
  const H = handsMeta as { bones: { name: string; parent: string; pos: number[]; axis: number[]; finger: number; k: number }[]; verts: number[][] };
  const phalanges: NonNullable<Body3D['phalanges']> = { R: [], L: [] };
  const byName: Record<string, THREE.Bone> = {};
  for (const fb of H.bones) {
    const h = new THREE.Bone();
    h.name = fb.name;
    const parent = byName[fb.parent] ?? joints[fb.parent as JointName];
    const ppos = byName[fb.parent] ? v3(H.bones.find((x) => x.name === fb.parent)!.pos) : bindPos0(fb.parent as JointName);
    h.position.copy(v3(fb.pos).sub(ppos).multiplyScalar(HAND_SCALE));
    parent.add(h);
    byName[fb.name] = h;
    bones.push(h);
    phalanges[fb.name.endsWith('R') ? 'R' : 'L'].push({ bone: h, axis: v3(fb.axis), finger: fb.finger, k: fb.k });
  }
  // Zehen: Gelenk am Ballen, damit der Fuß auf dem Vorfuß stehen kann (Ausfallschritt, Liegestütz, Wadenheben).
  // Am Ende der Liste: die Gewichte der Netze verweisen per Nummer auf die Knochen davor
  const toes = {} as Record<Side, THREE.Bone>;
  for (const S of ['R', 'L'] as const) {
    const h = new THREE.Bone();
    h.name = `toes${S}`;
    h.position.set(0, TOE_JOINT[0], TOE_JOINT[1]);
    joints[`ankle${S}`].add(h);
    toes[S] = h;
    bones.push(h);
  }
  {
    // Hand vergrößern (um das Handgelenk, zum Unterarm hin weich auf 1 auslaufend – kein Absatz)
    const src = g.attributes.position.array as Float32Array;
    const pos = Float32Array.from(src);
    const d = new THREE.Vector3();
    for (const S of ['R', 'L'] as const) {
      const w = bindPos0(`wrist${S}`);
      const a = v3(H.bones.find((x) => x.name === `f31${S}`)!.pos)
        .sub(w)
        .normalize();
      for (const row of H.verts) {
        const i = row[0] * 3;
        if (pos[i] < 0 !== (S === 'R')) continue;
        d.set(pos[i] - w.x, pos[i + 1] - w.y, pos[i + 2] - w.z);
        d.multiplyScalar(1 + (HAND_SCALE - 1) * THREE.MathUtils.smoothstep(d.dot(a), 0, 0.04));
        pos[i] = w.x + d.x;
        pos[i + 1] = w.y + d.y;
        pos[i + 2] = w.z + d.z;
      }
      joints[`fingers${S}`].position.multiplyScalar(HAND_SCALE);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  }
  {
    const si = g.attributes.skinIndex.array as Uint16Array;
    const sw = g.attributes.skinWeight.array as Float32Array;
    for (const row of H.verts) {
      const v = row[0];
      for (let c = 0; c < 4; c++) {
        si[v * 4 + c] = row[1 + c * 2];
        sw[v * 4 + c] = row[2 + c * 2] / 255;
      }
    }
    smoothThumbWeights(
      si,
      sw,
      s.index,
      H.verts.map((r) => r[0]),
      new Set(H.bones.filter((x) => x.finger === 1).map((x) => bones.indexOf(byName[x.name]))),
    );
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
      const atClavicle = new Set(['pectoralis major (clavicular)', 'deltoid (anterior)', 'trapezius (descending)'].map((n) => MM.parts.findIndex((p) => p.name === n)));
      for (let i = 0; i < tri.length; i += 3) {
        if (ms.part[tri[i]] === scm) continue;
        // Trapezius setzt am Hinterhauptshöcker an – darüber nur ausgefranste Kanten
        if (ms.part[tri[i]] === trap && Math.min(ms.pos[tri[i] * 3 + 1], ms.pos[tri[i + 1] * 3 + 1], ms.pos[tri[i + 2] * 3 + 1]) > 1.565) continue;
        // Ursprünge am Schlüsselbein: die Zacken über der Knochenlinie entfallen, dort liegt das Schlüsselbein frei
        if (atClavicle.has(ms.part[tri[i]]) && [0, 1, 2].some((k) => aboveClavicle(ms.pos, tri[i + k]))) continue;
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
    // Griffpunkt: Ruhelage vor den Fingern; beim Greifen setzt applyP3 ihn in die Mitte der gebeugten Finger (rig.curlFingers)
    o.position.copy(
      v3(S === 'R' ? M.tipR : M.tipL)
        .sub(v3(M.joints.find((j) => j.name === `fingers${S}`)!.pos))
        .multiplyScalar(0.42 * HAND_SCALE),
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
      const deep = look.deep ?? new THREE.Color(0x5e5251);
      for (let i = 0; i < M.vertices; i++) {
        c.copy(look.skin ?? COLORS.skin).lerp(deep, Math.min(1, cover[i] * 1.4));
        // Hals im Muskelton: Kopfwender hell, tiefe Halsmuskeln dazwischen etwas dunkler
        if (open[i] > 0 && look.muscles) {
          c.lerp(look.muscles.idle, open[i] * 0.85);
          c.lerp(deep, open[i] * 0.22 * (1 - scmBand(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])));
        }
        // Schulterhöhe unter dem Trapezius im Muskelton (sonst ein dunkler „Schatten“ zwischen Hals und Schulter)
        // Knie: zwischen Kniescheibe, Bändern und Schienbeinkopf liegt kaum Muskel – Gelenkkapsel statt dunkler Lücke
        const kn = kneeCap(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
        if (kn > 0 && look.muscles) c.lerp(look.muscles.tendon, kn * 0.55);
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
  let roleFn: Body3D['setRoles'] = setRoles;
  // Hände bleiben von der Hautfigur (greifen sauber um Stange/Griff)
  const showOnlyHands = () => {
    const hands = (['R', 'L'] as const).map((S) => {
      const w = v3(M.joints.find((j) => j.name === `wrist${S}`)!.pos);
      return {
        S,
        w,
        d: w
          .clone()
          .sub(v3(M.joints.find((j) => j.name === `elbow${S}`)!.pos))
          .normalize(),
      };
    });
    const inHand = (v: number) =>
      hands.some(
        (h) =>
          Math.sign(P[v * 3]) === (h.S === 'R' ? -1 : 1) &&
          Math.hypot(P[v * 3] - h.w.x, P[v * 3 + 1] - h.w.y, P[v * 3 + 2] - h.w.z) < 0.25 &&
          (P[v * 3] - h.w.x) * h.d.x + (P[v * 3 + 1] - h.w.y) * h.d.y + (P[v * 3 + 2] - h.w.z) * h.d.z > -0.04,
      );
    const handTri: number[] = [];
    for (let i = 0; i < s.index.length; i += 3)
      if (inHand(s.index[i]) && inHand(s.index[i + 1]) && inHand(s.index[i + 2])) handTri.push(s.index[i], s.index[i + 1], s.index[i + 2]);
    g.setIndex(handTri);
    mesh.visible = true;
  };
  if (galanReady) {
    const { loadGalan } = await galanReady;
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== mesh) o.visible = false;
    });
    // Hände, Füße und Kopf in einem ruhigen Hautton (wie die Vorlage: dort sind sie nicht präpariert)
    const skinTone = new THREE.Color(0x9f9692);
    mesh.material = new THREE.MeshStandardMaterial({ color: skinTone, roughness: 0.62 });
    const gal = await loadGalan(skeleton, root, M.regions, {
      idle: look.muscles?.idle ?? new THREE.Color(0x968885),
      tendon: look.fascia ?? new THREE.Color(0xf2efea),
      skin: skinTone,
      primary: look.primary,
      secondary: look.secondary,
    });
    if (gal.hands) mesh.visible = false;
    else showOnlyHands();
    roleFn = (pr, se, side) => {
      setRoles([], []); // Hände der Hautfigur bleiben neutral
      gal.setRoles(pr, se, side);
    };
  }
  return { root, joints, grip, knuckleAxis, rest, parentOf, length, bindPos, bind: { ankleY: y('ankleR'), hipY: y('hipR') }, setRoles: roleFn, delt, toes, phalanges };
}

/**
 * Daumenballen/Schwimmhaut: Gewichte zwischen Handgelenk und Daumen glätten. Beim Umgreifen dreht das Sattelgelenk weit,
 * mit harten Gewichtsübergängen klappten dort einzelne Dreiecke um (heller Splitter auf dem Handrücken).
 */
function smoothThumbWeights(si: Uint16Array, sw: Float32Array, index: ArrayLike<number>, handVerts: number[], thumb: Set<number>) {
  const hand = new Set(handVerts);
  const nb = new Map<number, Set<number>>();
  for (let i = 0; i < index.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = index[i + k],
        c = index[i + ((k + 1) % 3)];
      if (!hand.has(a) || !hand.has(c)) continue;
      if (!nb.has(a)) nb.set(a, new Set());
      if (!nb.has(c)) nb.set(c, new Set());
      nb.get(a)!.add(c);
      nb.get(c)!.add(a);
    }
  const get = (v: number) => {
    const m = new Map<number, number>();
    for (let c = 0; c < 4; c++) if (sw[v * 4 + c] > 0) m.set(si[v * 4 + c], (m.get(si[v * 4 + c]) ?? 0) + sw[v * 4 + c]);
    return m;
  };
  const thumbW = (v: number) => [...get(v)].reduce((a, [bn, w]) => a + (thumb.has(bn) ? w : 0), 0);
  // nur der Übergang (teils Daumen, teils Rest), Daumen selbst und übrige Hand bleiben unverändert
  const zone = handVerts.filter((v) => {
    const t = thumbW(v);
    return t > 0.03 && t < 0.97;
  });
  for (let it = 0; it < SMOOTH_IT; it++) {
    const next = zone.map((v) => {
      const acc = get(v);
      const ns = [...(nb.get(v) ?? [])];
      for (const n of ns) for (const [bn, w] of get(n)) acc.set(bn, (acc.get(bn) ?? 0) + w);
      return [...acc].map(([bn, w]) => [bn, w / (ns.length + 1)] as [number, number]);
    });
    zone.forEach((v, i) => {
      const top = next[i].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = top.reduce((a, x) => a + x[1], 0);
      for (let c = 0; c < 4; c++) {
        si[v * 4 + c] = top[c]?.[0] ?? 0;
        sw[v * 4 + c] = top[c] ? top[c][1] / sum : 0;
      }
    });
  }
}
const SMOOTH_IT = 4;
