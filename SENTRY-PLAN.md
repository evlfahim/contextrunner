# ContextRunner

> ContextRunner is a browser-based test/demo runner where the page under test is a small maze of 'doors', and each door only opens when the runner supplies the right context cue (URL params, localStorage flags, headers, or a declared context file), turning context into the mechanic instead of a hidden setup step.

Task: ContextRunner: browser runner where context cues reveal doors; better than generic runners by making context the mechanic #game #web _(idea from Jarvis)_

## Why it is better than what exists
- uvu (3028 stars): fast but context-blind — tests run in a flat global environment with no notion of per-test context
- testplane/hermione (833 stars): heavyweight mocha/wdio stack, no first-class context concept
- wasm-server-runner (193 stars): serves files but has no notion of revealing state or gating content
- browserstack-runner (132 stars): CLI-only, context is implicit in config, not a visible mechanic
- browser-perf-runner (23 stars): perf-only, no context-driven reveal

## Features
- Context cue declarations: each door/test declares required cues (e.g. ?theme=dark, localStorage.user=admin, header X-Env=staging)
- Door reveal engine: doors render locked with a hint of what cue is missing; opening a door injects the cue and re-renders
- Context file format (context.json) mapping cues to values, overridable by CLI flags and URL params
- Live browser runner: serves the page, runs cues in-browser, reports pass/fail per door with a visual map
- CLI: `context-runner` serves locally and prints a door-by-door report; `--watch` re-runs on file change
- Plugin API: core logic (cue parser, door evaluator, report builder) is framework-free and importable as a library
- Headless mode for CI: `--headless` runs doors in a scripted browser and emits JSON/JUnit
- Deterministic replay: a run is fully described by its context file, so failures are reproducible

## Stack
TypeScript + Node (Vite for dev server, Playwright for headless runs, plain DOM for the runner UI)

## Becoming a plugin
Core logic lives in a framework-free `core/` package (cue parsing, door evaluation, report building) with no DOM or Node dependencies; the browser UI and CLI are thin wrappers. To ship as a plugin, expose `core/` as an npm package and register a `context-runner` plugin that imports `evaluateDoors(context, doors)` and renders results — e.g. as a Vite plugin, a Karma/uvu-style test plugin, or a VS Code extension command.

## Steps
- [x] 1. Scaffold project: npm init, install typescript, vite, playwright, vitest; add tsconfig and a failing smoke test
- [x] 2. Implement core/cue.ts: parse context.json and CLI/URL overrides into a normalized cue map; unit-test with vitest
- [x] 3. Implement core/doors.ts: door model (id, required cues, hint, render) and evaluateDoors() returning locked/open/failed per door; unit-test
- [ ] 4. Implement core/report.ts: build JSON/JUnit report from door results; unit-test
- [ ] 5. Build the browser runner UI (index.html + src/main.ts): render the door map, show locked doors with missing-cue hints, inject cues on click
- [ ] 6. Add CLI (bin/context-runner.ts): serve the page, run doors, print door-by-door report; `--watch` and `--headless` modes
- [ ] 7. Wire headless mode: Playwright script loads the page, injects cues, asserts each door opens; emit JSON report
- [ ] 8. Add CI-friendly exit codes and JUnit output; verify `npm test` and `context-runner --headless` pass
- [ ] 9. Write README: how to run locally, how to run headless, how to write a context.json, and how to wrap core/ as a plugin
