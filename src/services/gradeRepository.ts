import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  writeBatch,
  type Firestore,
  type WriteBatch,
} from 'firebase/firestore';
import {
  DEFAULT_GRADING_KEY,
  subjectFromTemplate,
} from '../domain/curriculum';
import { findContinuation } from '../domain/continuity';
import {
  computeSubjectGrades,
  computeViewSummary,
  groupGradesBySubject,
} from '../domain/grading';
import type {
  AcademicProfile,
  GradeEntry,
  GradeType,
  SchoolYear,
  Subject,
  SubjectCategory,
  SubjectTemplate,
} from '../domain/types';
import { db } from './firebase';
import { OperationType, firestoreErrorCode, handleFirestoreError } from './firestoreErrors';

function requireDb() {
  if (!db) {
    throw new Error('Firebase nicht konfiguriert.');
  }
  return db;
}

export interface GradeInput {
  id?: string;
  subjectId: string;
  schoolYear: SchoolYear;
  type: GradeType;
  value: number;
  title: string;
  date: string;
  achievedPoints: number | null;
  maxPoints: number | null;
  note: string | null;
}

export interface CustomSubjectInput {
  id?: string;
  schoolYear: SchoolYear;
  name: string;
  shortName: string;
  category: SubjectCategory;
  weeklyHours: number;
  closesInYear1: boolean;
  isPromotionSubject: boolean;
  isExamEligible: boolean;
  isExamSubject: boolean;
  weightSA: number;
  weightEx: number;
}

function roundStoredAvg(value: number | null): number | null {
  if (value === null || Number.isNaN(value)) return null;
  return Math.round(value * 10000) / 10000;
}

export function clampFinite(
  value: number,
  min: number,
  max: number,
  fallback: number
): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeGradePoints(
  achieved: number | null,
  max: number | null
): { achievedPoints: number | null; maxPoints: number | null } {
  if (
    achieved === null ||
    max === null ||
    !Number.isFinite(achieved) ||
    !Number.isFinite(max) ||
    achieved < 0 ||
    achieved > 10000 ||
    max < 0.5 ||
    max > 10000
  ) {
    return { achievedPoints: null, maxPoints: null };
  }
  return { achievedPoints: achieved, maxPoints: max };
}

export function makeSeededSubjectId(
  ownerId: string,
  schoolYear: SchoolYear,
  templateKey: string
): string {
  return `${ownerId}_y${schoolYear}_${templateKey}`;
}

export function makeCustomSubjectId(ownerId: string, randomSuffix: string): string {
  return `${ownerId}_custom_${randomSuffix}`;
}

export function createDefaultProfile(ownerId: string, nowIso: string): AcademicProfile {
  return {
    ownerId,
    activeSchoolYear: '1',
    gradingKeyThresholds: { ...DEFAULT_GRADING_KEY },
    seededYears: [1, 2],
    summaryYear1: null,
    summaryYear2: null,
    summaryCertificate: null,
    updatedAt: nowIso,
  };
}

export function buildRecomputedSubjectPatch(
  subject: Subject,
  subjectGrades: GradeEntry[],
  nowIso: string
): Pick<
  Subject,
  | 'computedSaAvg'
  | 'computedExAvg'
  | 'computedExactAvg'
  | 'computedFinalGrade'
  | 'computedExamFinalGrade'
  | 'gradeCount'
  | 'updatedAt'
> {
  const comp = computeSubjectGrades(subject, subjectGrades);
  return {
    computedSaAvg: roundStoredAvg(comp.saAvg),
    computedExAvg: roundStoredAvg(comp.exAvg),
    computedExactAvg: roundStoredAvg(comp.exactAvg),
    computedFinalGrade: comp.finalGrade,
    computedExamFinalGrade: comp.examFinalGrade,
    gradeCount: comp.gradeCount,
    updatedAt: nowIso,
  };
}

