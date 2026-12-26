/**
 * Probe: Muskelfigur „Ecorche“ von Galan (sketchfab.com/Galan, CC BY 4.0). Jeder Muskel ist ein eigener Körper,
 * daher folgt die Hervorhebung exakt der Muskelform. Geometrie liegt in unserer Bindpose mit unseren Gelenk-Gewichten
 * (Aufbereitung: Haltung angeglichen, Gewichte übertragen, Muskeln den Regionen zugeordnet).
 */
import * as THREE from 'three';
import type { Highlight } from '../domain/movement';
import { loadFile } from './loadFile';
import { overhead } from './rig';

interface Meta {
  /** Hände sind Teil der Figur (sonst kommen sie von der Hautfigur) */
  hands?: boolean;
  vertices: number;
  indices: number;
  lo: [number, number, number];
  hi: [number, number, number];
  sections: Record<string, [number, number]>;
}
const BASE = `${import.meta.env.BASE_URL}galan/`;
/** Muskelmasse relativ zur Vorlage */
const SLIM = 0.9;

export interface GalanLook {
  idle: THREE.Color;
  tendon: THREE.Color;
  skin: THREE.Color;
  primary: THREE.Color;
  secondary: THREE.Color;
}

export const loadGalanFiles = () => Promise.all([import('three/examples/jsm/libs/meshopt_decoder.module.js'), loadFile(`${BASE}galan.json`), loadFile(`${BASE}galan.mesh`)]);

export async function loadGalan(skeleton: THREE.Skeleton, parent: THREE.Object3D, regions: string[], look: GalanLook) {
  const [{ MeshoptDecoder }, json, buf] = await loadGalanFiles();
  const meta = JSON.parse(new TextDecoder().decode(json)) as Meta;
  await MeshoptDecoder.ready;
  const n = meta.vertices;
  // meshopt-kodierte Abschnitte (Positionen 16 bit quantisiert, Normalen 8 bit, Gewichte/Attribute je 4 Byte)
  const dec = (name: string, stride: number, count: number, kind: 'ATTRIBUTES' | 'TRIANGLES') => {
    const [o, l] = meta.sections[name];
    const out = new Uint8Array(count * stride);
    MeshoptDecoder.decodeGltfBuffer(out, count, stride, new Uint8Array(buf, o, l), kind, 'NONE');
    return out;
  };
  const q = new Uint16Array(dec('pos', 8, n, 'ATTRIBUTES').buffer);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) pos[i * 3 + c] = meta.lo[c] + (q[i * 4 + c] / 65535) * (meta.hi[c] - meta.lo[c]);
  const attr = dec('attr', 4, n, 'ATTRIBUTES');
  const region = new Uint8Array(n);
  const ten = new Uint8Array(n),
    tenHl = new Uint8Array(n),
    skinPart = new Uint8Array(n);
  for (let i = 0; i < n; i++) [region[i], ten[i], tenHl[i], skinPart[i]] = [attr[i * 4], attr[i * 4 + 1], attr[i * 4 + 2], attr[i * 4 + 3]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(dec('nor', 4, n, 'ATTRIBUTES').buffer), 4), 3, 0, true));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from(dec('si', 4, n, 'ATTRIBUTES')), 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(dec('sw', 4, n, 'ATTRIBUTES'), 4, true));
  bendableToes(g, skeleton);
  tuckArmMuscles(g, skeleton, region, regions);
  g.setAttribute('tendon', new THREE.BufferAttribute(ten, 1, true));
  g.setAttribute('tenHl', new THREE.BufferAttribute(tenHl, 1, true));
  g.setAttribute('skinPart', new THREE.BufferAttribute(skinPart, 1, false));
  const role = new Float32Array(n * 2); // x: Zielmuskel, y: hilft mit (getrennt, damit die Grenze scharf bleibt)
  g.setAttribute('role', new THREE.BufferAttribute(role, 2));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(dec('index', 4, meta.indices, 'TRIANGLES').buffer), 1));

  const f = (c: THREE.Color) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.0, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  const rig = armUniforms(skeleton);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, rig.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 role;\nattribute float tendon;\nattribute float tenHl;\nattribute float skinPart;\nattribute vec4 armpit;\nuniform vec4 pitR;\nuniform vec4 pitL;\nuniform vec2 armBone;\nvarying vec2 vRole;\nvarying float vTen;\nvarying float vTenHl;\nvarying float vSkin;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRole = role; vTen = tendon; vTenHl = tenHl; vSkin = skinPart;')
      .replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
