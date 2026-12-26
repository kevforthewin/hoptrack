/**
 * Bausteine für realistischere Geräte: Stahlrohr-Rahmen, gepolsterte Kissen mit runden Kanten,
 * Gewichtsstapel-Turm (Steckgewichte, die sich mit der Bewegung heben) und Hebel mit Drehpunkt.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Mats {
  frame: THREE.Material;
  pad: THREE.Material;
  chrome: THREE.Material;
  plate: THREE.Material;
  accent: THREE.Material;
  base: THREE.Material;
  /** Naht am Polster, Gummirippen */
  seam: THREE.Material;
  /** Stahlseil */
  cable: THREE.Material;
  /** dunkles Display der Ausdauergeräte */
  screen: THREE.Material;
}

export function makeMats(): Mats {
  return {
    // Graphit-Rahmen mit Metallglanz – hebt sich vom dunklen Hintergrund ab
    frame: new THREE.MeshStandardMaterial({ color: 0x72767e, roughness: 0.34, metalness: 0.7 }),
    // Kunstleder: dunkel, leicht glänzend
    pad: new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.5, metalness: 0.05 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc4c6cc, roughness: 0.18, metalness: 0.95 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x3b3c42, roughness: 0.42, metalness: 0.55 }),
    // hell statt orange: Orange zeigt in der Ansicht nur Muskeln
    accent: new THREE.MeshStandardMaterial({ color: 0xc9ccd4, roughness: 0.4, metalness: 0.2 }),
    base: new THREE.MeshStandardMaterial({ color: 0x2a2b30, roughness: 0.7, metalness: 0.3 }),
    seam: new THREE.MeshStandardMaterial({ color: 0x4a4b53, roughness: 0.6, metalness: 0.05 }),
    cable: new THREE.MeshStandardMaterial({ color: 0xb4b7bf, roughness: 0.35, metalness: 0.55 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.15, metalness: 0.2 }),
  };
}

const XAX = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
type P = [number, number];
/** Drehteil um y aus (Radius, Höhe); jede Kante doppelt, damit Fasen scharf bleiben */
const turned = (pts: P[], seg = 32) => {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i + 1 < pts.length; i++)
    parts.push(
      new THREE.LatheGeometry(
        [pts[i], pts[i + 1]].map(([r, y]) => new THREE.Vector2(r, y)),
        seg,
      ),
    );
  return mergeGeometries(parts);
};

export function shadow<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return o;
}

/** Objekt so drehen, dass seine y-Achse von a nach c zeigt (x möglichst quer, also entlang der Weltachse x) */
export function orientAlong(m: THREE.Object3D, a: THREE.Vector3, c: THREE.Vector3, across: THREE.Vector3 = XAX) {
  const y = c.clone().sub(a).normalize();
  const x = across.clone().sub(y.clone().multiplyScalar(across.dot(y)));
  if (x.lengthSq() < 1e-6) x.set(0, 0, 1).sub(y.clone().multiplyScalar(y.z));
  x.normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  m.position.copy(a).add(c).multiplyScalar(0.5);
}

/** Vierkant-Stahlrohr von a nach c (fest) */
export function tube(a: THREE.Vector3, c: THREE.Vector3, mats: Mats, s = 0.055, mat: THREE.Material = mats.frame) {
  const len = Math.max(0.005, a.distanceTo(c));
  const m = new THREE.Mesh(new RoundedBoxGeometry(s, len + s * 0.6, s * 0.9, 2, s * 0.22), mat);
  orientAlong(m, a, c);
  return shadow(m);
}

/** Rundrohr von a nach c; Länge über die Skalierung, damit es sich in jedem Frame neu setzen lässt */
export function pipe(r: number, mat: THREE.Material, seg = 16) {
  return shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, seg), mat));
}
export function setPipe(m: THREE.Object3D, a: THREE.Vector3, c: THREE.Vector3) {
  const d = c.clone().sub(a);
  m.scale.set(1, Math.max(1e-4, d.length()), 1);
  m.position.copy(a).add(c).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
}

