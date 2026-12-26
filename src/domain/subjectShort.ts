import { schoolSettings } from './schoolSettings';

type Rule = { pattern: RegExp; to: string };
let parsed: { text: string; rules: Rule[] } = { text: '', rules: [] };

function parseRules(text: string): Rule[] {
  return text.split('\n').flatMap((line) => {
    const at = line.indexOf('=');
    const from = line.slice(0, Math.max(at, 0)).trim();
    const to = line.slice(at + 1).trim();
    if (!from.replaceAll('*', '').trim() || !to) return [];
    const source = from
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '[^)]*')
      .replace(/\s+/g, '\\s*');
    // Only whole names: "P2" must not change "BP2".
    return [{ pattern: new RegExp(`(?<![\\p{L}\\p{N}])${source}(?![\\p{L}\\p{N}])`, 'giu'), to }];
  });
}

/** The names of the setup in place of those in WebUntis, also inside the title of an event. */
export function schoolShort(name: string): string {
  const { shortNames } = schoolSettings();
  if (parsed.text !== shortNames) parsed = { text: shortNames, rules: parseRules(shortNames) };
  return parsed.rules.reduce((text, { pattern, to }) => text.replace(pattern, () => to), name.trim());
}