export function buildExamSubjectSyncUpdates(
  subjectId: string,
  isExamSubject: boolean,
  subjects: Subject[]
): Subject[] {
  const target = subjects.find((s) => s.id === subjectId);
  if (!target) return [];

  const partner = findContinuation(target, subjects);
  const matched = subjects.filter(
    (s) =>
      s.id === target.id ||
      s.id === partner?.id ||
      (target.templateKey !== null && s.templateKey === target.templateKey)
  );

  return matched.map((s) => ({
    ...s,
    isExamSubject,
    examWrittenGrade: isExamSubject ? s.examWrittenGrade : null,
    examOralGrade: isExamSubject ? s.examOralGrade : null,
  }));
}

export function buildUpdatedProfileSnapshot(
  ownerId: string,
  currentProfile: AcademicProfile | null,
  subjects: Subject[],
  grades: GradeEntry[],
  nowIso: string,
  patch: Partial<Pick<AcademicProfile, 'activeSchoolYear' | 'gradingKeyThresholds' | 'school'>> = {}
): AcademicProfile {
  const base = currentProfile ?? createDefaultProfile(ownerId, nowIso);
  const grouped = groupGradesBySubject(grades);
  const school = patch.school ?? base.school;
  return {
    ownerId,
    activeSchoolYear: patch.activeSchoolYear ?? base.activeSchoolYear,
    gradingKeyThresholds: patch.gradingKeyThresholds ?? base.gradingKeyThresholds,
    seededYears: base.seededYears.length > 0 ? base.seededYears : [1, 2],
    ...(Array.isArray(base.seededCalendarPacks)
      ? { seededCalendarPacks: base.seededCalendarPacks.slice(0, 5) }
      : {}),
    ...(school ? { school } : {}),
    summaryYear1: computeViewSummary('1', subjects, grouped),
    summaryYear2: computeViewSummary('2', subjects, grouped),
    summaryCertificate: computeViewSummary('all', subjects, grouped),
    updatedAt: nowIso,
  };
}

/**
 * The stored averages and summaries are only copies: the app computes them from the grades. They
 * are written after the real change and on their own, so that a copy the database rejects can never
 * keep a grade from being saved.
 */
function writeCopies(firestore: Firestore, writes: ((batch: WriteBatch) => void)[]): void {
  for (const write of writes) {
    const batch = writeBatch(firestore);
    write(batch);
    batch.commit().catch((err: unknown) => {
      console.warn('Samwise: Zwischenstand nicht gespeichert.', firestoreErrorCode(err));
    });
  }
}

type SeedResult = { subjects: Subject[]; grades: GradeEntry[]; profile: AcademicProfile };
const inFlightSeeds = new Map<string, Promise<SeedResult>>();

async function runSeedUserWorkspace(ownerId: string): Promise<SeedResult> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  try {
    const [subjectsSnap, gradesSnap, profileSnap] = await Promise.all([
      getDocs(query(collection(firestore, 'subjects'), where('ownerId', '==', ownerId))),
      getDocs(query(collection(firestore, 'grades'), where('ownerId', '==', ownerId))),
      getDoc(doc(firestore, 'academicProfiles', ownerId)),
    ]);

    const existingSubjects = subjectsSnap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) })
    );
    const existingGrades = gradesSnap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<GradeEntry, 'id'>) })
    );

    if (profileSnap.exists()) {
      return {
        subjects: existingSubjects,
        grades: existingGrades,
        profile: profileSnap.data() as AcademicProfile,
      };
    }

    const profile = buildUpdatedProfileSnapshot(
      ownerId,
      null,
      existingSubjects,
      existingGrades,
      nowIso
    );
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, 'academicProfiles', ownerId), profile);
    await batch.commit();

    return { subjects: existingSubjects, grades: existingGrades, profile };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `academicProfiles/${ownerId}`);
  }
}

export function ensureUserWorkspaceSeeded(ownerId: string): Promise<SeedResult> {
  const pending = inFlightSeeds.get(ownerId);
  if (pending) return pending;

  const promise = runSeedUserWorkspace(ownerId).finally(() => {
    if (inFlightSeeds.get(ownerId) === promise) {
      inFlightSeeds.delete(ownerId);
    }
  });
  inFlightSeeds.set(ownerId, promise);
  return promise;
}

