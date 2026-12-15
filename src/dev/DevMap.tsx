/**
 * Nur in der Entwicklung: 3D-Figur frontal von vorne/hinten (orthografisch, transparenter Hintergrund)
 * für die Muskelkarte (scripts/render-musclemap.cjs). `hl` färbt die genannten Bereiche als Ziel ein.
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { type Highlight } from '../domain/movement';
import { loadHuman } from '../three/human3d';
import { spec3DFor } from '../three/library3d';
import { applyP3, sampleP3 } from '../three/rig';

/** `az`: Blickwinkel in Grad (0 = vorne), `cy`/`span`: Ausschnitt als Anteil der Körperhöhe (Mitte, Höhe) */
export default function DevMap({ view, hl, w, h, az, cy, span }: { view: 'front' | 'back'; hl: Highlight[]; w: number; h: number; az?: number; cy?: number; span?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const hlKey = hl.join(',');
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    // gleichmäßiges Licht von vorne bzw. hinten, damit beide Ansichten gleich hell sind
    const a = THREE.MathUtils.degToRad(az ?? (view === 'front' ? 0 : 180));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2a2e, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(3 * Math.sin(a) + 1.5 * Math.cos(a), 3, 3 * Math.cos(a) - 1.5 * Math.sin(a));
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.7);
    fill.position.set(2 * Math.sin(a) - 2 * Math.cos(a), 1, 2 * Math.cos(a) + 2 * Math.sin(a));
    scene.add(fill);
    let disposed = false;
    loadHuman().then((body) => {
      if (disposed) return;
      scene.add(body.root);
      body.setRoles(hlKey ? (hlKey.split(',') as Highlight[]) : [], []);
      // entspannter Stand: Arme leicht vom Körper weg (Anfang des Seitheben), damit Rumpf und Arme frei sichtbar sind
      const stand = spec3DFor(['lateral-raise']);
      // ohne Hanteln: entspannte, offene Hand statt Faust
      if (stand) applyP3(body, { ...sampleP3(stand.frames, 0), fist: 12 });
      body.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(body.root);
      const c = box.getCenter(new THREE.Vector3());
      const H = box.max.y - box.min.y;
      if (cy !== undefined) c.y = box.min.y + cy * H;
      const half = ((span ?? 1) * H * 1.04) / 2;
      const cam = new THREE.OrthographicCamera((-half * w) / h, (half * w) / h, half, -half, 0.1, 20);
      cam.position.set(c.x + 5 * Math.sin(a), c.y, c.z + 5 * Math.cos(a));
      cam.lookAt(c);
      renderer.render(scene, cam);
      el.dataset.ready = '1';
    });
    return () => {
      disposed = true;
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, [view, hlKey, w, h, az, cy, span]);
  return <div ref={host} style={{ width: w, height: h }} />;
}
