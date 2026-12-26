import { schoolSettings } from '../domain/schoolSettings';
import { useState } from 'react';
import type { Subject } from '../domain/types';
import type { CustomSubjectInput } from '../services/gradeRepository';
import { Button, Field } from '../ui';

const WEIGHTS = [
  { sa: 2, ex: 1, label: '2 : 1 (Standard)' },
  { sa: 1, ex: 1, label: '1 : 1' },
] as const;

interface SubjectSettingsProps {
  id: string;
  subject: Subject;
  hasContinuation: boolean;
  saving: boolean;
  onToggleExam: (isExam: boolean) => Promise<boolean>;
  onUpdateSubject: (input: CustomSubjectInput) => Promise<boolean>;
  onToggleArchive: (archived: boolean) => Promise<boolean>;
  onSaved: () => void;
}

/** Mounted only while open, so that every opening starts with the saved values. */
export function SubjectSettings({
  id,
  subject,
  hasContinuation,
  saving,
  onToggleExam,
  onUpdateSubject,
  onToggleArchive,
  onSaved,
}: SubjectSettingsProps) {
  const [weightSA, setWeightSA] = useState(subject.weightSA);
  const [weightEx, setWeightEx] = useState(subject.weightEx);
  const [weeklyHours, setWeeklyHours] = useState(subject.weeklyHours);
  const [isPromotionSubject, setIsPromotionSubject] = useState(subject.isPromotionSubject);
  const [continuesInYear2, setContinuesInYear2] = useState(!subject.closesInYear1);

  const handleSave = async () => {
    const ok = await onUpdateSubject({
      id: subject.id,
      schoolYear: subject.schoolYear,
      name: subject.name,
      shortName: subject.shortName,
      category: subject.category,
      weeklyHours,
      closesInYear1: !continuesInYear2,
      isPromotionSubject,
      isExamEligible: subject.isExamEligible,
      isExamSubject: subject.isExamSubject,
      weightSA,
      weightEx,
    });
    if (ok) onSaved();
  };

  return (
    <section
      id={id}
      aria-label="Fach-Einstellungen"
      className="space-y-5 border-t border-druck px-seite pt-[18px] pb-6"
    >
      <h2 className="text-titel">Fach-Einstellungen</h2>

      {schoolSettings().finals && (
        <div className="flex max-w-[450px] items-center justify-between gap-4">
          <div>
            <p className="font-semibold">Abschlussfach</p>
            <p className="text-klein">
              {subject.templateKey || hasContinuation
                ? 'Wird automatisch zwischen 1. und 2. Schuljahr synchronisiert.'
                : 'Fließt in den Schnitt der Abschlussfächer ein.'}
            </p>
          </div>
          <Button
            pressed={subject.isExamSubject}
            disabled={saving}
            onClick={() => void onToggleExam(!subject.isExamSubject)}
            className="shrink-0"
          >
            {subject.isExamSubject ? 'Aktiv' : 'Aktivieren'}
          </Button>
        </div>
      )}

      <div role="group" aria-label="Gewichtung" className="max-w-[450px]">
        <p className="font-semibold">Gewichtung</p>
        <p className="text-klein">Schulaufgaben zu Exen</p>
        <div className="mt-2 flex flex-wrap gap-2.5">
          {WEIGHTS.map(({ sa, ex, label }) => (
            <Button
              key={label}
              pressed={weightSA === sa && weightEx === ex}
              onClick={() => {
                setWeightSA(sa);
                setWeightEx(ex);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-[18px]">
          <Field label="Schulaufgaben">
            <input
              type="number"
              min={0}
              max={10}
              value={weightSA}
              onChange={(e) => setWeightSA(Number(e.target.value))}
              aria-label="Gewicht Schulaufgaben"
            />
          </Field>
          <Field label="Exen">
            <input
              type="number"
              min={0}
              max={10}
              value={weightEx}
              onChange={(e) => setWeightEx(Number(e.target.value))}
              aria-label="Gewicht Exen"
            />
          </Field>
        </div>
      </div>

      <div className="max-w-[450px]">
        <Field label="Wochenstunden">
          <input
            type="number"
            min={0.5}
            max={20}
            step={0.5}
            value={weeklyHours}
            onChange={(e) => setWeeklyHours(Number(e.target.value))}
          />
        </Field>
        <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={isPromotionSubject}
            onChange={(e) => setIsPromotionSubject(e.target.checked)}
          />
          Vorrückungsfach
        </label>
        {subject.schoolYear === 1 && (
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              role="switch"
              checked={continuesInYear2}
              onChange={(e) => setContinuesInYear2(e.target.checked)}
            />
            Läuft im 2. Schuljahr weiter
          </label>
        )}
      </div>

      <div className="flex max-w-[450px] flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <Button variant="primary" disabled={saving} onClick={() => void handleSave()}>
          Speichern
        </Button>
        <Button
          variant="text"
          disabled={saving}
          onClick={() => void onToggleArchive(!subject.archived)}
        >
          {subject.archived ? 'Wieder aktivieren' : 'Fach ausblenden'}
        </Button>
      </div>
    </section>
  );
}
