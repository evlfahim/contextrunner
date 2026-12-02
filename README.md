# ContextRunner

**ContextRunner is a browser-based test/demo runner where the page under test is a maze of doors — and each door only opens when the runner supplies the right context cue.** Context becomes the mechanic, not a hidden setup step.

![Desktop screenshot](docs/screenshots/desktop.png)

![Mobile screenshot](docs/screenshots/mobile.png)

## Why it's better

Generic runners treat context as invisible setup. ContextRunner makes it visible, testable, and replayable.

| Runner | Context concept | Verdict |
| --- | --- | --- |
| uvu | Flat global environment, no per-test context | Fast but context-blind |
| testplane/hermione | Heavyweight mocha/wdio stack | No first-class context concept |
| wasm-server-runner | Serves files only | No revealing state or gating content |
| browserstack-runner | CLI-only, config-implicit | Context not a visible mechanic |
| browser-perf-runner | Perf-only | No context-driven reveal |
| **ContextRunner** | Declared cues gate each door; missing cues shown as hints; injected cues re-render | Context is the mechanic |

## Features

- **Context cue declarations** — each door declares required cues (`?theme=dark`, `localStorage.user=admin`, `X-Env=staging`)
- **Door reveal engine** — locked doors render with a hint of what's missing; injecting a cue re-renders the door
- **Context file format** — `context.json` maps cues to values, overridable by CLI flags and URL params
- **Live browser runner** — serves the page, runs cues in-browser, reports pass/fail per door with a visual map
- **CLI** — `context-runner` prints a door-by-door report; `--watch` re-runs on file change
- **Plugin API** — framework-free `core/` package (cue parser, door evaluator, report builder)
- **Headless mode** — `--headless` runs doors in a scripted browser and emits JSON/JUnit
- **Deterministic replay** — a run is fully described by its context file, so failures are reproducible

## Install

```sh
npm install
npx playwright install chromium   # only for --headless
```

Requires Node.js 20+.

## Run

```sh
npm run dev        # Vite dev server (browser UI)
npm run cli        # CLI: door-by-door report + serve the page
```

Useful flags:

```sh
node bin/context-runner.js --help
node bin/context-runner.js --cue theme=dark --cue user=admin
node bin/context-runner.js --context my-context.json --doors my-doors.json
node bin/context-runner.js --watch            # re-run on file change
node bin/context-runner.js --json             # machine-readable report
node bin/context-runner.js --junit report.xml # JUnit XML output
```

## Headless (CI)

```sh
npm run headless
# or
node bin/context-runner.js --headless
```

Headless mode serves the page on an ephemeral port, loads it in Playwright Chromium, injects missing cues through the page UI, verifies the rendered summary matches the core evaluation, and emits JSON/JUnit reports.

Exit codes: `0` all doors open · `1` some doors failed/locked · `2` error (bad args, missing files).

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

## License

ISC
