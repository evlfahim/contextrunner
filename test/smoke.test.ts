import { describe, it, expect } from 'vitest';
import { normalizeCuesFromRaw } from '../core/cue.js';
import { parseDoors, evaluateDoors } from '../core/doors.js';
import { buildReport } from '../core/report.js';

describe('smoke', () => {
  it('core pipeline runs end-to-end', () => {
    const ctx = normalizeCuesFromRaw('{"theme":"dark"}');
    const doors = parseDoors([{ id: 'd', required: { theme: 'dark' } }]);
    const results = evaluateDoors(ctx, doors);
    expect(results[0].status).toBe('open');
    expect(buildReport(results).summary.open).toBe(1);
  });
});
