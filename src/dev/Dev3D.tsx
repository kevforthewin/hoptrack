/** Nur in der Entwicklung: 3D-Figur mit festem Zeitpunkt und Blickwinkel (für Screenshots) */
import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { setLook } from '../three/human3d';
import { type Highlight } from '../domain/movement';

const DevMap = lazy(() => import('./DevMap'));
const DevMuskeln = lazy(() => import('./DevMuskeln'));
const DevSheet = lazy(() => import('./DevSheet'));

const Exercise3D = lazy(() => import('../components/Exercise3D'));

export default function Dev3D() {
  const [p] = useSearchParams();
  setLook(p.get('look') ?? 'tafel');
  (globalThis as { HT_NOSKIN?: boolean }).HT_NOSKIN = p.get('noskin') === '1';
  (globalThis as { HT_NOCLAV?: boolean }).HT_NOCLAV = p.get('noclav') === '1';
  (globalThis as { HT_ONLY?: string }).HT_ONLY = p.get('only') ?? undefined;
  (globalThis as { HT_NOFIX?: boolean }).HT_NOFIX = p.get('nofix') === '1';
  (globalThis as { HT_ECO?: string }).HT_ECO = p.get('eco') ?? undefined;
  (globalThis as { HT_SLIM?: number }).HT_SLIM = p.get('slim') ? Number(p.get('slim')) : undefined; // ?eco=old: alte Figur zum Vergleich
  const az = p.get('az');
  if (p.get('muskeln'))
    return (
      <Suspense fallback={null}>
        <DevMuskeln />
      </Suspense>
    );
  if (p.get('sheet'))
    return (
      <Suspense fallback={null}>
        <DevSheet />
      </Suspense>
    );
  const map = p.get('map');
  if (map === 'front' || map === 'back')
    return (
      <Suspense fallback={null}>
        <DevMap
          view={map}
          hl={(p.get('hl') ?? '').split(',').filter(Boolean) as Highlight[]}
          w={Number(p.get('w') ?? 480)}
          h={Number(p.get('h') ?? 1200)}
          az={p.get('az') ? Number(p.get('az')) : undefined}
          cy={p.get('cy') ? Number(p.get('cy')) : undefined}
          span={p.get('span') ? Number(p.get('span')) : undefined}
        />
      </Suspense>
    );
  return (
    <div style={{ width: Number(p.get('w') ?? 360), height: Number(p.get('h') ?? 320), background: p.get('bg') ?? '#0b0b0c' }}>
      <Suspense fallback={null}>
        <Exercise3D
          ids={[p.get('id') ?? 'squat']}
          progress={Number(p.get('k') ?? 0)}
          azimuth={az === null || az === 'auto' ? undefined : Number(az)}
          distance={p.get('d') ? Number(p.get('d')) : undefined}
          className="h-full w-full"
          fit={p.get('fit') ? Number(p.get('fit')) : undefined}
          focus={p.get('focus') ?? undefined}
          elevation={p.get('el') ? Number(p.get('el')) : undefined}
        />
      </Suspense>
    </div>
  );
}
