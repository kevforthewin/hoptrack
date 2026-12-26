/**
 * Geräte der Erweiterung „Studio-Klassiker" (2026-12): Rückenstrecker- und Hip-Thrust-Maschine, Pendel-Kniebeuge, Gymnastikball, Wand,
 * Mini-Band, Springseil, Battle Ropes, SkiErg, Air Bike, fliegender Ball. Aufbau wie gearMore.ts.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Gear } from '../domain/movement';
import type { FrontGear } from '../domain/movementFront';
import { gripPos, handleGrip, mid, V, W } from './gear3d';
import type { Api } from './gearMore';
import { cushion, footRail, hub, padBox, pipe, roller, setPipe, shadow, tube } from './parts3d';
import { MEDBALL_R } from './contacts3d';
import { BALL, PENDULUM, SLAM, WALL_BALL } from './studio3d';
import { weightPlate } from './weights3d';

interface StudioApi extends Api {
  /** Positionen über die Bewegung abtasten (danach wieder Startpose) */
  sampleK: <T>(f: () => T, ks?: number[]) => T[];
}
/** schräge Fußplatte unter beiden Füßen */
function footPlate(a: StudioApi, tilt: number, w = 0.66, d = 0.46) {
  const plate = a.add(shadow(new THREE.Mesh(new RoundedBoxGeometry(w, 0.035, d, 2, 0.012), a.mats.base)));
  plate.rotation.x = THREE.MathUtils.degToRad(tilt);
  plate.position.copy(a.s0.ankleC).add(V(0, -0.093, 0.07).applyAxisAngle(V(1, 0, 0), plate.rotation.x));
  return plate;
}

