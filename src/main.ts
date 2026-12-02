import { normalizeCuesFromRaw } from '../core/cue.js';
import { parseDoors, evaluateDoors, type Door, type DoorResult } from '../core/doors.js';
import { buildReport } from '../core/report.js';

const app = {
  baseContext: {} as Record<string, string>,
  injected: {} as Record<string, string>,
  doors: [] as Door[],
};

function currentContext(): Record<string, string> {
  return { ...app.baseContext, ...app.injected };
}

function render(): void {
  const ctx = currentContext();
  const results = evaluateDoors(ctx, app.doors);
  const report = buildReport(results);

  const cueList = document.getElementById('cue-list')!;
  cueList.innerHTML = '';
  for (const [k, v] of Object.entries(ctx)) {
    const li = document.createElement('li');
    const kEl = document.createElement('span'); kEl.className = 'k'; kEl.textContent = k;
    const vEl = document.createElement('span'); vEl.className = 'v'; vEl.textContent = v;
    li.append(kEl, vEl);
    cueList.appendChild(li);
  }
  if (Object.keys(ctx).length === 0) {
    const li = document.createElement('li');
    li.textContent = '(no cues)';
    cueList.appendChild(li);
  }

  const grid = document.getElementById('door-grid')!;
  grid.innerHTML = '';
  for (const r of results) {
    grid.appendChild(renderDoor(r));
  }

  const summary = document.getElementById('summary')!;
  summary.textContent = `${report.summary.open}/${report.summary.total} open · ${report.summary.locked} locked · ${report.summary.failed} failed · pass rate ${(report.summary.passRate * 100).toFixed(0)}%`;
}

function renderDoor(r: DoorResult): HTMLElement {
  const door = app.doors.find((d) => d.id === r.id)!;
  const el = document.createElement('div');
  el.className = `door ${r.status}`;

  const h3 = document.createElement('h3'); h3.textContent = r.id;
  const status = document.createElement('div'); status.className = 'status'; status.textContent = r.status;
  const hint = document.createElement('div'); hint.className = 'hint'; hint.textContent = r.hint;
  el.append(h3, status, hint);

  if (r.status === 'open' && r.render) {
    const render = document.createElement('div'); render.className = 'render'; render.textContent = r.render;
    el.appendChild(render);
  } else if (r.status === 'locked') {
    const missingKey = r.missing[0];
    if (missingKey) {
      const row = document.createElement('div'); row.className = 'inject';
      const input = document.createElement('input');
      input.placeholder = `${missingKey}=?`;
      input.setAttribute('aria-label', `Value for ${missingKey}`);
      const btn = document.createElement('button'); btn.className = 'go'; btn.type = 'button'; btn.textContent = 'Inject';
      const inject = () => {
        const v = input.value.trim();
        if (!v) return;
        app.injected[missingKey] = v;
        render();
      };
      btn.addEventListener('click', inject);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') inject(); });
      row.append(input, btn);
      el.appendChild(row);
    }
  }
  return el;
}

async function init(): Promise<void> {
  const [ctxRes, doorsRes] = await Promise.all([
    fetch('/context.json'),
    fetch('/doors.json'),
  ]);
  const ctxRaw = await ctxRes.text();
  const doorsRaw = await doorsRes.json();
  const url = window.location.search;
  app.baseContext = normalizeCuesFromRaw(ctxRaw, { url });
  app.doors = parseDoors(doorsRaw);
  document.getElementById('reset-btn')!.addEventListener('click', () => {
    app.injected = {};
    render();
  });
  render();
}

init().catch((err) => {
  const grid = document.getElementById('door-grid')!;
  const el = document.createElement('div');
  el.className = 'door failed';
  el.textContent = `Failed to load: ${err.message}`;
  grid.appendChild(el);
});
