import { useState } from 'react';
import { StickyNote } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Modal } from '../../components/ui';
import { tr } from '../../i18n';
import { noteFor, saveNote } from '../../local/notes';

/** Notiz auf der Übungskarte („Sitz 4, Polster 2“): graues Feld antippen, schreiben – beim nächsten Mal steht sie wieder da */
export function NoteRow({ ids, free, ensureId }: { ids: string[]; free?: boolean; /** Gerät hier noch unbekannt: beim Speichern anlegen */ ensureId?: () => Promise<string> }) {
  const found = useLiveQuery(async () => ({ text: (await noteFor(ids))?.note ?? '' }), [ids.join()]);
  const [draft, setDraft] = useState<string>();
  if (!found) return <div className="mt-3 h-11" />;
  const example = free ? tr('z. B. enger Griff, Bank Stufe 3') : tr('z. B. Sitz 4, Polster 2');
  const submit = async () => {
    const text = (draft ?? '').trim();
    if (text !== found.text) await saveNote(ids.length || !ensureId ? ids : [await ensureId()], text);
    setDraft(undefined);
  };
  return (
    <>
      <button
        type="button"
        data-testid="note"
        onClick={() => setDraft(found.text)}
        className="mt-3 flex min-h-11 w-full items-center gap-2.5 rounded-2xl bg-slate-800 px-3.5 py-2.5 text-left text-sm leading-snug active:opacity-70"
      >
        <StickyNote size={16} className="shrink-0 text-slate-400" aria-hidden />
        {found.text ? (
          <span className="min-w-0 whitespace-pre-line break-words text-slate-100">{found.text}</span>
        ) : (
          <span className="min-w-0 truncate text-slate-400">
            {tr('Notiz')} · {example}
          </span>
        )}
      </button>
      <Modal open={draft !== undefined} onClose={() => setDraft(undefined)} title={tr('Notiz')}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <textarea
            className="input"
            rows={2}
            maxLength={300}
            autoFocus
            aria-label={tr('Notiz')}
            placeholder={example}
            value={draft ?? ''}
            onChange={(e) => setDraft(e.target.value)}
          />
          <p className="text-[13px] leading-snug text-slate-400">
            {free ? tr('Steht bei dieser Übung jedes Mal wieder da, in jedem Gym.') : tr('Steht an diesem Gerät jedes Mal wieder da.')}
          </p>
          <Button type="submit" className="w-full">
            {tr('Speichern')}
          </Button>
        </form>
      </Modal>
    </>
  );
}
