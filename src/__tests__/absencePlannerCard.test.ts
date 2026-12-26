import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AbsencePlannerCard } from '../components/AbsencePlannerCard';
import type { AbsencePlan } from '../domain/absencePlanner';
import type { CalendarEvent } from '../domain/calendarTypes';
import type { WebUntisLesson, WebUntisSnapshot } from '../domain/webuntisTypes';

/** Monday to Friday, 11.01. to 22.01.2027, five units a day; 30 % of 50 may be missed. */
const DATES = [
  20270111, 20270112, 20270113, 20270114, 20270115, 20270118, 20270119, 20270120, 20270121,
  20270122,
];

const lessons: WebUntisLesson[] = DATES.map((date) => ({
  id: date,
  date,
  startTime: 800,
  endTime: 1215,
  units: 5,
  status: 'regular',
  subjectShort: 'MAT',
  subjectLong: 'Mathematik',
  room: 'B1',
  teacher: 'Mus',
  info: '',
}));

const snapshot: WebUntisSnapshot = {
  ownerId: 'local',
  serverHost: 'schule.webuntis.com',
  schoolName: 'schule',
  schoolYearName: '2026/2027',
  schoolYearStart: '2027-01-11',
  schoolYearEnd: '2027-01-22',
  attendanceTargetPercent: 70,
  timegrid: [],
  lessons,
  absences: [],
  holidays: [],
  discoveredSubjects: [],
  absencesStatus: 'ok',
  absencesNote: null,
  syncedAt: '2027-01-13T10:00:00Z',
  updatedAt: '2027-01-13T10:00:00Z',
};

const lastDayEvent = (date: string): CalendarEvent => ({
  id: date,
  ownerId: 'local',
  seedKey: null,
  title: 'Letzter Schultag',
  description: '',
  date,
  allDay: true,
  startTime: null,
  endTime: null,
  timeLabel: null,
  category: 'event',
  createdAt: '',
  updatedAt: '',
});

const day = (iso: string) => ({ id: iso, startDate: iso, endDate: iso });

function render(
  plan: Partial<AbsencePlan> = {},
  props: {
    snapshot?: WebUntisSnapshot | null;
    ready?: boolean;
    error?: string | null;
    events?: CalendarEvent[];
    eventsFailed?: boolean;
  } = {}
): string {
  const html = renderToStaticMarkup(
    createElement(AbsencePlannerCard, {
      snapshot,
      ready: true,
      error: null,
      events: [],
      eventsFailed: false,
      incomplete: false,
      onUpdate: async () => true,
      ...props,
      plan: {
        ownerId: 'local',
        planned: [],
        sickBufferHours: 0,
        lastSchoolDay: null,
        updatedAt: '',
        ...plan,
      },
    })
  );
  // Numbers stay with their unit.
  return html.replaceAll('\u00a0', ' ').replaceAll('<!-- -->', '');
}

