import { describe, it, expect } from 'vitest';
import { buildReport, reportToJson, reportToJUnit } from '../core/report.js';
import type { DoorResult } from '../core/doors.js';

function result(partial: Partial<DoorResult> & { id: string }): DoorResult {
  return {
    status: 'open',
    missing: [],
    mismatched: [],
    hint: '',
    ...partial,
  };
}

describe('buildReport', () => {
  it('summarizes counts and pass rate', () => {
    const r = buildReport([
      result({ id: 'a', status: 'open' }),
      result({ id: 'b', status: 'locked', missing: ['theme'], hint: 'missing cue: theme=?' }),
      result({ id: 'c', status: 'failed', mismatched: [{ key: 'env', expected: 'staging', actual: 'prod' }] }),
    ]);
    expect(r.summary).toEqual({ total: 3, open: 1, locked: 1, failed: 1, passRate: 1 / 3 });
    expect(r.doors).toHaveLength(3);
    expect(r.doors[1].missing).toEqual(['theme']);
  });

  it('handles empty results', () => {
    const r = buildReport([]);
    expect(r.summary).toEqual({ total: 0, open: 0, locked: 0, failed: 0, passRate: 0 });
    expect(r.doors).toEqual([]);
  });

  it('copies arrays/objects (no shared references)', () => {
    const src = result({ id: 'a', status: 'failed', mismatched: [{ key: 'k', expected: 'e', actual: 'a' }] });
    const r = buildReport([src]);
    r.doors[0].mismatched[0].actual = 'mutated';
    r.doors[0].missing.push('x');
    expect(src.mismatched[0].actual).toBe('a');
    expect(src.missing).toEqual([]);
  });
});

describe('reportToJson', () => {
  it('round-trips through JSON.parse', () => {
    const r = buildReport([result({ id: 'a', status: 'open', render: 'hello' })]);
    const parsed = JSON.parse(reportToJson(r));
    expect(parsed.summary.total).toBe(1);
    expect(parsed.doors[0].render).toBe('hello');
  });
});

describe('reportToJUnit', () => {
  it('emits testsuite with correct counts and per-door testcases', () => {
    const xml = reportToJUnit([
      result({ id: 'a', status: 'open' }),
      result({ id: 'b', status: 'failed', hint: 'mismatch: env expected staging, got prod' }),
      result({ id: 'c', status: 'locked', hint: 'missing cue: theme=?' }),
    ]);
    expect(xml).toContain('<testsuite name="context-runner" tests="3" failures="1" errors="0" skipped="1">');
    expect(xml).toContain('<testcase name="a"');
    expect(xml).toContain('<failure message="mismatch: env expected staging, got prod">');
    expect(xml).toContain('<skipped message="missing cue: theme=?">');
    expect(xml.trim().endsWith('</testsuite>')).toBe(true);
  });

  it('escapes XML special characters', () => {
    const xml = reportToJUnit([result({ id: 'a<b>&"c\'', status: 'failed', hint: 'x < y & "z"' })]);
    expect(xml).toContain('name="a&lt;b&gt;&amp;&quot;c&apos;"');
    expect(xml).toContain('message="x &lt; y &amp; &quot;z&quot;"');
  });

  it('supports custom suite name', () => {
    const xml = reportToJUnit([], 'my-suite');
    expect(xml).toContain('name="my-suite"');
  });
});