/** Naht rundum: dünner Keder in der Mitte der Dicke (dünnste Seite des Polsters) */
function piping(w: number, h: number, d: number, r: number, mats: Mats) {
  const t = 0.006;
  const o = 0.004;
  const m = Math.min(w, h, d);
  const size: [number, number, number] = m === h ? [w + o, t, d + o] : m === d ? [w + o, h + o, t] : [t, h + o, d + o];
  // runde Ecken passend zum Polster: flacher Rahmen aus vier Leisten mit Abrundung
  const [x, y] = m === h ? [size[0], size[2]] : m === d ? [size[0], size[1]] : [size[2], size[1]];
  const c = Math.min(r, x / 2, y / 2);
  const shape = new THREE.Shape();
  const [hx, hy] = [x / 2, y / 2];
  shape.moveTo(-hx + c, -hy).lineTo(hx - c, -hy).quadraticCurveTo(hx, -hy, hx, -hy + c).lineTo(hx, hy - c).quadraticCurveTo(hx, hy, hx - c, hy);
  shape.lineTo(-hx + c, hy).quadraticCurveTo(-hx, hy, -hx, hy - c).lineTo(-hx, -hy + c).quadraticCurveTo(-hx, -hy, -hx + c, -hy);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -t / 2);
  if (m === h) geo.rotateX(Math.PI / 2);
  else if (m !== d) geo.rotateY(Math.PI / 2);
  return new THREE.Mesh(geo, mats.seam);
}

/** Gepolstertes Kissen von a nach c (Länge), Breite quer (Weltachse x), Dicke senkrecht dazu */
export function cushion(a: THREE.Vector3, c: THREE.Vector3, width: number, thick: number, mats: Mats, across: THREE.Vector3 = XAX) {
  const len = Math.max(0.02, a.distanceTo(c));
  const r = Math.min(thick * 0.45, 0.03, width * 0.3);
  const m = new THREE.Mesh(new RoundedBoxGeometry(width, len, thick, 4, r), mats.pad);
  m.add(piping(width, len, thick, r, mats));
  orientAlong(m, a, c, across);
  return shadow(m);
}

/** Kissen als Quader mit Mittelpunkt (Sitzfläche usw.) */
export function padBox(w: number, h: number, d: number, pos: THREE.Vector3, mats: Mats) {
  const r = Math.min(h, w, d) * 0.4;
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mats.pad);
  if (Math.min(h, w, d) >= 0.045) m.add(piping(w, h, d, r, mats));
  m.position.copy(pos);
  return shadow(m);
}

/** Harter Block mit gefasten Kanten (Gehäuse, Sockel, Anschlag) */
export function block(w: number, h: number, d: number, pos: THREE.Vector3, mat: THREE.Material) {
  const m = shadow(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.014, Math.min(w, h, d) * 0.35)), mat));
  m.position.copy(pos);
  return m;
}

/** Trittplatte (Oberseite = +y): Metall mit runden Kanten und flachen Gummirippen quer, Mittelpunkt im Ursprung */
export function tread(w: number, t: number, d: number, mats: Mats) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, t, d, 2, Math.min(0.012, t * 0.35)), mats.base);
  const n = Math.max(2, Math.round((d - 0.05) / 0.045));
  const ribs = Array.from({ length: n }, (_, i) =>
    new THREE.BoxGeometry(w - 0.06, 0.003, 0.014).translate(0, t / 2 + 0.001, n === 1 ? 0 : -(d - 0.06) / 2 + (i * (d - 0.06)) / (n - 1)),
  );
  m.add(new THREE.Mesh(mergeGeometries(ribs), mats.pad));
  return shadow(m);
}

/** Polsterrolle quer (entlang x) mit Mittelpunkt c: runde Schaumkanten, Stahlkappen an den Enden */
export function roller(c: THREE.Vector3, len: number, r: number, mats: Mats) {
  const g = new THREE.Group();
  const h = len / 2;
  const e = Math.min(0.016, r * 0.32);
  const prof: P[] = [[0, -h]];
  for (let i = 0; i <= 5; i++) prof.push([r - e + Math.sin((i / 10) * Math.PI) * e, -h + e - Math.cos((i / 10) * Math.PI) * e]);
  for (let i = 5; i >= 0; i--) prof.push([r - e + Math.sin((i / 10) * Math.PI) * e, h - e + Math.cos((i / 10) * Math.PI) * e]);
  prof.push([0, h]);
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(
      prof.map(([x, y]) => new THREE.Vector2(x, y)),
      36,
    ),
    mats.pad,
  );
  // Rohr durch die Rolle, außen je eine Scheibe und Kappe
  const steel = [new THREE.CylinderGeometry(r * 0.26, r * 0.26, len + 0.05, 16)];
  for (const s of [-1, 1]) steel.push(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.006, 24).translate(0, s * (h + 0.002), 0));
  for (const m of [body, new THREE.Mesh(mergeGeometries(steel), mats.chrome)]) {
    m.rotation.z = Math.PI / 2;
    g.add(m);
  }
  g.position.copy(c);
  return shadow(g);
}

