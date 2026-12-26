import { describe, expect, it } from 'vitest';
import type { AbsencePlan } from '../domain/absencePlanner';
import { backupFileName, buildBackup, loadedBackupInput, type BackupInput } from '../domain/backup';
import type { CalendarEvent } from '../domain/calendarTypes';
import { DEFAULT_GRADING_KEY } from '../domain/curriculum';
import type { GradeEntry, Subject } from '../domain/types';

const plan: AbsencePlan = {
  ownerId: 'local',
  planned: [],
  sickBufferHours: 4,
  lastSchoolDay: null,
  updatedAt: '2027-01-01T00:00:00.000Z',
};

const input: BackupInput = {
  subjects: [
    { id: 's1', name: 'Mathematik', schoolYear: 1, archived: false } as Subject,
    { id: 's2', name: 'Physik', schoolYear: 2, archived: true } as Subject,
  ],
  grades: [
    { id: 'g1', subjectId: 's1', schoolYear: 1, value: 2 } as GradeEntry,
    { id: 'g2', subjectId: 's2', schoolYear: 2, value: 3 } as GradeEntry,
  ],
  gradingKey: DEFAULT_GRADING_KEY,
  events: [{ id: 'e1', title: 'Wandertag', date: '2027-05-04' } as CalendarEvent],
  plan,
};

const NOW = '2027-01-10T12:00:00.000Z';

describe('buildBackup', () => {
  it('contains the header and all five parts, archived subjects and both years included', () => {
    expect(buildBackup(input, NOW)).toEqual({
      app: 'samwise',
      version: 1,
      exportedAt: NOW,
      ...input,
    });
  });

  it('copies only the listed fields, so no WebUntis data ends up in the file', () => {
    const extra = { ...input, secret: 'JBSWY3DPEHPK3PXP', snapshot: {} } as BackupInput;
    const backup = buildBackup(extra, NOW);
    expect(Object.keys(backup).sort()).toEqual(
      ['app', 'events', 'exportedAt', 'grades', 'gradingKey', 'plan', 'subjects', 'version']
    );
    expect(JSON.stringify(backup)).not.toContain('secret');
    expect(extra).toHaveProperty('secret');
  });

  it('keeps a plan that is not loaded as null', () => {
    expect(buildBackup({ ...input, plan: null }, NOW).plan).toBeNull();
  });
});

describe('backupFileName', () => {
  it('uses the Berlin date, not the UTC date', () => {
    expect(backupFileName(new Date('2027-01-10T23:30:00.000Z'))).toBe(
      'samwise-sicherung-2027-01-11.json'
    );
  });
});

describe('loadedBackupInput', () => {
  const data = {
    dataReady: true,
    eventsReady: true,
    subjects: input.subjects,
    grades: input.grades,
    gradingKey: input.gradingKey,
    events: input.events,
  };
  const loaded = { plan, ready: true, error: null };

  it('gives everything once all of it is loaded', () => {
    expect(loadedBackupInput(data, loaded)).toEqual(input);
  });

  it('waits for subjects, grades and events', () => {
    expect(loadedBackupInput({ ...data, dataReady: false }, loaded)).toBeNull();
    expect(loadedBackupInput({ ...data, eventsReady: false }, loaded)).toBeNull();
  });

  it('waits while the plan is still loading', () => {
    expect(loadedBackupInput(data, { plan, ready: false, error: null })).toBeNull();
  });

  it('leaves the plan out only when loading it failed', () => {
    const failed = { plan, ready: false, error: 'Planung konnte nicht geladen werden.' };
    expect(loadedBackupInput(data, failed)).toEqual({ ...input, plan: null });
  });

  it('keeps a loaded plan when only saving it failed', () => {
    expect(loadedBackupInput(data, { ...loaded, error: 'x' })?.plan).toBe(plan);
  });
});
