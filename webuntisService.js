import * as otplib from 'otplib';
import * as webuntisMod from 'webuntis';

const WebUntisSecretAuth =
  webuntisMod.WebUntisSecretAuth ?? webuntisMod.default?.WebUntisSecretAuth;
const otpAuthenticator =
  otplib.authenticator ?? otplib.default?.authenticator;

const WEBUNTIS_HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.webuntis\.com$/i;
const BASE32_RE = /^[A-Z2-7=]+$/;

export class WebUntisValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'WebUntisValidationError';
  }
}

export class WebUntisAuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'WebUntisAuthError';
  }
}

function normalizeServer(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(withScheme).hostname.toLowerCase();
  } catch {
    return trimmed
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .split(':')[0]
      .toLowerCase();
  }
}

function normalizeSecret(raw) {
  return String(raw ?? '')
    .replace(/[\s-]+/g, '')
    .toUpperCase();
}

export function normalizeAndValidateCredentials(input) {
  if (!input || typeof input !== 'object') {
    throw new WebUntisValidationError('Ungültige WebUntis-Zugangsdaten.');
  }

  let server = '';
  let school = '';
  let username = '';
  let secret = '';

  if (typeof input.qrUri === 'string' && input.qrUri.trim()) {
    const rawUri = input.qrUri.trim();
    if (!rawUri.toLowerCase().startsWith('untis://')) {
      throw new WebUntisValidationError(
        'QR-Code-Link muss mit untis:// beginnen.'
      );
    }
    let parsed;
    try {
      parsed = new URL(rawUri);
    } catch {
      throw new WebUntisValidationError('QR-Code-Link ist ungültig.');
    }
    server = normalizeServer(parsed.searchParams.get('url') ?? '');
    school = (parsed.searchParams.get('school') ?? '').trim();
    username = (parsed.searchParams.get('user') ?? '').trim();
    secret = normalizeSecret(parsed.searchParams.get('key') ?? '');
  } else {
    server = normalizeServer(input.server);
    school = String(input.school ?? '').trim();
    username = String(input.username ?? '').trim();
    secret = normalizeSecret(input.secret);
  }

  if (!server || server.length > 120 || !WEBUNTIS_HOST_RE.test(server)) {
    throw new WebUntisValidationError(
      'Server muss eine gültige *.webuntis.com-Domain sein (z. B. schule.webuntis.com).'
    );
  }
  if (!school || school.length > 120) {
    throw new WebUntisValidationError('Bitte gib den WebUntis-Schulnamen an.');
  }
  if (!username || username.length > 120) {
    throw new WebUntisValidationError('Bitte gib deinen WebUntis-Benutzernamen an.');
  }
  if (secret.length < 8 || secret.length > 128 || !BASE32_RE.test(secret)) {
    throw new WebUntisValidationError(
      'Der WebUntis-Schlüssel ist ungültig (erwartet Base32-Zeichen A–Z und 2–7 aus Profil → Freigaben).'
    );
  }

  return { server, school, username, secret };
}

function hhmmToMinutes(hhmm) {
  const n = Number(hhmm) || 0;
  return Math.floor(n / 100) * 60 + (n % 100);
}

function computeUnits(startTime, endTime, timegrid) {
  const sMin = hhmmToMinutes(startTime);
  const eMin = hhmmToMinutes(endTime);
  const dur = Math.max(0, eMin - sMin);
  if (dur === 0) return 1;

  if (Array.isArray(timegrid) && timegrid.length > 0) {
    let covered = 0;
    for (const unit of timegrid) {
      const uStart = hhmmToMinutes(unit.startTime);
      const uEnd = hhmmToMinutes(unit.endTime);
      const uDur = Math.max(1, uEnd - uStart);
      const ov = Math.max(0, Math.min(eMin, uEnd) - Math.max(sMin, uStart));
      if (ov >= uDur * 0.5 || ov >= 20) {
        covered += 1;
      }
    }
    if (covered > 0) return covered;
  }

  return Math.max(1, Math.round(dur / 45));
}