/** Drehpunkt-Nabe (Achse entlang x): gefastes Lager mit Stahlkappe auf beiden Seiten */
export function hub(c: THREE.Vector3, mats: Mats, r = 0.045, len = 0.07) {
  const h = len / 2;
  const f = Math.min(0.008, r * 0.2);
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(
      turned([
        [0, -h],
        [r - f, -h],
        [r, -h + f],
        [r, h - f],
        [r - f, h],
        [0, h],
      ]),
      mats.frame,
    ),
  );
  const caps = [-1, 1].flatMap((s) => [
    new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.006, 24).translate(0, s * (h + 0.002), 0),
    new THREE.CylinderGeometry(r * 0.26, r * 0.26, 0.012, 6).translate(0, s * (h + 0.005), 0),
  ]);
  g.add(new THREE.Mesh(mergeGeometries(caps), mats.chrome));
  g.rotation.z = Math.PI / 2;
  g.position.copy(c);
  return shadow(g);
}

/** Stahlseil: dünnes Rohr statt Haarlinie, in jedem Bild mit `setPipe` neu gesetzt */
export const cableRope = (mats: Mats) => pipe(0.0038, mats.cable, 8);

/**
 * Umlenkrolle: Rad mit Rille, Achsbolzen und zwei Wangen, die zum Turm führen.
 * `axis` = Drehachse, `away` = Richtung vom Kabel weg zum Halter (Länge `reach`).
 */
export function pulleyWheel(c: THREE.Vector3, axis: THREE.Vector3, away: THREE.Vector3, mats: Mats, reach = 0.1, r = 0.052) {
  const g = new THREE.Group();
  const w = 0.013;
  const wheel = new THREE.Mesh(
    turned(
      [
        [0, -w],
        [r * 0.35, -w],
        [r * 0.42, -w * 0.6],
        [r * 0.8, -w * 0.6],
        [r * 0.86, -w],
        [r, -w],
        [r * 0.88, 0],
        [r, w],
        [r * 0.86, w],
        [r * 0.8, w * 0.6],
        [r * 0.42, w * 0.6],
        [r * 0.35, w],
        [0, w],
      ],
      40,
    ),
    mats.accent,
  );
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.056, 6), mats.chrome);
  g.add(wheel, bolt);
  // Wangen: im Rad-System liegt die Achse auf y, der Halter in Richtung z
  const cheeks: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    cheeks.push(new RoundedBoxGeometry(0.04, 0.006, reach + 0.03, 2, 0.002).translate(0, s * 0.02, reach / 2 - 0.005));
    cheeks.push(new THREE.CylinderGeometry(0.02, 0.02, 0.0062, 20).translate(0, s * 0.02, -0.015));
  }
  cheeks.push(new RoundedBoxGeometry(0.06, 0.07, 0.014, 2, 0.004).translate(0, 0, reach));
  g.add(new THREE.Mesh(mergeGeometries(cheeks.map((x) => (x.index ? x.toNonIndexed() : x))), mats.frame));
  const y = axis.clone().normalize();
  const z = away.clone().addScaledVector(y, -away.dot(y)).normalize();
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z));
  g.position.copy(c);
  return shadow(g);
}

/** Schwungrad-Gehäuse (Achse x): gefaster Rand, vertiefte Seiten, Nabe */
export function flywheel(c: THREE.Vector3, r: number, w: number, mats: Mats) {
  const h = w / 2;
  const g = new THREE.Group();
  const side = (s: number): P[] => [
    [0, s * (h - 0.012)],
    [r * 0.3, s * (h - 0.012)],
    [r * 0.72, s * (h - 0.012)],
    [r * 0.78, s * h],
    [r - 0.014, s * h],
    [r, s * (h - 0.014)],
  ];
  g.add(new THREE.Mesh(turned([...side(-1), ...side(1).reverse()], 56), mats.frame));
  const rim = [-1, 1].map((s) => new THREE.CylinderGeometry(r * 0.16, r * 0.18, 0.016, 32).translate(0, s * (h - 0.008), 0));
  g.add(new THREE.Mesh(mergeGeometries(rim), mats.base));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.06, r * 0.06, w + 0.012, 6), mats.chrome));
  // dunkles Laufband um den Rand
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r + 0.002, r + 0.002, w * 0.34, 56, 1, true), mats.base));
  g.rotation.z = Math.PI / 2;
  g.position.copy(c);
  return shadow(g);
}