export async function saveGrade(
  ownerId: string,
  input: GradeInput,
  subjects: Subject[],
  grades: GradeEntry[],
  profile: AcademicProfile | null
): Promise<string> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  const subject = subjects.find((s) => s.id === input.subjectId);
  if (!subject) {
    throw new Error(`Subject ${input.subjectId} not found`);
  }

  const gradeRef = input.id
    ? doc(firestore, 'grades', input.id)
    : doc(collection(firestore, 'grades'));
  const existing = input.id ? grades.find((g) => g.id === input.id) : undefined;

  const cleanValue = Math.round(clampFinite(input.value, 1, 6, 4));
  const { achievedPoints, maxPoints } = sanitizeGradePoints(
    input.achievedPoints,
    input.maxPoints
  );
  const record: Omit<GradeEntry, 'id'> = {
    ownerId,
    subjectId: subject.id,
    schoolYear: subject.schoolYear,
    type: input.type,
    value: cleanValue,
    title: input.title.trim().slice(0, 100) || (input.type === 'SA' ? 'Schulaufgabe' : 'Ex'),
    date: input.date.slice(0, 20),
    achievedPoints,
    maxPoints,
    note: input.note ? input.note.trim().slice(0, 300) || null : null,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  const nextGrades: GradeEntry[] = existing
    ? grades.map((g) => (g.id === gradeRef.id ? { id: gradeRef.id, ...record } : g))
    : [...grades, { id: gradeRef.id, ...record }];

  const subjectGrades = nextGrades.filter((g) => g.subjectId === subject.id);
  const subjectPatch = buildRecomputedSubjectPatch(subject, subjectGrades, nowIso);
  const nextSubjects = subjects.map((s) =>
    s.id === subject.id ? { ...s, ...subjectPatch } : s
  );
  const nextProfile = buildUpdatedProfileSnapshot(
    ownerId,
    profile,
    nextSubjects,
    nextGrades,
    nowIso
  );

  try {
    const batch = writeBatch(firestore);
    batch.set(gradeRef, record);
    await batch.commit();
    writeCopies(firestore, [
      (b) => b.update(doc(firestore, 'subjects', subject.id), subjectPatch),
      (b) => b.set(doc(firestore, 'academicProfiles', ownerId), nextProfile),
    ]);
    return gradeRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `grades/${gradeRef.id}`);
  }
}

export async function deleteGrade(
  ownerId: string,
  gradeId: string,
  subjects: Subject[],
  grades: GradeEntry[],
  profile: AcademicProfile | null
): Promise<void> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  const existing = grades.find((g) => g.id === gradeId);
  if (!existing) return;

  const subject = subjects.find((s) => s.id === existing.subjectId);
  const nextGrades = grades.filter((g) => g.id !== gradeId);

  const nextSubjects = subjects.map((s) => {
    if (!subject || s.id !== subject.id) return s;
    const patch = buildRecomputedSubjectPatch(
      s,
      nextGrades.filter((g) => g.subjectId === s.id),
      nowIso
    );
    return { ...s, ...patch };
  });

  const nextProfile = buildUpdatedProfileSnapshot(
    ownerId,
    profile,
    nextSubjects,
    nextGrades,
    nowIso
  );

  try {
    const batch = writeBatch(firestore);
    batch.delete(doc(firestore, 'grades', gradeId));
    await batch.commit();
    const updated = nextSubjects.find((s) => s.id === existing.subjectId);
    writeCopies(firestore, [
      ...(updated
        ? [
            (b: WriteBatch) =>
              b.update(doc(firestore, 'subjects', updated.id), {
                computedSaAvg: updated.computedSaAvg,
                computedExAvg: updated.computedExAvg,
                computedExactAvg: updated.computedExactAvg,
                computedFinalGrade: updated.computedFinalGrade,
                computedExamFinalGrade: updated.computedExamFinalGrade,
                gradeCount: updated.gradeCount,
                updatedAt: nowIso,
              }),
          ]
        : []),
      (b) => b.set(doc(firestore, 'academicProfiles', ownerId), nextProfile),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `grades/${gradeId}`);
  }
}

