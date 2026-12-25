export interface WebUntisCredentials {
  server: string;
  school: string;
  username: string;
  secret: string;
}

export interface WebUntisTimeUnit {
  name: string;
  startTime: number;
  endTime: number;
}

export type WebUntisLessonStatus = 'regular' | 'cancelled' | 'irregular';

export interface WebUntisLesson {
  id: number;
  date: number;
  startTime: number;
  endTime: number;
  units: number;
  status: WebUntisLessonStatus;
  subjectShort: string;
  subjectLong: string;
  room: string;
  teacher: string;
  info: string;
}

export interface WebUntisAbsence {
  id: number;
  startDate: number;
  endDate: number;
  startTime: number;
  endTime: number;
  isExcused: boolean;
  excuseStatus: string;
  reason: string;
  text: string;
}

export interface WebUntisHoliday {
  id: number;
  name: string;
  longName: string;
  startDate: number;
  endDate: number;
}

export interface DiscoveredWebUntisSubject {
  shortName: string;
  longName: string;
  estimatedWeeklyHours: number;
  lessonCount: number;
}

export interface WebUntisSnapshot {
  ownerId: string;
  serverHost: string;
  schoolName: string;
  schoolYearName: string;
  schoolYearStart: string;
  schoolYearEnd: string;
  attendanceTargetPercent: number;
  timegrid: WebUntisTimeUnit[];
  lessons: WebUntisLesson[];
  absences: WebUntisAbsence[];
  holidays?: WebUntisHoliday[];
  discoveredSubjects: DiscoveredWebUntisSubject[];
  absencesStatus: 'ok' | 'unavailable';
  absencesNote: string | null;
  syncedAt: string;
  updatedAt: string;
}

export type AttendanceTimeframe = 'schoolyear' | 'month' | 'last30days';

export type AbsenceStatusCategory = 'excused' | 'open' | 'unexcused';

export interface SubjectLessonOccurrence {
  date: number;
  startTime: number;
  endTime: number;
  units: number;
  absentUnits: number;
}

export interface SubjectAttendanceRow {
  subjectKey: string;
  shortName: string;
  longName: string;
  officialWeeklyHours: number | null;
  heldHours: number;
  presentHours: number;
  absentHours: number;
  excusedHours: number;
  openHours: number;
  unexcusedHours: number;
  cancelledHours: number;
  attendancePercent: number | null;
  occurrences: SubjectLessonOccurrence[];
}

export interface AnnotatedAbsence {
  absence: WebUntisAbsence;
  statusCategory: AbsenceStatusCategory;
  countedHours: number;
  cancelledOverlapHours: number;
  subjects: string[];
}

export interface AttendanceReport {
  timeframe: AttendanceTimeframe;
  targetPercent: number;
  heldHours: number;
  presentHours: number;
  absentHours: number;
  excusedHours: number;
  openHours: number;
  unexcusedHours: number;
  cancelledHours: number;
  attendancePercent: number | null;
  remainingBufferHours: number | null;
  hoursNeededToRecover: number | null;
  bySubject: SubjectAttendanceRow[];
  annotatedAbsences: AnnotatedAbsence[];
}
