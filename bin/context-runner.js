#!/usr/bin/env node
// Thin wrapper: run the TypeScript CLI via tsx.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let tsxBin;
try {
  tsxBin = require.resolve('tsx/cli');
} catch {
  console.error('context-runner: tsx is not installed; run `npm install` first');
  process.exit(2);
}
const child = spawn(process.execPath, [tsxBin, join(here, 'context-runner.ts'), ...process.argv.slice(2)], { stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 2));
