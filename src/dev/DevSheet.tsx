/**
 * Nur in der Entwicklung: rendert viele Übungen schnell hintereinander mit einem einzigen Renderer (Prüfbögen).
 * `window.htSheet(id, [[k, azVersatz, zoom], …])` → Bilder als Data-URL. Aufruf über /#/dev3d?sheet=1
 */
import { useEffect } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildGear } from '../three/gear3d';
import { loadHuman } from '../three/human3d';
import { spec3D } from '../three/library3d';
import { applyP3, sampleP3 } from '../three/rig';

export default function DevSheet() {
  useEffect(() => {
    void loadHuman().then((body) => {
      const size = 300;
      const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      r.setSize(size, size);
      r.toneMapping = THREE.ACESFilmicToneMapping;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x1c1c1e);
      scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.4;
      scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1a1e, 1));
      const key = new THREE.DirectionalLight(0xffffff, 2);
      key.position.set(2.2, 4, 3);
      scene.add(key, body.root);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 48), new THREE.MeshStandardMaterial({ color: 0x26262b, roughness: 0.95 }));
      floor.rotation.x = -Math.PI / 2;
      scene.add(floor);
      const cam = new THREE.PerspectiveCamera(32, 1, 0.05, 40);
      const w = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
      (window as unknown as { htSheet: unknown }).htSheet = (id: string, shots: [number, number | [number], number, number?][]) => {
        const spec = spec3D(id)!;
        body.setRoles(spec.highlight, spec.secondary, spec.cfg.works);
        for (const S of ['R', 'L'] as const) body.grip[S].clear();
        const g = new THREE.Group();
        scene.add(g);
        const pose = (k: number) => applyP3(body, sampleP3(spec.frames, k));
        const gear = buildGear({ scene: g as unknown as THREE.Scene, b: body, spec, pose });
        const box = new THREE.Box3();
        for (const k of (spec.cfg.period ?? 0) > 4000 ? [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87, 1] : [0, 0.5, 1]) {
          pose(k);
          for (const n of ['head', 'pelvis', 'kneeR', 'kneeL', 'ankleR', 'ankleL', 'elbowR', 'elbowL'] as const) box.expandByPoint(w(body.joints[n]));
          box.expandByPoint(w(body.grip.R));
          box.expandByPoint(w(body.grip.L));
        }
        box.max.y += 0.14;
        box.min.y = Math.max(0, box.min.y - 0.1);
        const c = box.getCenter(new THREE.Vector3());
        const s = box.getSize(new THREE.Vector3());
        const rad = 0.5 * Math.max(s.y, Math.hypot(s.x, s.z)) + 0.15;
        const out = shots.map(([k, daz, zoom, elev]) => {
          pose(k);
          gear.update();
          const base = spec.cfg.az ?? 35;
          const az = THREE.MathUtils.degToRad(Array.isArray(daz) ? daz[0] : base + daz);
          const el = THREE.MathUtils.degToRad(elev ?? spec.cfg.el ?? 10);
          const d = Math.max(1.6, (rad / Math.tan(THREE.MathUtils.degToRad(16))) * zoom);
          cam.position.set(c.x + Math.sin(az) * Math.cos(el) * d, c.y + Math.sin(el) * d, c.z + Math.cos(az) * Math.cos(el) * d);
          cam.lookAt(c);
          r.render(scene, cam);
          return r.domElement.toDataURL('image/jpeg', 0.9);
        });
        scene.remove(g);
        return out;
      };
      // Muskelfigur (für Messungen an der Oberfläche)
      let gm: THREE.SkinnedMesh | null = null;
      body.root.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (m.isSkinnedMesh && m.geometry.attributes.tendon) gm = m;
      });
      const P = gm!.geometry.attributes.position;
      // Abstand Stange (Linie entlang x durch die Griffmitte) zur Körperoberfläche in der Mitte, in cm ab Stangenachse
      (window as unknown as { htBar: unknown }).htBar = (id: string, k: number, half = 0.12) => {
        applyP3(body, sampleP3(spec3D(id)!.frames, k));
        body.root.updateMatrixWorld(true);
        const v = new THREE.Vector3();
        const g = w(body.grip.R).add(w(body.grip.L)).multiplyScalar(0.5);
        let d = 9;
        for (let i = 0; i < P.count; i += 2) {
          gm!.localToWorld(gm!.getVertexPosition(i, v));
          if (Math.abs(v.x) < half) d = Math.min(d, Math.hypot(v.y - g.y, v.z - g.z));
        }
        const l = body.joints.chest.worldToLocal(g.clone());
        return [d * 100, l.y * 100, l.z * 100].map((x) => +x.toFixed(1));
      };
      document.body.dataset.sheet = '1';
    });
  }, []);
  return null;
}
