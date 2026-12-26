import { schoolSettings } from '../domain/schoolSettings';
import { useState, type FormEvent } from 'react';
import type { SchoolYear, SubjectCategory } from '../domain/types';
import type { CustomSubjectInput } from '../services/gradeRepository';
import { Button, Field } from '../ui';

interface SetupSubjectFormProps {
  saving: boolean;
  onSaveSubject: (input: CustomSubjectInput) => Promise<boolean>;
  onClose: () => void;
}

export function SetupSubjectForm({ saving, onSaveSubject, onClose }: SetupSubjectFormProps) {
  const school = schoolSettings();
  const [year, setYear] = useState<SchoolYear>(1);
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [hours, setHours] = useState(2);
  const [category, setCategory] = useState<SubjectCategory>('pflicht');
  const [weightSA, setWeightSA] = useState(school.weightSA);
  const [weightEx, setWeightEx] = useState(school.weightEx);
  const [examEligible, setExamEligible] = useState(true);
  const [continues, setContinues] = useState(false);
  const [createdMsg, setCreatedMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    setCreatedMsg(null);
    const cleanShort = (shortName.trim() || cleanName.slice(0, 4)).toUpperCase().slice(0, 12);
    const ok = await onSaveSubject({
      schoolYear: year,
      name: cleanName,
      shortName: cleanShort,
      category,
      weeklyHours: hours,
      closesInYear1: year === 1 && !continues,
      isPromotionSubject: category !== 'zusatz',
      isExamEligible: examEligible,
      isExamSubject: false,
      weightSA,
      weightEx,
    });
    if (ok) {
      setName('');
      setShortName('');
      setContinues(false);
      setCreatedMsg(`„${cleanName}“ ist im ${year}. Schuljahr angelegt.`);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="max-w-xl space-y-4">
      <div role="group" aria-label="Schuljahr" className="flex flex-wrap gap-2.5">
        {([1, 2] as const).map((option) => (
          <Button key={option} pressed={year === option} onClick={() => setYear(option)}>
            {option}. Schuljahr
          </Button>
        ))}
      </div>

      <Field label="Fachname">
        <input
          type="text"
          required
          maxLength={100}
          placeholder="z. B. Englisch"
          value={name}
          onChange={(e) => {
            setCreatedMsg(null);
            setName(e.target.value);
          }}
        />
      </Field>

      <div className="grid grid-cols-2 gap-x-2.5 gap-y-4">
        <Field label="Kürzel">
          <input
            type="text"
            maxLength={12}
            placeholder="z. B. EN"
            value={shortName}
            onChange={(e) => setShortName(e.target.value)}
            className="uppercase placeholder:normal-case"
          />
        </Field>
        <Field label="Wochenstunden">
          <input
            type="number"
            min={0.5}
            max={20}
            step={0.5}
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
          />
        </Field>
        <Field label="Kategorie" className="col-span-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as SubjectCategory)}
          >
            <option value="pflicht">Pflichtfach</option>
            <option value="wahlpflicht">Wahlpflichtfach</option>
            <option value="zusatz">Zusatzfach</option>
          </select>
        </Field>
        <Field label="Schulaufgabe zählt">
          <input
            type="number"
            min={0}
            max={10}
            value={weightSA}
            onChange={(e) => setWeightSA(Number(e.target.value))}
            aria-label="Gewicht Schulaufgaben"
          />
        </Field>
        <Field label="Ex zählt">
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

      <div>
        {year === 1 && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              role="switch"
              checked={continues}
              onChange={(e) => setContinues(e.target.checked)}
            />
            Läuft im 2. Schuljahr weiter
          </label>
        )}
        {school.finals && (
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={examEligible}
              onChange={(e) => setExamEligible(e.target.checked)}
            />
            Kann Abschlussfach sein
          </label>
        )}
      </div>

      <div className="space-y-2">
        <Button variant="primary" type="submit" disabled={saving || !name.trim()}>
          Fach anlegen
        </Button>
        <Button onClick={onClose} className="ml-2.5">{createdMsg ? 'Fertig' : 'Abbrechen'}</Button>
        {!name.trim() && !createdMsg && (
          <p className="text-klein">Gib zuerst einen Fachnamen ein.</p>
        )}
      </div>
      {createdMsg && (
        <p role="status" className="font-semibold wrap-break-word">
          {createdMsg}
        </p>
      )}
    </form>
  );
}
