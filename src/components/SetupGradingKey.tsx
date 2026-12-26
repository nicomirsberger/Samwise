import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_GRADING_KEY } from '../domain/curriculum';
import type { GradingKeyThresholds } from '../domain/types';
import { Button, Field, Highlight } from '../ui';

const FIELDS = [
  ['grade1', 'Note 1'],
  ['grade2', 'Note 2'],
  ['grade3', 'Note 3'],
  ['grade4', 'Note 4'],
  ['grade5', 'Note 5'],
] as const;

interface SetupGradingKeyProps {
  gradingKey: GradingKeyThresholds;
  saving: boolean;
  onUpdateGradingKey: (key: GradingKeyThresholds) => Promise<boolean>;
}

export function SetupGradingKey({ gradingKey, saving, onUpdateGradingKey }: SetupGradingKeyProps) {
  const [draft, setDraft] = useState<GradingKeyThresholds>(gradingKey);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(gradingKey);
  }, [gradingKey]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const { grade1, grade2, grade3, grade4, grade5 } = draft;
    if (
      !(
        Number.isFinite(grade1) &&
        Number.isFinite(grade2) &&
        Number.isFinite(grade3) &&
        Number.isFinite(grade4) &&
        Number.isFinite(grade5) &&
        grade1 <= 100 &&
        grade1 > grade2 &&
        grade2 > grade3 &&
        grade3 > grade4 &&
        grade4 >= 1 &&
        grade4 > grade5 &&
        grade5 >= 0
      )
    ) {
      setError(
        'Prozentgrenzen müssen streng absteigend sein (Note 1 ≤ 100 %, Note 4 ≥ 1 %, Note 5 ≥ 0 %).'
      );
      return;
    }
    setError(null);
    const ok = await onUpdateGradingKey(draft);
    if (ok) setSaved(true);
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="max-w-xl space-y-3">
      <div className="grid grid-cols-5 gap-1.5">
        {FIELDS.map(([field, label]) => (
          <Field key={field} label={label}>
            <input
              type="number"
              min={0}
              max={100}
              value={draft[field]}
              onChange={(e) => {
                setSaved(false);
                setDraft((prev) => ({ ...prev, [field]: Number(e.target.value) }));
              }}
              className="appearance-[textfield] px-1 text-center [&::-webkit-inner-spin-button]:appearance-none"
            />
          </Field>
        ))}
      </div>
      <p>Unter {draft.grade5} % ergibt Note 6.</p>
      {error && (
        <p role="alert">
          <Highlight>{error}</Highlight>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
        <Button type="submit" disabled={saving}>
          Notenschlüssel speichern
        </Button>
        <Button
          variant="text"
          onClick={() => {
            setDraft({ ...DEFAULT_GRADING_KEY });
            setError(null);
            setSaved(false);
          }}
        >
          Standard einsetzen
        </Button>
      </div>
      {saved && (
        <p role="status" className="font-semibold">
          Gespeichert
        </p>
      )}
    </form>
  );
}
