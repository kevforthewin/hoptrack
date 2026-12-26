/**
 * Was am Kabelende hängt: Einzelgriff mit Gurten, Trizepsseil mit Gummiknoten, enger Doppelgriff.
 * Alle Teile werden in jedem Bild zwischen Hand und Rolle gesetzt; `place` gibt den Punkt zurück, an dem das Kabel endet.
 */
import * as THREE from 'three';
import { cableRope, pipe, setPipe, shadow, type Mats } from './parts3d';

const UP = new THREE.Vector3(0, 1, 0);
type Add = <T extends THREE.Object3D>(o: T) => T;
export interface Hand {
  pos: THREE.Vector3;
  /** Griffachse (Einheitsvektor) */
  axis: THREE.Vector3;
  wrist: THREE.Vector3;
  elbow: THREE.Vector3;
}
export const handOf = (grip: THREE.Object3D): Hand => ({
  pos: grip.getWorldPosition(new THREE.Vector3()),
  // Griffpunkt hängt an den Fingern, diese am Handgelenk, dieses am Ellenbogen
  wrist: grip.parent!.parent!.getWorldPosition(new THREE.Vector3()),
  elbow: grip.parent!.parent!.parent!.getWorldPosition(new THREE.Vector3()),
  axis: new THREE.Vector3(0, 0, 1).applyQuaternion(grip.getWorldQuaternion(new THREE.Quaternion())),
});

/**
 * Seite der Faust (+1/−1 entlang der Griffachse), an der das Kabel ankommt – über die ganze Bewegung gemittelt.
 * Würde sie in jedem Bild neu bestimmt, spränge das Seil mitten in der Wiederholung um.
 */
export const pullSides = (samples: Hand[][], to: THREE.Vector3) =>
  samples[0].map((_, i) => (samples.reduce((a, hs) => a + to.clone().sub(hs[i].pos).normalize().dot(hs[i].axis), 0) >= 0 ? 1 : -1));

/** Karabiner mit Ring; y zeigt zur Rolle, das Kabel beginnt bei y = SNAP */
const SNAP = 0.052;
function snapHook(mats: Mats) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0115, 0.003, 10, 24), mats.chrome);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.0095, 0.0032, 10, 24).scale(1, 1.7, 1).rotateY(Math.PI / 2), mats.chrome);
  hook.position.y = 0.024;
  // Presshülse am Seilende
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.02, 14), mats.base);
  sleeve.position.y = SNAP - 0.002;
  g.add(ring, hook, sleeve);
  return shadow(g);
}
const aim = (o: THREE.Object3D, at: THREE.Vector3, d: THREE.Vector3) => {
  o.position.copy(at);
  o.quaternion.setFromUnitVectors(UP, d);
  return at.clone().addScaledVector(d, SNAP);
};

/** Ring neben dem Unterarm statt darin, wenn das Kabel von hinten am Arm entlang kommt */
function besideArm(eye: THREE.Vector3, hands: Hand[], gap = 0.07) {
  for (const h of hands) {
    const near = new THREE.Line3(h.wrist, h.elbow).closestPointToPoint(eye, true, new THREE.Vector3());
    const off = eye.clone().sub(near);
    const dist = off.length();
    if (dist < gap) eye.addScaledVector(dist > 1e-4 ? off.divideScalar(dist) : UP, gap - dist);
  }
  return eye;
}

/** Gurtband (flach) zwischen zwei Punkten, breite Seite quer zu `n` */
function strap(mats: Mats) {
  return shadow(new THREE.Mesh(new THREE.BoxGeometry(0.02, 1, 0.0035), mats.pad));
}
function setStrap(m: THREE.Object3D, a: THREE.Vector3, c: THREE.Vector3, wide: THREE.Vector3) {
  const y = c.clone().sub(a);
  const len = y.length();
  y.normalize();
  const x = wide.clone().addScaledVector(y, -wide.dot(y)).normalize();
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  m.position.copy(a).add(c).multiplyScalar(0.5);
  m.scale.set(1, Math.max(1e-4, len), 1);
}

