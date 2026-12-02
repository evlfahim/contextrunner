import { describe, it, expect } from 'vitest';
import {
  parseCueString,
  parseCueList,
  parseCueObject,
  parseUrlQuery,
  normalizeCues,
  normalizeCuesFromRaw,
  CueParseError,
} from '../core/cue';

describe('parseCueString', () => {
  it('parses key=value', () => {
    expect(parseCueString('theme=dark')).toEqual(['theme', 'dark']);
  });
  it('rejects missing =', () => {
    expect(() => parseCueString('theme')).toThrow(CueParseError);
  });
  it('rejects empty value', () => {
    expect(() => parseCueString('theme=')).toThrow(CueParseError);
  });
  it('rejects bad key', () => {
    expect(() => parseCueString('bad key=x')).toThrow(CueParseError);
  });
});

describe('parseCueList', () => {
  it('parses multiple cues, later wins', () => {
    expect(parseCueList(['a=1', 'b=2', 'a=3'])).toEqual({ a: '3', b: '2' });
  });
});

describe('parseCueObject', () => {
  it('coerces numbers/booleans to strings', () => {
    expect(parseCueObject({ port: 8080, debug: true })).toEqual({ port: '8080', debug: 'true' });
  });
  it('rejects arrays', () => {
    expect(() => parseCueObject([1, 2])).toThrow(CueParseError);
  });
  it('rejects nested objects', () => {
    expect(() => parseCueObject({ a: { b: 1 } })).toThrow(CueParseError);
  });
});

describe('parseUrlQuery', () => {
  it('parses with and without leading ?', () => {
    expect(parseUrlQuery('?theme=dark&user=admin')).toEqual({ theme: 'dark', user: 'admin' });
    expect(parseUrlQuery('theme=dark')).toEqual({ theme: 'dark' });
  });
  it('decodes percent-encoding', () => {
    expect(parseUrlQuery('msg=hello%20world')).toEqual({ msg: 'hello world' });
  });
  it('handles empty query', () => {
    expect(parseUrlQuery('')).toEqual({});
    expect(parseUrlQuery('?')).toEqual({});
  });
});

describe('normalizeCues', () => {
  it('applies precedence url > cli > file', () => {
    const out = normalizeCues(
      { theme: 'light', user: 'guest', env: 'dev' },
      { cli: { theme: 'dark' }, url: { user: 'admin' } },
    );
    expect(out).toEqual({ theme: 'dark', user: 'admin', env: 'dev' });
  });
  it('handles missing overrides', () => {
    expect(normalizeCues({ a: '1' })).toEqual({ a: '1' });
  });
});

describe('normalizeCuesFromRaw', () => {
  it('parses JSON + CLI + URL', () => {
    const out = normalizeCuesFromRaw('{"theme":"light","env":"dev"}', {
      cli: ['theme=dark'],
      url: '?env=staging',
    });
    expect(out).toEqual({ theme: 'dark', env: 'staging' });
  });
  it('throws on invalid JSON', () => {
    expect(() => normalizeCuesFromRaw('{nope')).toThrow(CueParseError);
  });
  it('treats empty raw as empty file', () => {
    expect(normalizeCuesFromRaw('')).toEqual({});
    expect(normalizeCuesFromRaw(null)).toEqual({});
  });
});
