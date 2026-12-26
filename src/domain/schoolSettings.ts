/** What differs from school to school. Everything here can be changed in the setup. */
export interface SchoolSettings {
  /** There are final exam subjects and a certificate over two years. */
  finals: boolean;
  /** How many final exam subjects are chosen. */
  examCount: number;
  /** Hours per week they need together. 0: no rule. */
  examMinHours: number;
  /** Beginning of the name of a subject shown with the exam subjects without counting there. */
  uncounted: string;
  /** Checks passing and moving up by the rules of the Bavarian FSO. */
  fso: boolean;
  /** Weights a new subject starts with. */
  weightSA: number;
  weightEx: number;
  /** One rule per line, "name in WebUntis = name shown". A * stands for any text. */
  shortNames: string;
}

export const NEUTRAL_SCHOOL: SchoolSettings = {
  finals: true,
  examCount: 4,
  examMinHours: 0,
  uncounted: '',
  fso: false,
  weightSA: 2,
  weightEx: 1,
  shortNames: '',
};

export const SHORT_NAMES_MAX = 1000;
export const UNCOUNTED_MAX = 100;

/** Takes what is valid from `value`, everything else from `base`. */
export function sanitizeSchool(value: unknown, base: SchoolSettings): SchoolSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const flag = (key: 'finals' | 'fso') =>
    typeof raw[key] === 'boolean' ? (raw[key] as boolean) : base[key];
  const num = (key: 'examCount' | 'examMinHours' | 'weightSA' | 'weightEx', min: number, max: number) => {
    const n = raw[key];
    return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : base[key];
  };
  const text = (key: 'uncounted' | 'shortNames', max: number) =>
    typeof raw[key] === 'string' ? (raw[key] as string).slice(0, max) : base[key];
  return {
    finals: flag('finals'),
    examCount: Math.round(num('examCount', 1, 10)),
    examMinHours: num('examMinHours', 0, 60),
    uncounted: text('uncounted', UNCOUNTED_MAX),
    fso: flag('fso'),
    weightSA: num('weightSA', 0, 10),
    weightEx: num('weightEx', 0, 10),
    shortNames: text('shortNames', SHORT_NAMES_MAX),
  };
}

/**
 * `schule.json` in the main folder sets the values for one school. It is optional and stays out of
 * git. Tests never read it, so that they check the same thing everywhere.
 */
const files = import.meta.glob<{ default?: unknown }>('../../schule.json', { eager: true });
export const SCHOOL_DEFAULTS: SchoolSettings =
  import.meta.env.MODE === 'test'
    ? NEUTRAL_SCHOOL
    : sanitizeSchool(Object.values(files)[0]?.default, NEUTRAL_SCHOOL);

let current = SCHOOL_DEFAULTS;

/** The settings in use. Set by useSchoolData before anything is calculated. */
export function schoolSettings(): SchoolSettings {
  return current;
}

export function applySchoolSettings(settings: SchoolSettings): void {
  current = settings;
}
