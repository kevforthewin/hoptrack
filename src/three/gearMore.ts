/**
 * Weitere Geräteteile (Erweiterung 2026-12): Kabelrollen an beliebiger Stelle, Brustauflage, Kisten, Landmine, Band, Schlitten …
 * Gleicher Aufbau wie gear3d.ts: feste Teile an der Startpose, bewegte Teile in jedem Bild neu gesetzt.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Gear } from '../domain/movement';
import type { FrontGear } from '../domain/movementFront';
import { gripPos, handleGrip, mid, snap, V, W } from './gear3d';
import type { Body3D } from './human3d';
import type { Spec3D } from './library3d';
import { cableTo, closeHandle, handOf, hookAt, pullSides, ropeHandle, strapHandle } from './cableEnds';
import { block, cushion, footRail, hub, padBox, pipe, pulleyWheel, roller, setPipe, shadow, tread, tube, type Mats, type Stack } from './parts3d';
import { CABLE_EYE, cableBar, weightPlate } from './weights3d';

export interface Api {
  b: Body3D;
  spec: Spec3D;
  mats: Mats;
  s0: ReturnType<typeof snap>;
  add: <T extends THREE.Object3D>(o: T) => T;
  ups: ((k: number) => void)[];
  placeStack: (pos: THREE.Vector3, face: THREE.Vector3, h?: number, drive?: () => number) => Stack;
  /** Positionen über die Bewegung abtasten (danach wieder Startpose) */
  sampleK: <T>(f: () => T, ks?: number[]) => T[];
}
const UP = new THREE.Vector3(0, 1, 0);
const disc = (r: number, t: number, mat: THREE.Material) => shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 48), mat));

/** gepolsterte Bank der Länge nach (entlang z), Oberkante auf Höhe h */
function flatBench(a: Api, h: number, z: [number, number], x = 0) {
  const { add, mats } = a;
  add(cushion(V(x, h - 0.04, z[0]), V(x, h - 0.04, z[1]), 0.3, 0.08, mats));
  const l = Math.min(0.12, (z[1] - z[0]) * 0.2);
  add(tube(V(x, h - 0.1, z[0] + l), V(x, h - 0.1, z[1] - l), mats, 0.055));
  for (const zz of [z[0] + l, z[1] - l]) {
    add(tube(V(x, h - 0.1, zz), V(x, 0.04, zz), mats, 0.06));
    add(footRail(V(x - 0.22, 0, zz), V(x + 0.22, 0, zz), mats));
  }
}