/** Bedienkonsole: Gehäuse, dunkles Display mit Anzeigezeilen; Vorderseite zeigt nach −z/oben, geneigt um `tilt` */
export function consoleBox(c: THREE.Vector3, w: number, d: number, tilt: number, mats: Mats, t = 0.05) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new RoundedBoxGeometry(w, t, d, 3, 0.016), mats.frame));
  g.add(new THREE.Mesh(new RoundedBoxGeometry(w * 0.74, 0.006, d * 0.62, 2, 0.002).translate(0, t / 2, d * 0.1), mats.screen));
  // Anzeige: große Zahl links, Balken rechts, darunter zwei Tasten
  const lines = [
    [-0.2, 0.2, 0.16, 0.08],
    [-0.2, 0.05, 0.1, 0.05],
    [0.16, 0.22, 0.3, 0.03],
    [0.12, 0.13, 0.22, 0.03],
    [0.17, 0.04, 0.32, 0.03],
    [-0.08, -0.36, 0.1, 0.09],
    [0.08, -0.36, 0.1, 0.09],
  ].map(([x, z, lw, ld]) => new THREE.BoxGeometry(lw * w, 0.002, ld * d).translate(-x * w, t / 2 + 0.0035, z * d));
  g.add(new THREE.Mesh(mergeGeometries(lines), mats.accent));
  g.rotation.x = tilt;
  g.position.copy(c);
  return shadow(g);
}

/** Bodenplatte/Fußrohr flach auf dem Boden von a nach c */
export function footRail(a: THREE.Vector3, c: THREE.Vector3, mats: Mats, w = 0.08) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, Math.max(0.02, a.distanceTo(c)) + w, 0.04, 2, 0.012), mats.base);
  orientAlong(m, a.clone().setY(0.02), c.clone().setY(0.02), new THREE.Vector3(0, 1, 0));
  return shadow(m);
}

export interface Stack {
  group: THREE.Group;
  /** Höhe des Seilpunkts oben am Turm (Weltkoordinaten) */
  top: THREE.Vector3;
  /** gewählte Platten anheben (Meter) */
  lift: (v: number) => void;
}

/**
 * Gewichtsstapel-Turm: Fußplatte, zwei Säulen, Querträger, Führungsstangen, Plattenstapel mit Steckstift.
 * `pos` = Mitte am Boden, `face` = Richtung, in die die breite Seite der Platten zeigt.
 */
