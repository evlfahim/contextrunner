#!/usr/bin/env node
// bin/context-runner.ts — CLI: serve the page, run doors, print a door-by-door report.
// Modes: default (serve + report), --watch (re-run on file change), --headless (scripted browser run).

import { readFileSync, writeFileSync, watch } from 'node:fs';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeCuesFromRaw, parseCueList } from '../core/cue.js';
import { parseDoors, evaluateDoors } from '../core/doors.js';
import { buildReport, reportToJson, reportToJUnit } from '../core/report.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

interface CliArgs {
  watch: boolean;
  headless: boolean;
  port: number;
  contextFile: string;
  doorsFile: string;
  cues: string[];
  url: string;
  json: boolean;
  junit: string | null;
  help: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    watch: false, headless: false, port: 5173,
    contextFile: resolve(ROOT, 'public/context.json'),
    doorsFile: resolve(ROOT, 'public/doors.json'),
    cues: [], url: '', json: false, junit: null, help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '--watch': args.watch = true; break;
      case '--headless': args.headless = true; break;
      case '--json': args.json = true; break;
      case '--help': case '-h': args.help = true; break;
      case '--port': args.port = Number(argv[++i]); break;
      case '--context': args.contextFile = resolve(argv[++i]); break;
      case '--doors': args.doorsFile = resolve(argv[++i]); break;
      case '--cue': args.cues.push(argv[++i]); break;
      case '--url': args.url = argv[++i]; break;
      case '--junit': args.junit = resolve(argv[++i]); break;
      default:
        if (a.startsWith('--port=')) args.port = Number(a.slice(7));
        else if (a.startsWith('--context=')) args.contextFile = resolve(a.slice(10));
        else if (a.startsWith('--doors=')) args.doorsFile = resolve(a.slice(9));
        else if (a.startsWith('--cue=')) args.cues.push(a.slice(6));
        else if (a.startsWith('--url=')) args.url = a.slice(6);
        else if (a.startsWith('--junit=')) args.junit = resolve(a.slice(8));
        else throw new Error(`unknown argument: ${a}`);
    }
  }
  if (!Number.isFinite(args.port) || args.port <= 0) throw new Error('invalid --port');
  return args;
}

const HELP = `context-runner — browser runner where context cues reveal doors

Usage: context-runner [options]

Options:
  --watch              Re-run the report when context/doors files change
  --headless           Run doors in a scripted browser (Playwright) and exit
  --port <n>           Port for the dev server (default 5173)
  --context <file>     Context file (default public/context.json)
  --doors <file>       Doors file (default public/doors.json)
  --cue key=value      CLI cue override (repeatable)
  --url <query>        URL query override (e.g. "theme=dark")
  --json               Print JSON report instead of text
  --junit <file>       Write JUnit XML report to <file>
  -h, --help           Show this help

Exit codes: 0 = no failed doors, 1 = one or more doors failed, 2 = usage/load error
`;

function loadInputs(args: CliArgs) {
  const raw = readFileSyncSafe(args.contextFile);
  const doorsRaw = JSON.parse(readFileSyncSafe(args.doorsFile));
  const context = normalizeCuesFromRaw(raw, { cli: args.cues, url: args.url });
  const doors = parseDoors(doorsRaw);
  return { context, doors };
}

function readFileSyncSafe(path: string): string {
  if (!existsSync(path)) throw new Error(`file not found: ${path}`);
  return readFileSync(path, 'utf8');
}

function printReport(results: ReturnType<typeof evaluateDoors>, args: CliArgs): void {
  const report = buildReport(results);
  if (args.json) {
    console.log(reportToJson(report));
    return;
  }
  console.log(`\nContextRunner — ${report.summary.open}/${report.summary.total} open · ${report.summary.locked} locked · ${report.summary.failed} failed · pass rate ${(report.summary.passRate * 100).toFixed(0)}%\n`);
  for (const r of results) {
    const icon = r.status === 'open' ? '✓' : r.status === 'failed' ? '✗' : '·';
    console.log(`  ${icon} ${r.id} [${r.status}]`);
    if (r.status !== 'open' && r.hint) console.log(`      ${r.hint}`);
    if (r.status === 'open' && r.render) console.log(`      ${r.render}`);
  }
  console.log('');
}

function writeJunit(results: ReturnType<typeof evaluateDoors>, args: CliArgs): void {
  if (!args.junit) return;
  writeFileSync(args.junit, reportToJUnit(results));
  console.log(`JUnit report written to ${args.junit}`);
}

function runOnce(args: CliArgs): { results: ReturnType<typeof evaluateDoors>; failed: number } {
  const { context, doors } = loadInputs(args);
  const results = evaluateDoors(context, doors);
  printReport(results, args);
  writeJunit(results, args);
  return { results, failed: results.filter((r) => r.status === 'failed').length };
}

async function serve(args: CliArgs): Promise<void> {
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, server: { port: args.port, strictPort: false } });
  await server.listen();
  const url = server.resolvedUrls?.local?.[0] ?? `http://localhost:${args.port}/`;
  console.log(`ContextRunner serving at ${url}`);
  console.log('Press Ctrl-C to stop.\n');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return; }

  if (args.headless) {
    // Headless: serve briefly, run doors in a scripted browser, exit.
    const { runHeadless } = await import('./headless.js');
    const code = await runHeadless(args);
    process.exit(code);
  }

  const { failed } = runOnce(args);

  if (args.watch) {
    const files = [args.contextFile, args.doorsFile];
    let timer: NodeJS.Timeout | null = null;
    for (const f of files) {
      watch(f, () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          console.log(`\n--- file changed, re-running ---`);
          try { runOnce(args); } catch (err) { console.error(`re-run failed: ${(err as Error).message}`); }
        }, 100);
      });
    }
  }

  await serve(args);
  process.exitCode = failed > 0 ? 1 : 0;
}

main().catch((err) => {
  console.error(`context-runner: ${err.message}`);
  process.exit(2);
});
