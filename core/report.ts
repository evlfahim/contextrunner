// core/report.ts — framework-free report building from door results.
// Produces a JSON-serializable report and a JUnit XML document.

import type { DoorResult } from './doors.js';

export interface ReportSummary {
  total: number;
  open: number;
  locked: number;
  failed: number;
  /** Fraction of doors that opened (0..1). */
  passRate: number;
}

export interface DoorReportEntry {
  id: string;
  status: DoorResult['status'];
  missing: string[];
  mismatched: DoorResult['mismatched'];
  hint: string;
  render?: string;
}

export interface RunReport {
  summary: ReportSummary;
  doors: DoorReportEntry[];
}

/** Build a JSON-serializable report from door results. */
export function buildReport(results: DoorResult[]): RunReport {
  const summary: ReportSummary = {
    total: results.length,
    open: 0,
    locked: 0,
    failed: 0,
    passRate: 0,
  };
  for (const r of results) {
    if (r.status === 'open') summary.open++;
    else if (r.status === 'locked') summary.locked++;
    else summary.failed++;
  }
  summary.passRate = summary.total === 0 ? 0 : summary.open / summary.total;
  return {
    summary,
    doors: results.map((r) => ({
      id: r.id,
      status: r.status,
      missing: [...r.missing],
      mismatched: r.mismatched.map((m) => ({ ...m })),
      hint: r.hint,
      render: r.render,
    })),
  };
}

/** Serialize a report to a JSON string (2-space indent). */
export function reportToJson(report: RunReport): string {
  return JSON.stringify(report, null, 2);
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Convert door results to a JUnit XML document.
 * open -> pass, failed -> <failure>, locked -> <skipped>.
 */
export function reportToJUnit(results: DoorResult[], suiteName = 'context-runner'): string {
  const total = results.length;
  const failures = results.filter((r) => r.status === 'failed').length;
  const skipped = results.filter((r) => r.status === 'locked').length;
  const errors = 0;
  const lines: string[] = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(
    `<testsuite name="${escapeXml(suiteName)}" tests="${total}" failures="${failures}" errors="${errors}" skipped="${skipped}">`,
  );
  for (const r of results) {
    const attrs = `name="${escapeXml(r.id)}" classname="context-runner"`;
    if (r.status === 'open') {
      lines.push(`  <testcase ${attrs}/>`);
    } else if (r.status === 'failed') {
      const msg = r.hint || 'door failed';
      lines.push(`  <testcase ${attrs}>`);
      lines.push(`    <failure message="${escapeXml(msg)}">${escapeXml(msg)}</failure>`);
      lines.push('  </testcase>');
    } else {
      const msg = r.hint || 'door locked';
      lines.push(`  <testcase ${attrs}>`);
      lines.push(`    <skipped message="${escapeXml(msg)}">${escapeXml(msg)}</skipped>`);
      lines.push('  </testcase>');
    }
  }
  lines.push('</testsuite>');
  return lines.join('\n');
}