/** Einzelgriff: zwei Gurte von den Griffenden laufen in einem Ring zusammen */
export function strapHandle(add: Add, mats: Mats, half = 0.068, reach = 0.15) {
  const straps = [0, 1].map(() => add(strap(mats)));
  const hook = add(snapHook(mats));
  return (h: Hand, to: THREE.Vector3) => {
    const d = to.clone().sub(h.pos).normalize();
    // Zug schräg zur Griffachse: Gurte bleiben seitlich am Griff, der Ring wandert etwas aus der Achse
    const eye = besideArm(h.pos.clone().addScaledVector(d, reach), [h]);
    const wide = h.axis.clone().cross(d);
    if (wide.lengthSq() < 1e-4) wide.set(1, 0, 0);
    wide.normalize();
    for (const [i, s] of [-1, 1].entries()) setStrap(straps[i], h.pos.clone().addScaledVector(h.axis, s * half), eye, wide);
    return aim(hook, eye, to.clone().sub(eye).normalize());
  };
}

/** Seil mit Gummiknoten: läuft vom Ring durch die Faust und endet darunter im Knoten (eine oder zwei Hände) */
export function ropeHandle(add: Add, mats: Mats, side: number[]) {
  const rope = new THREE.MeshStandardMaterial({ color: 0x3a3b41, roughness: 0.95 });
  const R = 0.0125;
  const sides = side.map(() => {
    const knob = new THREE.Group();
    const prof = [
      [0, -0.022],
      [0.015, -0.021],
      [0.022, -0.013],
      [0.023, 0.004],
      [0.02, 0.016],
      [R, 0.022],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    knob.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 28), mats.pad));
    return { upper: add(pipe(R, rope, 14)), fist: add(pipe(R, rope, 14)), bend: add(shadow(new THREE.Mesh(new THREE.SphereGeometry(R, 16, 12), rope))), knob: add(shadow(knob)) };
  });
  const collar = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.03, 24), mats.chrome)));
  const hook = add(snapHook(mats));
  return (hs: Hand[], to: THREE.Vector3) => {
    const m = hs.reduce((a, h) => a.add(h.pos), new THREE.Vector3()).multiplyScalar(1 / hs.length);
    const d = to.clone().sub(m).normalize();
    const eye = m.clone().addScaledVector(d, 0.15);
    hs.forEach((h, i) => {
      const s = sides[i];
      const ax = h.axis.clone().multiplyScalar(side[i]);
      const top = h.pos.clone().addScaledVector(ax, 0.04);
      const low = h.pos.clone().addScaledVector(ax, -0.045);
      setPipe(s.upper, eye, top);
      setPipe(s.fist, top, low);
      s.bend.position.copy(top);
      s.knob.position.copy(h.pos).addScaledVector(ax, -0.058);
      s.knob.quaternion.setFromUnitVectors(UP, ax);
    });
    collar.position.copy(eye);
    collar.quaternion.setFromUnitVectors(UP, d);
    return aim(hook, eye.clone().addScaledVector(d, 0.022), d);
  };
}

/** Enger Doppelgriff: zwei parallele Griffe an einem Stahlbügel, Ring in der Mitte */
export function closeHandle(add: Add, mats: Mats, side: number[]) {
  const arms = [0, 1].map(() => add(pipe(0.0095, mats.chrome, 14)));
  const cross = add(pipe(0.0095, mats.chrome, 14));
  const joints = [0, 1].map(() => add(shadow(new THREE.Mesh(new THREE.SphereGeometry(0.0125, 18, 12), mats.chrome))));
  const hook = add(snapHook(mats));
  return (hs: [Hand, Hand], to: THREE.Vector3) => {
    const m = hs[0].pos.clone().add(hs[1].pos).multiplyScalar(0.5);
    const d = to.clone().sub(m).normalize();
    const eye = besideArm(m.clone().addScaledVector(d, 0.16), hs);
    const fronts = hs.map((h, i) => h.pos.clone().addScaledVector(h.axis, side[i] * 0.074));
    fronts.forEach((f, i) => {
      setPipe(arms[i], f, eye);
      joints[i].position.copy(f);
    });
    setPipe(cross, fronts[0], fronts[1]);
    return aim(hook, eye.clone().addScaledVector(d, 0.01), d);
  };
}

/** Karabiner allein (Knöchelmanschette): sitzt bei `at`, zeigt zur Rolle */
export function hookAt(add: Add, mats: Mats) {
  const hook = add(snapHook(mats));
  return (at: THREE.Vector3, to: THREE.Vector3) => aim(hook, at, to.clone().sub(at).normalize());
}

/** Kabel zwischen Rolle und Endstück */
export function cableTo(add: Add, mats: Mats) {
  const c = add(cableRope(mats));
  return (a: THREE.Vector3, e: THREE.Vector3) => setPipe(c, a, e);
}