export async function addWahlpflichtSubject(
  ownerId: string,
  template: SubjectTemplate,
  weeklyHours: number,
  subjects: Subject[],
  grades: GradeEntry[],
  profile: AcademicProfile | null
): Promise<string> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  const id = makeSeededSubjectId(ownerId, template.schoolYear, template.templateKey);
  const existing = subjects.find((s) => s.id === id);

  const cleanHours = clampFinite(weeklyHours, 0.5, 20, template.weeklyHours);
  const data = existing
    ? { ...existing, weeklyHours: cleanHours, archived: false, updatedAt: nowIso }
    : subjectFromTemplate(template, ownerId, nowIso, { weeklyHours: cleanHours });

  const { id: _unused, ...payload } = { id, ...data };
  void _unused;

  const nextSubjects = existing
    ? subjects.map((s) => (s.id === id ? { id, ...payload } : s))
    : [...subjects, { id, ...payload }];

  const nextProfile = buildUpdatedProfileSnapshot(
    ownerId,
    profile,
    nextSubjects,
    grades,
    nowIso
  );

  try {
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, 'subjects', id), payload);
    await batch.commit();
    writeCopies(firestore, [(b) => b.set(doc(firestore, 'academicProfiles', ownerId), nextProfile)]);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `subjects/${id}`);
  }
}

export async function saveSubject(
  ownerId: string,
  input: CustomSubjectInput,
  subjects: Subject[],
  grades: GradeEntry[],
  profile: AcademicProfile | null
): Promise<string> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  const existing = input.id ? subjects.find((s) => s.id === input.id) : undefined;
  const subRef = existing
    ? doc(firestore, 'subjects', existing.id)
    : doc(
        firestore,
        'subjects',
        makeCustomSubjectId(ownerId, doc(collection(firestore, 'subjects')).id)
      );

  const resolvedSchoolYear = existing?.schoolYear ?? input.schoolYear;
  const weightSA = Math.round(clampFinite(input.weightSA, 0, 10, 2));
  const weightEx = Math.round(clampFinite(input.weightEx, 0, 10, 1));
  const baseSubject: Subject = {
    id: subRef.id,
    ownerId,
    templateKey: existing?.templateKey ?? null,
    schoolYear: resolvedSchoolYear,
    name: input.name.trim().slice(0, 100),
    shortName: (input.shortName.trim() || input.name.trim().slice(0, 4)).toUpperCase().slice(0, 12),
    category: input.category,
    weeklyHours: clampFinite(input.weeklyHours, 0.5, 20, 2),
    closesInYear1: resolvedSchoolYear === 1 ? input.closesInYear1 : false,
    isPromotionSubject: input.isPromotionSubject,
    isExamEligible: input.isExamEligible,
    isExamSubject: input.isExamSubject,
    weightSA,
    weightEx,
    sortOrder: existing?.sortOrder ?? 200 + subjects.length,
    archived: existing?.archived ?? false,
    examWrittenGrade: input.isExamSubject ? (existing?.examWrittenGrade ?? null) : null,
    examOralGrade: input.isExamSubject ? (existing?.examOralGrade ?? null) : null,
    computedSaAvg: existing?.computedSaAvg ?? null,
    computedExAvg: existing?.computedExAvg ?? null,
    computedExactAvg: existing?.computedExactAvg ?? null,
    computedFinalGrade: existing?.computedFinalGrade ?? null,
    computedExamFinalGrade: existing?.computedExamFinalGrade ?? null,
    gradeCount: existing?.gradeCount ?? 0,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };

  const subjectGrades = grades.filter((g) => g.subjectId === baseSubject.id);
  const patch = buildRecomputedSubjectPatch(baseSubject, subjectGrades, nowIso);
  const fullSubject: Subject = { ...baseSubject, ...patch };
  const { id: _id, ...payload } = fullSubject;
  void _id;

  const syncedPeers =
    existing && existing.isExamSubject !== input.isExamSubject
      ? buildExamSubjectSyncUpdates(existing.id, input.isExamSubject, subjects).filter(
          (p) => p.id !== existing.id
        )
      : [];

  let nextSubjects = existing
    ? subjects.map((s) => (s.id === fullSubject.id ? fullSubject : s))
    : [...subjects, fullSubject];

  for (const peer of syncedPeers) {
    const peerPatch = buildRecomputedSubjectPatch(
      peer,
      grades.filter((g) => g.subjectId === peer.id),
      nowIso
    );
    const updatedPeer = { ...peer, ...peerPatch };
    nextSubjects = nextSubjects.map((s) => (s.id === peer.id ? updatedPeer : s));
  }

  const nextProfile = buildUpdatedProfileSnapshot(
    ownerId,
    profile,
    nextSubjects,
    grades,
    nowIso
  );

  try {
    const batch = writeBatch(firestore);
    batch.set(subRef, payload);
    for (const peer of syncedPeers) {
      const updatedPeer = nextSubjects.find((s) => s.id === peer.id)!;
      batch.update(doc(firestore, 'subjects', peer.id), {
        isExamSubject: updatedPeer.isExamSubject,
        examWrittenGrade: updatedPeer.examWrittenGrade,
        examOralGrade: updatedPeer.examOralGrade,
        computedExamFinalGrade: updatedPeer.computedExamFinalGrade,
        updatedAt: nowIso,
      });
    }
    await batch.commit();
    writeCopies(firestore, [(b) => b.set(doc(firestore, 'academicProfiles', ownerId), nextProfile)]);
    return subRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `subjects/${subRef.id}`);
  }
}

