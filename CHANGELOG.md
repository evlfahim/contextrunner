# Changelog

All notable changes to ContextRunner are documented here.

## [0.1.0] - 2026-12-02

First public release.

### Added
- Context cue declarations: each door declares required cues (URL params, localStorage flags, headers, or a declared context file)
- Door reveal engine: locked doors render with a hint of the missing cue; injecting a cue re-renders the door
- `context.json` context file format, overridable by CLI flags and URL params (precedence: URL > CLI > file)
- Live browser runner UI: door map with per-door status (open/locked/failed) and missing-cue hints
- CLI (`context-runner`): door-by-door report, `--watch` re-runs on file change, `--json` and `--junit` output
- Headless mode (`--headless`): Playwright Chromium run with JSON/JUnit reports and CI-friendly exit codes (0/1/2)
- Framework-free `core/` package (cue parser, door evaluator, report builder) for plugin reuse
- Deterministic replay: a run is fully described by its context file
