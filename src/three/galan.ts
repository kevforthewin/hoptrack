/**
 * Probe: Muskelfigur „Ecorche“ von Galan (sketchfab.com/Galan, CC BY 4.0). Jeder Muskel ist ein eigener Körper,
 * daher folgt die Hervorhebung exakt der Muskelform. Geometrie liegt in unserer Bindpose mit unseren Gelenk-Gewichten
 * (Aufbereitung: Haltung angeglichen, Gewichte übertragen, Muskeln den Regionen zugeordnet).
 */
import * as THREE from 'three';
import type { Highlight } from '../domain/movement';
import { loadFile } from './loadFile';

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
  const lift = { value: new THREE.Vector2() };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.armLift = lift;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 role;\nattribute float tendon;\nattribute float tenHl;\nattribute float skinPart;\nattribute vec3 stretch;\nuniform vec2 armLift;\nvarying vec2 vRole;\nvarying float vTen;\nvarying float vTenHl;\nvarying float vSkin;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRole = role; vTen = tendon; vTenHl = tenHl; vSkin = skinPart;\ntransformed += stretch * (position.x < 0.0 ? armLift.x : armLift.y);',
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
  g.setAttribute('stretch', new THREE.BufferAttribute(stretchedArm(g, skeleton, region, regions), 3));
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.onBeforeRender = () => lift.value.set(armLift(skeleton, 'R'), armLift(skeleton, 'L'));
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

/**
 * Arm über Kopf: der Trizeps ist am Schulterblatt fest und wird gedehnt, also flacher – oben am meisten, am Ellenbogen gar nicht.
 * Ohne das behält sein oberes Ende den vollen Abstand zum Knochen und hängt als Beule unter der Achsel.
 * Ergebnis: Verschiebung je Ecke (Bindpose) bei ganz gehobenem Arm.
 */
function stretchedArm(g: THREE.BufferGeometry, skeleton: THREE.Skeleton, region: Uint8Array, regions: string[]) {
  const pos = g.attributes.position.array as Float32Array;
  const out = new Float32Array(pos.length);
  const triceps = regions.indexOf('triceps');
  const p = new THREE.Vector3();
  for (const S of ['R', 'L']) {
    const [o, e] = ['shoulder', 'elbow'].map((n) =>
      new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[skeleton.bones.findIndex((b) => b.name === n + S)].clone().invert()),
    );
    const len = o.distanceTo(e);
    const axis = e.sub(o).normalize();
    for (let v = 0; v < region.length; v++) {
      if (region[v] !== triceps) continue;
      p.fromArray(pos, v * 3);
      if (Math.sign(p.x) !== Math.sign(o.x)) continue;
      const t = p.sub(o).dot(axis);
      const flat = FLAT * (1 - THREE.MathUtils.smoothstep(t / len, 0, 0.75));
      p.addScaledVector(axis, -t)
        .multiplyScalar(-flat)
        .toArray(out, v * 3);
    }
  }
  return out;
}
const FLAT = 0.45;

/** wie weit der Oberarm gegenüber dem Brustkorb gehoben ist: 0 = hängt bis schräg nach vorn, 1 = über Kopf */
function armLift(skeleton: THREE.Skeleton, S: 'R' | 'L') {
  const bone = (n: string) => skeleton.getBoneByName(n)!;
  const at = (n: string, to: THREE.Vector3) => to.setFromMatrixPosition(bone(n).matrixWorld);
  const arm = at(`elbow${S}`, tmpA)
    .sub(at(`shoulder${S}`, tmpB))
    .normalize();
  const up = tmpB.set(0, 1, 0).transformDirection(bone('chest').matrixWorld);
  return THREE.MathUtils.smoothstep(THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(-arm.dot(up), -1, 1))), 50, 150);
}
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();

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
