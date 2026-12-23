import { useLiveQuery } from 'dexie-react-hooks';
import { Field } from '../../components/ui';
import { tr } from '../../i18n';
import { matchOptions } from '../../local/queries';

/**
 * Machine Matching (nur für dich): Steht in einem anderen Gym wirklich dieselbe Maschine, gelten in beiden dieselben Kilo.
 * Freiwillig – der Progress geht auch ohne Match mit (src/domain/carry.ts). Unsichtbar, solange es nichts zu matchen gibt.
 */
export function MatchField({
  exerciseId,
  gymId,
  machineId,
  onChange,
}: {
  exerciseId: string;
  gymId: string;
  machineId?: string;
  onChange: (other?: { id: string; gymId: string }) => unknown;
}) {
  const data = useLiveQuery(() => matchOptions(exerciseId, gymId, machineId), [exerciseId, gymId, machineId]);
  if (!data?.options.length) return null;
  return (
    <Field label={tr('Machine Matching: dieselbe Maschine wie in …')}>
      <select className="input" value={data.linked ?? ''} onChange={(e) => onChange(data.options.find((o) => o.id === e.target.value))}>
        <option value="">{tr('Keine – eigenes Gerät')}</option>
        {data.options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.title}
          </option>
        ))}
      </select>
      <span className="mt-1 block text-xs text-slate-500">{tr('Nur bei baugleichen Geräten: Dann gelten in beiden Gyms dieselben Kilo.')}</span>
    </Field>
  );
}
