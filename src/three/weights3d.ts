/**
 * Freie Gewichte nach echten Maßen: Langhantel (28-mm-Griffstück mit Rändelung, Bund, drehbare Hülse), SZ-Stange,
 * Hantelscheiben mit Rand, Vertiefung und Stahlbuchse, Klemmverschluss und Sechskant-Kurzhantel.
 * Farblich bewusst neutral: Orange gehört den Muskeln.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shadow, type Mats } from './parts3d';

type P = [number, number];
const lathe = (pts: P[], seg = 48) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  );
/** Drehteil mit scharfen Kanten: jede Kante doppelt, damit die Fläche nicht rund schattiert wird */
const turned = (pts: P[], seg = 32) => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i + 1 < pts.length; i++) parts.push(lathe([pts[i], pts[i + 1]], seg));
  return mergeGeometries(parts);
};

/** Rändelung: feines Rautenmuster als Höhenkarte (ein kleines Bild, überall wiederverwendet) */
function knurlMap() {
  const n = 32;
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const a = Math.abs(((((x + y) % 8) + 8) % 8) - 4) / 4;
      const c = Math.abs(((((x - y) % 8) + 8) % 8) - 4) / 4;
      const v = Math.round(255 * Math.min(a, c));
      d.set([v, v, v, 255], (y * n + x) * 4);
    }
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 14);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
interface Look {
  steel: THREE.Material;
  knurl: THREE.Material;
  rubber: THREE.Material;
  clamp: THREE.Material;
}
const looks = new WeakMap<Mats, Look>();
function lookOf(m: Mats): Look {
  let l = looks.get(m);
  if (!l) {
    l = {
      steel: m.chrome,
      knurl: new THREE.MeshStandardMaterial({ color: 0x8e9198, roughness: 0.5, metalness: 0.85, bumpMap: knurlMap(), bumpScale: 0.6 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x2f3036, roughness: 0.62, metalness: 0.05 }),
      clamp: new THREE.MeshStandardMaterial({ color: 0x55585f, roughness: 0.4, metalness: 0.6 }),
    };
    looks.set(m, l);
  }
  return l;
}

/** Hantelscheibe (Achse = y, wie ein Zylinder): Gummi mit erhabenem Rand, vertieftem Spiegel und Stahlbuchse */
export function weightPlate(r: number, t: number, mats: Mats) {
  const L = lookOf(mats);
  const h = t / 2;
  const rim = Math.min(0.03, r * 0.16);
  const e = Math.min(0.007, t * 0.18);
  const dip = t * 0.2;
  const hub = Math.min(0.062, r * 0.42);
  const face: P[] = [
    [0.02, h - dip * 0.4],
    [hub, h - dip * 0.4],
    [hub + 0.006, h - dip],
    [r - rim - 0.01, h - dip],
    [r - rim, h],
    [r - e, h],
  ];
  const edge: P[] = [
    [r - e, h],
    [r - e * 0.3, h - e * 0.3],
    [r, h - e],
    [r, -h + e],
    [r - e * 0.3, -h + e * 0.3],
    [r - e, -h],
  ];
  const back = face.map(([x, y]): P => [x, -y]).reverse();
  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeGeometries([turned([...face], 56).toNonIndexed(), lathe(edge, 56).toNonIndexed(), turned(back, 56).toNonIndexed()]), L.rubber));
  // Seiten sind einzelne Flächen: von beiden Seiten sichtbar, sonst fehlt je nach Drehrichtung die Rückseite
  (g.children[0] as THREE.Mesh).material = L.rubber;
  L.rubber.side = THREE.DoubleSide;
  // Stahlbuchse in der Mitte
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, t * 0.86, 32), L.steel));
  return shadow(g);
}

/** Hülse mit Bund, Scheiben und Klemme entlang x ab `x0` nach außen (s = Seite) */
function loadedSleeve(mats: Mats, s: number, x0: number, len: number, plates: P[]) {
  const L = lookOf(mats);
  const g = new THREE.Group();
  const steel = turned([
    [0.014, 0],
    [0.036, 0],
    [0.036, 0.022],
    [0.025, 0.022],
    [0.025, len - 0.004],
    [0.021, len],
    [0.021, len - 0.006],
    [0, len - 0.006],
  ]);
  g.add(new THREE.Mesh(steel, L.steel));
  let y = 0.023;
  for (const [r, t] of plates) {
    const p = weightPlate(r, t, mats);
    p.position.y = y + t / 2;
    g.add(p);
    y += t + 0.002;
  }
  // Klemmverschluss: breiter Ring mit Hebel
  const ring = new THREE.Mesh(
    turned([
      [0.025, 0],
      [0.041, 0],
      [0.043, 0.004],
      [0.043, 0.026],
      [0.041, 0.03],
      [0.025, 0.03],
    ]),
    L.clamp,
  );
  ring.position.y = y + 0.001;
  g.add(ring);
  const lever = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.02, 0.05), L.clamp);
  lever.position.set(0.04, y + 0.016, 0.012);
  g.add(lever);
  // y-Achse des Drehteils nach außen legen
  g.rotation.z = -s * (Math.PI / 2);
  g.position.x = s * x0;
  return g;
}

