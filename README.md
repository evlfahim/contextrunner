# ContextRunner

ContextRunner is a browser-based test/demo runner where the page under test is a small maze of **doors**. Each door only opens when the runner supplies the right **context cue** (URL params, localStorage flags, headers, or a declared context file) — turning context into the mechanic instead of a hidden setup step.

## How it works

- `public/doors.json` declares the doors: each has an `id`, `required` cues, a `hint`, and `render` content.
- `public/context.json` declares the context: a flat map of cue name → value.
- The runner merges the file with CLI flags (`--cue key=value`) and URL params (`?key=value`), then evaluates each door: `open` (all cues match), `locked` (missing cues), or `failed` (cue mismatch).
- The browser UI renders the door map with missing-cue hints; clicking a locked door lets you inject a cue inline and re-evaluate.

## Requirements

- Node.js 20+
- Playwright Chromium (for `--headless`): `npx playwright install chromium`

## Install

```sh
npm install
```

## Run locally

```sh
npm run dev        # Vite dev server (browser UI)
npm run cli        # CLI: print door-by-door report and serve the page
```

The CLI prints a per-door report (open/locked/failed with missing cues), serves the page, and exits with code 1 if any door failed.

Useful flags:

```sh
node bin/context-runner.js --help
node bin/context-runner.js --cue theme=dark --cue user=admin
node bin/context-runner.js --context my-context.json --doors my-doors.json
node bin/context-runner.js --watch            # re-run on file change
node bin/context-runner.js --json             # machine-readable report
node bin/context-runner.js --junit report.xml # JUnit XML output
```

## Run headless (CI)

```sh
npm run headless
# or
node bin/context-runner.js --headless
```

Headless mode serves the page on an ephemeral port, loads it in Playwright Chromium, injects missing cues through the page UI, verifies the rendered summary matches the core evaluation, and emits JSON/JUnit reports. Exit codes: `0` all doors open, `1` some doors failed/locked, `2` error (bad args, missing files).

```sh
node bin/context-runner.js --headless --json --junit report.xml
```

## Writing a context.json

A context file is a flat JSON object mapping cue names to values:

```json
{
  "theme": "dark",
  "user": "admin",
  "env": "staging"
}
```

Precedence (highest wins): URL params → CLI `--cue` flags → context file.

Doors (`doors.json`):

```json
[
  { "id": "admin-panel", "required": { "user": "admin" }, "hint": "Requires an admin", "render": "Admin panel unlocked." }
]
```

A door is **open** when every required cue matches the context, **locked** when a cue is missing, and **failed** when a cue is present but has the wrong value.

## Tests

```sh
npm test           # vitest unit + end-to-end core pipeline tests
npm run build      # tsc --noEmit
```

## Wrapping core/ as a plugin

All core logic is framework-free and lives in `core/` (no DOM or Node dependencies):

- `core/cue.ts` — `parseCueString`, `parseCueList`, `parseCueObject`, `parseUrlQuery`, `normalizeCues`, `normalizeCuesFromRaw`
- `core/doors.ts` — `parseDoor`, `parseDoors`, `evaluateDoor`, `evaluateDoors(context, doors)`
- `core/report.ts` — `buildReport`, `reportToJson`, `reportToJUnit`

Example (TypeScript/Node):

```ts
import { normalizeCues } from './core/cue.js';
import { parseDoors, evaluateDoors } from './core/doors.js';
import { buildReport, reportToJson } from './core/report.js';

const context = normalizeCues({ theme: 'dark' }, { cli: { user: 'admin' } });
const doors = parseDoors([{ id: 'd1', required: { theme: 'dark' }, hint: 'h', render: 'ok' }]);
const results = evaluateDoors(context, doors);
console.log(reportToJson(buildReport(results)));
```

To ship as an npm plugin: publish `core/` as its own package (e.g. `context-runner-core`), then register a `context-runner` plugin that imports `evaluateDoors(context, doors)` and renders the results — as a Vite plugin, a Karma/uvu-style test plugin, or a VS Code extension command.
