/**
 * Exportiert Skelett-Bewegung und Geräte aller 3D-Übungen für die Blender-Animationen
 * (scripts/anatomy/animate.py). Läuft nur mit EXPORT3D=<ordner> und ZJOINTS=<zjoints.json>:
 *
 *   EXPORT3D=/tmp/exp ZJOINTS=/tmp/zjoints.json npx vitest run src/three/export.dbg.test.ts
 *
 * Ausgabe:
 *  rig.json      – Knochen, Bindpose (MakeHuman so gestellt wie die Z-Anatomy-Figur), Gelenke beider Figuren
 *  skin.bin      – MakeHuman-Haut und App-Muskeln in dieser Pose (Positionen, Gewichte, Muskel-Teil)
 *  <key>.json    – je Übung: Kamera, Bildfolge (Zeitpunkt k), Knochen-Matrizen und Geräte je Bild
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { it } from 'vitest';
import { loadHuman, type Body3D } from './human3d';
import { buildGear } from './gear3d';
import { spec3D } from './library3d';
import { applyP3, sampleP3, type P3 } from './rig';
import { TECHNIK_KEYS } from '../domain/technik';
import { cycle } from '../domain/movement';
import muscleMeta from '../assets/muscles.json';

const OUT = process.env.EXPORT3D;
const buf = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};
const arr = (m: THREE.Matrix4) => m.elements.map((x) => Math.round(x * 1e6) / 1e6);
/** Z-Anatomy (z oben, Blick −y) → App (y oben, Blick +z) */
const fromZ = (p: number[]) => new THREE.Vector3(p[0], p[2], -p[1]);

const PERIOD = 3.4;
const FPS = 24;

/** Bildfolge des Videos: Zeitpunkt k je Bild und die (weniger) tatsächlich zu rendernden k-Werte */
function timeline(loop: boolean, periodSec: number) {
  const n = Math.round(periodSec * FPS);
  const ks = Array.from({ length: n }, (_, i) => (loop ? i / n : cycle(i / n)));
  // gleiche/benachbarte k zusammenfassen (Abstand < 1/60): spart Renderzeit, ohne zu ruckeln
  const uniq: number[] = [];
  for (const k of [...ks].sort((a, b) => a - b)) if (!uniq.length || k - uniq[uniq.length - 1] > 1 / 60) uniq.push(k);
  const frameOf = ks.map((k) => uniq.reduce((best, u, i) => (Math.abs(u - k) < Math.abs(uniq[best] - k) ? i : best), 0));
  return { renders: uniq, frames: frameOf };
}

function muscleParts(b: ArrayBuffer) {
  const M = muscleMeta as unknown as { vertices: number; triangles: number };
  const n = M.vertices;
  const t = M.triangles;
  let off = 0;
  const skip = (bytes: number) => (off += bytes + ((4 - (bytes % 4)) % 4));
  skip(n * 12);
  skip(t * 6);
  skip(n * 4);
  skip(n * 4);
  skip(n); // region
  return new Uint8Array(b.slice(off, off + n));
}