function formatIsoDate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysUtc(date, days) {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function fallbackSchoolYear(now) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1; // 1..12
  const startYear = month >= 8 ? year : year - 1;
  return {
    name: `${startYear}/${startYear + 1}`,
    startDate: new Date(Date.UTC(startYear, 8, 1)),
    endDate: new Date(Date.UTC(startYear + 1, 6, 31)),
  };
}

function extractTimegrid(rawGrid) {
  if (!Array.isArray(rawGrid) || rawGrid.length === 0) return [];
  const preferred =
    rawGrid.find((d) => d.day === 2 && Array.isArray(d.timeUnits) && d.timeUnits.length > 0) ??
    rawGrid.find((d) => Array.isArray(d.timeUnits) && d.timeUnits.length > 0);
  if (!preferred) return [];
  return preferred.timeUnits
    .map((u) => ({
      name: String(u.name ?? '').slice(0, 20),
      startTime: Number(u.startTime) || 0,
      endTime: Number(u.endTime) || 0,
    }))
    .filter((u) => u.endTime > u.startTime)
    .sort((a, b) => a.startTime - b.startTime)
    .slice(0, 30);
}

function normalizeJsonRpcLesson(raw, timegrid) {
  const su = Array.isArray(raw.su) && raw.su.length > 0 ? raw.su[0] : null;
  const rooms = Array.isArray(raw.ro)
    ? raw.ro.map((r) => String(r?.name ?? '').trim()).filter(Boolean).join(', ')
    : '';
  const teachers = Array.isArray(raw.te)
    ? raw.te.map((t) => String(t?.name ?? '').trim()).filter(Boolean).join(', ')
    : '';
  const startTime = Number(raw.startTime) || 0;
  const endTime = Number(raw.endTime) || 0;

  let status = 'regular';
  if (raw.code === 'cancelled') status = 'cancelled';
  else if (raw.code === 'irregular') status = 'irregular';

  const infoParts = [raw.substText, raw.lstext, raw.info]
    .map((s) => String(s ?? '').trim())
    .filter(Boolean);

  return {
    id: Number(raw.id) || 0,
    date: Number(raw.date) || 0,
    startTime,
    endTime,
    units: computeUnits(startTime, endTime, timegrid),
    status,
    subjectShort: String(su?.name ?? raw.lstext ?? '').trim().slice(0, 24),
    subjectLong: String(su?.longname ?? su?.name ?? raw.lstext ?? '').trim().slice(0, 100),
    room: rooms.slice(0, 48),
    teacher: teachers.slice(0, 48),
    info: infoParts.join(' · ').slice(0, 200),
  };
}

function normalizeWebApiLesson(raw, timegrid) {
  const suEl = Array.isArray(raw.subjects) ? raw.subjects[0]?.element : null;
  const rooms = Array.isArray(raw.rooms)
    ? raw.rooms.map((r) => String(r?.element?.name ?? '').trim()).filter(Boolean).join(', ')
    : '';
  const teachers = Array.isArray(raw.teachers)
    ? raw.teachers.map((t) => String(t?.element?.name ?? '').trim()).filter(Boolean).join(', ')
    : '';
  const startTime = Number(raw.startTime) || 0;
  const endTime = Number(raw.endTime) || 0;

  let status = 'regular';
  if (raw.cellState === 'CANCEL' || raw.is?.cancelled === true || raw.code === 1) {
    status = 'cancelled';
  } else if (
    raw.cellState === 'SUBSTITUTION' ||
    raw.cellState === 'ROOMSUBSTITUTION' ||
    raw.is?.substitution ||
    raw.is?.roomSubstitution ||
    raw.code === 2
  ) {
    status = 'irregular';
  }

  const infoParts = [raw.substText, raw.periodText, raw.periodInfo, raw.lessonText]
    .map((s) => String(s ?? '').trim())
    .filter(Boolean);

  return {
    id: Number(raw.id) || 0,
    date: Number(raw.date) || 0,
    startTime,
    endTime,
    units: computeUnits(startTime, endTime, timegrid),
    status,
    subjectShort: String(suEl?.name ?? raw.lessonText ?? '').trim().slice(0, 24),
    subjectLong: String(suEl?.longName ?? suEl?.displayname ?? suEl?.name ?? raw.lessonText ?? '')
      .trim()
      .slice(0, 100),
    room: rooms.slice(0, 48),
    teacher: teachers.slice(0, 48),
    info: infoParts.join(' · ').slice(0, 200),
  };
}

