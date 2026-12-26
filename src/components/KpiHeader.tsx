import { schoolSettings } from '../domain/schoolSettings';
import { formatGermanDecimal } from '../domain/grading';
import type { GradesTab } from '../domain/subjectGroups';
import type { PromotionStatus, SummaryMetrics } from '../domain/types';
import { Highlight, PageHead, Segments } from '../ui';

interface KpiHeaderProps {
  scope: GradesTab;
  onSelectScope: (scope: GradesTab) => void;
  loading: boolean;
  summary: SummaryMetrics;
  promotionStatus: PromotionStatus;
  /** At least one grade in the list is circled. */
  hasFixedGrades: boolean;
  /** Year 1 is over, its average is final. */
  year1Closed: boolean;
}

const SCOPES: { id: GradesTab; label: string }[] = [
  { id: '1', label: '1. Schuljahr' },
  { id: '2', label: '2. Schuljahr' },
  { id: 'all', label: 'Abschlussfächer' },
  { id: 'certificate', label: 'Zeugnis' },
];

const SENTENCE_START: Record<GradesTab, string> = {
  '1': 'Im 1. Schuljahr stehst du bei',
  '2': 'Du stehst bei',
  all: 'Dein Abschluss steht bei',
  certificate: 'Im Zeugnis stehst du bei',
};

export function KpiHeader({
  scope,
  onSelectScope,
  loading,
  summary,
  promotionStatus,
  hasFixedGrades,
  year1Closed,
}: KpiHeaderProps) {
  const { overallAvg, ratedSubjectCount, totalSubjectCount, wordVerdict } = summary;
  const failed = wordVerdict === 'nicht bestanden';
  const plural = totalSubjectCount !== 1;
  const subjectWord =
    scope === 'all'
      ? plural ? 'Abschlussfächern' : 'Abschlussfach'
      : plural ? 'Fächern' : 'Fach';
  const verdict = wordVerdict && `Das heißt „${wordVerdict}“.`;

  return (
    <>
      <div className="px-seite pt-0.5">
        <Segments
          dense
          label="Schuljahr wählen"
          options={schoolSettings().finals ? SCOPES : SCOPES.slice(0, 2)}
          value={scope}
          onChange={onSelectScope}
        />
      </div>
      <PageHead
        className="pt-2! pb-3!"
        title={
          loading ? (
            <span role="status">Noten werden geladen …</span>
          ) : overallAvg === null ? (
            'Noch keine Noten.'
          ) : (
            <>
              {scope === '1' && year1Closed ? 'Das 1. Schuljahr endete mit' : SENTENCE_START[scope]}{' '}
              <span className="whitespace-nowrap">{formatGermanDecimal(overallAvg)}.</span>
            </>
          )
        }
      >
        {!loading && (
          <>
            {overallAvg !== null && (
              <p>
                {failed ? <Highlight>{verdict}</Highlight> : verdict} {ratedSubjectCount} von{' '}
                {totalSubjectCount} {subjectWord}{' '}
                {ratedSubjectCount === 1 ? 'hat' : 'haben'} Noten.
                {hasFixedGrades && ' Eingekreiste Noten stehen fest.'}
                {promotionStatus.level === 'ok' && ` ${promotionStatus.headline.replace(/(\d\.) /, '$1\u00a0')}.`}
              </p>
            )}
            {(promotionStatus.level === 'warning' || promotionStatus.level === 'danger') && (
              <div>
                <p>
                  <Highlight>{promotionStatus.headline}</Highlight>
                </p>
                {promotionStatus.reasons.length > 0 && (
                  <ul className="mt-1">
                    {promotionStatus.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
      </PageHead>
    </>
  );
}
