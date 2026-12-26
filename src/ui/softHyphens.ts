const JOINT =
  /(?<=\p{L}{4})(?=schaft|entwicklung|technik|arbeit|analyse|programmierung|grundlagen|management|elektronik|informatik|steuerung|gestaltung|planung|prozess|ferien)/giu;

/**
 * Lets long German compounds break at a sensible place. `hyphens: auto` needs a dictionary that
 * not every browser has.
 */
export function softHyphens(text: string): string {
  return text.replace(JOINT, '\u00ad');
}
