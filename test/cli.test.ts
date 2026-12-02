import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = resolve(ROOT, 'bin/context-runner.js');

describe('CLI exit codes', () => {
  it('--help exits 0', () => {
    const r = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Usage');
  });

  it('unknown argument exits 2', () => {
    const r = spawnSync(process.execPath, [CLI, '--bogus'], { encoding: 'utf8' });
    expect(r.status).toBe(2);
  });

  it('missing context file exits 2', () => {
    const r = spawnSync(process.execPath, [CLI, '--context', '/nonexistent.json'], { encoding: 'utf8' });
    expect(r.status).toBe(2);
  });

  it('--headless exits 1 when doors fail', () => {
    const r = spawnSync(process.execPath, [CLI, '--headless'], { encoding: 'utf8', timeout: 120000 });
    expect(r.status).toBe(1);
  }, 120000);

  it('--headless --json emits parseable JSON', () => {
    const r = spawnSync(process.execPath, [CLI, '--headless', '--json'], { encoding: 'utf8', timeout: 120000 });
    expect(r.status).toBe(1);
    const report = JSON.parse(r.stdout);
    expect(report.summary.total).toBe(4);
    expect(report.summary.failed).toBeGreaterThan(0);
  }, 120000);
});
