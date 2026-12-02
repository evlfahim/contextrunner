// bin/headless.ts — scripted browser run: load the page, inject cues, assert doors.
import { chromium } from 'playwright';
import { normalizeCuesFromRaw } from '../core/cue.js';
import { parseDoors, evaluateDoors, type DoorResult } from '../core/doors.js';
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

  const injected: Record<string, string> = {};
  let browser;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(url);
    await page.waitForSelector('#door-grid .door', { timeout: 15000 });

    // Inject missing cues through the page UI, one door at a time.
    for (const door of doors) {
      const doorEl = page.locator(`#door-grid .door:has(h3:text-is("${door.id}"))`);
      const status = (await doorEl.locator('.status').textContent())?.trim();
      if (status === 'open') continue;
      if (status === 'failed') continue; // mismatch — leave as failed
      // locked: fill the missing cue input with the expected value and inject
      const missingKey = door.required ? Object.keys(door.required).find((k) => !(k in context) && !(k in injected)) : undefined;
      if (!missingKey) continue;
      const expected = door.required[missingKey];
      const input = doorEl.locator('.inject input');
      if (await input.count() === 0) continue;
      await input.fill(expected);
      await doorEl.locator('.inject button').click();
      injected[missingKey] = expected;
      await page.waitForTimeout(150);
    }

    // Re-evaluate with injected cues applied.
    const finalContext = { ...context, ...injected };
    const results = evaluateDoors(finalContext, doors);
    const report = buildReport(results);

    // Verify the page's rendered summary matches the final evaluation.
    const summaryText = await page.textContent('#summary');
    const expected = `${report.summary.open}/${report.summary.total} open`;
    const pageOk = summaryText?.includes(expected) ?? false;

    // Assert each door's rendered status matches the evaluation.
    const mismatches: string[] = [];
    for (const r of results) {
      const doorEl = page.locator(`#door-grid .door:has(h3:text-is("${r.id}"))`);
      const rendered = (await doorEl.locator('.status').textContent().catch(() => null))?.trim();
      if (rendered !== r.status) mismatches.push(`${r.id}: rendered "${rendered}", expected "${r.status}"`);
    }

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
    if (!pageOk) { console.error('headless: page summary did not match final evaluation'); return 2; }
    if (mismatches.length > 0) {
      console.error('headless: rendered door status mismatch:');
      for (const m of mismatches) console.error(`  ${m}`);
      return 2;
    }
    return report.summary.failed > 0 ? 1 : 0;
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
}
