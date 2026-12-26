import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GradeEntry, Subject } from '../domain/types';

type Write = { kind: 'set' | 'update' | 'delete'; path: string };

const { commits, rejected } = vi.hoisted(() => ({
  commits: [] as { kind: string; path: string }[][],
  rejected: new Set<string>(),
}));

vi.mock('../services/firebase', () => ({ db: {}, auth: { currentUser: null } }));
vi.mock('firebase/firestore', () => ({
  collection: (_: unknown, name: string) => ({ name }),
  doc: (parent: { name?: string }, name?: string, id?: string) => ({
    id: id ?? 'new',
    path: name ? `${name}/${id}` : `${parent.name}/new`,
  }),
  writeBatch: () => {
    const writes: Write[] = [];
    const add = (kind: Write['kind']) => (ref: { path: string }) => writes.push({ kind, path: ref.path });
    return {
      set: add('set'),
      update: add('update'),
      delete: add('delete'),
      commit: async () => {
        if (writes.some(({ path }) => rejected.has(path.split('/')[0]))) {
          throw Object.assign(new Error('denied'), { code: 'permission-denied' });
        }
        commits.push(writes);
      },
    };
  },
}));

const { deleteGrade, saveGrade } = await import('../services/gradeRepository');
const { saveErrorText } = await import('../services/firestoreErrors');

const subject = {
  id: 'm2',
  ownerId: 'uid-1',
  schoolYear: 2,
  name: 'Fach',
  shortName: 'F',
  weightSA: 2,
  weightEx: 1,
  examWrittenGrade: null,
  examOralGrade: null,
} as Subject;
const input = {
  subjectId: 'm2',
  type: 'SA',
  value: 2,
  title: 'Schulaufgabe',
  date: '2026-12-22',
  achievedPoints: null,
  maxPoints: null,
  note: null,
} as Parameters<typeof saveGrade>[1];
const saved = () => commits.flat().map(({ kind, path }) => `${kind} ${path.split('/')[0]}`);

describe('saving a grade', () => {
  beforeEach(() => {
    commits.length = 0;
    rejected.clear();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('keeps the grade although the database rejects the stored averages', async () => {
    rejected.add('academicProfiles').add('subjects');
    await saveGrade('uid-1', input, [subject], [], null);
    expect(saved()).toEqual(['set grades']);
  });

  it('writes the averages afterwards, each on its own', async () => {
    await saveGrade('uid-1', input, [subject], [], null);
    expect(saved()).toEqual(['set grades', 'update subjects', 'set academicProfiles']);
    expect(commits).toHaveLength(3);
  });

  it('deletes a grade although the averages are rejected', async () => {
    rejected.add('academicProfiles').add('subjects');
    const grade = { id: 'g1', subjectId: 'm2', type: 'SA', value: 2 } as GradeEntry;
    await deleteGrade('uid-1', 'g1', [subject], [grade], null);
    expect(saved()).toEqual(['delete grades']);
  });

  it('says why the grade itself was rejected', async () => {
    rejected.add('grades');
    const error = await saveGrade('uid-1', input, [subject], [], null).catch((err: unknown) => err);
    expect(saveErrorText(error)).toBe(
      'Nicht gespeichert. Die Datenbank hat die Änderung abgelehnt. (Fehler: permission-denied)'
    );
  });
});