/** MakeHuman in die Haltung der Z-Anatomy-Figur bringen: Arme hängend, Handflächen nach vorne, Beine gerade */
function matchPose(body: Body3D, Z: Record<string, number[]>): P3 {
  const J = body.joints;
  body.root.updateMatrixWorld(true);
  const wp = (n: keyof typeof J) => J[n].getWorldPosition(new THREE.Vector3());
  const side = (S: 'R' | 'L') => {
    const s = S === 'R' ? -1 : 1;
    const sh = wp(`shoulder${S}`);
    const el = wp(`elbow${S}`);
    const wr = wp(`wrist${S}`);
    const g = body.grip[S].getWorldPosition(new THREE.Vector3());
    const ua = fromZ(Z[`elbow${S}`])
      .sub(fromZ(Z[`shoulder${S}`]))
      .normalize();
    const fa = fromZ(Z[`wrist${S}`])
      .sub(fromZ(Z[`elbow${S}`]))
      .normalize();
    const elbow = sh.clone().addScaledVector(ua, el.distanceTo(sh));
    const hand = elbow.clone().addScaledVector(fa, wr.distanceTo(el) + g.distanceTo(wr));
    const hip = wp(`hip${S}`);
    const legLen = wp(`knee${S}`).distanceTo(hip) + wp(`ankle${S}`).distanceTo(wp(`knee${S}`));
    const dz = -(Z[`ankle${S}`][1] - Z[`hip${S}`][1]);
    return {
      arm: {
        hand: [hand.x, hand.y - sh.y, hand.z - sh.z] as [number, number, number],
        elbow: [elbow.x, elbow.y - sh.y, elbow.z - sh.z] as [number, number, number],
        space: 'shoulder' as const,
        pole: [0, 0, -1] as [number, number, number],
        // Handflächen nach vorne: Zeigefinger zeigt nach außen
        grip: [s, 0, 0] as [number, number, number],
      },
      leg: { ankle: [hip.x, hip.y - Math.sqrt(legLen * legLen - dz * dz) * 0.999, hip.z + dz] as [number, number, number], pole: [0, 0, 1] as [number, number, number], foot: 0 },
    };
  };
  const pelvis = wp('pelvis');
  return { pelvis: [pelvis.x, pelvis.y, pelvis.z], pitch: 0, spine: 0, shrug: 0, fist: 0, R: side('R'), L: side('L') };
}

