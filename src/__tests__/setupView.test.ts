import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SetupView } from '../components/SetupView';
import { DEFAULT_GRADING_KEY } from '../domain/curriculum';
import { evaluateExamCompliance } from '../domain/grading';
import type { Subject } from '../domain/types';
import type { WebUntisSnapshot } from '../domain/webuntisTypes';

type Props = ComponentProps<typeof SetupView>;

const subject = (id: string, patch: Partial<Subject> = {}): Subject => ({
  id,
  ownerId: 'u1',
  templateKey: null,
  schoolYear: 2,
  name: `Fach ${id}`,
  shortName: id,
  category: 'pflicht',
  weeklyHours: 3,
  closesInYear1: false,
  isPromotionSubject: true,
  isExamEligible: true,
  isExamSubject: false,
  weightSA: 2,
  weightEx: 1,
  sortOrder: 1,
  archived: false,
  examWrittenGrade: null,
  examOralGrade: null,
  computedSaAvg: null,
  computedExAvg: null,
  computedExactAvg: null,
  computedFinalGrade: null,
  computedExamFinalGrade: null,
  gradeCount: 0,
  createdAt: '',
  updatedAt: '',
  ...patch,
});

const snapshot = {
  serverHost: 'schule.webuntis.com',
  schoolYearName: '2026/2027',
} as WebUntisSnapshot;

const ok = async () => true;

function render(patch: Partial<Props> = {}): string {
  const subjects = patch.subjects ?? [];
  const props: Props = {
    user: null,
    isLocalMode: false,
    themeMode: 'system',
    onChangeThemeMode: () => {},
    subjects,
    onUpdateSchool: async () => true,
    examCompliance: evaluateExamCompliance(subjects),
    gradingKey: DEFAULT_GRADING_KEY,
    backup: null,
    saving: false,
    webuntisSnapshot: null,
    webuntisHasCreds: false,
    webuntisSyncing: false,
    webuntisSummary: null,
    onOpenWebUntisConnect: () => {},
    onWebUntisSyncNow: ok,
    onWebUntisDisconnect: ok,
    onSignIn: () => {},
    onSignOut: () => {},
    onToggleExam: ok,
    onToggleArchive: ok,
    onDeleteSubject: ok,
    onSaveSubject: ok,
    onUpdateGradingKey: ok,
    ...patch,
  };
  return renderToStaticMarkup(createElement(SetupView, props));
}

describe('SetupView', () => {
  it('does not ask for exam subjects in year 1', () => {
    const html = render({ subjects: [subject('A', { schoolYear: 1, closesInYear1: true })] });
    expect(html).toContain('Bis dahin musst du nichts tun');
    expect(html).not.toContain('Wähle deine 4');
    expect(html).not.toContain('<mark');
  });

  it('asks for exam subjects in year 2 and warns while the choice is incomplete', () => {
    expect(render({ subjects: [subject('A')] })).toContain('Wähle deine 4');
    const html = render({ subjects: [subject('A', { isExamSubject: true }), subject('B')] });
    expect(html).toMatch(/<mark[^>]*>1 Abschlussfach mit 3 Wochenstunden gewählt/);
  });

  it('names marked subjects that are not allowed as exam subjects', () => {
    const html = render({
      subjects: [subject('A', { isExamSubject: true, isExamEligible: false })],
    });
    expect(html).toContain('Nicht als Abschlussfach zugelassen: Fach A');
  });

  it('leads back to the grades without changing anything', () => {
    expect(render()).not.toContain('Zurück zu den Noten');
    expect(render({ onBack: () => {} })).toContain('Zurück zu den Noten');
  });

  it('says that the backup is not encrypted and why it is not available', () => {
    const signedOut = render();
    expect(signedOut).toContain('Die Datei ist nicht verschlüsselt');
    expect(signedOut).toContain('Melde dich an, um deine Noten zu sichern');
    expect(signedOut).toContain('Vorschau-Modus');
    expect(render({ isLocalMode: true })).toContain('Geht erst, wenn deine Daten geladen sind');
  });

  it('warns when the absence plan is missing from the backup', () => {
    const html = render({
      isLocalMode: true,
      backup: {
        subjects: [],
        grades: [],
        gradingKey: DEFAULT_GRADING_KEY,
        events: [],
        plan: null,
      },
    });
    expect(html).toContain('sind nicht geladen und fehlen in der Datei');
  });

  it('opens with what is still missing', () => {
    const year1 = { subjects: [subject('A', { schoolYear: 1, closesInYear1: true })] };
    const heading = (patch: Partial<Props>) => /<h1[^>]*>([^<]*)/.exec(render(patch))?.[1];
    expect(heading({ webuntisHasCreds: true })).toBe('Leg deine Fächer an.');
    expect(heading(year1)).toBe('WebUntis ist auf diesem Gerät nicht verbunden.');
    expect(heading({ ...year1, webuntisHasCreds: true })).toBe('Alles eingerichtet.');
    expect(heading({ ...year1, webuntisHasCreds: true, webuntisError: 'Fehler' })).toBe(
      'WebUntis ließ sich nicht aktualisieren.'
    );
    expect(heading({ subjects: [subject('A')], webuntisHasCreds: true })).toBe(
      'Wähle noch deine Abschlussfächer.'
    );
  });

  it('describes each state of the WebUntis connection', () => {
    expect(render()).toContain('Nicht verbunden.');
    expect(render({ webuntisHasCreds: true })).toContain('noch nicht aktualisiert');
    expect(render({ webuntisSnapshot: snapshot })).toContain('Stand aus der Cloud');
    expect(render({ webuntisSnapshot: snapshot, isLocalMode: true })).toContain('letzte Stand');
    const syncing = render({
      webuntisSnapshot: snapshot,
      webuntisHasCreds: true,
      webuntisSyncing: true,
    });
    expect(syncing).toContain('Verbunden mit schule.webuntis.com');
    expect(syncing).toContain('Wird aktualisiert');
  });
});
