import { useEffect, useState } from 'react';
import { buildExamTable, type ExamRow } from '../domain/whatIf';
import type { TieBreakerMode } from '../domain/types';
import { Button, GradeKeys, Hand, Squared, SquaredGap, SquaredLabel, SquaredText } from '../ui';

export const TIE_TEXTS: Record<TieBreakerMode, string | null> = {
  none: null,
  pruefungsnote: 'Bei Gleichstand (n,5) gibt die Prüfungsnote den Ausschlag.',
  jfn_confirmed_by_oral:
    'Die mündliche Note bestätigt die Jahresfortgangsnote, sie gibt bei n,5 den Ausschlag.',
};

type Source = 'current' | 'imagined';

interface ExamSimulatorProps {
  currentJfn: number | null;
  /** With the imagined grades. */
  imaginedJfn: number | null;
}

/** Which written grades each tie rule decides: "1, 3 und 5". */
function tieNotes(rows: ExamRow[]): { grades: string; text: string }[] {
  return (['pruefungsnote', 'jfn_confirmed_by_oral'] as const).flatMap((mode) => {
    const grades = rows.filter((row) => row.tieBreakerApplied === mode).map((row) => row.written);
    const text = TIE_TEXTS[mode];
    if (grades.length === 0 || !text) return [];
    const last = grades[grades.length - 1];
    const others = grades.slice(0, -1).join(', ');
    return [{ grades: others ? `${others} und ${last}` : String(last), text }];
  });
}

export function ExamSimulator({ currentJfn, imaginedJfn }: ExamSimulatorProps) {
  const [oral, setOral] = useState<number | null>(null);
  const [picked, setPicked] = useState<Source | null>(null);

  // The newest result is preselected again.
  useEffect(() => setPicked(imaginedJfn === null ? null : 'imagined'), [imaginedJfn]);

  const sources = (
    [
      { id: 'current', label: 'Aktuelle Note', value: currentJfn },
      { id: 'imagined', label: 'Mit gedachten Noten', value: imaginedJfn },
    ] as const
  ).filter((source) => source.id === 'current' || source.value !== null);
  const selected =
    sources.find((source) => source.id === picked && source.value !== null) ??
    [...sources].reverse().find((source) => source.value !== null);
  const jfn = selected?.value ?? null;
  const rows = jfn === null ? [] : buildExamTable(jfn, oral);

  return (
    <Squared title="Abschlussprüfung" className="-mx-seite">
      {sources.length > 1 && (
        <>
          <SquaredLabel>Jahresfortgang</SquaredLabel>
          <div role="group" aria-label="Jahresfortgang" className="flex flex-wrap gap-2 py-2">
            {sources.map((source) => (
              <Button
                key={source.id}
                pressed={source.id === selected?.id}
                disabled={source.value === null}
                onClick={() => setPicked(source.id)}
                className={source.id === selected?.id ? undefined : 'bg-blatt'}
              >
                {source.label}: {source.value ?? '–'}
              </Button>
            ))}
          </div>
        </>
      )}

      {jfn === null ? (
        <SquaredText>Trage zuerst eine Note ein oder spiele Noten durch.</SquaredText>
      ) : (
        <>
          <SquaredText>Jahresfortgang {jfn} und Prüfung zählen gleich.</SquaredText>
          <SquaredGap />
          <div className="kaestchen-breit bg-blatt">
            <table className="w-[325px] table-fixed border-collapse text-center text-bleistift">
              <tbody>
                <tr className="h-[18px]">
                  <th colSpan={6} scope="colgroup" className="p-0 text-left text-text/[18px] font-medium text-druck">
                    Wenn du schriftlich so schreibst
                  </th>
                </tr>
                <tr className="h-9">
                  {rows.map((row) => (
                    <th
                      key={row.written}
                      scope="col"
                      className="border border-dashed border-bleistift p-0 text-zeile"
                    >
                      {row.written}
                    </th>
                  ))}
                </tr>
                <tr className="h-9">
                  <th colSpan={6} scope="rowgroup" className="p-0 pt-3.5 text-left text-text/[18px] font-medium text-druck">
                    wird das die Endnote
                  </th>
                </tr>
                <tr className="h-[54px]">
                  {rows.map((row) => (
                    <td key={row.written} className="border border-dashed border-bleistift p-0">
                      <Hand className="text-[34px]/[50px]">{row.finalGrade}</Hand>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <SquaredGap />
          <div role="status">
            {tieNotes(rows).map((note) => (
              <SquaredText key={note.text}>
                <span className="text-klein">
                  Schriftlich {note.grades}: {note.text}
                </span>
              </SquaredText>
            ))}
          </div>
          <SquaredGap />
          <SquaredLabel>Mündliche Note, falls geprüft</SquaredLabel>
          <GradeKeys label="Mündliche Note" by="calc" value={oral} onChange={setOral} />
          {oral !== null && (
            <Button
              variant="pencil"
              className="mt-2 bg-blatt pr-1.5"
              aria-label="Mündliche Note radieren"
              onClick={() => setOral(null)}
            >
              Radieren
            </Button>
          )}
        </>
      )}
    </Squared>
  );
}
