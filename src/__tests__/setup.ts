import { beforeEach } from 'vitest';
import { NEUTRAL_SCHOOL, applySchoolSettings } from '../domain/schoolSettings';

/** Most tests are about the rules of the Bavarian FSO. */
beforeEach(() => applySchoolSettings({ ...NEUTRAL_SCHOOL, fso: true, examMinHours: 10 }));
