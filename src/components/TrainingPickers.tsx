import type { ReactNode } from 'react';
import { MapPin, Plane } from 'lucide-react';
import { isTravel, TRAVEL_GYM, travelName } from '../domain/travel';
import { shortGymName } from '../domain/gymName';
import { tr } from '../i18n';
import type { Gym, PlanDay } from '../model/types';
import { DayIcon } from './DayIcon';
import { PickerBox } from './ui';

/** Gym-Auswahl als Dropdown (native Auswahl), sortiert nach letztem Besuch, vorausgewählt: zuletzt genutztes Gym */
export function GymPicker({ gyms, lastVisit, value, onChange }: { gyms: Gym[]; lastVisit: Map<string, number>; value: string; onChange: (id: string) => void }) {
  const current = gyms.find((g) => g.id === value);
  // zuletzt besuchte Gyms zuerst, nie besuchte alphabetisch dahinter
  const sorted = [...gyms].sort((a, b) => (lastVisit.get(b.id) ?? 0) - (lastVisit.get(a.id) ?? 0) || a.name.localeCompare(b.name, 'de'));
  return (
    <PickerBox
      icon={isTravel(value) ? <Plane size={18} /> : <MapPin size={18} />}
      value={isTravel(value) ? travelName() : current ? shortGymName(current) : tr('Gym wählen')}
      label={tr('Gym wählen')}
      selected={value}
      onChange={onChange}
    >
      {sorted.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
      <option value={TRAVEL_GYM}>{tr('Unterwegs (einmalig)')}</option>
    </PickerBox>
  );
}

export type NamedDay = PlanDay & { planName: string };

/** Einheit wählen: alle Tage, bei mehreren Plänen nach Plan gruppiert, dazu „Freies Training“ */
export function DayPicker({
  days,
  value,
  onChange,
  dueId,
  badge,
}: {
  days: NamedDay[];
  value: string;
  onChange: (id: string) => void;
  /** in der Liste als „nächstes Training“ markieren */ dueId?: string;
  badge?: ReactNode;
}) {
  const plans = [...new Map(days.map((d) => [d.planId, d.planName])).entries()];
  const name = days.find((d) => d.id === value)?.name;
  return (
    <PickerBox
      heading
      icon={<DayIcon name={name} size={18} />}
      value={name || tr('Freies Training')}
      badge={badge}
      label={tr('Einheit wählen')}
      selected={value}
      onChange={onChange}
    >
      {plans.map(([pid, pname]) => {
        const opts = days
          .filter((d) => d.planId === pid)
          .map((d) => (
            <option key={d.id} value={d.id}>
              {d.id === dueId ? tr('{0} – nächstes Training', [d.name]) : d.name}
            </option>
          ));
        return plans.length > 1 ? (
          <optgroup key={pid} label={pname}>
            {opts}
          </optgroup>
        ) : (
          opts
        );
      })}
      <option value="">{tr('Freies Training')}</option>
    </PickerBox>
  );
}