if (armpit.w > 0.0) {
  bool isR = position.x < 0.0;
  vec4 pit = isR ? pitR : pitL;
  vec4 onArm = bindMatrixInverse * getBoneMatrix(isR ? armBone.x : armBone.y) * bindMatrix * vec4(position + armpit.xyz + pit.xyz * armpit.w, 1.0);
  transformed = mix(transformed, onArm.xyz, pit.w * min(1.0, armpit.w * 6.0));
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRole;\nvarying float vTen;\nvarying float vTenHl;\nvarying float vSkin;')
      .replace(
        '#include <color_fragment>',
        `vec3 base = mix(${f(look.idle)}, ${f(look.tendon)}, smoothstep(0.25, 0.75, vTen));
  float on = 1.0 - smoothstep(0.25, 0.75, vTenHl);
  base = mix(base, ${f(look.secondary)}, on * step(0.5, vRole.y));
  base = mix(base, ${f(look.primary)}, on * step(0.5, vRole.x));
  diffuseColor.rgb = mix(base, ${f(look.skin)}, step(0.5, vSkin));`,
      );
  };
  // Figur 10 % schlanker (die Vorlage ist sehr massig): jede Ecke rückt zur Achse ihrer Knochen –
  // Skelett, Griffe und Bewegungen bleiben, Kopf/Hände/Füße unverändert. ?slim=1 zeigt die Originalmasse.
  const slim = (globalThis as { HT_SLIM?: number }).HT_SLIM ?? SLIM;
  if (slim !== 1) slimToBones(g, skeleton, slim);
  g.setAttribute('armpit', new THREE.BufferAttribute(tricepsTop(g, skeleton, region, regions), 4));
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.onBeforeRender = rig.update;
  mesh.castShadow = true;
  // keine Eigenschatten: überlappende Muskelschichten warfen fleckige Streifen aufeinander
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  parent.add(mesh);
  mesh.bind(skeleton);

  const bindPos = g.attributes.position.array;
  /** `side`: nur diese Körperseite einfärben (einarmige/einbeinige Übungen); Bauch und unterer Rücken arbeiten immer beidseitig */
  const setRoles = (primary: Highlight[], secondary: Highlight[], side?: 'R' | 'L') => {
    const trunk = new Set(['abs', 'lowerBack'].map((h) => regions.indexOf(h)));
    const pr = new Set(primary.map((h) => regions.indexOf(h)));
    const se = new Set(secondary.map((h) => regions.indexOf(h)));
    for (let i = 0; i < n; i++) {
      const on = !side || trunk.has(region[i]) || bindPos[i * 3] < 0 === (side === 'R');
      role[i * 2] = on && pr.has(region[i]) ? 1 : 0;
      role[i * 2 + 1] = on && se.has(region[i]) ? 1 : 0;
    }
    g.attributes.role.needsUpdate = true;
  };
  return { mesh, setRoles, hands: !!meta.hands };
}

/** Fuß vor dem Ballen folgt dem Zehengelenk (die Gewichte der Vorlage kennen nur das Sprunggelenk) */
function bendableToes(g: THREE.BufferGeometry, skeleton: THREE.Skeleton) {
  const pos = g.attributes.position.array as Float32Array;
  const si = g.attributes.skinIndex.array as Uint16Array;
  const sw = g.attributes.skinWeight.array as Uint8Array;
  const at = (n: string) => skeleton.bones.findIndex((b) => b.name === n);
  for (const S of ['R', 'L']) {
    const ankle = at(`ankle${S}`);
    const toe = at(`toes${S}`);
    if (toe < 0) continue;
    const z0 = new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[toe].clone().invert()).z;
    for (let v = 0; v < pos.length / 3; v++) {
      const t = THREE.MathUtils.smoothstep(pos[v * 3 + 2], z0 - 0.03, z0 + 0.025);
      if (t <= 0) continue;
      for (let j = 0; j < 4; j++) {
        if (si[v * 4 + j] !== ankle || !sw[v * 4 + j]) continue;
        // Anteil des Sprunggelenks aufteilen; freier Platz = Eintrag ohne Gewicht (sonst ganz zuordnen)
        const free = [0, 1, 2, 3].find((c) => c !== j && !sw[v * 4 + c]);
        if (free === undefined) {
          if (t > 0.5) si[v * 4 + j] = toe;
          break;
        }
        const w = Math.round(sw[v * 4 + j] * t);
        sw[v * 4 + j] -= w;
        si[v * 4 + free] = toe;
        sw[v * 4 + free] = w;
        break;
      }
    }
  }
}