function normalizeAbsence(raw) {
  const excuseStatus = (
    String(raw.excuseStatus ?? '').trim() ||
    String(raw.excuse?.excuseStatus ?? '').trim()
  ).slice(0, 60);
  const isExcused = Boolean(raw.isExcused ?? raw.excuse?.isExcused);
  const reason = (
    String(raw.reason ?? '').trim() ||
    String(raw.reasonName ?? '').trim() ||
    String(raw.excuse?.reason ?? '').trim() ||
    String(raw.excuse?.reasonName ?? '').trim() ||
    String(raw.excuse?.text ?? '').trim()
  ).slice(0, 100);
  const primaryText = String(raw.text ?? '').trim();
  const excuseText = String(raw.excuse?.text ?? '').trim();
  const text = (
    primaryText && excuseText && primaryText !== excuseText
      ? `${primaryText} · ${excuseText}`
      : primaryText || excuseText
  ).slice(0, 200);
  return {
    id: Number(raw.id) || 0,
    startDate: Number(raw.startDate) || 0,
    endDate: Number(raw.endDate || raw.startDate) || 0,
    startTime: Number(raw.startTime) || 0,
    endTime: Number(raw.endTime) || 2400,
    isExcused,
    excuseStatus,
    reason,
    text,
  };
}

function normalizeHoliday(raw) {
  const startDate = Number(raw.startDate) || 0;
  const endDate = Number(raw.endDate || raw.startDate) || 0;
  const name = String(raw.name ?? raw.longName ?? 'Ferien').trim().slice(0, 80);
  const longName = String(raw.longName ?? raw.name ?? 'Ferien').trim().slice(0, 120);
  return {
    id: Number(raw.id) || 0,
    name: name || 'Ferien',
    longName: longName || name || 'Ferien',
    startDate,
    endDate: endDate >= startDate ? endDate : startDate,
  };
}

function isoWeekKey(dateNum) {
  const s = String(dateNum).padStart(8, '0');
  const dt = new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8))));
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((dt - yearStart) / 86400000 + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function discoverSubjectsFromLessons(lessons) {
  const map = new Map();
  for (const lesson of lessons) {
    if (lesson.status === 'cancelled') continue;
    const shortName = lesson.subjectShort.trim();
    const longName = lesson.subjectLong.trim() || shortName;
    if (!shortName && !longName) continue;
    const key = (shortName || longName).toUpperCase();
    let entry = map.get(key);
    if (!entry) {
      entry = {
        shortName: shortName || longName.slice(0, 12),
        longName,
        totalUnits: 0,
        lessonCount: 0,
        weeks: new Set(),
      };
      map.set(key, entry);
    }
    if (longName.length > entry.longName.length) {
      entry.longName = longName;
    }
    entry.totalUnits += lesson.units > 0 ? lesson.units : 1;
    entry.lessonCount += 1;
    if (lesson.date > 0) {
      entry.weeks.add(isoWeekKey(lesson.date));
    }
  }

  return Array.from(map.values())
    .map((entry) => {
      const weekCount = Math.max(1, entry.weeks.size);
      const avg = Math.round((entry.totalUnits / weekCount) * 2) / 2;
      const estimatedWeeklyHours = Math.min(20, Math.max(0.5, avg || 2));
      return {
        shortName: entry.shortName.slice(0, 24),
        longName: entry.longName.slice(0, 100),
        estimatedWeeklyHours,
        lessonCount: entry.lessonCount,
      };
    })
    .sort((a, b) => b.lessonCount - a.lessonCount || a.longName.localeCompare(b.longName, 'de'))
    .slice(0, 80);
}

function buildDateChunks(startDate, endDate, chunkDays = 28, maxChunks = 18) {
  const chunks = [];
  let cursor = new Date(startDate.getTime());
  while (cursor <= endDate && chunks.length < maxChunks) {
    const chunkEnd = addDaysUtc(cursor, chunkDays - 1);
    chunks.push([
      new Date(cursor.getTime()),
      chunkEnd < endDate ? chunkEnd : new Date(endDate.getTime()),
    ]);
    cursor = addDaysUtc(cursor, chunkDays);
  }
  return chunks;
}

function buildWeekAnchors(startDate, endDate, maxWeeks = 48) {
  const anchors = [];
  let cursor = new Date(startDate.getTime());
  while (cursor <= endDate && anchors.length < maxWeeks) {
    anchors.push(new Date(cursor.getTime()));
    cursor = addDaysUtc(cursor, 7);
  }
  return anchors;
}

async function runBatched(items, concurrency, fn) {
  const results = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const slice = items.slice(i, i + concurrency);
    const batchResults = await Promise.all(slice.map(fn));
    results.push(...batchResults);
  }
  return results;
}

