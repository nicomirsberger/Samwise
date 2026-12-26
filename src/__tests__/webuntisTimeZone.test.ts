import { authenticator } from 'otplib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebUntisSecretAuth } from 'webuntis';
// @ts-expect-error webuntisService.js is a plain ESM Node.js service module
import { syncWebUntisAccount } from '../../webuntisService.js';

const credentials = {
  server: 'schule.webuntis.com',
  school: 'demo-schule',
  username: 'max.muster',
  secret: 'JBSWY3DPEHPK3PXP',
};

type Range = { startDate: string; endDate: string };

/**
 * The real library, so that its own date conversion runs in the time zone under test; only
 * the network calls are replaced. Records the dates that would be sent to WebUntis.
 */
function libraryClient(schoolYear: { startDate: number; endDate: number } | null) {
  const lessons: Range[] = [];
  const absences: Range[] = [];
  const { school, username, secret, server } = credentials;
  const client = new WebUntisSecretAuth(school, username, secret, server, 'Test', authenticator);
  Object.assign(client, {
    sessionInformation: { personId: 1, personType: 5 },
    login: async () => {},
    logout: async () => {},
    _request: async (method: string, params: { options?: Range }) => {
      if (method === 'getTimetable') lessons.push(params.options!);
      if (method === 'getCurrentSchoolyear' || method === 'getSchoolyears') {
        if (!schoolYear) throw new Error('no right');
        return { id: 1, name: '2026/2027', ...schoolYear };
      }
      return [];
    },
    axios: async ({ params }: { params: Range }) => {
      absences.push({ startDate: params.startDate, endDate: params.endDate });
      return { data: { data: { absences: [] } } };
    },
  });
  return { client, lessons, absences };
}

const sync = (client: unknown, now = '2026-10-20T10:00:00Z') =>
  syncWebUntisAccount(credentials, { createClient: () => client, now: new Date(now) });

/** Minutes behind UTC on 14.09.2026: shows that the zone of this process really changed. */
const ZONES: [string, number][] = [
  ['Europe/Berlin', -120],
  ['UTC', 0],
  ['America/New_York', 240],
];

describe.each(ZONES)('school year dates with TZ=%s', (zone, offset) => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const useZone = () => {
    vi.stubEnv('TZ', zone);
    expect(new Date(2026, 8, 14).getTimezoneOffset()).toBe(offset);
  };

  it('keeps the days WebUntis names, in summer time', async () => {
    useZone();
    const { client, lessons, absences } = libraryClient({ startDate: 20260914, endDate: 20270730 });
    const result = await sync(client);

    expect(result.schoolYearStart).toBe('2026-09-14');
    expect(result.schoolYearEnd).toBe('2027-07-30');
    // Asked for without a gap or an overlap, across both clock changes.
    expect(lessons.slice(0, 3).map((r) => [r.startDate, r.endDate])).toEqual([
      ['20260914', '20261011'],
      ['20261012', '20261108'],
      ['20261109', '20261206'],
    ]);
    expect(lessons.at(-1)!.endDate).toBe('20270730');
    expect(absences).toEqual([{ startDate: '20260914', endDate: '20270730' }]);
  });

  it('keeps the days WebUntis names, in winter time', async () => {
    useZone();
    const { client } = libraryClient({ startDate: 20270111, endDate: 20270219 });
    const result = await sync(client);
    expect([result.schoolYearStart, result.schoolYearEnd]).toEqual(['2027-01-11', '2027-02-19']);
  });

  it('assumes the school year of the German day when WebUntis names none', async () => {
    useZone();
    // 01.08.2027, 00:30 in Germany, still July in UTC.
    const { client, lessons } = libraryClient(null);
    const result = await sync(client, '2027-07-31T22:30:00Z');
    expect(result.schoolYearName).toBe('2027/2028');
    expect([result.schoolYearStart, result.schoolYearEnd]).toEqual(['2027-09-01', '2028-07-31']);
    expect(lessons[0].startDate).toBe('20270901');
  });
});
