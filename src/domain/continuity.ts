import type { Subject } from './types';

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * A subject taught in both school years. Two template subjects are linked by templateKey only.
 * Custom subjects have none (and firestore.rules keeps it immutable), so they are linked by name.
 */
export function isContinuationPair(y1: Subject, y2: Subject): boolean {
  if (y1.schoolYear !== 1 || y2.schoolYear !== 2 || y1.closesInYear1) return false;
  if (y1.templateKey && y2.templateKey) return y1.templateKey === y2.templateKey;
  const name = normalizeName(y1.name);
  return name !== '' && name === normalizeName(y2.name);
}

/** The non-archived partner of `subject` in the other school year; a templateKey match wins. */
export function findContinuation(subject: Subject, subjects: Subject[]): Subject | null {
  const partners = subjects.filter(
    (s) => !s.archived && (isContinuationPair(subject, s) || isContinuationPair(s, subject))
  );
  return (
    partners.find((s) => s.templateKey && s.templateKey === subject.templateKey) ??
    partners[0] ??
    null
  );
}
