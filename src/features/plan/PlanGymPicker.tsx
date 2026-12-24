import { MapPin } from 'lucide-react';
import { PickerBox } from '../../components/ui';
import { shortGymName } from '../../domain/gymName';
import { tr } from '../../i18n';
import { setPlanGym } from '../../local/gymPlan';
import type { Gym } from '../../model/types';

/** Gym, dessen Übungen der Plan gerade zeigt – mit nur einem Gym gibt es nichts zu wählen */
export function PlanGymPicker({ gyms, gymId }: { gyms: Gym[]; gymId: string }) {
  const current = gyms.find((g) => g.id === gymId);
  if (gyms.length < 2) return null;
  return (
    <PickerBox icon={<MapPin size={18} />} value={current ? shortGymName(current) : tr('Gym wählen')} label={tr('Plan für Gym')} selected={gymId} onChange={setPlanGym}>
      {gyms.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
    </PickerBox>
  );
}
