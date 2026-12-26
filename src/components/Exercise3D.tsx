/**
 * 3D-Ansicht einer Übung: anatomische Figur („Ecorche“ von Galan, CC BY 4.0; Hände MakeHuman) mit Gerät,
 * mit dem Finger 360° drehbar. Wird nur bei Bedarf geladen (three.js ist groß).
 */
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { cycle } from '../domain/movement';
import { loadHuman } from '../three/human3d';
import { buildGear } from '../three/gear3d';
import { spec3DFor } from '../three/library3d';
import { applyP3, sampleP3 } from '../three/rig';

const PERIOD = 3400;

export default function Exercise3D({
  ids,
  progress,
  azimuth,
  distance,
  className = 'h-80 w-full',
  fit = 1.05,
  focus,
  elevation,
  label,
  onReady,
  onError,
}: {
  /** Ansichten der Übung (2D-IDs); die passende 3D-Fassung wird daraus gewählt */
  ids: string[];
  /** fester Zeitpunkt (Screenshots) */
  progress?: number;
  azimuth?: number;
  distance?: number;
  className?: string;
  /** Abstand relativ zur Bildfüllung (kleiner = näher dran) */
  fit?: number;
  /** nur Entwicklung/Prüfbogen: Kamera auf dieses Gelenk richten (z. B. wristR) */
  focus?: string;
  /** Kamerahöhe in Grad */
  elevation?: number;
  /** Beschreibung für Screenreader */
  label?: string;
  /** erstes Bild ist gezeichnet */
  onReady?: () => void;
  /** Laden gescheitert (z. B. kein Netz) */
  onError?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const idsKey = ids.join(',');
  const on = useRef({ onReady, onError });
  on.current = { onReady, onError };
  useEffect(() => {
    const spec = spec3DFor(idsKey.split(','));
    const el = host.current!;
    if (!spec) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: progress !== undefined });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, w / h, 0.05, 40);

    // Licht: Umgebungslicht eines Studios (RoomEnvironment, gefiltert) für weiche, räumliche Muskeln,
    // Hauptlicht von vorne-oben (Schatten nur auf Boden und Geräte), kühles Kantenlicht von hinten
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.3;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x1a1a1e, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2.2, 4, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -2.2;
    key.shadow.camera.right = 2.2;
    key.shadow.camera.top = 3;
    key.shadow.camera.bottom = -1.5;
    key.shadow.radius = 4;
    // gegen Schatten-Akne auf der eigenen Haut
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.025;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fb7ff, 1.4);
    rim.position.set(-3, 2.5, -3);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffe2cc, 0.5);
    fill.position.set(-2.5, 1, 2);
    scene.add(fill);

    const floor = new THREE.Mesh(new THREE.CircleGeometry(2.2, 64), new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.18, 2.22, 64), new THREE.MeshBasicMaterial({ color: 0x2c2c30 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.001;
    scene.add(ring);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minDistance = Math.min(1.2, distance ?? 1.2);
    controls.maxDistance = 7;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.autoRotate = progress === undefined;
    controls.autoRotateSpeed = 1.4;
    controls.addEventListener('start', () => (controls.autoRotate = false));

    let raf = 0;
    let disposed = false;
    loadHuman().then(
      (body) => {
        if (disposed) return;
        scene.add(body.root);
        body.setRoles(spec.highlight, spec.secondary, spec.cfg.works);
        const pose = (k: number) => applyP3(body, sampleP3(spec.frames, k));
        const gearGroup = new THREE.Group();
        scene.add(gearGroup);
        const gear = buildGear({ scene: gearGroup as unknown as THREE.Scene, b: body, spec, pose });

        // Kamera auf den Bewegungsraum der Figur ausrichten
        const box = new THREE.Box3();
        // Abläufe mit Sprung/Aufstehen: auch die Zwischenstellungen müssen ins Bild passen
        for (const k of (spec.cfg.period ?? 0) > 4000 ? [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87, 1] : [0, 0.5, 1]) {
          pose(k);
          for (const n of ['head', 'pelvis', 'kneeR', 'kneeL', 'ankleR', 'ankleL', 'elbowR', 'elbowL'] as const)
            box.expandByPoint(body.joints[n].getWorldPosition(new THREE.Vector3()));
          box.expandByPoint(body.grip.R.getWorldPosition(new THREE.Vector3()));
          box.expandByPoint(body.grip.L.getWorldPosition(new THREE.Vector3()));
        }
        box.max.y += 0.14;
        box.min.y = Math.max(0, box.min.y - 0.1);
        pose(progress ?? 0);
        const center = focus && focus in body.joints ? body.joints[focus as keyof typeof body.joints].getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const radius = 0.5 * Math.max(size.y, Math.hypot(size.x, size.z)) + 0.15;
        const dist = distance ?? Math.max(1.6, (radius / Math.tan(THREE.MathUtils.degToRad(32 / 2))) * fit);
        const az = THREE.MathUtils.degToRad(azimuth ?? spec.cfg.az ?? 35);
        const elev = THREE.MathUtils.degToRad(elevation ?? spec.cfg.el ?? 10);
        controls.target.copy(center);
        camera.position.set(center.x + Math.sin(az) * Math.cos(elev) * dist, center.y + Math.sin(elev) * dist, center.z + Math.cos(az) * Math.cos(elev) * dist);
        controls.update();

        const t0 = performance.now();
        let shown = false;
        const frame = (t: number) => {
          // Endlosbewegung (Cardio) läuft im Kreis, sonst hin und zurück
          const k = progress ?? (spec.loop ? ((t - t0) / (spec.cfg.period ?? 1500)) % 1 : cycle((t - t0) / (spec.cfg.period ?? PERIOD)));
          pose(k);
          gear.update();
          controls.update();
          renderer.render(scene, camera);
          if (!shown) on.current.onReady?.();
          shown = true;
          if (progress === undefined) raf = requestAnimationFrame(frame);
          else el.dataset.ready = '1';
        };
        raf = requestAnimationFrame(frame);
      },
      (e) => {
        console.error(e);
        if (!disposed) on.current.onError?.();
      },
    );

    const onResize = () => {
      const nw = el.clientWidth;
      const nh = el.clientHeight;
      renderer.setSize(nw, nh);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose();
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // Grafikspeicher sofort freigeben (iPhone erlaubt nur wenige 3D-Ansichten gleichzeitig)
      el.removeChild(renderer.domElement);
    };
  }, [idsKey, progress, azimuth, distance, fit, focus, elevation]);

  return <div ref={host} className={`${className} touch-none`} aria-label={label} role="img" />;
}
