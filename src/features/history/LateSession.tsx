import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { DayPicker, GymPicker } from '../../components/TrainingPickers';
import { Button, Field, Modal } from '../../components/ui';
import { isoOf } from '../../domain/dashboard';
import { isTravel } from '../../domain/travel';
import { tr } from '../../i18n';
import { all } from '../../local/db';
import { suggestNextDay } from '../../local/plans';
import { myGyms } from '../../local/queries';
import { lateStart, namedDays, startSession } from '../../local/startSession';

/** Training nachtragen: Tag, Gym und Einheit wählen, danach die Sets wie im Training eintragen */
export function LateSession({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const data = useLiveQuery(async () => {
    const [gyms, days, sessions, next] = await Promise.all([myGyms(), namedDays(), all('sessions'), suggestNextDay()]);
    const lastVisit = new Map<string, number>();
    for (const s of sessions) lastVisit.set(s.gymId, Math.max(lastVisit.get(s.gymId) ?? 0, s.startedAt));
    return { gyms, days, lastVisit, next };
  }, []);
  const [date, setDate] = useState('');
  const [gym, setGym] = useState('');
  const [day, setDay] = useState<string>();
  const [busy, setBusy] = useState(false);
  // meistens fällt es am nächsten Tag auf
  useEffect(() => {
    if (!open) return;
    const d = new Date();
    d.setDate(d.getDate() - 1);
    setDate(isoOf(d.getTime()));
    setGym('');
    setDay(undefined);
    setBusy(false);
  }, [open]);
  if (!data) return null;
  const { gyms, days, lastVisit, next } = data;
  const gymId = gym || ([...gyms].sort((a, b) => (lastVisit.get(b.id) ?? 0) - (lastVisit.get(a.id) ?? 0))[0]?.id ?? '');
  const dayId = day ?? next ?? '';
  const at = lateStart(date);
  return (
    <Modal open={open} onClose={onClose} title={tr('Training nachtragen')}>
      <div className="space-y-4">
        <Field label={tr('Wann?')}>
          <input className="input" type="date" value={date} max={isoOf(Date.now())} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div>
          <span className="label">{tr('Wo?')}</span>
          <GymPicker gyms={gyms} lastVisit={lastVisit} value={isTravel(gym) ? gym : gymId} onChange={setGym} />
        </div>
        {days.length > 0 && (
          <div>
            <span className="label">{tr('Was hast du trainiert?')}</span>
            <DayPicker days={days} value={dayId} onChange={setDay} />
          </div>
        )}
        <Button
          className="w-full"
          disabled={!at || !gymId || busy}
          onClick={async () => {
            setBusy(true);
            const id = await startSession(gymId, dayId, at);
            onClose();
            nav(`/session/${id}`);
          }}
        >
          {tr('Sets eintragen')}
        </Button>
      </div>
    </Modal>
  );
}
