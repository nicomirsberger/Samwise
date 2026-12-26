import { describe, expect, it } from 'vitest';
import { getBerlinNowParts } from '../domain/attendance';
import { planSentence } from '../domain/planSentence';
import type { WebUntisLesson, WebUntisSnapshot } from '../domain/webuntisTypes';

const NAMES: Record<string, string> = { EN: 'Englisch', PH: 'Physik', GES: 'Geschichte' };

function lesson(
  date: number,
  startTime: number,
  endTime: number,
  subjectShort = 'EN',
  more: Partial<WebUntisLesson> = {}
): WebUntisLesson {
  return {
    id: 1,
    date,
    startTime,
    endTime,
    units: 2,
    status: 'regular',
    subjectShort,
    subjectLong: NAMES[subjectShort] ?? subjectShort,
    room: 'B1',
    teacher: 'Mus',
    info: '',
    ...more,
  };
}

/** Wednesday 13.01.2027, with a lesson on Tuesday so that the week is known. */
const WED = 20270113;
const TUESDAY = lesson(20270112, 800, 930);
const THURSDAY = lesson(20270114, 945, 1115, 'PH', { room: 'C2' });

function snapshot(lessons: WebUntisLesson[], more: Partial<WebUntisSnapshot> = {}) {
  return { lessons, holidays: [], ...more } as unknown as WebUntisSnapshot;
}

function at(data: WebUntisSnapshot | null, time: string, day = '2027-01-13') {
  const date = new Date(`${day}T${time}:00+01:00`);
  const { title, details } = planSentence(data, getBerlinNowParts(date));
  const plain = (parts: string[]) => parts.join(' ').replaceAll('\u00a0', ' ');
  return { title: plain(title), details: plain(details) };
}

const holiday = (name: string, startDate: number, endDate: number) => ({
  id: 1,
  name,
  longName: name,
  startDate,
  endDate,
});

