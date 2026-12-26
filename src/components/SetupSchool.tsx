import { useEffect, useState, type FormEvent } from 'react';
import {
  SHORT_NAMES_MAX,
  UNCOUNTED_MAX,
  schoolSettings,
  type SchoolSettings,
} from '../domain/schoolSettings';
import { Button, Field } from '../ui';

interface SetupSchoolProps {
  saving: boolean;
  onUpdateSchool: (school: SchoolSettings) => Promise<boolean>;
}

/** The rules of the school: exam subjects, weights and short names. */
export function SetupSchool({ saving, onUpdateSchool }: SetupSchoolProps) {
  const stored = schoolSettings();
  const [draft, setDraft] = useState(stored);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(stored);
  }, [stored]);

  const change = (patch: Partial<SchoolSettings>) => {
    setSaved(false);
    setDraft((prev) => ({ ...prev, ...patch }));
  };
  const number = (
    key: 'examCount' | 'examMinHours' | 'weightSA' | 'weightEx',
    label: string,
    min: number,
    max: number,
    step = 1
  ) => (
    <Field label={label}>
      <input
        type="number"
        required
        min={min}
        max={max}
        step={step}
        value={Number.isNaN(draft[key]) ? '' : draft[key]}
        onChange={(e) => change({ [key]: e.target.valueAsNumber })}
      />
    </Field>
  );
  const check = (key: 'finals' | 'fso', label: string) => (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
      <input
        type="checkbox"
        checked={draft[key]}
        onChange={(e) => change({ [key]: e.target.checked })}
      />
      {label}
    </label>
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(await onUpdateSchool(draft));
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="max-w-xl space-y-3">
      <div>
        {check('finals', 'Es gibt Abschlussfächer')}
        {check('fso', 'Bestehen nach bayerischer FSO prüfen')}
      </div>
      <div className="grid grid-cols-2 items-end gap-x-2.5 gap-y-4">
        {draft.finals && (
          <>
            {number('examCount', 'Zahl der Abschlussfächer', 1, 10)}
            {number('examMinHours', 'Stunden pro Woche mindestens', 0, 60, 0.5)}
            <Field
              label="Steht dabei, zählt aber nicht"
              hint="Anfang des Fachnamens"
              className="col-span-2"
            >
              <input
                type="text"
                maxLength={UNCOUNTED_MAX}
                placeholder="z. B. Mathematik"
                value={draft.uncounted}
                onChange={(e) => change({ uncounted: e.target.value })}
              />
            </Field>
          </>
        )}
        {number('weightSA', 'Schulaufgabe zählt', 0, 10)}
        {number('weightEx', 'Ex zählt', 0, 10)}
      </div>
      <p className="text-klein">Die Gewichtung gilt für neue Fächer.</p>
      <Field label="Kürzel ändern" hint="Pro Zeile: Name in WebUntis = Name in Samwise">
        <textarea
          rows={4}
          maxLength={SHORT_NAMES_MAX}
          placeholder="DEU_1 = Deutsch"
          value={draft.shortNames}
          onChange={(e) => change({ shortNames: e.target.value })}
        />
      </Field>
      <Button type="submit" disabled={saving}>
        Schule speichern
      </Button>
      {saved && (
        <p role="status" className="font-semibold">
          Gespeichert
        </p>
      )}
    </form>
  );
}
