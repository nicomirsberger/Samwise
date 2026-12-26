import type { Subject, SubjectComputation } from '../domain/types';
import { Button, GradeAddKeys } from '../ui';
import { TIE_TEXTS } from './ExamSimulator';

interface ExamGradesProps {
  subject: Subject;
  computation: SubjectComputation;
  saving: boolean;
  onSave: (written: number | null, oral: number | null) => Promise<boolean>;
}

/** The real exam grades (§ 35 FSO). They are saved with the tap. */
export function ExamGrades({ subject, computation, saving, onSave }: ExamGradesProps) {
  const { examWrittenGrade: written, examOralGrade: oral } = subject;
  const tieText = TIE_TEXTS[computation.tieBreakerApplied];

  return (
    <section className="flex-1 space-y-4 px-seite pt-[18px] pb-9">
      <div>
        <h2 className="text-titel">Abschlussprüfung</h2>
        <p className="mt-px max-w-[36em] text-klein">
          Trag hier ein, was die Schule entschieden hat. Nach § 35 FSO zählen Jahresfortgang und
          Prüfungsnote 1:1. Mündlich ist optional, schriftlich zählt dann 2:1.
        </p>
      </div>

      <div>
        <p className="mb-1.5 font-semibold">Schriftliche Prüfungsnote</p>
        <GradeAddKeys
          label="Schriftliche Prüfungsnote"
          by="school"
          value={written}
          busy={saving}
          onAdd={(value) => void onSave(value, oral)}
        />
      </div>

      {written !== null && (
        <div>
          <p className="mb-1.5 font-semibold">Mündliche Prüfungsnote (optional)</p>
          <GradeAddKeys
            label="Mündliche Prüfungsnote (optional)"
            by="school"
            value={oral}
            busy={saving}
            onAdd={(value) => void onSave(written, value)}
          />
        </div>
      )}

      {computation.examFinalGrade !== null && (
        <div role="status" className="max-w-[36em]">
          <p>
            Prüfungsnote <strong>{computation.pruefungsNote}</strong> und Jahresfortgang{' '}
            <strong>{computation.finalGrade}</strong> ergeben die Gesamtnote{' '}
            <strong>{computation.examFinalGrade}</strong>.
            {oral === null && ' Eine mündliche Note kann sie noch ändern.'}
          </p>
          {tieText && <p className="mt-0.5 text-klein">{tieText}</p>}
        </div>
      )}

      {(written !== null || oral !== null) && (
        <div className="flex flex-wrap gap-x-6">
          {oral !== null && written !== null && (
            <Button variant="text" disabled={saving} onClick={() => void onSave(written, null)}>
              Mündliche Note entfernen
            </Button>
          )}
          <Button variant="text" disabled={saving} onClick={() => void onSave(null, null)}>
            Prüfungsnoten leeren
          </Button>
        </div>
      )}
    </section>
  );
}