export async function deleteSubject(
  ownerId: string,
  subjectId: string,
  subjects: Subject[],
  grades: GradeEntry[],
  profile: AcademicProfile | null
): Promise<void> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  const target = subjects.find((s) => s.id === subjectId);
  if (!target) return;

  const gradesToDelete = grades.filter((g) => g.subjectId === subjectId);
  const nextGrades = grades.filter((g) => g.subjectId !== subjectId);
  const nextSubjects = subjects.filter((s) => s.id !== subjectId);
  const nextProfile = buildUpdatedProfileSnapshot(
    ownerId,
    profile,
    nextSubjects,
    nextGrades,
    nowIso
  );

  try {
    const chunkSize = 400;
    for (let i = 0; i < gradesToDelete.length; i += chunkSize) {
      const batch = writeBatch(firestore);
      for (const grade of gradesToDelete.slice(i, i + chunkSize)) {
        batch.delete(doc(firestore, 'grades', grade.id));
      }
      await batch.commit();
    }

    const finalBatch = writeBatch(firestore);
    finalBatch.delete(doc(firestore, 'subjects', subjectId));
    await finalBatch.commit();
    writeCopies(firestore, [(b) => b.set(doc(firestore, 'academicProfiles', ownerId), nextProfile)]);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `subjects/${subjectId}`);
  }
}