export interface BarOpts {
  /** Radius der großen Scheibe */
  plate?: number;
  /** halber Abstand zwischen den Bünden (innen) */
  inner?: number;
}
/** Langhantel entlang x */
export function barbell(mats: Mats, { plate = 0.2, inner = 0.665 }: BarOpts = {}) {
  const L = lookOf(mats);
  const g = new THREE.Group();
  const R = 0.014;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(R, R, inner * 2, 24), L.steel);
  shaft.rotation.z = Math.PI / 2;
  g.add(shaft);
  // Rändelung mit glatten Markierungsringen (wie auf echten Stangen)
  const zones: P[] = [
    [0.1, 0.4],
    [0.408, inner - 0.03],
  ];
  const kn: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1])
    for (const [a, c] of zones) {
      const k = new THREE.CylinderGeometry(R + 0.0006, R + 0.0006, c - a, 24, 1, true);
      k.rotateZ(Math.PI / 2);
      k.translate((s * (a + c)) / 2, 0, 0);
      kn.push(k);
    }
  g.add(new THREE.Mesh(mergeGeometries(kn), L.knurl));
  for (const s of [-1, 1])
    g.add(
      loadedSleeve(mats, s, inner, 0.32, [
        [plate, 0.05],
        [plate * 0.76, 0.035],
      ]),
    );
  return shadow(g);
}

/** SZ-Stange entlang x: gewelltes Griffstück (y = Richtung der Welle), an den Händen gerade und auf der Achse */
export function ezBar(mats: Mats) {
  const L = lookOf(mats);
  const g = new THREE.Group();
  const half: P[] = [
    [0, 0.026],
    [0.045, 0.022],
    [0.1, 0.002],
    [0.15, 0],
    [0.23, 0],
    [0.27, 0.004],
    [0.31, 0.024],
    [0.345, 0.024],
    [0.385, 0.003],
    [0.42, 0],
  ];
  const pts = [
    ...half
      .slice(1)
      .map(([x, y]): P => [-x, y])
      .reverse(),
    ...half,
  ].map(([x, y]) => new THREE.Vector3(x, y, 0));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5), 120, 0.014, 16), L.steel));
  const kn = [-1, 1].map((s) => {
    const k = new THREE.CylinderGeometry(0.0146, 0.0146, 0.09, 20, 1, true);
    k.rotateZ(Math.PI / 2);
    return k.translate(s * 0.19, 0, 0);
  });
  g.add(new THREE.Mesh(mergeGeometries(kn), L.knurl));
  for (const s of [-1, 1])
    g.add(
      loadedSleeve(mats, s, 0.42, 0.18, [
        [0.135, 0.04],
        [0.105, 0.028],
      ]),
    );
  return shadow(g);
}

/** Beladene Hülse für andere Stangen (Trap Bar), entlang x nach außen */
export const sleeveWithPlates = (mats: Mats, s: number, x0: number, r: number) =>
  loadedSleeve(mats, s, x0, 0.3, [
    [r, 0.05],
    [r * 0.78, 0.035],
  ]);

/** Kurzhantel entlang z (Griffachse): Sechskant-Köpfe aus Gummi mit Fase, Griff leicht bauchig und gerändelt */
export function dumbbell(mats: Mats) {
  const L = lookOf(mats);
  const g = new THREE.Group();
  const grip = new THREE.Mesh(
    lathe(
      [
        [0.0145, -0.066],
        [0.0155, -0.04],
        [0.0165, 0],
        [0.0155, 0.04],
        [0.0145, 0.066],
      ],
      24,
    ),
    L.knurl,
  );
  grip.rotation.x = Math.PI / 2;
  g.add(grip);
  const R = 0.056;
  const head = turned(
    [
      [0, 0],
      [R * 0.8, 0],
      [R, 0.012],
      [R, 0.056],
      [R * 0.8, 0.068],
      [0, 0.068],
    ],
    6,
  ).toNonIndexed();
  head.computeVertexNormals();
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(head, L.rubber);
    h.rotation.x = (s * Math.PI) / 2;
    h.position.z = s * 0.066;
    g.add(h);
    // Stahlkragen am Griff und Stahlkern außen
    for (const [r, z, l] of [
      [0.021, 0.063, 0.008],
      [0.022, 0.134, 0.003],
    ]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 24), L.steel);
      c.rotation.x = Math.PI / 2;
      c.position.z = s * z;
      g.add(c);
    }
  }
  return shadow(g);
}