/**
 * Oberarmmuskeln enden am Schulterblatt, nicht am Oberarm: ihr oberes Ende folgt dem halb mitdrehenden Schultergelenk.
 * Sonst steht bei Armen über Kopf der Trizeps als offene Schnittkante vorne auf der Brust.
 */
function tuckArmMuscles(g: THREE.BufferGeometry, skeleton: THREE.Skeleton, region: Uint8Array, regions: string[]) {
  const pos = g.attributes.position.array as Float32Array;
  const si = g.attributes.skinIndex.array as Uint16Array;
  const sw = g.attributes.skinWeight.array as Uint8Array;
  const at = (n: string) => skeleton.bones.findIndex((b) => b.name === n);
  const bind = (i: number) => new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert());
  const arm = new Set(['triceps', 'biceps'].map((r) => regions.indexOf(r)));
  const p = new THREE.Vector3();
  for (const S of ['R', 'L']) {
    const shoulder = at(`shoulder${S}`);
    const delt = at(`delt${S}`);
    if (delt < 0) continue;
    const o = bind(shoulder);
    const axis = bind(at(`elbow${S}`))
      .sub(o)
      .normalize();
    for (let v = 0; v < pos.length / 3; v++) {
      if (!arm.has(region[v])) continue;
      p.fromArray(pos, v * 3);
      if (Math.sign(p.x) !== Math.sign(o.x)) continue;
      const keep = THREE.MathUtils.smoothstep(p.sub(o).dot(axis), TUCK[0], TUCK[1]);
      if (keep >= 1) continue;
      // alle Anteile auf Oberarm + Schultergelenk vereinen (Rumpfanteile zögen die Kante zurück auf die Brust)
      const w = Math.round(255 * keep);
      for (let j = 0; j < 4; j++) sw[v * 4 + j] = 0;
      si[v * 4] = shoulder;
      sw[v * 4] = w;
      si[v * 4 + 1] = delt;
      sw[v * 4 + 1] = 255 - w;
    }
  }
}
const TUCK = [-0.02, 0.1];

/** Achselhöhle vom Schultergelenk aus, im Brustkorb gemessen: [zur Körpermitte, hoch, vor] */
const PIT = [0.01, -0.1, 0];
/** Mitte des oberen Trizepsendes in der Bindpose, vom Schultergelenk aus: [zur Körpermitte, hoch, vor] */
const TOP = [0.045, -0.038, -0.076];
/** Abschnitt des Oberarms, über den der Trizeps zur Achsel einbiegt (Anteil der Länge) */
const BEND = [0, 0.6];
/** die spitz auslaufende Sehne oberhalb davon wird eingezogen, sonst sticht sie unter der Schulter heraus */
const END = 0.24;

/** Trizeps bei gehobenem Arm, je Ecke: xyz = Sehne einziehen, w = wie weit sie der Achsel folgt (1 = ganz, 0 = bleibt am Oberarm, −1 = kein Trizeps) */
function tricepsTop(g: THREE.BufferGeometry, skeleton: THREE.Skeleton, region: Uint8Array, regions: string[]) {
  const pos = g.attributes.position.array as Float32Array;
  const out = new Float32Array(region.length * 4).fill(-1);
  const triceps = regions.indexOf('triceps');
  const p = new THREE.Vector3();
  for (const S of ['R', 'L']) {
    const [o, e] = ['shoulder', 'elbow'].map((n) => bindAt(skeleton, n + S));
    const len = o.distanceTo(e);
    const axis = e.sub(o).normalize();
    const top = new THREE.Vector3(TOP[0] * -Math.sign(o.x), TOP[1], TOP[2]);
    for (let v = 0; v < region.length; v++) {
      if (region[v] !== triceps) continue;
      p.fromArray(pos, v * 3);
      if (Math.sign(p.x) !== Math.sign(o.x)) continue;
      const t = p.sub(o).dot(axis) / len;
      // Abstand zur Mitte des oberen Endes, quer zum Arm
      p.sub(top).addScaledVector(axis, -p.dot(axis));
      p.multiplyScalar(-0.7 * (1 - THREE.MathUtils.smoothstep(t, 0, END + 0.1)))
        .addScaledVector(axis, Math.max(0, END - t) * len * 0.9)
        .toArray(out, v * 4);
      out[v * 4 + 3] = 1 - THREE.MathUtils.smoothstep(t, BEND[0], BEND[1]);
    }
  }
  return out;
}
const bindAt = (skeleton: THREE.Skeleton, n: string) =>
  new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[skeleton.bones.findIndex((b) => b.name === n)].clone().invert());

