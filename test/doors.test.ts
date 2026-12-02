import { describe, it, expect } from 'vitest';
import {
  parseDoor,
  parseDoors,
  evaluateDoor,
  evaluateDoors,
  DoorParseError,
} from '../core/doors.js';

describe('parseDoor', () => {
  it('parses a valid door', () => {
    const d = parseDoor({ id: 'a', required: { theme: 'dark' }, hint: 'h', render: 'r' });
    expect(d).toEqual({ id: 'a', required: { theme: 'dark' }, hint: 'h', render: 'r' });
  });

  it('rejects missing id', () => {
    expect(() => parseDoor({ required: {} })).toThrow(DoorParseError);
  });

  it('rejects missing required', () => {
    expect(() => parseDoor({ id: 'a' })).toThrow(DoorParseError);
  });

  it('rejects invalid cue key', () => {
    expect(() => parseDoor({ id: 'a', required: { 'bad key!': 'x' } })).toThrow(DoorParseError);
  });

  it('coerces number/boolean values to strings', () => {
    const d = parseDoor({ id: 'a', required: { n: 3, b: true } });
    expect(d.required).toEqual({ n: '3', b: 'true' });
  });
});

describe('parseDoors', () => {
  it('rejects duplicate ids', () => {
    expect(() =>
      parseDoors([{ id: 'a', required: {} }, { id: 'a', required: {} }]),
    ).toThrow(DoorParseError);
  });
});

describe('evaluateDoor', () => {
  const door = parseDoor({ id: 'd1', required: { theme: 'dark', user: 'admin' }, hint: 'need theme' });

  it('opens when all cues match', () => {
    const r = evaluateDoor({ theme: 'dark', user: 'admin' }, door);
    expect(r.status).toBe('open');
    expect(r.missing).toEqual([]);
    expect(r.mismatched).toEqual([]);
  });

  it('locks when a cue is missing', () => {
    const r = evaluateDoor({ theme: 'dark' }, door);
    expect(r.status).toBe('locked');
    expect(r.missing).toEqual(['user']);
    expect(r.hint).toContain('user=?');
  });

  it('fails when a cue mismatches', () => {
    const r = evaluateDoor({ theme: 'light', user: 'admin' }, door);
    expect(r.status).toBe('failed');
    expect(r.mismatched).toEqual([{ key: 'theme', expected: 'dark', actual: 'light' }]);
  });

  it('reports both missing and mismatched', () => {
    const r = evaluateDoor({ theme: 'light' }, door);
    expect(r.status).toBe('locked');
    expect(r.missing).toEqual(['user']);
    expect(r.mismatched).toHaveLength(1);
  });

  it('includes render only when open', () => {
    const d = parseDoor({ id: 'd', required: { a: '1' }, render: 'hello' });
    expect(evaluateDoor({ a: '1' }, d).render).toBe('hello');
    expect(evaluateDoor({}, d).render).toBeUndefined();
  });
});

describe('evaluateDoors', () => {
  it('evaluates all doors', () => {
    const doors = parseDoors([
      { id: 'a', required: { x: '1' } },
      { id: 'b', required: { y: '2' } },
    ]);
    const results = evaluateDoors({ x: '1', y: '3' }, doors);
    expect(results.map((r) => r.status)).toEqual(['open', 'failed']);
  });
});