export function weightStack(pos: THREE.Vector3, face: THREE.Vector3, mats: Mats, h = 2.0): Stack {
  const g = new THREE.Group();
  const W = 0.34;
  const fr: THREE.BufferGeometry[] = [];
  const at = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => geo.translate(x, y, z);
  fr.push(at(new RoundedBoxGeometry(0.46, 0.05, 0.3, 2, 0.015), 0, 0.025, 0));
  for (const x of [-0.21, 0.21]) fr.push(at(new RoundedBoxGeometry(0.055, h, 0.06, 2, 0.012), x, h / 2, -0.06));
  fr.push(at(new RoundedBoxGeometry(0.48, 0.08, 0.1, 2, 0.015), 0, h, -0.04));
  const frameMesh = new THREE.Mesh(mergeGeometries(fr), mats.frame);
  g.add(frameMesh);
  // Abdeckblech hinten: dunkler als die Säulen, mit zwei Sicken
  const sheet = [at(new THREE.BoxGeometry(0.37, h - 0.12, 0.01), 0, h / 2 + 0.02, -0.097)];
  for (const x of [-0.09, 0.09]) sheet.push(at(new THREE.BoxGeometry(0.014, h - 0.3, 0.006), x, h / 2 + 0.02, -0.103));
  // Dämpfer unter dem Stapel
  for (const x of [-0.11, 0.11]) sheet.push(at(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 16), x, 0.056, 0).toNonIndexed());
  g.add(new THREE.Mesh(mergeGeometries(sheet.map((x) => (x.index ? x.toNonIndexed() : x))), mats.plate));
  const rods: THREE.BufferGeometry[] = [];
  for (const x of [-0.11, 0.11]) rods.push(at(new THREE.CylinderGeometry(0.011, 0.011, h - 0.1, 14), x, h / 2, 0), at(new THREE.CylinderGeometry(0.019, 0.019, 0.03, 16), x, h - 0.06, 0));
  g.add(new THREE.Mesh(mergeGeometries(rods), mats.chrome));
  // Platten: 16 Stück à 3,4 cm mit kleinen Fugen; die oberen 6 sind gesteckt und heben sich
  const N = 16;
  const SEL = 6;
  const pl = (i: number) => at(new RoundedBoxGeometry(W, 0.032, 0.12, 2, 0.006), 0, 0.08 + i * 0.037, 0);
  const lowGeo: THREE.BufferGeometry[] = [];
  const upGeo: THREE.BufferGeometry[] = [];
  for (let i = 0; i < N; i++) (i >= N - SEL ? upGeo : lowGeo).push(pl(i));
  g.add(new THREE.Mesh(mergeGeometries(lowGeo), mats.plate));
  // helle Gewichtsmarken und Steckloch auf jeder Platte
  const mark = (i: number) => at(new THREE.BoxGeometry(0.034, 0.009, 0.002), -0.1, 0.08 + i * 0.037, 0.0605);
  const hole = (i: number) => at(new THREE.CylinderGeometry(0.0075, 0.0075, 0.002, 12).rotateX(Math.PI / 2), 0, 0.08 + i * 0.037, 0.0605);
  const range = (a: number, z: number) => Array.from({ length: z - a }, (_, i) => a + i);
  g.add(new THREE.Mesh(mergeGeometries(range(0, N - SEL).map(mark)), mats.accent), new THREE.Mesh(mergeGeometries(range(0, N - SEL).map(hole)), mats.screen));
  const upper = new THREE.Group();
  upper.add(new THREE.Mesh(mergeGeometries(upGeo), mats.plate));
  upper.add(new THREE.Mesh(mergeGeometries(range(N - SEL, N).map(mark)), mats.accent), new THREE.Mesh(mergeGeometries(range(N - SEL + 1, N).map(hole)), mats.screen));
  const topY = 0.08 + N * 0.037;
  // Kopfplatte mit Mittelstange (Selektorstange) und hellem Steckstift
  upper.add(new THREE.Mesh(at(new RoundedBoxGeometry(W + 0.02, 0.05, 0.13, 2, 0.01), 0, topY + 0.01, 0), mats.chrome));
  upper.add(new THREE.Mesh(at(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 8), 0, topY - 0.2, 0), mats.chrome));
  // Steckstift mit Kugelgriff
  const pinY = 0.08 + (N - SEL) * 0.037;
  const pin = mergeGeometries([
    at(new THREE.CylinderGeometry(0.007, 0.007, 0.06, 12).rotateX(Math.PI / 2), 0, pinY, 0.085),
    at(new THREE.CylinderGeometry(0.015, 0.017, 0.026, 20).rotateX(Math.PI / 2), 0, pinY, 0.118),
  ]);
  upper.add(new THREE.Mesh(pin, mats.accent));
  g.add(upper);
  // Seil von der Kopfplatte über die Rolle am Querträger
  const cable = cableRope(mats);
  const topAt = new THREE.Vector3(0, h - 0.1, 0);
  const cableAt = (y: number) => setPipe(cable, new THREE.Vector3(0, topY + 0.03 + y, 0), topAt);
  cableAt(0);
  g.add(cable);
  const wheel = pulleyWheel(new THREE.Vector3(0, h - 0.1, -0.045), XAX, UP, mats, 0.06, 0.045);
  g.add(wheel);
  g.position.copy(pos);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), face.clone().setY(0).normalize());
  shadow(g);
  g.updateMatrixWorld(true);
  const maxLift = h - topY - 0.2;
  return {
    group: g,
    top: g.localToWorld(new THREE.Vector3(0, h, 0)),
    lift: (v: number) => {
      const y = THREE.MathUtils.clamp(v, 0, maxLift);
      upper.position.y = y;
      cableAt(y);
    },
  };
}

/**
 * Mittelpunkt des Kreises durch drei Punkte in der Ebene senkrecht zu x (Drehachse eines Hebels).
 * Liegen die Punkte fast auf einer Linie, wird ein ferner Punkt senkrecht zur Bahn gewählt.
 */
export function pivotYZ(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, prefer: THREE.Vector3, maxR = 0.9) {
  const ax = p0.z, ay = p0.y, bx = p1.z, by = p1.y, cx = p2.z, cy = p2.y;
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  const chord = new THREE.Vector3(0, p2.y - p0.y, p2.z - p0.z);
  const midP = p0.clone().add(p2).multiplyScalar(0.5);
  let n = new THREE.Vector3(0, -chord.z, chord.y).normalize();
  if (n.dot(prefer) < 0) n.negate();
  if (Math.abs(d) > 1e-6) {
    const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
    const uz = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d;
    const uy = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
    const c = new THREE.Vector3(p0.x, uy, uz);
    if (c.distanceTo(p0) <= maxR) return c;
  }
  // fast gerade Bahn: Drehpunkt in sinnvollem Abstand auf der bevorzugten Seite
  return midP.addScaledVector(n, Math.min(maxR, Math.max(0.45, chord.length())));
}