describe('AbsencePlannerCard', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-13T11:30:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('states the free hours up to the end of the school year, without trailing ",0"', () => {
    expect(render({ lastSchoolDay: '2027-01-22' })).toContain(
      'Bis 22. Januar kannst du noch 15 Stunden frei planen.'
    );
  });

  it('says "vorläufig" in the headline as soon as anything is missing', () => {
    const lastSchoolDay = '2027-01-22';
    const h1 = (html: string) => /<h3[^>]*>(.*?)<\/h3>/.exec(html)?.[1] ?? '';
    const start = 'Vorläufig kannst du bis 22. Januar noch 15 Stunden';
    expect(h1(render({ lastSchoolDay }))).not.toContain('Vorläufig');
    expect(h1(render())).toContain(start);
    expect(h1(render({ lastSchoolDay, planned: [day('2027-01-12')] }))).toContain(start);
    const missing = { ...snapshot, absencesStatus: 'unavailable' as const };
    expect(h1(render({ lastSchoolDay }, { snapshot: missing }))).toContain(start);

    const gap = { ...snapshot, lessons: lessons.filter((l) => l.date < 20270118) };
    const withGap = render({ lastSchoolDay }, { snapshot: gap });
    expect(h1(withGap)).toContain('Vorläufig kannst du bis 22. Januar noch 7 Stunden');
    expect(withGap).toContain('Vorläufig: Vom 18. bis 22. Januar fehlen Stunden aus WebUntis.');
  });

  it('uses the singular for one hour', () => {
    expect(render({ sickBufferHours: 14 })).toContain('noch 1 Stunde frei planen.');
  });

  it('names the buffer when it is used and the target when the limit is exceeded', () => {
    const lastSchoolDay = '2027-01-22';
    expect(
      render({ planned: [day('2027-01-19')], sickBufferHours: 12, lastSchoolDay })
    ).toContain('Deine Planung greift den Krankheitspuffer an: 2 von 12 Stunden.');
    const over = render({
      planned: [{ id: 'a', startDate: '2027-01-18', endDate: '2027-01-21' }],
      lastSchoolDay,
    });
    expect(over).toContain('Mit dieser Planung landest du 5 Stunden unter der Grenze von 70 %.');
  });

  it('reports planned days that are over but not in WebUntis', () => {
    const html = render({ planned: [day('2027-01-12')] });
    expect(html).toContain(
      '5 geplante Stunden sind vorbei, stehen aber noch nicht in WebUntis. Hast du gefehlt, bleiben dir entsprechend weniger.'
    );
    expect(html).toContain('5 Stunden noch nicht in WebUntis');
    expect(html).toContain('Liegt in der Vergangenheit');
    expect(html).toContain('aria-label="Planung Dienstag, 12. Januar streichen"');
  });

  it('does not calculate with a stored last school day outside the school year', () => {
    const html = render({ lastSchoolDay: '2026-07-31' });
    expect(html).toContain('Der gespeicherte letzte Schultag liegt nicht in diesem Schuljahr.');
    expect(html).toContain('Vorläufig kannst du bis 22. Januar noch 15 Stunden frei planen.');
  });

  it('warns at the result when WebUntis delivered no absences', () => {
    expect(render({}, { snapshot: { ...snapshot, absencesStatus: 'unavailable' } })).toContain(
      'Fehlzeiten aus WebUntis fehlen, das Ergebnis ist zu günstig.'
    );
  });

  it('shows no numbers while loading or without lessons, but still calculates after a load error', () => {
    const loading = render({}, { ready: false });
    expect(loading).toContain('Planung wird geladen');
    const failed = render({}, { ready: false, error: 'Planung konnte nicht geladen werden.' });
    expect(failed).toContain('Planung konnte nicht geladen werden.');
    expect(failed).toContain('Rechnen geht trotzdem');
    expect(failed).toContain('Vorläufig kannst du bis');
    expect(failed).toContain('<form');
    const empty = render({}, { snapshot: { ...snapshot, lessons: [] } });
    for (const html of [loading, empty]) {
      expect(html).not.toContain('<form');
      expect(html).not.toContain('Frei planbar');
    }
  });

  const TOTAL = 'Darfst du insgesamt fehlen';
  /** The figures as shown, by label. */
  const figures = (html: string) =>
    Object.fromEntries(
      [...html.matchAll(/<dt[^>]*>(.*?)<\/dt><dd[^>]*>(.*?)<\/dd>/g)].map((m) =>
        m.slice(1).map((text) => text.replace(/<[^>]*>/g, '').replace('−', '-'))
      )
    );
  /** What the figures above the total add up to; "x von y" counts x. */
  const sum = (html: string) => {
    const { [TOTAL]: total, ...parts } = figures(html);
    expect(total).toBe('15 Stunden');
    return Object.values<string>(parts).reduce((all, text) => all + Number.parseFloat(text), 0);
  };
  const range = (startDate: string, endDate: string) => ({ id: startDate, startDate, endDate });
  const HINT = 'Ohne Datum rechnet Samwise bis 22. Januar 2027. Das kann zu viel Spielraum zeigen.';
  const SHORT_HINT = 'Ohne letzten Schultag gerechnet: Der Spielraum kann zu groß sein.';

  it('sets aside only what is left of the buffer, so the figures add up to the allowed 15', () => {
    const ok = render({ planned: [day('2027-01-19')], sickBufferHours: 4 });
    expect(figures(ok)['Für Krankheit zurückgelegt']).toBe('4 Stunden');
    expect(sum(ok)).toBe(15);

    const used = render({ planned: [day('2027-01-19')], sickBufferHours: 12 });
    expect(figures(used)['Für Krankheit zurückgelegt']).toBe('10 von 12 Stunden');
    expect(figures(used)['Frei planbar']).toBe('0 Stunden');
    expect(sum(used)).toBe(15);

    const over = render({ planned: [range('2027-01-18', '2027-01-21')], sickBufferHours: 12 });
    expect(figures(over)['Für Krankheit zurückgelegt']).toBe('0 von 12 Stunden');
    expect(figures(over)['Frei planbar']).toBe('0 Stunden');
    expect(figures(over)['Über der Grenze']).toBe('-5 Stunden');
    expect(sum(over)).toBe(15);
  });

  it('is still ok at exactly 0 free hours', () => {
    const html = render({ planned: [day('2027-01-19')], sickBufferHours: 10 });
    expect(html).toContain('noch 0 Stunden frei planen.');
    expect(figures(html)['Für Krankheit zurückgelegt']).toBe('10 Stunden');
    expect(sum(html)).toBe(15);
  });

  it('is not yet over at exactly 0 remaining hours', () => {
    const planned = [range('2027-01-18', '2027-01-20')];
    expect(render({ planned })).toContain('noch 0 Stunden frei planen.');
    const buffered = render({ planned, sickBufferHours: 12 });
    expect(buffered).toContain('Vorläufig greift deine Planung den Krankheitspuffer an: 12 von 12 Stunden.');
    expect(figures(buffered)['Für Krankheit zurückgelegt']).toBe('0 von 12 Stunden');
    expect(sum(buffered)).toBe(15);
  });

  it('blames the absences, not a plan, when nothing is planned', () => {
    const buffer = render({ sickBufferHours: 16 });
    expect(buffer).toContain(
      'Vorläufig greifen deine Fehlzeiten den Krankheitspuffer an: 1 von 16 Stunden.'
    );
    const absent: WebUntisSnapshot = {
      ...snapshot,
      absences: [
        {
          id: 1,
          startDate: 20270118,
          endDate: 20270121,
          startTime: 800,
          endTime: 1700,
          isExcused: true,
          excuseStatus: 'entschuldigt',
          reason: '',
          text: '',
        },
      ],
    };
    expect(render({}, { snapshot: absent })).toContain(
      'Vorläufig landest du mit deinen Fehlzeiten 5 Stunden unter der Grenze von 70 %.'
    );
  });

  it('hints at the missing last school day at the result and next to a suggestion', () => {
    const plain = render();
    expect(plain).toContain(SHORT_HINT);
    expect(plain.split(HINT)).toHaveLength(2);

    const offered = render({}, { events: [lastDayEvent('2027-01-21')] });
    expect(offered).toContain('Übernehmen');
    expect(offered).toContain(SHORT_HINT);
    expect(offered.split(HINT)).toHaveLength(2);

    const set = render({ lastSchoolDay: '2027-01-21' });
    expect(set).not.toContain(SHORT_HINT);
    expect(set).not.toContain(HINT);
  });

  it('dates an exam in a plan over several days, but not in a single day', () => {
    const exam = (date: string, title: string): CalendarEvent => ({
      ...lastDayEvent(date),
      title,
      category: 'exam',
    });
    const events = [exam('2027-01-20', 'Schulaufgabe Mathe')];

    const several = render({ planned: [range('2027-01-18', '2027-01-21')] }, { events });
    expect(several).toContain('Am Mittwoch, 20. Januar, ist Prüfung: Schulaufgabe Mathe');
    expect(several).not.toContain('An dem Tag');

    const single = render({ planned: [day('2027-01-20')] }, { events });
    expect(single).toContain('An dem Tag ist Prüfung: Schulaufgabe Mathe');
    expect(single).not.toContain('Am Mittwoch');
  });

  it('lists the cost of a day per subject and names the day as in a list', () => {
    const html = render({ planned: [day('2027-01-19')] });
    expect(html).toContain('5 Stunden: MAT 5');
    expect(html).toContain('Di, 19. Januar');
  });

  it('says that exams and the suggestion are missing when the events failed to load', () => {
    const EXAMS =
      'Deine Termine konnten nicht geladen werden. Prüfungen an geplanten Tagen fehlen hier.';
    const SUGGESTION = 'Auch ein Vorschlag aus deinen Terminen fehlt deshalb.';

    const failed = render({ planned: [day('2027-01-19')] }, { eventsFailed: true });
    expect(failed).toContain(EXAMS);
    expect(failed).toContain(SUGGESTION);
    // Nothing would be suggested anyway.
    const withDay = render({ lastSchoolDay: '2027-01-21' }, { eventsFailed: true });
    expect(withDay).toContain(EXAMS);
    expect(withDay).not.toContain(SUGGESTION);

    const fine = render({ planned: [day('2027-01-19')] });
    expect(fine).not.toContain('Deine Termine konnten nicht');
    expect(fine).not.toContain(SUGGESTION);
  });

  it('promises nothing and takes no new days once the range is over', () => {
    const html = render({ lastSchoolDay: '2027-01-12', planned: [day('2027-01-12')] });
    expect(html).toContain('Der Zeitraum bis 12. Januar 2027 ist vorbei.');
    expect(html).not.toContain('frei planen.');
    expect(html).not.toContain('Einplanen');
    expect(html).toContain('Letzter Schultag');
    expect(html).toContain('streichen');
    expect(Object.keys(figures(html))).toEqual([
      'Gefehlt',
      'Schon eingetragen, kommt noch',
      'Von dir geplant',
    ]);

    const lastDay = render({ lastSchoolDay: '2027-01-13' });
    expect(lastDay).toContain('Bis 13. Januar kannst du');
    expect(lastDay).toContain('Einplanen');
  });
});