it.skipIf(!OUT)(
  'Export für Blender',
  async () => {
    mkdirSync(OUT!, { recursive: true });
    const Z = JSON.parse(readFileSync(process.env.ZJOINTS!, 'utf8')) as Record<string, number[]>;
    const muscleBuf = buf('src/assets/muscles.bin');
    const body = await loadHuman(buf('src/assets/human.bin'), muscleBuf);
    const meshes: THREE.SkinnedMesh[] = [];
    body.root.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && meshes.push(o as THREE.SkinnedMesh));
    const bones = meshes[0].skeleton.bones;

    // ---------- Bindpose ----------
    applyP3(body, matchPose(body, Z));
    body.root.updateMatrixWorld(true);
    const jointNames = [...Object.keys(body.joints)] as (keyof Body3D['joints'])[];
    const mhJoints = Object.fromEntries(jointNames.map((n) => [n, body.joints[n].getWorldPosition(new THREE.Vector3()).toArray()]));
    for (const S of ['R', 'L'] as const) mhJoints[`grip${S}`] = body.grip[S].getWorldPosition(new THREE.Vector3()).toArray();
    const parts: Buffer[] = [];
    const meshMeta = meshes.map((m, mi) => {
      const pos = m.geometry.getAttribute('position');
      const si = m.geometry.getAttribute('skinIndex');
      const sw = m.geometry.getAttribute('skinWeight');
      const n = pos.count;
      const p = new Float32Array(n * 3);
      const idx = new Uint8Array(n * 4);
      const w = new Float32Array(n * 4);
      const v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(pos, i);
        m.applyBoneTransform(i, v);
        v.applyMatrix4(m.matrixWorld);
        p.set([v.x, v.y, v.z], i * 3);
        for (let c = 0; c < 4; c++) {
          idx[i * 4 + c] = si.getComponent(i, c);
          w[i * 4 + c] = sw.getComponent(i, c);
        }
      }
      parts.push(Buffer.from(p.buffer), Buffer.from(idx.buffer), Buffer.from(w.buffer));
      if (mi === 1) parts.push(Buffer.from(muscleParts(muscleBuf)));
      return { kind: mi === 0 ? 'skin' : 'muscle', vertices: n };
    });
    writeFileSync(`${OUT}/skin.bin`, Buffer.concat(parts));
    const bindMats = bones.map((b) => arr(b.matrixWorld));
    writeFileSync(
      `${OUT}/rig.json`,
      JSON.stringify({
        bones: bones.map((b) => b.name),
        bind: bindMats,
        meshes: meshMeta,
        muscleParts: (muscleMeta as unknown as { parts: { name: string; region: string }[] }).parts,
        mhJoints,
        zJoints: Z,
        keys: TECHNIK_KEYS,
      }),
    );

    // ---------- Übungen ----------
    const only = process.env.KEYS?.split(',');
    for (const key of TECHNIK_KEYS) {
      if (only && !only.includes(key)) continue;
      const spec = spec3D(key);
      if (!spec) continue;
      const pose = (k: number) => applyP3(body, sampleP3(spec.frames, k));
      const group = new THREE.Group();
      // Griffe/Hanteln hängen an den Händen der Figur: vor jeder Übung leeren
      for (const S of ['R', 'L'] as const) body.grip[S].clear();
      const gear = buildGear({ scene: group as unknown as THREE.Scene, b: body, spec, pose });

      // Kamera wie in der App (Exercise3D): Bewegungsraum einrahmen, Blick von schräg vorne
      const box = new THREE.Box3();
      for (const k of [0, 0.5, 1]) {
        pose(k);
        for (const n of ['head', 'pelvis', 'kneeR', 'kneeL', 'ankleR', 'ankleL', 'elbowR', 'elbowL'] as const)
          box.expandByPoint(body.joints[n].getWorldPosition(new THREE.Vector3()));
        box.expandByPoint(body.grip.R.getWorldPosition(new THREE.Vector3()));
        box.expandByPoint(body.grip.L.getWorldPosition(new THREE.Vector3()));
      }
      box.max.y += 0.14;
      box.min.y = Math.max(0, box.min.y - 0.1);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const radius = 0.5 * Math.max(size.y, Math.hypot(size.x, size.z)) + 0.15;
      const dist = Math.max(1.6, (radius / Math.tan(THREE.MathUtils.degToRad(16))) * 1.0);
      const az = THREE.MathUtils.degToRad(spec.cfg.az ?? 35);
      const el = THREE.MathUtils.degToRad(10);
      const cam = [center.x + Math.sin(az) * Math.cos(el) * dist, center.y + Math.sin(el) * dist, center.z + Math.cos(az) * Math.cos(el) * dist];

      const tl = timeline(!!spec.loop, spec.loop ? (spec.cfg.period ?? 1500) / 1000 : (spec.cfg.period ?? PERIOD * 1000) / 1000);
      // Geräte: Geometrie einmal, Matrizen je Bild; Linien (Seile, Ketten) als Punktfolgen je Bild
      pose(tl.renders[0]);
      gear.update();
      group.updateMatrixWorld(true);
      const solids: THREE.Mesh[] = [];
      const lines: THREE.Line[] = [];
      for (const root of [group, body.grip.R, body.grip.L])
        root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) solids.push(o as THREE.Mesh);
          else if ((o as THREE.Line).isLine) lines.push(o as THREE.Line);
        });
      const gearMeta = solids.map((m) => {
        const g = m.geometry.index ? m.geometry : m.geometry;
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
        return {
          name: m.name || m.geometry.type,
          color: mat.color ? `#${mat.color.getHexString()}` : '#888888',
          roughness: mat.roughness ?? 0.6,
          metalness: mat.metalness ?? 0,
          opacity: mat.transparent ? mat.opacity : 1,
          position: Array.from(g.getAttribute('position').array as Float32Array, (x) => Math.round(x * 1e5) / 1e5),
          index: g.index ? Array.from(g.index.array) : null,
        };
      });
      const frames = tl.renders.map((k) => {
        pose(k);
        gear.update();
        group.updateMatrixWorld(true);
        body.root.updateMatrixWorld(true);
        return {
          k,
          bones: bones.map((b) => arr(b.matrixWorld)),
          gear: solids.map((m) => (m.visible ? arr(m.matrixWorld) : null)),
          lines: lines.map((l) => {
            const p = l.geometry.getAttribute('position');
            const out: number[] = [];
            const v = new THREE.Vector3();
            for (let i = 0; i < p.count; i++) {
              v.fromBufferAttribute(p, i).applyMatrix4(l.matrixWorld);
              out.push(...v.toArray().map((x) => Math.round(x * 1e5) / 1e5));
            }
            return out;
          }),
        };
      });
      writeFileSync(
        `${OUT}/${key}.json`,
        JSON.stringify({
          key,
          title: spec.title,
          highlight: spec.highlight,
          secondary: spec.secondary,
          loop: !!spec.loop,
          fps: FPS,
          camera: { position: cam, target: center.toArray(), fov: 32 },
          timeline: tl.frames,
          gear: gearMeta,
          frames,
        }),
      );
    }
  },
  600000,
);
