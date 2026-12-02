// core/cue.ts — framework-free cue parsing.
// A "cue" is a key=value pair describing context (e.g. theme=dark, user=admin).
// Sources, lowest to highest precedence: context file < CLI flags < URL params.

export type CueMap = Record<string, string>;

export interface CueOverrides {
  cli?: CueMap;
  url?: CueMap;
}

export class CueParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CueParseError';
  }
}

/** Parse a single "key=value" string. Throws CueParseError on malformed input. */
export function parseCueString(raw: string): [string, string] {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw new CueParseError('cue string must be a non-empty "key=value" string');
  }
  const eq = raw.indexOf('=');
  if (eq <= 0) {
    throw new CueParseError(`invalid cue "${raw}": expected "key=value"`);
  }
  const key = raw.slice(0, eq).trim();
  const value = raw.slice(eq + 1).trim();
  if (!/^[A-Za-z0-9_.-]+$/.test(key)) {
    throw new CueParseError(`invalid cue key "${key}": allowed [A-Za-z0-9_.-]`);
  }
  if (value === '') {
    throw new CueParseError(`invalid cue "${raw}": value must not be empty`);
  }
  return [key, value];
}

/** Parse a list of "key=value" strings into a CueMap. Later entries win. */
export function parseCueList(list: string[]): CueMap {
  const out: CueMap = {};
  for (const item of list) {
    const [k, v] = parseCueString(item);
    out[k] = v;
  }
  return out;
}

/** Validate a plain object (e.g. parsed context.json) as a CueMap. */
export function parseCueObject(obj: unknown, source = 'context file'): CueMap {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new CueParseError(`${source}: expected a JSON object of key=value pairs`);
  }
  const out: CueMap = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (!/^[A-Za-z0-9_.-]+$/.test(k)) {
      throw new CueParseError(`${source}: invalid cue key "${k}"`);
    }
    if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') {
      throw new CueParseError(`${source}: cue "${k}" must be a string, number or boolean`);
    }
    out[k] = String(v);
  }
  return out;
}

/** Parse a URL query string ("?theme=dark&user=admin" or "theme=dark") into a CueMap. */
export function parseUrlQuery(query: string): CueMap {
  const q = query.startsWith('?') ? query.slice(1) : query;
  const out: CueMap = {};
  if (q === '') return out;
  for (const pair of q.split('&')) {
    if (pair === '') continue;
    const eq = pair.indexOf('=');
    const k = eq === -1 ? pair : pair.slice(0, eq);
    const v = eq === -1 ? '' : pair.slice(eq + 1);
    const key = decodeURIComponent(k);
    const value = decodeURIComponent(v);
    if (!/^[A-Za-z0-9_.-]+$/.test(key)) {
      throw new CueParseError(`invalid URL cue key "${key}"`);
    }
    out[key] = value;
  }
  return out;
}

/**
 * Merge a context file object with CLI and URL overrides.
 * Precedence (highest wins): url > cli > file.
 */
export function normalizeCues(file: unknown, overrides: CueOverrides = {}): CueMap {
  const base = parseCueObject(file ?? {}, 'context file');
  const cli = overrides.cli ? parseCueObject(overrides.cli, 'CLI overrides') : {};
  const url = overrides.url ? parseCueObject(overrides.url, 'URL overrides') : {};
  return { ...base, ...cli, ...url };
}

/** Convenience: normalize from a raw context.json string plus CLI/URL sources. */
export function normalizeCuesFromRaw(
  rawJson: string | null | undefined,
  opts: { cli?: string[]; url?: string } = {},
): CueMap {
  let file: unknown = {};
  if (rawJson && rawJson.trim() !== '') {
    try {
      file = JSON.parse(rawJson);
    } catch (err) {
      throw new CueParseError(`context file is not valid JSON: ${(err as Error).message}`);
    }
  }
  return normalizeCues(file, {
    cli: opts.cli ? parseCueList(opts.cli) : undefined,
    url: opts.url ? parseUrlQuery(opts.url) : undefined,
  });
}
