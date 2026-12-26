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

/** Öse mit Drehwirbel in der Mitte einer Kabelstange; das Kabel hängt bei y = CABLE_EYE */
export const CABLE_EYE = 0.062;
function cableEye(L: Look) {
  const g = new THREE.Group();
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.045, 24), L.clamp);
  collar.rotation.z = Math.PI / 2;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.01, 0.026, 16), L.steel);
  neck.position.y = 0.026;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.0038, 10, 24), L.steel);
  ring.position.y = CABLE_EYE - 0.013;
  g.add(collar, neck, ring);
  return g;
}
/** Gummigriff mit Wulst an beiden Enden, entlang x von 0 bis len */
function rubberSleeve(L: Look, len: number) {
  const r = 0.0185;
  const geo = lathe(
    [
      [0, 0],
      [r + 0.002, 0],
      [r + 0.003, 0.004],
      [r + 0.002, 0.009],
      [r, 0.013],
      [r, len - 0.013],
      [r + 0.002, len - 0.009],
      [r + 0.003, len - 0.004],
      [r + 0.001, len],
      [0, len],
    ],
    28,
  );
  geo.rotateZ(-Math.PI / 2);
  return new THREE.Mesh(geo, L.rubber);
}
/** Schaumstoffpolster um die Langhantel (Hip Thrust), mittig entlang x */
export function barPad(mats: Mats, r = BAR_PAD_R, len = 0.42) {
  const h = len / 2;
  const f = 0.012; // gerundete Kante
  const pts = [[0.015, -h], [r - f, -h], ...[1, 2, 3, 4, 5].map((i) => [r - f + f * Math.sin((i * Math.PI) / 10), -h + f - f * Math.cos((i * Math.PI) / 10)])];
  const outline = [...pts, ...pts.map(([x, y]) => [x, -y]).reverse()].map(([x, y]) => new THREE.Vector2(x, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(outline, 40).rotateZ(Math.PI / 2), mats.pad);
  return shadow(m);
}
export const BAR_PAD_R = 0.048;
/** Griff an Maschinen und Kabeln, entlang z und mittig: Gummi mit Wulst, Stahlkappen an den Enden */
export function rubberGrip(mats: Mats, len = 0.14) {
  const L = lookOf(mats);
  const g = new THREE.Group();
  const s = rubberSleeve(L, len);
  s.position.x = -len / 2;
  const caps = new THREE.Mesh(
    mergeGeometries([-1, 1].map((d) => new THREE.CylinderGeometry(0.0135, 0.0135, 0.006, 20).rotateZ(Math.PI / 2).translate((d * len) / 2, 0, 0))),
    L.steel,
  );
  g.add(s, caps);
  g.rotation.y = Math.PI / 2;
  const o = new THREE.Group();
  o.add(g);
  return shadow(o);
}
/** Latzugstange: ein durchgehendes Rohr, außen weich nach unten gebogen, Gummigriffe an den Enden, Öse in der Mitte */
export function latBar(mats: Mats) {
  const L = lookOf(mats);
  const g = new THREE.Group();
  const bend = 0.46;
  const a = THREE.MathUtils.degToRad(27);
  const out = 0.2;
  const path = new THREE.CurvePath<THREE.Vector3>();
  const at = (s: number, d: number) => new THREE.Vector3(s * (bend + Math.cos(a) * d), -Math.sin(a) * d, 0);
  const inner = (s: number) => new THREE.Vector3(s * (bend - 0.05), 0, 0);
  const corner = (s: number) => new THREE.Vector3(s * bend, 0, 0);
  path.add(new THREE.LineCurve3(at(-1, out), at(-1, 0.05)));
  path.add(new THREE.QuadraticBezierCurve3(at(-1, 0.05), corner(-1), inner(-1)));
  path.add(new THREE.LineCurve3(inner(-1), inner(1)));
  path.add(new THREE.QuadraticBezierCurve3(inner(1), corner(1), at(1, 0.05)));
  path.add(new THREE.LineCurve3(at(1, 0.05), at(1, out)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, 160, 0.0135, 16), L.steel));
  for (const s of [-1, 1]) {
    const grip = rubberSleeve(L, 0.145);
    grip.position.copy(at(s, out - 0.14));
    grip.rotation.z = s > 0 ? -a : Math.PI + a;
    g.add(grip);
  }
  g.add(cableEye(L));
  return shadow(g);
}
/** Gerade Kabelstange mit Gummigriffen (Hände etwa bei ±x) */
export function cableBar(mats: Mats, x = 0.2) {
  const L = lookOf(mats);
  const g = new THREE.Group();
  const half = Math.max(0.2, x + 0.085);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, half * 2, 20), L.steel);
  rod.rotation.z = Math.PI / 2;
  g.add(rod);
  const from = Math.max(0.045, x - 0.075);
  for (const s of [-1, 1]) {
    const grip = rubberSleeve(L, half - from + 0.004);
    grip.position.x = s * from;
    grip.rotation.z = s > 0 ? 0 : Math.PI;
    g.add(grip);
  }
  g.add(cableEye(L));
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
