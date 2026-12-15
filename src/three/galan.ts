/**
 * Probe: Muskelfigur „Ecorche“ von Galan (sketchfab.com/Galan, CC BY 4.0). Jeder Muskel ist ein eigener Körper,
 * daher folgt die Hervorhebung exakt der Muskelform. Geometrie liegt in unserer Bindpose mit unseren Gelenk-Gewichten
 * (Aufbereitung: Haltung angeglichen, Gewichte übertragen, Muskeln den Regionen zugeordnet).
 */
import * as THREE from 'three';
import type { Highlight } from '../domain/movement';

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

export interface GalanLook {
  idle: THREE.Color;
  tendon: THREE.Color;
  skin: THREE.Color;
  primary: THREE.Color;
  secondary: THREE.Color;
}

export async function loadGalan(skeleton: THREE.Skeleton, parent: THREE.Object3D, regions: string[], look: GalanLook) {
  const [{ MeshoptDecoder }, meta, buf] = await Promise.all([
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
    fetch(`${BASE}galan.json`).then((r) => r.json() as Promise<Meta>),
    fetch(`${BASE}galan.mesh`).then((r) => r.arrayBuffer()),
  ]);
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
  g.setAttribute('tendon', new THREE.BufferAttribute(ten, 1, true));
  g.setAttribute('tenHl', new THREE.BufferAttribute(tenHl, 1, true));
  g.setAttribute('skinPart', new THREE.BufferAttribute(skinPart, 1, false));
  const role = new Float32Array(n * 2); // x: Zielmuskel, y: hilft mit (getrennt, damit die Grenze scharf bleibt)
  g.setAttribute('role', new THREE.BufferAttribute(role, 2));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(dec('index', 4, meta.indices, 'TRIANGLES').buffer), 1));

  const f = (c: THREE.Color) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.0, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 role;\nattribute float tendon;\nattribute float tenHl;\nattribute float skinPart;\nvarying vec2 vRole;\nvarying float vTen;\nvarying float vTenHl;\nvarying float vSkin;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRole = role; vTen = tendon; vTenHl = tenHl; vSkin = skinPart;');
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
  const mesh = new THREE.SkinnedMesh(g, mat);
  mesh.castShadow = true;
  // keine Eigenschatten: überlappende Muskelschichten warfen fleckige Streifen aufeinander
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  parent.add(mesh);
  mesh.bind(skeleton);

  const setRoles = (primary: Highlight[], secondary: Highlight[]) => {
    const pr = new Set(primary.map((h) => regions.indexOf(h)));
    const se = new Set(secondary.map((h) => regions.indexOf(h)));
    for (let i = 0; i < n; i++) {
      role[i * 2] = pr.has(region[i]) ? 1 : 0;
      role[i * 2 + 1] = se.has(region[i]) ? 1 : 0;
    }
    g.attributes.role.needsUpdate = true;
  };
  return { mesh, setRoles, hands: !!meta.hands };
}
