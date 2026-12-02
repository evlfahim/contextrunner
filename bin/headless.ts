// bin/headless.ts — scripted browser run: load the page, inject cues, assert doors.
import { chromium } from 'playwright';
import { normalizeCuesFromRaw } from '../core/cue.js';
import { parseDoors, evaluateDoors } from '../core/doors.js';
import { buildReport, reportToJson, reportToJUnit } from '../core/report.js';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';

export interface HeadlessArgs {
  port: number;
  contextFile: string;
  doorsFile: string;
  cues: string[];
  url: string;
  json: boolean;
  junit: string | null;
}

export async function runHeadless(args: HeadlessArgs): Promise<number> {
  if (!existsSync(args.contextFile)) throw new Error(`file not found: ${args.contextFile}`);
  if (!existsSync(args.doorsFile)) throw new Error(`file not found: ${args.doorsFile}`);
  const raw = readFileSync(args.contextFile, 'utf8');
  const doorsRaw = JSON.parse(readFileSync(args.doorsFile, 'utf8'));
  const context = normalizeCuesFromRaw(raw, { cli: args.cues, url: args.url });
  const doors = parseDoors(doorsRaw);

  // Serve the page via vite dev server (ephemeral port).
  const { createServer } = await import('vite');
  const server = await createServer({ root: new URL('..', import.meta.url).pathname, server: { port: 0 } });
  await server.listen();
  const address = server.httpServer?.address();
  const port = typeof address === 'object' && address ? address.port : args.port;
  const url = `http://localhost:${port}/?${new URLSearchParams(context).toString()}`;

  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(url);
    // Wait for the door grid to render.
    await page.waitForSelector('#door-grid .door', { timeout: 15000 });
    // Inject cues from the CLI/URL into the page via URL params is already handled
    // by the page; here we just verify the rendered summary matches the core evaluation.
    const results = evaluateDoors(context, doors);
    const report = buildReport(results);
    const summaryText = await page.textContent('#summary');
    const expected = `${report.summary.open}/${report.summary.total} open`;
    const pageOk = summaryText?.includes(expected) ?? false;

    if (args.json) console.log(reportToJson(report));
    else {
      console.log(`\nContextRunner (headless) — ${summaryText?.trim() ?? 'no summary'}`);
      for (const r of results) {
        const icon = r.status === 'open' ? '✓' : r.status === 'failed' ? '✗' : '·';
        console.log(`  ${icon} ${r.id} [${r.status}]`);
      }
      console.log('');
    }
    if (args.junit) {
      writeFileSync(args.junit, reportToJUnit(results));
      console.log(`JUnit report written to ${args.junit}`);
    }
    if (!pageOk) {
      console.error('headless: page summary did not match core evaluation');
      return 2;
    }
    return report.summary.failed > 0 ? 1 : 0;
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}