describe('planSentence', () => {
  const day = snapshot([
    TUESDAY,
    lesson(WED, 800, 930),
    lesson(WED, 945, 1115, 'PH', { room: 'C2' }),
    THURSDAY,
  ]);

  it('says what is next before school', () => {
    expect(at(day, '07:10')).toEqual({
      title: 'Um 8:00 beginnt Englisch.',
      details: 'Raum B1. Danach Physik um 9:45 in C2.',
    });
  });

  it('says what is on and what follows', () => {
    expect(at(day, '08:00')).toEqual({
      title: 'Jetzt Englisch, bis 9:30.',
      details: 'Raum B1. Danach Physik um 9:45 in C2.',
    });
    expect(at(day, '11:14').details).toBe('Raum C2. Danach ist Schluss.');
  });

  it('says when it goes on between lessons', () => {
    expect(at(day, '09:30')).toMatchObject({
      title: 'Um 9:45 geht es weiter mit Physik.',
    });
  });

  it('looks at the next school day after school', () => {
    expect(at(day, '11:15')).toEqual({
      title: 'Für heute ist Schluss.',
      details: 'Weiter geht es morgen um 9:45 mit Physik in C2.',
    });
  });

  it('names a substitution and lessons that are cancelled later', () => {
    const data = snapshot([
      TUESDAY,
      // The usual teacher, to compare with.
      lesson(20270112, 945, 1115, 'GES'),
      lesson(WED, 800, 930),
      lesson(WED, 945, 1115, 'PH', { status: 'cancelled' }),
      lesson(WED, 1130, 1300, 'GES', { status: 'irregular', teacher: 'Hub', room: 'C012', info: 'Vertretung' }),
    ]);
    expect(at(data, '08:10').details).toBe(
      'Raum B1. Danach Geschichte um 11:30 in C012, Hub vertritt. Physik um 9:45 fällt aus.'
    );
    expect(at(data, '12:00').details).toBe('Raum C012, Hub vertritt. Danach ist Schluss.');
  });

  it.each([
    [{ room: 'C9', info: 'Raumvertretung' }, 'Raum C9, neuer Raum.'],
    [{ info: 'Vertretung' }, 'Raum B1, Vertretung.'],
    [{ teacher: 'Hub' }, 'Raum B1, Hub vertritt.'],
    [{ teacher: 'Hub, Kra' }, 'Raum B1, Hub und Kra vertreten.'],
    [{ teacher: 'Hub, Kra, Lan' }, 'Raum B1, Hub, Kra und Lan vertreten.'],
  ])('claims a substitute only with evidence: %o', (more, text) => {
    const data = snapshot([TUESDAY, lesson(WED, 800, 930, 'EN', { status: 'irregular', ...more })]);
    expect(at(data, '08:10').details).toBe(`${text} Danach ist Schluss.`);
  });

  it('does not call the break inside a double lesson running', () => {
    const data = snapshot([TUESDAY, lesson(WED, 845, 930), lesson(WED, 945, 1030)]);
    expect(at(data, '08:40').title).toBe('Um 8:45 beginnt Englisch.');
    expect(at(data, '09:00')).toEqual({
      title: 'Jetzt Englisch, bis 10:30.',
      details: 'Raum B1. Danach ist Schluss.',
    });
    expect(at(data, '09:35')).toEqual({
      title: 'Um 9:45 geht es weiter mit Englisch.',
      details: 'Raum B1.',
    });
    expect(at(data, '09:45').title).toBe('Jetzt Englisch, bis 10:30.');
  });

  it('says that everything is cancelled', () => {
    const data = snapshot([
      TUESDAY,
      lesson(WED, 800, 930, 'EN', { status: 'cancelled' }),
      THURSDAY,
    ]);
    expect(at(data, '08:10')).toEqual({
      title: 'Heute fällt alles aus.',
      details: 'Weiter geht es morgen um 9:45 mit Physik in C2.',
    });
  });

  it('names parallel lessons and ends with the last one', () => {
    const two = [lesson(WED, 800, 930), lesson(WED, 800, 1015, 'PH', { room: 'C2' })];
    expect(at(snapshot(two), '08:10')).toEqual({
      title: 'Jetzt Englisch und Physik, bis 10:15.',
      details: 'Englisch in B1; Physik in C2. Englisch nur bis 9:30. Danach ist Schluss.',
    });
    expect(at(snapshot(two), '07:10').title).toBe('Um 8:00 beginnen Englisch und Physik.');
    expect(at(snapshot([...two, lesson(WED, 800, 930, 'GES')]), '08:10').title).toBe(
      'Jetzt 3 Fächer gleichzeitig, bis 10:15.'
    );
  });

  it('knows weekends, days off and holidays', () => {
    const monday = lesson(20270118, 800, 930);
    expect(at(snapshot([TUESDAY, monday]), '10:00', '2027-01-16')).toMatchObject({
      title: 'Heute ist Wochenende.',
      details: 'Weiter geht es am Montag um 8:00 mit Englisch in B1.',
    });
    expect(at(snapshot([TUESDAY, monday]), '10:00').title).toBe('Heute ist kein Unterricht.');

    const inHolidays = snapshot([lesson(20270201, 800, 930)], {
      holidays: [holiday('Winterferien', 20270111, 20270115)],
    });
    expect(at(inHolidays, '10:00')).toMatchObject({
      title: 'Winterferien, noch bis 15. Januar.',
      details: 'Weiter geht es am Montag, 1. Februar, um 8:00 mit Englisch in B1.',
    });
    expect(at(inHolidays, '10:00', '2027-01-15').title).toBe('Winterferien, nur noch heute.');
    const oneDay = snapshot([TUESDAY], { holidays: [holiday('Buß- und Bettag', WED, WED)] });
    expect(at(oneDay, '10:00').title).toBe('Buß- und Bettag, heute ist frei.');
  });

  it('does not call missing data a day off', () => {
    expect(at(null, '10:00')).toMatchObject({ title: 'Noch kein Stundenplan.' });
    expect(at(snapshot([]), '10:00')).toMatchObject({ title: 'Noch keine Stunden.' });
    expect(at(snapshot([lesson(20270201, 800, 930)]), '10:00')).toMatchObject({
      title: 'Diese Woche ist kein Unterricht bekannt.',
    });
  });

  it('copes with lessons without room and name', () => {
    const data = snapshot([lesson(WED, 800, 930, '', { subjectLong: '', room: '' })]);
    expect(at(data, '08:10')).toMatchObject({
      title: 'Jetzt Unterricht, bis 9:30.',
      details: 'Danach ist Schluss.',
    });
  });
});
