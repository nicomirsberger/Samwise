import { schoolSettings } from '../domain/schoolSettings';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { UnmatchedWebUntisSubject } from '../domain/attendance';
import type { SchoolYear, ViewScope } from '../domain/types';
import type { CustomSubjectInput } from '../services/gradeRepository';
import { Button, IconButton, RowTitle } from '../ui';

/** More than this would push the week off the screen. */
const SHOWN = 3;

interface NewSubjectsProps {
  subjects: UnmatchedWebUntisSubject[];
  activeScope: ViewScope;
  saving: boolean;
  onAdopt: (input: CustomSubjectInput) => Promise<boolean>;
  onDismiss: (shortName: string) => void;
}

/** Subjects of the timetable that are missing in the list of the user. */
export function NewSubjects({
  subjects,
  activeScope,
  saving,
  onAdopt,
  onDismiss,
}: NewSubjectsProps) {
  const [year, setYear] = useState<SchoolYear>(activeScope === '1' ? 1 : 2);
  const [all, setAll] = useState(false);

  useEffect(() => {
    setYear(activeScope === '1' ? 1 : 2);
  }, [activeScope]);

  if (subjects.length === 0) return null;
  const shown = all || subjects.length <= SHOWN + 1 ? subjects : subjects.slice(0, SHOWN);

  return (
    <section className="mx-seite mb-4 border-y border-druck py-3" aria-labelledby="neue-faecher">
      <h2 id="neue-faecher" className="text-titel">
        {subjects.length === 1
          ? 'Ein neues Fach aus WebUntis'
          : `${subjects.length} neue Fächer aus WebUntis`}
      </h2>
      <p className="text-klein">Übernimm sie mit einem Tipp in dieses Schuljahr:</p>
      <div
        className="mt-2 flex flex-wrap gap-2.5"
        role="radiogroup"
        aria-label="Ziel-Schuljahr für übernommene Fächer"
      >
        {([1, 2] as const).map((option) => (
          <Button
            key={option}
            variant={year === option ? 'primary' : 'secondary'}
            role="radio"
            aria-checked={year === option}
            onClick={() => setYear(option)}
          >
            {option}. Schuljahr
          </Button>
        ))}
      </div>
      <ul className="mt-2 divide-y divide-kaestchen">
        {shown.map(({ discovered }) => (
          <li key={discovered.shortName} className="flex items-center gap-2 py-1.5">
            <div className="min-w-0 flex-1">
              <RowTitle>{discovered.longName}</RowTitle>
              <p className="text-klein">
                {discovered.shortName}, etwa {discovered.estimatedWeeklyHours} Wochenstunden
              </p>
            </div>
            <Button
              variant="text"
              disabled={saving}
              aria-label={`${discovered.longName} übernehmen`}
              onClick={() => {
                void onAdopt({
                  schoolYear: year,
                  name: discovered.longName,
                  shortName: discovered.shortName.slice(0, 12),
                  category: 'pflicht',
                  weeklyHours: discovered.estimatedWeeklyHours,
                  closesInYear1: year === 1,
                  isPromotionSubject: true,
                  isExamEligible: true,
                  isExamSubject: false,
                  weightSA: schoolSettings().weightSA,
                  weightEx: schoolSettings().weightEx,
                });
              }}
            >
              Übernehmen
            </Button>
            <IconButton
              aria-label={`Vorschlag ${discovered.longName} ausblenden`}
              onClick={() => onDismiss(discovered.shortName)}
            >
              <X className="size-5" aria-hidden="true" />
            </IconButton>
          </li>
        ))}
      </ul>
      {shown.length < subjects.length && (
        <Button variant="text" onClick={() => setAll(true)}>
          Alle {subjects.length} zeigen
        </Button>
      )}
    </section>
  );
}