function sanitizeErrorMessage(err, secret) {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unbekannter Fehler');
  const withoutSecret = secret ? raw.split(secret).join('[redacted]') : raw;
  return withoutSecret.slice(0, 240);
}

function defaultCreateClient(creds) {
  const client = new WebUntisSecretAuth(
    creds.school,
    creds.username,
    creds.secret,
    creds.server,
    'Samwise',
    otpAuthenticator
  );
  if (client.axios?.defaults) {
    client.axios.defaults.timeout = 15000;
  }
  return client;
}

export async function syncWebUntisAccount(rawInput, options = {}) {
  const creds = normalizeAndValidateCredentials(rawInput);
  const now = options.now ?? new Date();
  const createClient = options.createClient ?? defaultCreateClient;
  const client = createClient(creds);

  try {
    await client.login();
  } catch (err) {
    throw new WebUntisAuthError(
      `Anmeldung bei WebUntis fehlgeschlagen (${sanitizeErrorMessage(err, creds.secret)}). Bitte prüfe Schule, Benutzer und Schlüssel.`
    );
  }

  try {
    let schoolYear;
    try {
      schoolYear = await client.getCurrentSchoolyear(false);
    } catch {
      try {
        schoolYear = await client.getLatestSchoolyear(false);
      } catch {
        schoolYear = fallbackSchoolYear(now);
      }
    }

    const syStart =
      schoolYear?.startDate instanceof Date && !Number.isNaN(schoolYear.startDate.getTime())
        ? schoolYear.startDate
        : fallbackSchoolYear(now).startDate;
    const syEnd =
      schoolYear?.endDate instanceof Date && !Number.isNaN(schoolYear.endDate.getTime())
        ? schoolYear.endDate
        : fallbackSchoolYear(now).endDate;
    const schoolYearName = String(schoolYear?.name ?? fallbackSchoolYear(now).name).slice(0, 64);

    let timegrid = [];
    try {
      const rawGrid = await client.getTimegrid(false);
      timegrid = extractTimegrid(rawGrid);
    } catch {
      timegrid = [];
    }

    // Timetable range: full school year (schoolYearStart .. schoolYearEnd) so upcoming
    // weeks after holidays (e.g. Jan–Jul in the new year) are visible in the timetable.
    // Attendance calculations strictly ignore future lessons on the client.
    const timetableStart = syStart;
    const timetableEnd = syEnd >= syStart ? syEnd : addDaysUtc(syStart, 330);

    const rawNormalizedLessons = [];
    const chunks = buildDateChunks(timetableStart, timetableEnd, 28, 18);

    let usedWeeklyFallback = false;
    if (chunks.length > 0) {
      try {
        const firstChunk = await client.getOwnTimetableForRange(chunks[0][0], chunks[0][1], false);
        if (Array.isArray(firstChunk)) {
          for (const l of firstChunk) {
            rawNormalizedLessons.push(normalizeJsonRpcLesson(l, timegrid));
          }
        }
        const remaining = chunks.slice(1);
        const restLists = await runBatched(remaining, 4, ([s, e]) =>
          client.getOwnTimetableForRange(s, e, false).catch(() => [])
        );
        for (const list of restLists) {
          if (!Array.isArray(list)) continue;
          for (const l of list) {
            rawNormalizedLessons.push(normalizeJsonRpcLesson(l, timegrid));
          }
        }
      } catch {
        usedWeeklyFallback = true;
      }
    }

    if (usedWeeklyFallback && typeof client.getOwnTimetableForWeek === 'function') {
      const weekAnchors = buildWeekAnchors(timetableStart, timetableEnd, 52);
      const weekLists = await runBatched(weekAnchors, 5, (anchor) =>
        client.getOwnTimetableForWeek(anchor, 1, false).catch(() => [])
      );
      for (const list of weekLists) {
        if (!Array.isArray(list)) continue;
        for (const l of list) {
          rawNormalizedLessons.push(normalizeWebApiLesson(l, timegrid));
        }
      }
    }

    // Deduplicate & sort chronologically, cap to 2500
    const seen = new Set();
    const lessons = [];
    for (const l of rawNormalizedLessons) {
      if (l.date <= 0) continue;
      const key = `${l.date}|${l.startTime}|${l.endTime}|${l.subjectShort}|${l.status}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lessons.push(l);
    }
    lessons.sort((a, b) => a.date - b.date || a.startTime - b.startTime || a.id - b.id);
    const cappedLessons = lessons.slice(0, 2500);

    // Fetch absences with graceful degradation (cover full school year for pre-entered excused absences)
    let absences = [];
    let absencesStatus = 'ok';
    let absencesNote = null;
    try {
      const absenceStart = timetableStart;
      const absenceEnd = timetableEnd;
      const absRes = await client.getAbsentLesson(absenceStart, absenceEnd, -1, false);
      const rawList = Array.isArray(absRes?.absences) ? absRes.absences : [];
      absences = rawList
        .map(normalizeAbsence)
        .filter((a) => a.startDate > 0)
        .sort((a, b) => b.startDate - a.startDate || b.startTime - a.startTime)
        .slice(0, 500);
    } catch (err) {
      absencesStatus = 'unavailable';
      absencesNote = `Abwesenheitsliste konnte von WebUntis nicht geladen werden (${sanitizeErrorMessage(err, creds.secret)}).`;
    }

    let holidays = [];
    try {
      if (typeof client.getHolidays === 'function') {
        const rawHolidays = await client.getHolidays(false);
        if (Array.isArray(rawHolidays)) {
          const syStartNum = Number(formatIsoDate(syStart).replace(/-/g, ''));
          const syEndNum = Number(formatIsoDate(syEnd).replace(/-/g, ''));
          const seenHoliday = new Set();
          holidays = rawHolidays
            .map(normalizeHoliday)
            .filter((h) => h.startDate > 0 && h.endDate >= syStartNum && h.startDate <= syEndNum)
            .filter((h) => {
              const key = `${h.startDate}|${h.endDate}|${h.name}`;
              if (seenHoliday.has(key)) return false;
              seenHoliday.add(key);
              return true;
            })
            .sort((a, b) => a.startDate - b.startDate || a.endDate - b.endDate)
            .slice(0, 50);
        }
      }
    } catch {
      holidays = [];
    }

    const discoveredSubjects = discoverSubjectsFromLessons(cappedLessons);

    return {
      serverHost: creds.server,
      schoolName: creds.school.slice(0, 100),
      schoolYearName,
      schoolYearStart: formatIsoDate(syStart),
      schoolYearEnd: formatIsoDate(syEnd),
      timegrid,
      lessons: cappedLessons,
      absences,
      holidays,
      discoveredSubjects,
      absencesStatus,
      absencesNote,
      syncedAt: now.toISOString(),
    };
  } finally {
    await client.logout().catch(() => {});
  }
}