export async function toggleExamSubject(
  ownerId: string,
  subjectId: string,
  isExamSubject: boolean,
  subjects: Subject[],
  grades: GradeEntry[],
  profile: AcademicProfile | null
): Promise<void> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  const synced = buildExamSubjectSyncUpdates(subjectId, isExamSubject, subjects);
  if (synced.length === 0) return;

  const updatedMap = new Map<string, Subject>();
  for (const s of synced) {
    const patch = buildRecomputedSubjectPatch(
      s,
      grades.filter((g) => g.subjectId === s.id),
      nowIso
    );
    updatedMap.set(s.id, { ...s, ...patch });
  }

  const nextSubjects = subjects.map((s) => updatedMap.get(s.id) ?? s);
  const nextProfile = buildUpdatedProfileSnapshot(
    ownerId,
    profile,
    nextSubjects,
    grades,
    nowIso
  );

  try {
    const batch = writeBatch(firestore);
    for (const updated of updatedMap.values()) {
      batch.update(doc(firestore, 'subjects', updated.id), {
        isExamSubject: updated.isExamSubject,
        examWrittenGrade: updated.examWrittenGrade,
        examOralGrade: updated.examOralGrade,
        computedExamFinalGrade: updated.computedExamFinalGrade,
        updatedAt: nowIso,
      });
    }
    await batch.commit();
    writeCopies(firestore, [(b) => b.set(doc(firestore, 'academicProfiles', ownerId), nextProfile)]);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `subjects/${subjectId}`);
  }
}

export async function toggleArchiveSubject(
  ownerId: string,
  subjectId: string,
  archived: boolean,
  subjects: Subject[],
  grades: GradeEntry[],
  profile: AcademicProfile | null
): Promise<void> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  const nextSubjects = subjects.map((s) =>
    s.id === subjectId ? { ...s, archived, updatedAt: nowIso } : s
  );
  const nextProfile = buildUpdatedProfileSnapshot(
    ownerId,
    profile,
    nextSubjects,
    grades,
    nowIso
  );

  try {
    const batch = writeBatch(firestore);
    batch.update(doc(firestore, 'subjects', subjectId), { archived, updatedAt: nowIso });
    await batch.commit();
    writeCopies(firestore, [(b) => b.set(doc(firestore, 'academicProfiles', ownerId), nextProfile)]);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `subjects/${subjectId}`);
  }
}

export async function saveExamGrades(
  ownerId: string,
  subjectId: string,
  written: number | null,
  oral: number | null,
  subjects: Subject[],
  grades: GradeEntry[],
  profile: AcademicProfile | null
): Promise<void> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  const target = subjects.find((s) => s.id === subjectId);
  if (!target) return;

  const cleanWritten =
    written === null ? null : Math.round(clampFinite(written, 1, 6, 4));
  const cleanOral =
    cleanWritten === null || oral === null
      ? null
      : Math.round(clampFinite(oral, 1, 6, 4));

  const mutated: Subject = {
    ...target,
    examWrittenGrade: cleanWritten,
    examOralGrade: cleanOral,
  };
  const patch = buildRecomputedSubjectPatch(
    mutated,
    grades.filter((g) => g.subjectId === subjectId),
    nowIso
  );
  const updated = { ...mutated, ...patch };
  const nextSubjects = subjects.map((s) => (s.id === subjectId ? updated : s));
  const nextProfile = buildUpdatedProfileSnapshot(
    ownerId,
    profile,
    nextSubjects,
    grades,
    nowIso
  );

  try {
    const batch = writeBatch(firestore);
    batch.update(doc(firestore, 'subjects', subjectId), {
      examWrittenGrade: cleanWritten,
      examOralGrade: cleanOral,
      computedExamFinalGrade: updated.computedExamFinalGrade,
      updatedAt: nowIso,
    });
    await batch.commit();
    writeCopies(firestore, [(b) => b.set(doc(firestore, 'academicProfiles', ownerId), nextProfile)]);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `subjects/${subjectId}`);
  }
}

export async function saveProfileSettings(
  ownerId: string,
  patch: Partial<Pick<AcademicProfile, 'activeSchoolYear' | 'gradingKeyThresholds' | 'school'>>,
  subjects: Subject[],
  grades: GradeEntry[],
  profile: AcademicProfile | null
): Promise<void> {
  const firestore = requireDb();
  const nowIso = new Date().toISOString();
  const nextProfile = buildUpdatedProfileSnapshot(
    ownerId,
    profile,
    subjects,
    grades,
    nowIso,
    patch
  );

  try {
    const batch = writeBatch(firestore);
    batch.set(doc(firestore, 'academicProfiles', ownerId), nextProfile);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `academicProfiles/${ownerId}`);
  }
}