/**
 * Arm über Kopf: der lange Kopf des Trizeps entspringt unter dem Schultergelenk und läuft aus der Achsel zum Ellenbogen.
 * Je höher der Arm, desto mehr folgt das obere Ende der Achsel – sonst steht es als spitze Beule außen am Arm.
 */
function armUniforms(skeleton: THREE.Skeleton) {
  const sides = (['R', 'L'] as const).map((S) => {
    const bone = (n: string) => skeleton.bones.find((b) => b.name === n)!;
    const m = S === 'R' ? 1 : -1;
    const shoulder = bone(`shoulder${S}`);
    return {
      shoulder,
      elbow: bone(`elbow${S}`),
      chest: bone('chest'),
      inverse: skeleton.boneInverses[skeleton.bones.indexOf(shoulder)],
      top: bindAt(skeleton, `shoulder${S}`).add(new THREE.Vector3(TOP[0] * m, TOP[1], TOP[2])),
      pit: new THREE.Vector3(PIT[0] * m, PIT[1], PIT[2]),
      out: new THREE.Vector4(),
    };
  });
  const to = new THREE.Vector3(),
    at = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    toBind = new THREE.Matrix4();
  const update = () => {
    for (const s of sides) {
      at.setFromMatrixPosition(s.shoulder.matrixWorld);
      at.add(to.copy(s.pit).applyQuaternion(s.chest.getWorldQuaternion(q)));
      // in die Bindpose des Oberarms zurückrechnen: dort wird verschoben
      at.applyMatrix4(toBind.multiplyMatrices(s.shoulder.matrixWorld, s.inverse).invert()).sub(s.top);
      s.out.set(at.x, at.y, at.z, overhead(s.chest, s.shoulder, s.elbow));
    }
  };
  const index = (S: string) => skeleton.bones.findIndex((b) => b.name === `shoulder${S}`);
  return { update, uniforms: { pitR: { value: sides[0].out }, pitL: { value: sides[1].out }, armBone: { value: new THREE.Vector2(index('R'), index('L')) } } };
}
/** Muskelmasse um den Faktor k (z. B. 0,85) zu den Knochenachsen ziehen */
function slimToBones(g: THREE.BufferGeometry, skeleton: THREE.Skeleton, k: number) {
  const bones = skeleton.bones;
  const bind = bones.map((_, i) => new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert()));
  const keep = (n: string) => /head|wrist|fingers|ankle|^f\d|thumb|toe/i.test(n);
  // Achse je Knochen: zum ersten Kind-Knochen (sonst nur der Punkt)
  const child = bones.map((b) => {
    const c = b.children.find((o) => (o as THREE.Bone).isBone);
    return c ? bones.indexOf(c as THREE.Bone) : -1;
  });
  const pos = g.attributes.position.array as Float32Array;
  const si = g.attributes.skinIndex.array as ArrayLike<number>;
  const sw = g.attributes.skinWeight.array as ArrayLike<number>;
  const p = new THREE.Vector3(),
    c = new THREE.Vector3(),
    q = new THREE.Vector3(),
    seg = new THREE.Line3();
  for (let v = 0; v < pos.length / 3; v++) {
    p.fromArray(pos, v * 3);
    c.set(0, 0, 0);
    let wsum = 0,
      kk = 0;
    for (let j = 0; j < 4; j++) {
      const w = sw[v * 4 + j] / 255;
      if (!w) continue;
      const b = si[v * 4 + j];
      if (child[b] >= 0) seg.set(bind[b], bind[child[b]]).closestPointToPoint(p, true, q);
      else q.copy(bind[b]);
      c.addScaledVector(q, w);
      kk += w * (keep(bones[b].name) ? 1 : k);
      wsum += w;
    }
    if (!wsum) continue;
    c.divideScalar(wsum);
    kk /= wsum;
    p.sub(c).multiplyScalar(kk).add(c);
    p.toArray(pos, v * 3);
  }
  g.attributes.position.needsUpdate = true;
}