export function moreGear(g: Gear | FrontGear, a: Api) {
  const { b, spec, mats, s0, add, ups, placeStack, sampleK } = a;
  const gripMid = () => mid(gripPos(b, 'R'), gripPos(b, 'L'));
  switch (g.k) {
    case 'pulley': {
      const p = V(...g.at);
      const both = g.to === 'both';
      const end = g.end ?? (both ? 'bar' : g.to === 'ankleR' ? 'cuff' : 'grip');
      const target = () => (g.to === 'ankleR' ? W(b, 'ankleR').lerp(W(b, 'kneeR'), 0.07) : g.to === 'both' ? gripMid() : gripPos(b, g.to));
      // Turm steht hinter der Rolle, vom Körper weg – seitlich oder vor/hinter der Figur
      const rel = p.clone().sub(s0.hipC).setY(0);
      const away = Math.abs(rel.x) > Math.abs(rel.z) ? V(Math.sign(rel.x), 0, 0) : V(0, 0, Math.sign(rel.z) || 1);
      add(pulleyWheel(p, away.x ? V(0, 0, 1) : V(1, 0, 0), away, mats, 0.075));
      const len0 = p.distanceTo(target());
      placeStack(p.clone().setY(0).addScaledVector(away, 0.17), away.clone().negate(), Math.max(2.1, p.y + 0.2), () => Math.abs(p.distanceTo(target()) - len0) * 0.5);
      add(block(away.x ? 0.05 : 0.13, 0.15, away.x ? 0.13 : 0.05, p.clone().addScaledVector(away, 0.1), mats.frame));
      const cable = cableTo(add, mats);
      const hands = g.to === 'both' ? (['R', 'L'] as const) : ([g.to === 'L' ? 'L' : 'R'] as const);
      if (end === 'grip') for (const S of hands) b.grip[S].add(handleGrip(mats));
      const sides = pullSides(
        sampleK(() => hands.map((S) => handOf(b.grip[S]))),
        p,
      );
      const rope = end === 'rope' ? ropeHandle(add, mats, sides) : null;
      const close = end === 'grip' && both ? closeHandle(add, mats, sides) : null;
      const single = end === 'grip' && !both ? strapHandle(add, mats) : null;
      const bar = end === 'bar' ? add(cableBar(mats, gripPos(b, 'R').distanceTo(gripPos(b, 'L')) / 2)) : null;
      const hook = end === 'cuff' ? hookAt(add, mats) : null;
      let cuff: THREE.Object3D | null = null;
      if (end === 'cuff') {
        cuff = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.07, 24, 1, true), mats.pad)));
        (cuff as THREE.Mesh).material = new THREE.MeshStandardMaterial({ color: 0x2b2b2f, roughness: 0.8, side: THREE.DoubleSide });
      }
      ups.push(() => {
        const t = target();
        let e = t;
        if (bar) {
          // liegt in beiden Händen, Öse zeigt zur Rolle
          const x = gripPos(b, 'L').sub(gripPos(b, 'R')).normalize();
          const y = p.clone().sub(t).normalize();
          y.addScaledVector(x, -y.dot(x)).normalize();
          bar.position.copy(t);
          bar.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
          e = t.clone().addScaledVector(y, CABLE_EYE);
        }
        const hs = hands.map((S) => handOf(b.grip[S]));
        if (rope) e = rope(hs, p);
        else if (close) e = close([hs[0], hs[1]], p);
        else if (single) e = single(hs[0], p);
        if (cuff) {
          const an = W(b, 'ankleR');
          cuff.position.copy(t);
          cuff.quaternion.setFromUnitVectors(UP, W(b, 'kneeR').sub(an).normalize());
          e = hook!(t.clone().addScaledVector(p.clone().sub(t).normalize(), 0.062), p);
        }
        cable(p, e);
      });
      break;
    }
    case 'chestBench': {
      // Schrägbank von vorne: Brust und Bauch liegen auf, die Arme hängen seitlich vorbei
      const front = s0.back.clone().negate();
      const lo = s0.hipC.clone().addScaledVector(s0.up, 0.06).addScaledVector(front, 0.175);
      const hi = s0.hipC.clone().addScaledVector(s0.up, 0.44).addScaledVector(front, 0.175);
      add(cushion(lo, hi, 0.25, 0.08, mats));
      const under = mid(lo, hi).addScaledVector(front, 0.07);
      const foot = V(0, 0.04, under.z + 0.12);
      add(tube(under, foot, mats, 0.06));
      const rear = lo.clone().addScaledVector(front, 0.06);
      add(tube(rear, V(0, 0.04, rear.z + 0.02), mats, 0.05));
      add(footRail(V(0, 0, rear.z - 0.05), V(0, 0, foot.z + 0.2), mats));
      for (const z of [rear.z, foot.z + 0.15]) add(footRail(V(-0.24, 0, z), V(0.24, 0, z), mats));
      break;
    }
    case 'sideBench': {
      // Schrägbank von der Seite: die linke Körperseite liegt auf
      const n = V(0, 0, 1).cross(s0.up).normalize();
      if (n.y > 0) n.negate();
      const lo = s0.hipC.clone().addScaledVector(n, 0.225).addScaledVector(s0.up, -0.02);
      const hi = s0.hipC.clone().addScaledVector(n, 0.225).addScaledVector(s0.up, 0.42);
      add(cushion(lo, hi, 0.3, 0.08, mats, V(0, 0, 1)));
      const under = mid(lo, hi).addScaledVector(n, 0.07);
      add(tube(under, V(under.x + 0.1, 0.04, under.z), mats, 0.06));
      const seat = V(lo.x - 0.2, s0.hipC.y - 0.262, lo.z);
      add(padBox(0.32, 0.08, 0.3, seat, mats));
      add(tube(seat.clone().add(V(0, -0.05, 0)), seat.clone().setY(0.04), mats, 0.06));
      add(footRail(V(seat.x - 0.1, 0, seat.z), V(under.x + 0.2, 0, seat.z), mats));
      for (const x of [seat.x, under.x + 0.15]) add(footRail(V(x, 0, seat.z - 0.24), V(x, 0, seat.z + 0.24), mats));
      break;
    }
    case 'box': {
      const w = g.w ?? 0.6;
      const d = g.z[1] - g.z[0];
      const mat = g.soft ? mats.pad : new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.75 });
      add(shadow(new THREE.Mesh(new RoundedBoxGeometry(w, g.h, d, 3, Math.min(0.018, g.h * 0.3)), mat))).position.set(g.x ?? 0, g.h / 2, (g.z[0] + g.z[1]) / 2);
      break;
    }
    case 'flatBench':
      flatBench(a, g.h, g.z, g.x);
      break;
    case 'crossBench': {
      add(cushion(V(-0.6, g.h - 0.04, g.z), V(0.6, g.h - 0.04, g.z), 0.3, 0.08, mats, V(0, 0, 1)));
      add(tube(V(-0.45, g.h - 0.1, g.z), V(0.45, g.h - 0.1, g.z), mats, 0.055));
      for (const x of [-0.45, 0.45]) {
        add(tube(V(x, g.h - 0.1, g.z), V(x, 0.04, g.z), mats, 0.06));
        add(footRail(V(x, 0, g.z - 0.2), V(x, 0, g.z + 0.2), mats));
      }
      break;
    }
    case 'plateHeld': {
      // Hantelscheibe wie ein Lenkrad in beiden Händen
      const r = gripPos(b, 'R').distanceTo(gripPos(b, 'L')) / 2 + 0.012;
      const pl = add(weightPlate(r, 0.035, mats));
      const hole = disc(0.026, 0.038, mats.chrome);
      pl.add(hole);
      ups.push(() => {
        const [R, L] = [gripPos(b, 'R'), gripPos(b, 'L')];
        const el = mid(W(b, 'wristR'), W(b, 'wristL'));
        pl.position.copy(mid(R, L));
        // hängt vorne leicht gekippt, damit sie die Oberschenkel nicht berührt
        pl.quaternion.setFromUnitVectors(
          UP,
          pl.position
            .clone()
            .sub(el)
            .normalize()
            .add(V(0, 0, 0.7))
            .normalize(),
        );
      });
      break;
    }
    case 'landmine': {
      // Stange im Bodengelenk; freies Ende in der Hand (bzw. beiden Händen)
      const anchor = V(...g.anchor);
      add(disc(0.09, 0.05, mats.frame))
        .position.copy(anchor)
        .setY(0.025);
      const joint = add(shadow(new THREE.Mesh(new THREE.SphereGeometry(0.04, 20, 14), mats.frame)));
      joint.position.copy(anchor);
      const bar = add(pipe(0.015, mats.chrome));
      const sleeve = add(pipe(0.024, mats.chrome));
      const plate = add(weightPlate(0.17, 0.045, mats));
      const plateAt = g.plateAt ?? 0.16;
      const one = !!spec.cfg.only;
      ups.push(() => {
        const h = one ? gripPos(b, 'R') : gripMid();
        const d = h.clone().sub(anchor).normalize();
        setPipe(bar, anchor, h.clone().addScaledVector(d, -0.1));
        setPipe(sleeve, h.clone().addScaledVector(d, -plateAt - 0.08), h.clone().addScaledVector(d, 0.05));
        plate.position.copy(h).addScaledVector(d, -plateAt);
        plate.quaternion.setFromUnitVectors(UP, d);
      });
      break;
    }
    case 'band': {
      // Gummiband: Schlaufe um die Stange, unten unter beiden Füßen
      const mat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6 });
      const top = mid(s0.grips.R, s0.grips.L);
      const strands = [0, 1].map(() => add(pipe(0.011, mat)));
      const foot = add(pipe(0.013, mat));
      ups.push(() => {
        const sole = (S: 'R' | 'L') => b.joints[`ankle${S}`].localToWorld(V(0, -0.085, 0.05));
        const [r, l] = [sole('R'), sole('L')];
        const m = mid(r, l);
        setPipe(strands[0], top.clone().add(V(-0.02, 0, 0)), m.clone().add(V(-0.05, 0, 0)));
        setPipe(strands[1], top.clone().add(V(0.02, 0, 0)), m.clone().add(V(0.05, 0, 0)));
        setPipe(foot, r, l);
      });
      break;
    }
    case 'wheel': {
      const w = add(disc(0.09, 0.05, mats.base));
      w.rotation.z = Math.PI / 2;
      const rim = add(shadow(new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.012, 10, 40), mats.accent)));
      rim.rotation.y = Math.PI / 2;
      const axle = add(pipe(0.014, mats.pad));
      ups.push(() => {
        const m = gripMid();
        w.position.copy(m);
        rim.position.copy(m);
        setPipe(axle, gripPos(b, 'R').add(V(-0.05, 0, 0)), gripPos(b, 'L').add(V(0.05, 0, 0)));
      });
      break;
    }
    case 'rackBar': {
      // feste Stange im Rack (Rudern am Körper)
      const m = gripMid();
      setPipe(add(pipe(0.015, mats.chrome)), V(-0.72, m.y, m.z), V(0.72, m.y, m.z));
      for (const x of [-0.62, 0.62]) {
        for (const z of [m.z - 0.07, m.z - 0.75]) add(tube(V(x, 0.04, z), V(x, 1.7, z), mats, 0.07));
        add(tube(V(x, 1.7, m.z - 0.07), V(x, 1.7, m.z - 0.75), mats, 0.06));
        add(footRail(V(x, 0, m.z - 0.85), V(x, 0, m.z + 0.1), mats));
        add(tube(V(x, m.y - 0.035, m.z - 0.07), V(x, m.y - 0.035, m.z + 0.04), mats, 0.04));
      }
      add(tube(V(-0.62, 1.7, m.z - 0.75), V(0.62, 1.7, m.z - 0.75), mats, 0.06));
      break;
    }
    case 'tBarMachine': {
      // T-Bar mit Brustauflage: Hebel mit Drehpunkt hinten am Boden, Scheibe vorne, Griffe quer
      const pv = V(0, 0.12, s0.hipC.z - 0.55);
      add(hub(pv, mats, 0.05, 0.1));
      const bar = add(pipe(0.024, mats.frame));
      const plate = add(weightPlate(0.15, 0.06, mats));
      const posts = [-1, 1].map(() => add(pipe(0.02, mats.frame)));
      const low2 = add(pipe(0.022, mats.frame));
      for (const S of ['R', 'L'] as const) b.grip[S].add(handleGrip(mats));
      ups.push(() => {
        const m = gripMid();
        const low = m.clone().add(V(0, -0.2, 0));
        const d = low.clone().sub(pv).normalize();
        const end = low.clone().addScaledVector(d, 0.36);
        setPipe(bar, pv, end);
        // Bügel: Griffe außen, damit der Oberkörper samt Polster dazwischen Platz hat
        const [gr, gl] = [gripPos(b, 'R'), gripPos(b, 'L')];
        const [a1, a2] = [gr.clone().setY(low.y), gl.clone().setY(low.y)];
        setPipe(low2, a1, a2);
        setPipe(posts[0], a1, gr);
        setPipe(posts[1], a2, gl);
        plate.position.copy(end).addScaledVector(d, -0.05);
        plate.quaternion.setFromUnitVectors(UP, d);
      });
      break;
    }
    case 'sled': {
      // Schlitten mit zwei Stangen; schiebt sich mit den Händen nach vorne
      const grp = add(new THREE.Group());
      const m0 = gripMid();
      const x = Math.abs(s0.grips.R.x);
      const parts: THREE.Object3D[] = [];
      for (const sx of [-1, 1]) {
        parts.push(tube(V(sx * x, 0.08, 0), V(sx * x, m0.y + 0.16, 0), mats, 0.045, mats.chrome));
        parts.push(tube(V(sx * x, 0.045, -0.12), V(sx * x, 0.045, 0.95), mats, 0.07));
      }
      parts.push(tube(V(-x, 0.09, 0.1), V(x, 0.09, 0.1), mats, 0.06), tube(V(-x, 0.09, 0.8), V(x, 0.09, 0.8), mats, 0.06));
      parts.push(tube(V(0, 0.09, 0.1), V(0, 0.09, 0.8), mats, 0.06), tube(V(0, 0.09, 0.45), V(0, 0.5, 0.45), mats, 0.05, mats.chrome));
      for (let i = 0; i < 3; i++) {
        const p = weightPlate(0.21, 0.045, mats);
        p.position.set(0, 0.15 + i * 0.05, 0.45);
        parts.push(p);
      }
      for (const o of parts) grp.add(o);
      ups.push(() => grp.position.set(0, 0, gripMid().z + 0.02));
      break;
    }
    case 'ghd': {
      // Glute-Ham-Gerät: Polster unter den Oberschenkeln, Fußrollen und Platte
      const kn = s0.kneeC;
      const an = s0.ankleC;
      add(roller(V(0, kn.y - 0.15, kn.z + 0.1), 0.5, 0.1, mats));
      add(tube(V(0, kn.y - 0.15, kn.z + 0.1), V(0, 0.04, kn.z + 0.1), mats, 0.07));
      for (const dy of [0.1, -0.1]) add(roller(V(0, an.y + dy, an.z + 0.06), 0.42, 0.045, mats));
      const plate = add(tread(0.44, 0.03, 0.34, mats));
      plate.rotation.x = Math.PI / 2;
      plate.position.set(0, an.y - 0.02, an.z - 0.11);
      add(tube(V(0, an.y - 0.1, an.z - 0.14), V(0, 0.04, an.z - 0.14), mats, 0.065));
      add(tube(V(0, kn.y - 0.34, kn.z + 0.08), V(0, an.y - 0.22, an.z - 0.12), mats, 0.06));
      add(footRail(V(0, 0, an.z - 0.25), V(0, 0, kn.z + 0.45), mats));
      for (const z of [an.z - 0.14, kn.z + 0.35]) add(footRail(V(-0.3, 0, z), V(0.3, 0, z), mats));
      break;
    }
    case 'reverseHyper': {
      // Reverse Hyper: hohe Auflage für den Bauch, Griffe vorne, Pendel mit Scheibe an den Füßen
      const top = s0.hipC.y - 0.14;
      const z0 = s0.hipC.z + 0.09;
      const z1 = s0.neck.z - 0.04;
      add(cushion(V(0, top - 0.045, z0), V(0, top - 0.045, z1), 0.36, 0.09, mats));
      for (const sx of [-1, 1]) {
        for (const z of [z0 + 0.12, z1 - 0.03]) add(tube(V(sx * 0.32, top - 0.12, z), V(sx * 0.32, 0.04, z), mats, 0.06));
        add(tube(V(sx * 0.32, top - 0.12, z0 + 0.1), V(sx * 0.32, top - 0.12, z1), mats, 0.055));
        add(footRail(V(sx * 0.32, 0, z0 - 0.1), V(sx * 0.32, 0, z1 + 0.15), mats));
        const S = sx < 0 ? 'R' : 'L';
        b.grip[S].add(handleGrip(mats));
        add(tube(V(sx * 0.32, top - 0.12, z1), s0.grips[S].clone().add(V(0, 0, 0.0)), mats, 0.035));
      }
      add(tube(V(-0.32, top - 0.12, z0 + 0.14), V(0.32, top - 0.12, z0 + 0.14), mats, 0.055));
      const pv = V(0, top - 0.13, z0 + 0.14);
      const arm = add(pipe(0.022, mats.frame));
      const rl = add(roller(V(0, 0, 0), 0.4, 0.045, mats));
      const plate = add(weightPlate(0.17, 0.05, mats));
      ups.push(() => {
        const an = mid(W(b, 'ankleR'), W(b, 'ankleL'));
        const d = an.clone().sub(pv).normalize();
        const back = V(0, -d.z, d.y).multiplyScalar(-1);
        const c = an.clone().addScaledVector(back, back.y < 0 ? 0.1 : -0.1);
        rl.position.copy(c);
        setPipe(arm, pv, c);
        plate.position.copy(pv.clone().lerp(c, 0.62));
        plate.rotation.set(0, 0, Math.PI / 2);
      });
      break;
    }
    case 'legRoller': {
      // Polsterrolle vor/hinter dem arbeitenden Unterschenkel (rechts) mit Hebel zur Kniegelenk-Achse
      const axis = W(b, 'kneeR').setX(-0.29);
      add(hub(axis, mats, 0.05, 0.06));
      const r = add(roller(V(0, 0, 0), 0.2, 0.052, mats));
      const lever = add(pipe(0.024, mats.frame));
      const front = spec.highlight.includes('quads');
      ups.push(() => {
        const an = W(b, 'ankleR');
        const kn = W(b, 'kneeR');
        const shin = kn.clone().sub(an).normalize();
        const toe = b.joints.ankleR.localToWorld(V(0, 0, 0.1)).sub(an);
        const f = toe.sub(shin.clone().multiplyScalar(toe.dot(shin))).normalize();
        const c = an
          .clone()
          .addScaledVector(shin, 0.07)
          .addScaledVector(f, front ? 0.1 : -0.105);
        r.position.copy(c);
        setPipe(lever, c.clone().setX(-0.29), axis);
      });
      const an0 = W(b, 'ankleR');
      if (spec.src.gear.some((x) => x.k === 'standCurl')) placeStack(V(0, 0, s0.hipC.z + 0.85), V(0, 0, -1), 1.9, () => W(b, 'ankleR').distanceTo(an0) * 0.35);
      else placeStack(V(-0.72, 0, s0.hipC.z - (Math.abs(s0.up.y) < 0.75 ? 0 : 0.32)), V(1, 0, 0.35), 1.9, () => W(b, 'ankleR').distanceTo(an0) * 0.35);
      break;
    }
    case 'standCurl': {
      // Beinbeuger stehend: Oberschenkelpolster vorne, Haltegriffe, Rolle hinter dem rechten Unterschenkel
      const kn = W(b, 'kneeR');
      const pad = V(0, kn.y + 0.14, kn.z + 0.15);
      add(padBox(0.42, 0.22, 0.08, pad, mats));
      const col = V(0, 0, pad.z + 0.2);
      add(tube(V(0, 0.04, col.z), V(0, s0.grips.R.y + 0.05, col.z), mats, 0.08));
      add(tube(pad.clone().add(V(0, 0, 0.04)), V(0, pad.y, col.z), mats, 0.05));
      add(tube(V(-0.3, s0.grips.R.y, s0.grips.R.z), V(0.3, s0.grips.R.y, s0.grips.R.z), mats, 0.035));
      add(tube(V(0, s0.grips.R.y, s0.grips.R.z), V(0, s0.grips.R.y, col.z), mats, 0.045));
      add(footRail(V(0, 0, s0.hipC.z - 0.4), V(0, 0, col.z + 0.25), mats));
      add(footRail(V(-0.3, 0, col.z), V(0.3, 0, col.z), mats));
      break;
    }
    case 'slantBoard': {
      // Negativbank: Polster unter dem liegenden Rumpf, Rollen halten die Unterschenkel
      const an = s0.ankleC;
      const kn = s0.kneeC;
      const lo = s0.neck.clone().addScaledVector(s0.back, 0.105).addScaledVector(s0.up, 0.2);
      const hi = s0.hipC.clone().addScaledVector(s0.back, 0.125).addScaledVector(s0.up, -0.12);
      add(cushion(lo, hi, 0.3, 0.08, mats));
      const post = V(0, 0, mid(kn, an).z - 0.02);
      add(tube(hi.clone().add(V(0, -0.06, 0)), V(0, hi.y - 0.06, post.z), mats, 0.055));
      add(tube(V(0, 0.04, post.z), V(0, hi.y - 0.02, post.z), mats, 0.06));
      add(
        tube(
          lo
            .clone()
            .addScaledVector(s0.up, -0.15)
            .add(V(0, -0.05, 0)),
          V(0, 0.04, lo.z + 0.15),
          mats,
          0.055,
        ),
      );
      add(footRail(V(0, 0, lo.z + 0.1), V(0, 0, post.z + 0.1), mats));
      for (const z of [lo.z + 0.15, post.z]) add(footRail(V(-0.26, 0, z), V(0.26, 0, z), mats));
      const f = V(0, 0, 1).addScaledVector(kn.clone().sub(an).normalize(), -kn.clone().sub(an).normalize().z).normalize();
      const front = an
        .clone()
        .addScaledVector(f, 0.1)
        .add(V(0, 0.05, 0));
      const back = kn.clone().lerp(an, 0.32).addScaledVector(f, -0.115);
      add(roller(front, 0.46, 0.045, mats));
      add(roller(back, 0.46, 0.05, mats));
      add(tube(V(0, back.y, back.z), V(0, hi.y - 0.06, post.z), mats, 0.045));
      add(tube(V(0, hi.y - 0.06, post.z), V(0, front.y, front.z), mats, 0.04));
      break;
    }
    case 'footRoll': {
      // feste Polsterrolle, die die Fersen hält (Nordic Curl)
      const p = V(...g.at);
      add(roller(p, 0.46, 0.05, mats));
      for (const x of [-0.27, 0.27]) add(tube(V(x, p.y, p.z), V(x, 0.03, p.z), mats, 0.045));
      add(footRail(V(-0.3, 0, p.z), V(0.3, 0, p.z), mats));
      break;
    }
    default:
      break;
  }
}
