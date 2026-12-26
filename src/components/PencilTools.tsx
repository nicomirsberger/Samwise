import type { GradeType } from '../domain/types';
import { Button, GradeAddKeys, Mark, SquaredGap, SquaredLabel, SquaredRow, softHyphens } from '../ui';

export const GRADE_TYPES: { type: GradeType; name: string }[] = [
  { type: 'SA', name: 'Schulaufgabe' },
  { type: 'EX', name: 'Ex' },
];

export function gradeTypeName(type: GradeType): string {
  return type === 'SA' ? 'Schulaufgabe' : 'Ex';
}

/** Two rows of keys: each tap adds an imagined grade. */
export function ImagineKeys({ onAdd }: { onAdd: (type: GradeType, value: number) => void }) {
  return GRADE_TYPES.map(({ type, name }) => (
    <div key={type}>
      <SquaredLabel>{name} dazudenken</SquaredLabel>
      <div className="-mb-px">
        <GradeAddKeys label={`${name} dazudenken`} onAdd={(value) => onAdd(type, value)} />
      </div>
      <SquaredGap />
    </div>
  ));
}

/** An imagined grade that can be erased. */
export function ImaginedRow({
  subject,
  type,
  value,
  onErase,
}: {
  /** Named only where grades of several subjects stand together. */
  subject?: string;
  type: GradeType;
  value: number;
  onErase: () => void;
}) {
  const text = `${gradeTypeName(type)} mit`;
  return (
    <SquaredRow
      result={
        <span className="flex items-center gap-3">
          {/* Lifted, so that the swash of a 1 stays above the line. */}
          <span className="-translate-y-[3px]">
            <Mark value={value} by="calc" size="sm" />
          </span>
          <Button variant="pencil" onClick={onErase} aria-label={`Radieren: ${subject ? `${subject}, ` : ''}${text} ${value}`}>
            Radieren
          </Button>
        </span>
      }
    >
      {subject && (
        <span lang="de" className="block hyphens-auto">
          {softHyphens(subject)}
        </span>
      )}
      {text}
    </SquaredRow>
  );
}