/** gibt true zurück, wenn das Teil hier gezeichnet wird */
export function studioGear(g: Gear | FrontGear, a: StudioApi): boolean {
  const { b, spec, mats, s0, add, ups, placeStack, sampleK } = a;
  switch (g.k) {
    case 'wall': {
      const h = g.target ? g.target + 0.35 : 2.3;
      const wall = add(shadow(new THREE.Mesh(new THREE.BoxGeometry(1.7, h, 0.08), new THREE.MeshStandardMaterial({ color: 0x34353b, roughness: 0.95 }))));
      wall.position.set(0, h / 2, g.z > 0 ? g.z + 0.04 : g.z - 0.04);
      if (g.target) {
        const t = add(new THREE.Mesh(new THREE.RingGeometry(0.13, 0.155, 48), new THREE.MeshBasicMaterial({ color: 0xc9ccd4, side: THREE.DoubleSide })));
        t.position.set(0, g.target, g.z - 0.003);
      }
      break;
    }
    case 'lowerBackMachine': {
      const top = s0.hipC.y - 0.105;
      const zc = s0.hipC.z + 0.05;
      add(padBox(0.44, 0.09, 0.44, V(0, top - 0.045, zc), mats));
      add(tube(V(0, top - 0.09, zc), V(0, 0.04, zc), mats, 0.08));
      // Beckenstütze hinter dem unteren Rücken
      const sup = V(0, s0.hipC.y + 0.06, s0.hipC.z - 0.19);
      add(padBox(0.3, 0.14, 0.08, sup, mats));
      add(tube(sup.clone().add(V(0, -0.02, -0.05)), V(0, 0.04, sup.z - 0.05), mats, 0.06));
      footPlate(a, spec.frames[0].R.leg.foot ?? 0, 0.5, 0.36);
      const an = s0.ankleC;
      add(tube(V(0, an.y - 0.1, an.z + 0.08), V(0, 0.04, an.z + 0.08), mats, 0.06));
      add(footRail(V(0, 0, sup.z - 0.15), V(0, 0, an.z + 0.25), mats));
      for (const z of [sup.z - 0.08, an.z + 0.12]) add(footRail(V(-0.3, 0, z), V(0.3, 0, z), mats));
      // Haltegriffe neben dem Sitz
      for (const x of [-0.29, 0.29]) {
        add(tube(V(x, top - 0.06, zc - 0.1), V(x, top + 0.1, zc + 0.08), mats, 0.032));
        add(tube(V(0, top - 0.1, zc - 0.08), V(x, top - 0.07, zc - 0.1), mats, 0.04));
      }
      // Hebel mit Rolle am oberen Rücken; Drehachse auf Hüfthöhe
      const pv = s0.hipC.clone().add(V(0, 0.03, 0));
      for (const x of [-0.31, 0.31]) add(hub(V(x, pv.y, pv.z), mats, 0.055, 0.06));
      add(tube(V(-0.34, pv.y, pv.z), V(-0.34, 0.04, pv.z), mats, 0.055));
      add(footRail(V(-0.34, 0, pv.z), V(0, 0, pv.z), mats));
      const rl = add(roller(V(0, 0, 0), 0.4, 0.062, mats));
      const arms = [-0.31, 0.31].map((x) => ({ x, o: add(pipe(0.022, mats.frame)) }));
      const bar = add(pipe(0.018, mats.frame));
      const at = () => {
        const sh = mid(W(b, 'shoulderR'), W(b, 'shoulderL'));
        const q = b.joints.chest.getWorldQuaternion(new THREE.Quaternion());
        return sh.add(V(0, -0.02, -0.215).applyQuaternion(q));
      };
      const p0 = at();
      ups.push(() => {
        const p = at();
        rl.position.copy(p);
        setPipe(bar, V(-0.31, p.y, p.z), V(0.31, p.y, p.z));
        for (const { x, o } of arms) setPipe(o, V(x, pv.y, pv.z), V(x, p.y, p.z));
      });
      placeStack(V(-0.72, 0, s0.hipC.z - 0.3), V(1, 0, 0.35), 1.9, () => at().distanceTo(p0) * 0.5);
      break;
    }
    case 'pendulum': {
      const pv = V(0, PENDULUM.pivot[0], PENDULUM.pivot[1]);
      footPlate(a, PENDULUM.tilt, 0.74, 0.52);
      const an = s0.ankleC;
      const X = 0.36;
      for (const sx of [-X, X]) {
        add(tube(V(sx, 0.04, pv.z), V(sx, pv.y + 0.04, pv.z), mats, 0.075));
        add(tube(V(sx, pv.y - 0.12, pv.z), V(sx, 0.05, pv.z + 0.55), mats, 0.055));
        add(footRail(V(sx, 0, pv.z - 0.2), V(sx, 0, an.z + 0.3), mats));
        add(tube(V(sx * 0.7, 0.03, an.z + 0.22), V(sx * 0.7, an.y + 0.02, an.z + 0.22), mats, 0.05));
      }
      add(footRail(V(-X, 0, pv.z - 0.15), V(X, 0, pv.z - 0.15), mats));
      add(footRail(V(-X, 0, an.z + 0.26), V(X, 0, an.z + 0.26), mats));
      const axle = add(pipe(0.03, mats.chrome));
      setPipe(axle, V(-X - 0.05, pv.y, pv.z), V(X + 0.05, pv.y, pv.z));
      // Pendel: starr mit dem Rumpf – im Rumpfsystem der Startpose aufbauen und um die Achse drehen
      const swing = add(new THREE.Group());
      swing.position.copy(pv);
      const inner = new THREE.Group();
      swing.add(inner);
      const put = <T extends THREE.Object3D>(o: T) => (inner.add(o), o);
      const rel = (p: THREE.Vector3) => p.clone().sub(pv);
      const back = s0.back;
      const lo = rel(s0.hipC.clone().addScaledVector(back, 0.13).addScaledVector(s0.up, -0.07));
      const hi = rel(s0.neck.clone().addScaledVector(back, 0.13).addScaledVector(s0.up, 0.12));
      put(cushion(lo, hi, 0.36, 0.085, mats));
      const spine = [lo, hi].map((p) => p.clone().addScaledVector(back, 0.08));
      put(tube(spine[0], spine[1], mats, 0.07));
      const m1 = spine[0].clone().lerp(spine[1], 0.8);
      const m2 = spine[0].clone().lerp(spine[1], 0.25);
      for (const sx of [-0.2, 0.2]) {
        put(tube(V(sx, 0, 0), m1.clone().setX(sx * 0.5), mats, 0.06));
        put(tube(V(sx, 0, 0), m2.clone().setX(sx * 0.5), mats, 0.05));
      }
      put(tube(V(-0.22, 0, 0), V(0.22, 0, 0), mats, 0.08));
      for (const sx of [-1, 1]) {
        const S = sx < 0 ? 'R' : 'L';
        const sh = rel(W(b, `shoulder${S}`));
        const tp = sh
          .clone()
          .setX(sh.x * 0.68)
          .addScaledVector(s0.up, 0.135);
        put(cushion(tp.clone().addScaledVector(back, 0.12), tp.clone().addScaledVector(back, -0.09), 0.1, 0.075, mats));
        put(
          tube(
            tp.clone().addScaledVector(back, 0.12),
            hi
              .clone()
              .setX(sh.x * 0.5)
              .addScaledVector(back, 0.06),
            mats,
            0.035,
          ),
        );
        b.grip[S].add(handleGrip(mats));
        // Griffbügel zum Schulterpolster
        put(tube(rel(s0.grips[S]).addScaledVector(s0.up, 0.0), tp.clone().addScaledVector(back, -0.06), mats, 0.028));
        // Gewichte hinten am Pendel, gegenüber der Achse
        const horn = m2.clone().setX(sx * 0.12);
        const end = horn.clone().setX(sx * 0.5);
        const h = put(pipe(0.025, mats.chrome));
        setPipe(h, horn, end);
        const pl = put(weightPlate(0.2, 0.045, mats));
        pl.position.copy(horn.clone().setX(sx * 0.4));
        pl.rotation.set(0, 0, Math.PI / 2);
      }
      const ang = () => {
        const h = mid(W(b, 'hipR'), W(b, 'hipL')).sub(pv);
        return Math.atan2(-h.y, h.z);
      };
      const a0 = ang();
      ups.push(() => (inner.rotation.x = ang() - a0));
      break;
    }
    case 'gymBall': {
      const ball = add(shadow(new THREE.Mesh(new THREE.SphereGeometry(BALL.r, 48, 32), new THREE.MeshStandardMaterial({ color: 0x5b6472, roughness: 0.45 }))));
      // feine Rillen machen das Rollen sichtbar
      for (let i = -3; i <= 3; i++) {
        const lat = i * 0.22;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(BALL.r * Math.cos(lat) + 0.0005, 0.0028, 6, 64), new THREE.MeshStandardMaterial({ color: 0x7b8594, roughness: 0.6 }));
        ring.position.y = BALL.r * Math.sin(lat);
        ring.rotation.x = Math.PI / 2;
        ball.add(ring);
      }
      ball.rotation.z = Math.PI / 2 - 0.35;
      const base = ball.quaternion.clone();
      ups.push((k) => {
        const z = BALL.z(k);
        ball.position.set(0, BALL.r, z);
        ball.quaternion.setFromAxisAngle(V(1, 0, 0), (z - BALL.z(0)) / BALL.r).multiply(base);
      });
      break;
    }
    case 'hipThrustMachine': {
      // Rückenpolster, Beckenrolle an zwei Hebeln mit Drehachse hinter dem Rücken, Fußplatte, Gewichtsscheiben
      const sh = s0.shC;
      const n = s0.back;
      const padC = sh.clone().addScaledVector(n, 0.15).addScaledVector(s0.up, -0.12);
      add(roller(V(0, padC.y, padC.z), 0.62, 0.075, mats));
      const X = 0.5;
      for (const sx of [-X, X]) {
        add(tube(V(sx, 0.04, padC.z), V(sx, padC.y + 0.02, padC.z), mats, 0.06));
        add(footRail(V(sx, 0, padC.z - 0.42), V(sx, 0, s0.ankleC.z + 0.25), mats));
      }
      setPipe(add(pipe(0.022, mats.frame)), V(-X, padC.y, padC.z), V(X, padC.y, padC.z));
      // Sitzfläche unten zum Einsteigen
      const seat = V(0, 0.12, s0.hipC.z - 0.02);
      add(padBox(0.4, 0.07, 0.34, seat, mats));
      add(tube(V(0, 0.09, seat.z), V(0, 0.03, seat.z), mats, 0.1));
      footPlate(a, -14, 0.74, 0.46);
      for (const z of [padC.z - 0.36, s0.ankleC.z + 0.2]) add(footRail(V(-X, 0, z), V(X, 0, z), mats));
      const pelvisPad = () => mid(W(b, 'hipR'), W(b, 'hipL')).add(V(0, 0.09, 0.212).applyQuaternion(b.joints.pelvis.getWorldQuaternion(new THREE.Quaternion())));
      const pts = sampleK(pelvisPad);
      // Drehachse: gleich weit von Start- und Endlage, hinten auf Polsterhöhe
      const pv = padC.clone().add(V(0, 0, -0.2));
      const [p0, p1] = [pts[0], pts[pts.length - 1]];
      const m = mid(p0, p1);
      const dir = p1.clone().sub(p0);
      pv.y = m.y + ((m.z - pv.z) * dir.z) / dir.y;
      pv.y = THREE.MathUtils.clamp(pv.y, 0.3, 0.75);
      const pad = add(roller(V(0, 0, 0), 0.46, 0.07, mats));
      const arms = [-X + 0.06, X - 0.06].map((x) => ({ x, o: add(pipe(0.026, mats.frame)), h: add(pipe(0.024, mats.chrome)), pl: add(weightPlate(0.18, 0.05, mats)) }));
      const bar = add(pipe(0.02, mats.frame));
      for (const sx of [-X, X]) {
        add(hub(V(sx - Math.sign(sx) * 0.05, pv.y, pv.z), mats, 0.05, 0.08));
        add(tube(V(sx, 0.04, pv.z), V(sx, pv.y, pv.z), mats, 0.055));
      }
      for (const S of ['R', 'L'] as const) b.grip[S].add(handleGrip(mats));
      ups.push(() => {
        const p = pelvisPad();
        pad.position.copy(p);
        setPipe(bar, V(-X + 0.06, p.y, p.z), V(X - 0.06, p.y, p.z));
        for (const { x, o, h, pl } of arms) {
          const e = V(x, p.y, p.z);
          setPipe(o, V(x, pv.y, pv.z), e);
          const q = V(x, pv.y, pv.z).lerp(e, 0.3);
          const sx = Math.sign(x);
          setPipe(h, q, q.clone().add(V(sx * 0.24, 0, 0)));
          pl.position.copy(q).add(V(sx * 0.15, 0, 0));
          pl.rotation.set(0, 0, Math.PI / 2);
        }
      });
      break;
    }
    case 'donkeyCalf': {
      // Wadenmaschine vorgebeugt: Stufe, Unterarmpolster vorne, Polster auf dem unteren Rücken an einem Hebel
      const top = 0.132;
      const z0 = 0.12;
      add(shadow(new THREE.Mesh(new RoundedBoxGeometry(0.62, top, 0.24, 2, 0.012), mats.base))).position.set(0, top / 2, z0 + 0.12);
      const el = W(b, 'elbowR');
      const ay = el.y - 0.075;
      add(padBox(0.6, 0.08, 0.34, V(0, ay, el.z + 0.13), mats));
      const zc = el.z + 0.13;
      for (const sx of [-0.24, 0.24]) add(tube(V(sx, ay - 0.05, zc), V(sx, 0.04, zc), mats, 0.06));
      setPipe(add(pipe(0.016, mats.chrome)), V(-0.17, ay, s0.grips.R.z), V(-0.17, s0.grips.R.y + 0.07, s0.grips.R.z));
      setPipe(add(pipe(0.016, mats.chrome)), V(0.17, ay, s0.grips.R.z), V(0.17, s0.grips.R.y + 0.07, s0.grips.R.z));
      for (const x of [-0.24, 0.24]) add(footRail(V(x, 0, -0.75), V(x, 0, zc + 0.1), mats));
      for (const z of [-0.7, zc + 0.05]) add(footRail(V(-0.32, 0, z), V(0.32, 0, z), mats));
      const at = () => mid(W(b, 'hipR'), W(b, 'hipL')).add(V(0, 0.128, 0.03));
      const pv = V(0, 1.12, -0.7);
      add(tube(V(0, 0.04, pv.z), V(0, pv.y + 0.04, pv.z), mats, 0.085));
      add(hub(pv, mats, 0.055, 0.14));
      const pad = add(padBox(0.34, 0.075, 0.22, V(0, 0, 0), mats));
      const arm = add(pipe(0.028, mats.frame));
      const p0 = at();
      ups.push(() => {
        const p = at();
        pad.position.copy(p);
        const e = p.clone().add(V(0, 0.06, -0.02));
        setPipe(arm, pv, e);
      });
      placeStack(V(0, 0, pv.z - 0.2), V(0, 0, 1), 1.9, () => at().y - p0.y);
      break;
    }
    case 'miniBand': {
      // Band liegt um beide Beine, knapp über den Knien
      const mat = new THREE.MeshStandardMaterial({ color: 0x5f7f9f, roughness: 0.7, side: THREE.DoubleSide });
      const cuffs = (['R', 'L'] as const).map((S) => ({ S, o: add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.076, 0.036, 28, 1, true), mat))) }));
      const strips = [-1, 1].map((f) => ({ f, o: add(shadow(new THREE.Mesh(new THREE.BoxGeometry(1, 0.036, 0.004), mat))) }));
      const at = (S: 'R' | 'L') => W(b, `knee${S}`).lerp(W(b, `hip${S}`), 0.24);
      ups.push(() => {
        for (const { S, o } of cuffs) {
          o.position.copy(at(S));
          o.quaternion.setFromUnitVectors(
            V(0, 1, 0),
            W(b, `hip${S}`)
              .sub(W(b, `knee${S}`))
              .normalize(),
          );
        }
        const [r, l] = [at('R'), at('L')];
        const up = W(b, 'hipR').sub(W(b, 'kneeR')).normalize();
        const n = V(1, 0, 0).cross(up).normalize();
        for (const { f, o } of strips) {
          const off = n.clone().multiplyScalar(f * 0.07);
          const [p, q] = [r.clone().add(off), l.clone().add(off)];
          const x = q.clone().sub(p);
          o.scale.x = x.length();
          o.position.copy(mid(p, q));
          x.normalize();
          const z = x.clone().cross(up).normalize();
          o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z));
        }
      });
      break;
    }
    case 'jumpRope': {
      const mat = new THREE.MeshStandardMaterial({ color: 0xc9ccd4, roughness: 0.5 });
      const N = 40;
      const geo = () => new THREE.TubeGeometry(new THREE.LineCurve3(V(0, 0, 0), V(0, 1, 0)), N, 0.005, 6);
      const rope = add(shadow(new THREE.Mesh(geo(), mat)));
      for (const S of ['R', 'L'] as const) b.grip[S].add(handleGrip(mats));
      ups.push((k) => {
        const w = k * 4 * Math.PI; // zwei Umdrehungen je Runde, bei 0 unten
        const [r, l] = [gripPos(b, 'R').add(V(-0.03, 0, 0)), gripPos(b, 'L').add(V(0.03, 0, 0))];
        // unten knapp am Boden, oben über dem Kopf
        const c = mid(r, l);
        const R = Math.max(0.1, c.y - 0.012);
        const pts = Array.from({ length: 25 }, (_, i) => {
          const u = i / 24;
          const s = Math.sin(Math.PI * u);
          const rad = R * Math.pow(s, 0.62);
          const p = r.clone().lerp(l, u);
          p.x += Math.sin(2 * Math.PI * u) * -0.1;
          return p.add(V(0, -Math.cos(w) * rad, -Math.sin(w) * rad));
        });
        rope.geometry.dispose();
        rope.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, 0.005, 6);
      });
      break;
    }
    case 'slamBall': {
      // Ball in den Händen – oder in der Luft (Wurf auf den Boden bzw. an die Wand)
      const ball = add(shadow(new THREE.Mesh(new THREE.SphereGeometry(MEDBALL_R, 40, 28), mats.pad)));
      const hands = () => mid(gripPos(b, 'R'), gripPos(b, 'L'));
      const T = g.path === 'slam' ? SLAM : WALL_BALL;
      const [p0, p1] = sampleK(hands, g.path === 'slam' ? [SLAM.release, SLAM.pick] : [WALL_BALL.release, WALL_BALL.catch]);
      const end = g.path === 'slam' ? SLAM.pick : WALL_BALL.catch;
      ups.push((k) => {
        if (k <= T.release || k >= end) return void ball.position.copy(hands());
        if (g.path === 'slam') {
          const u = Math.min(1, (k - SLAM.release) / (SLAM.floor - SLAM.release));
          const y =
            u < 1 ? THREE.MathUtils.lerp(p0.y, MEDBALL_R, u) : MEDBALL_R + 0.05 * Math.max(0, Math.sin(((k - SLAM.floor) / 0.09) * Math.PI)) * (k < SLAM.floor + 0.09 ? 1 : 0);
          ball.position.set(0, y, THREE.MathUtils.lerp(p0.z, SLAM.floorZ, u));
          return;
        }
        // hoch zum Ziel, von der Wand zurück in die Hände (Wurfbahn)
        const top = new THREE.Vector3(0, WALL_BALL.target, WALL_BALL.z - MEDBALL_R);
        const m = (WALL_BALL.release + WALL_BALL.catch) / 2 - 0.02;
        const up = k < m;
        const u = up ? (k - WALL_BALL.release) / (m - WALL_BALL.release) : (k - m) / (WALL_BALL.catch - m);
        const [q0, q1] = up ? [p0, top] : [top, p1];
        ball.position.lerpVectors(q0, q1, u).setY(up ? q0.y + (q1.y - q0.y) * (1 - (1 - u) ** 2) : q0.y + (q1.y - q0.y) * u * u);
      });
      break;
    }
    case 'battleRopes': {
      const mat = new THREE.MeshStandardMaterial({ color: 0x24252a, roughness: 0.85 });
      const anchor = V(0, 0.06, 2.05);
      add(tube(V(-0.12, 0.03, anchor.z), V(0.12, 0.03, anchor.z), mats, 0.05));
      add(tube(V(0, 0.03, anchor.z), V(0, 0.12, anchor.z), mats, 0.04));
      const y0 = sampleK(() => mid(gripPos(b, 'R'), gripPos(b, 'L')).y)[0];
      const ropes = (['R', 'L'] as const).map((S) => ({ S, o: add(shadow(new THREE.Mesh(new THREE.BufferGeometry(), mat))), tip: add(pipe(0.024, mats.pad)) }));
      ups.push((k) => {
        for (const { S, o, tip } of ropes) {
          const h = gripPos(b, S);
          const sx = S === 'R' ? -1 : 1;
          const ph = 2 * Math.PI * k + (S === 'R' ? 0 : Math.PI);
          const N = 34;
          const pts = Array.from({ length: N + 1 }, (_, i) => {
            const u = i / N;
            // Wellen laufen von der Hand zum Anker und werden flacher
            const sag = THREE.MathUtils.lerp(y0, 0.05, Math.min(1, u * 1.35)) * (1 - u * 0.2);
            const wave = 0.19 * (1 - u) ** 0.8 * Math.sin(ph - u * 4.6 * Math.PI);
            const y = u === 0 ? h.y : Math.max(0.024, THREE.MathUtils.lerp(h.y, sag + wave, Math.min(1, u * 9)));
            return V(THREE.MathUtils.lerp(h.x, sx * 0.05, u), y, THREE.MathUtils.lerp(h.z, anchor.z, u));
          });
          o.geometry.dispose();
          o.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.018, 10);
          const d = pts[1].clone().sub(pts[0]).normalize();
          setPipe(tip, h.clone().addScaledVector(d, -0.09), h.clone().addScaledVector(d, 0.1));
        }
      });
      break;
    }
    case 'skiErg': {
      // Säule mit Windrad oben, zwei Zugseile mit Griffen, Standplatte
      const z = s0.hipC.z + 0.72;
      add(padBox(0.7, 0.03, 1.15, V(0, 0.015, z - 0.45), mats)).material = mats.base;
      for (const x of [-0.13, 0.13]) add(tube(V(x, 0.04, z), V(x, 1.75, z), mats, 0.05));
      add(padBox(0.3, 1.2, 0.05, V(0, 0.95, z), mats)).material = mats.base;
      const c = V(0, 1.98, z + 0.02);
      const cage = add(shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 48), mats.frame)));
      cage.rotation.x = Math.PI / 2;
      cage.position.copy(c);
      const rim = add(shadow(new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.02, 12, 48), mats.base)));
      rim.position.copy(c).add(V(0, 0, -0.08));
      const fan = add(new THREE.Group());
      fan.position.copy(c).add(V(0, 0, -0.085));
      for (let i = 0; i < 8; i++) {
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.004), mats.accent);
        const h = new THREE.Group();
        bl.position.y = 0.12;
        h.add(bl);
        h.rotation.z = (i / 8) * Math.PI * 2;
        fan.add(h);
      }
      const mon = add(padBox(0.18, 0.12, 0.03, V(0, 1.5, z - 0.06), mats));
      mon.material = mats.pad;
      add(tube(V(-0.22, 1.9, z - 0.13), V(0.22, 1.9, z - 0.13), mats, 0.045));
      const cords = (['R', 'L'] as const).map((S) => {
        b.grip[S].add(handleGrip(mats));
        return { S, o: add(pipe(0.005, mats.accent)), p: V(S === 'R' ? -0.17 : 0.17, 1.88, z - 0.15) };
      });
      ups.push((k) => {
        for (const { S, o, p } of cords) setPipe(o, p, gripPos(b, S));
        fan.rotation.z = -k * Math.PI * 2;
      });
      break;
    }
    case 'airBike': {
      // großes Windrad vorne, zwei Griffhebel mit Drehpunkt unten am Rahmen
      const ped = sampleK(() => mid(W(b, 'ankleR'), W(b, 'ankleL')), [0, 0.25, 0.5, 0.75])
        .reduce((x, y) => x.add(y), V(0, 0, 0))
        .multiplyScalar(0.25);
      const c = V(0, 0.44, ped.z + 0.62);
      const R = 0.33;
      const cage = add(
        shadow(
          new THREE.Mesh(
            new THREE.CylinderGeometry(R, R, 0.1, 56, 1, true),
            new THREE.MeshStandardMaterial({ color: 0x2a2b30, roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide }),
          ),
        ),
      );
      cage.rotation.z = Math.PI / 2;
      cage.position.copy(c);
      for (const x of [-0.05, 0.05])
        for (const r of [R, R * 0.72, R * 0.44]) {
          const ring = add(shadow(new THREE.Mesh(new THREE.TorusGeometry(r, r === R ? 0.014 : 0.004, 8, 56), r === R ? mats.frame : mats.chrome)));
          ring.rotation.y = Math.PI / 2;
          ring.position.copy(c).setX(x);
        }
      const fan = add(new THREE.Group());
      fan.position.copy(c);
      for (let i = 0; i < 10; i++) {
        const h = new THREE.Group();
        const bl = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.07, R * 0.78, 0.006), mats.accent));
        bl.position.y = R * 0.52;
        bl.rotation.y = 0.5;
        h.add(bl);
        h.rotation.x = (i / 10) * Math.PI * 2;
        fan.add(h);
      }
      fan.add(hub(V(0, 0, 0), mats, 0.05, 0.12));
      add(tube(V(0, 0.06, c.z), V(0, 0.12, c.z), mats, 0.06));
      const pv = V(0, 0.12, ped.z + 0.4);
      const levers = (['R', 'L'] as const).map((S) => {
        b.grip[S].add(handleGrip(mats));
        const x = S === 'R' ? -0.21 : 0.21;
        add(hub(V(x, pv.y, pv.z), mats, 0.035, 0.05));
        return { S, x, lo: add(pipe(0.018, mats.frame)), up: add(pipe(0.017, mats.frame)) };
      });
      add(tube(V(-0.21, pv.y, pv.z), V(0.21, pv.y, pv.z), mats, 0.045));
      ups.push((k) => {
        fan.rotation.x = k * Math.PI * 2;
        for (const { S, x, lo, up } of levers) {
          const g0 = gripPos(b, S);
          // Hebel läuft vor dem Knie nach oben und knickt unter dem Griff nach hinten
          const kneeZ = V(g0.x * 0.95, g0.y - 0.16, g0.z + 0.07);
          setPipe(lo, V(x, pv.y, pv.z), kneeZ);
          setPipe(up, kneeZ, g0);
        }
      });
      break;
    }
    default:
      return false;
  }
  return true;
}
