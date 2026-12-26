import { isFixedGrade, type GradesTab, type SubjectGroup } from '../domain/subjectGroups';
import type {
  ExamComplianceStatus,
  GradeEntry,
  PromotionStatus,
  SummaryMetrics,
} from '../domain/types';
import { Button, EmptyState, Highlight, MarginList, MarginSection } from '../ui';
import { KpiHeader } from './KpiHeader';
import { SubjectCard } from './SubjectCard';

interface GradesViewProps {
  scope: GradesTab;
  onSelectScope: (scope: GradesTab) => void;
  loading: boolean;
  groups: SubjectGroup[];
  gradesBySubject: Record<string, GradeEntry[]>;
  year2HasGrades: boolean;
  summary: SummaryMetrics;
  examCompliance: ExamComplianceStatus;
  promotionStatus: PromotionStatus;
  hasAnyActiveSubject: boolean;
  /** Its grade was just entered and writes itself once. */
  freshSubjectId: string | null;
  onSelectSubject: (subjectId: string) => void;
  onAddGrade: (subjectId?: string) => void;
  onOpenPoints: () => void;
  onOpenScenario: () => void;
  onOpenSetup: () => void;
  onOpenTimetable: () => void;
}

export function GradesView({
  scope,
  onSelectScope,
  loading,
  groups,
  gradesBySubject,
  year2HasGrades,
  summary,
  examCompliance,
  promotionStatus,
  hasAnyActiveSubject,
  freshSubjectId,
  onSelectSubject,
  onAddGrade,
  onOpenPoints,
  onOpenScenario,
  onOpenSetup,
  onOpenTimetable,
}: GradesViewProps) {
  const rows = groups.flatMap((group) => group.rows);
  const isFixed = (row: (typeof rows)[number]) => isFixedGrade(row, year2HasGrades);

  return (
    <div className="flex min-h-full flex-col">
      <KpiHeader
        scope={scope}
        onSelectScope={onSelectScope}
        loading={loading}
        summary={summary}
        promotionStatus={promotionStatus}
        hasFixedGrades={rows.some(isFixed)}
        year1Closed={year2HasGrades}
      />

      {/* Sticks to the top, so that a grade can be added from anywhere in the list. */}
      {hasAnyActiveSubject && (
        <div className="sticky-bar">
          <div className="flex flex-wrap gap-2.5 bg-blatt px-seite py-2">
            <Button variant="primary" onClick={() => onAddGrade()}>
              Note eintragen
            </Button>
            <Button onClick={onOpenPoints}>Punkterechner</Button>
          </div>
        </div>
      )}
      {/* Without any subject the empty state below leads to the setup. */}
      {hasAnyActiveSubject && (
        <div className="flex flex-wrap gap-x-6 px-seite pt-1">
          <Button variant="text" onClick={onOpenScenario}>
            Notenrechner
          </Button>
          <Button variant="text" onClick={onOpenSetup}>
            Fächer anpassen
          </Button>
        </div>
      )}

      {loading ? (
        <LoadingList />
      ) : rows.length === 0 && scope === 'all' && hasAnyActiveSubject ? (
        <EmptyState
          title="Noch keine Abschlussfächer markiert"
          actions={
            <Button variant="primary" onClick={onOpenSetup}>
              Abschlussfächer wählen
            </Button>
          }
        >
          Wähle deine {examCompliance.requiredCount} Abschlussfächer im Setup. Dann stehen sie hier mit den Noten aus beiden
          Schuljahren.
        </EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState
          title="Noch keine Fächer eingetragen"
          actions={
            <>
              <Button variant="primary" onClick={onOpenSetup}>
                Fach im Setup anlegen
              </Button>
              <Button onClick={onOpenTimetable}>Aus WebUntis importieren</Button>
            </>
          }
        >
          Lege deine Fächer direkt im Setup an oder verbinde WebUntis, um Fächer aus deinem
          Stundenplan mit einem Klick zu übernehmen.
        </EmptyState>
      ) : (
        <MarginSection className="flex-1 pb-6">
          {scope === 'all' && <Compliance status={examCompliance} />}
          {groups.map((group, groupIndex) => {
            const before = groups
              .slice(0, groupIndex)
              .reduce((sum, other) => sum + other.rows.length, 0);
            return (
              <MarginSection
                key={group.id}
                title={group.title ?? undefined}
              >
                <MarginList>
                  {group.rows.map((row, index) => (
                    <SubjectCard
                      key={row.subject.id}
                      row={row}
                      grades={gradesBySubject[row.subject.id] ?? []}
                      index={before + index}
                      fixed={isFixed(row)}
                      fresh={freshSubjectId === row.subject.id}
                      onSelect={() => onSelectSubject(row.subject.id)}
                      onQuickAddGrade={() => onAddGrade(row.subject.id)}
                    />
                  ))}
                </MarginList>
              </MarginSection>
            );
          })}
        </MarginSection>
      )}
    </div>
  );
}

/** Only speaks up while the choice of exam subjects breaks a rule. */
function Compliance({ status }: { status: ExamComplianceStatus }) {
  if (status.isCompliant || status.selectedCount === 0) return null;
  const { selectedCount, requiredCount, totalWeeklyHours, requiredWeeklyHours } = status;
  const hours = String(totalWeeklyHours).replace('.', ',');
  return (
    <p className="py-2 pr-[calc(var(--rand)+12px)] pl-seite">
      <Highlight>
        Gewählt sind {selectedCount} von {requiredCount} Fächern
        {requiredWeeklyHours > 0 && ` mit ${hours} Wochenstunden, nötig sind ${requiredWeeklyHours}`}.
        {status.nonEligibleNames.length > 0 &&
          ` Nicht als Abschlussfach zugelassen: ${status.nonEligibleNames.join(', ')}.`}
      </Highlight>
    </p>
  );
}

/** Four empty rows, so that the page keeps its shape while the grades load. */
function LoadingList() {
  return (
    <MarginSection className="flex-1 pt-[18px]">
      <div aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="flex min-h-[72px] flex-col justify-center gap-2 pl-seite">
            <div className="h-[18px] w-2/5 bg-kaestchen" />
            <div className="h-3.5 w-1/4 bg-kaestchen" />
          </div>
        ))}
      </div>
    </MarginSection>
  );
}
