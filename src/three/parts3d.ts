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
  };
}

const XAX = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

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

/** Gepolstertes Kissen von a nach c (Länge), Breite quer (Weltachse x), Dicke senkrecht dazu */
export function cushion(a: THREE.Vector3, c: THREE.Vector3, width: number, thick: number, mats: Mats, across: THREE.Vector3 = XAX) {
  const len = Math.max(0.02, a.distanceTo(c));
  const r = Math.min(thick * 0.45, 0.03, width * 0.3);
  const m = new THREE.Mesh(new RoundedBoxGeometry(width, len, thick, 4, r), mats.pad);
  orientAlong(m, a, c, across);
  return shadow(m);
}

/** Kissen als Quader mit Mittelpunkt (Sitzfläche usw.) */
export function padBox(w: number, h: number, d: number, pos: THREE.Vector3, mats: Mats) {
  const m = shadow(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(h, w, d) * 0.4), mats.pad));
  m.position.copy(pos);
  return m;
}

/** Polsterrolle quer (entlang x) mit Mittelpunkt c */
export function roller(c: THREE.Vector3, len: number, r: number, mats: Mats) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 28), mats.pad);
  body.rotation.z = Math.PI / 2;
  g.add(body);
  // Rohr durch die Rolle
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.28, len + 0.06, 12), mats.chrome);
  axle.rotation.z = Math.PI / 2;
  g.add(axle);
  g.position.copy(c);
  return shadow(g);
}

/** Drehpunkt-Nabe (Zylinder entlang x) */
export function hub(c: THREE.Vector3, mats: Mats, r = 0.045, len = 0.07) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20), mats.frame);
  m.rotation.z = Math.PI / 2;
  m.position.copy(c);
  return shadow(m);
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
  // Abdeckblech hinten (Stapel wirkt geschlossen)
  fr.push(at(new THREE.BoxGeometry(0.37, h - 0.12, 0.01), 0, h / 2 + 0.02, -0.095));
  const frameMesh = new THREE.Mesh(mergeGeometries(fr.map((x) => x.toNonIndexed())), mats.frame);
  g.add(frameMesh);
  const rods: THREE.BufferGeometry[] = [];
  for (const x of [-0.11, 0.11]) rods.push(at(new THREE.CylinderGeometry(0.011, 0.011, h - 0.1, 10), x, h / 2, 0));
  g.add(new THREE.Mesh(mergeGeometries(rods), mats.chrome));
  // Platten: 16 Stück à 3,4 cm mit kleinen Fugen; die oberen 6 sind gesteckt und heben sich
  const N = 16;
  const SEL = 6;
  const pl = (i: number) => at(new RoundedBoxGeometry(W, 0.032, 0.12, 2, 0.006), 0, 0.08 + i * 0.037, 0);
  const lowGeo: THREE.BufferGeometry[] = [];
  const upGeo: THREE.BufferGeometry[] = [];
  for (let i = 0; i < N; i++) (i >= N - SEL ? upGeo : lowGeo).push(pl(i));
  g.add(new THREE.Mesh(mergeGeometries(lowGeo), mats.plate));
  const upper = new THREE.Group();
  upper.add(new THREE.Mesh(mergeGeometries(upGeo), mats.plate));
  const topY = 0.08 + N * 0.037;
  // Kopfplatte mit Mittelstange (Selektorstange) und hellem Steckstift
  upper.add(new THREE.Mesh(at(new RoundedBoxGeometry(W + 0.02, 0.05, 0.13, 2, 0.01), 0, topY + 0.01, 0), mats.chrome));
  upper.add(new THREE.Mesh(at(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 8), 0, topY - 0.2, 0), mats.chrome));
  const pin = new THREE.Mesh(at(new THREE.CylinderGeometry(0.009, 0.009, 0.1, 10).rotateX(Math.PI / 2), 0, 0.08 + (N - SEL) * 0.037, 0.08), mats.accent);
  upper.add(pin);
  g.add(upper);
  // Seil von der Kopfplatte zum Querträger
  const cableGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, topY + 0.04, 0), new THREE.Vector3(0, h - 0.04, 0)]);
  const cable = new THREE.Line(cableGeo, new THREE.LineBasicMaterial({ color: 0x9a9aa2 }));
  g.add(cable);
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
      cableGeo.attributes.position.setY(0, topY + 0.04 + y);
      cableGeo.attributes.position.needsUpdate = true;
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
