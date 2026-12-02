// core/doors.ts — framework-free door model and evaluation.
// A "door" is a test/gate that only opens when the runner supplies the
// required context cues. Pure logic: no DOM, no Node.

import type { CueMap } from './cue.js';

export interface Door {
  /** Unique door identifier. */
  id: string;
  /** Required cues: key -> expected value. */
  required: Record<string, string>;
  /** Hint shown while locked (missing-cue hint is appended automatically). */
  hint?: string;
  /** Content rendered when the door is open. */
  render?: string;
}

export type DoorStatus = 'open' | 'locked' | 'failed';

export interface DoorResult {
  id: string;
  status: DoorStatus;
  /** Required cue keys absent from the context. */
  missing: string[];
  /** Required cues present but with a different value. */
  mismatched: { key: string; expected: string; actual: string }[];
  /** Human-readable hint (door hint + missing/mismatch detail). */
  hint: string;
  /** Render content (only meaningful when open). */
  render?: string;
}

export class DoorParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DoorParseError';
  }
}

/** Validate a door definition. Throws DoorParseError on malformed input. */
export function parseDoor(raw: unknown, index = 0): Door {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new DoorParseError(`door #${index}: expected an object`);
  }
  const d = raw as Record<string, unknown>;
  if (typeof d.id !== 'string' || d.id.trim() === '') {
    throw new DoorParseError(`door #${index}: id is required`);
  }
  if (d.required === null || typeof d.required !== 'object' || Array.isArray(d.required)) {
    throw new DoorParseError(`door "${d.id}": required must be an object of key=value pairs`);
  }
  const required: Record<string, string> = {};
  for (const [k, v] of Object.entries(d.required as Record<string, unknown>)) {
    if (!/^[A-Za-z0-9_.-]+$/.test(k)) {
      throw new DoorParseError(`door "${d.id}": invalid cue key "${k}"`);
    }
    if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') {
      throw new DoorParseError(`door "${d.id}": cue "${k}" must be a string, number or boolean`);
    }
    required[k] = String(v);
  }
  if (d.hint !== undefined && typeof d.hint !== 'string') {
    throw new DoorParseError(`door "${d.id}": hint must be a string`);
  }
  if (d.render !== undefined && typeof d.render !== 'string') {
    throw new DoorParseError(`door "${d.id}": render must be a string`);
  }
  return {
    id: d.id.trim(),
    required,
    hint: d.hint as string | undefined,
    render: d.render as string | undefined,
  };
}

/** Validate a list of doors. Throws DoorParseError on the first bad door. */
export function parseDoors(raw: unknown[]): Door[] {
  if (!Array.isArray(raw)) throw new DoorParseError('doors must be an array');
  const doors = raw.map((d, i) => parseDoor(d, i));
  const seen = new Set<string>();
  for (const d of doors) {
    if (seen.has(d.id)) throw new DoorParseError(`duplicate door id "${d.id}"`);
    seen.add(d.id);
  }
  return doors;
}

/** Evaluate a single door against a context. */
export function evaluateDoor(context: CueMap, door: Door): DoorResult {
  const missing: string[] = [];
  const mismatched: DoorResult['mismatched'] = [];
  for (const [key, expected] of Object.entries(door.required)) {
    const actual = context[key];
    if (actual === undefined) {
      missing.push(key);
    } else if (String(actual) !== String(expected)) {
      mismatched.push({ key, expected: String(expected), actual: String(actual) });
    }
  }
  let status: DoorStatus;
  if (missing.length > 0) status = 'locked';
  else if (mismatched.length > 0) status = 'failed';
  else status = 'open';

  const parts: string[] = [];
  if (door.hint) parts.push(door.hint);
  if (missing.length > 0) parts.push(`missing cue: ${missing.map((k) => `${k}=?`).join(', ')}`);
  if (mismatched.length > 0) {
    parts.push(
      'mismatch: ' +
        mismatched.map((m) => `${m.key} expected ${m.expected}, got ${m.actual}`).join('; '),
    );
  }
  return {
    id: door.id,
    status,
    missing,
    mismatched,
    hint: parts.join(' — '),
    render: status === 'open' ? door.render : undefined,
  };
}

/** Evaluate all doors against a context. */
export function evaluateDoors(context: CueMap, doors: Door[]): DoorResult[] {
  return doors.map((d) => evaluateDoor(context, d));
}
