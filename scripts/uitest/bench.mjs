// Start-up, memory, tab-switch and idle-CPU benchmark of the current build.
//   node bench.mjs            measure, compare with bench-baseline.json, exit 1 if worse
//   node bench.mjs --save     measure and store the result as the new baseline
// Needs testsite.py on port 8765 (regress.sh starts it). Opens a browser window
// for about three minutes; leave it alone meanwhile. Numbers are only comparable
// on the same PC and build type (the development build is a component build).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { connect, sleep } from './cdp.mjs';

const here = new URL('.', import.meta.url);
const BASELINE = new URL('bench-baseline.json', here);
const RULES = '--host-resolver-rules=MAP *.test 127.0.0.1';
const TABS = 10;
const STARTS = 5; // the first one is on a new profile and is reported apart

function start(keep) {
  const out = execFileSync('python', ['win.py', 'start', 'bench', '{}', RULES,
    ...(keep ? ['--keep'] : []), 'about:blank'], { cwd: here, encoding: 'utf8' });
  const [, pid, port] = out.match(/pid=(\d+) port=(\d+)/);
  return { pid: +pid, port: +port };
}
const stop = (pid) => execFileSync('python', ['win.py', 'stop', String(pid)], { cwd: here });

async function browser(port) {
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  return (await connect(port)).session({ webSocketDebuggerUrl });
}

async function histogram(b, name) {
  try {
    const { histogram: h } = await b.send('Browser.getHistogram', { name });
    return h.count ? h.sum / h.count : null;
  } catch {
    return null; // not recorded
  }
}

// The browser's process and all it started, from one WMI query.
function processes(root) {
  const rows = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command',
    'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,PrivatePageCount,UserModeTime,KernelModeTime,@{n="Created";e={$_.CreationDate.ToFileTimeUtc()}} | ConvertTo-Json -Compress'],
  { encoding: 'utf8', maxBuffer: 64 << 20 }));
  const created = new Map(rows.map((r) => [r.ProcessId, r.Created]));
  const tree = new Set([root]);
  for (let grew = true; grew;) {
    grew = false;
    for (const r of rows) {
      // Process ids are reused: a child must have started after its parent.
      if (!tree.has(r.ProcessId) && tree.has(r.ParentProcessId) && r.Created >= created.get(r.ParentProcessId)) {
        tree.add(r.ProcessId);
        grew = true;
      }
    }
  }
  const mine = rows.filter((r) => tree.has(r.ProcessId));
  const cpu = (r) => (+r.UserModeTime + +r.KernelModeTime) / 1e4; // 100 ns units -> ms
  return {
    count: mine.length,
    privateMB: mine.reduce((s, r) => s + +r.PrivatePageCount, 0) / 2 ** 20,
    cpuMs: mine.reduce((s, r) => s + cpu(r), 0),
    browserCpuMs: cpu(mine.find((r) => r.ProcessId === root)),
  };
}

const median = (xs) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

const firstPaint = [];
const firstContent = [];
let result = {};
for (let run = 0; run < STARTS; run++) {
  const { pid, port } = start(run > 0);
  const b = await browser(port);
  const paint = await histogram(b, 'Startup.BrowserWindow.FirstPaint');
  const content = await histogram(b, 'Startup.FirstWebContents.NonEmptyPaint3');
  if (run === 0) {
    result.newProfileFirstPaintMs = paint;
  } else {
    firstPaint.push(paint);
    firstContent.push(content);
  }
  if (run < STARTS - 1) {
    b.close();
    stop(pid);
    continue;
  }

  // Last start: open the tabs, let them settle, then measure.
  for (let i = 0; i < TABS; i++) {
    await b.send('Target.createTarget', { url: `http://s${i}.test:8765/heavy` });
  }
  // Chromium's start-up metrics run 45 s after start; idle is measured after them.
  await sleep(55000);
  const settled = processes(pid);
  result.processes = settled.count;
  result.memoryMB = settled.privateMB;

  // Nothing changes on screen for 30 s, so nearly all CPU here is overhead.
  const before = processes(pid);
  const t0 = Date.now();
  await sleep(30000);
  const after = processes(pid);
  const wall = Date.now() - t0;
  result.idleCpuPct = (100 * (after.cpuMs - before.cpuMs)) / wall;
  result.idleBrowserCpuPct = (100 * (after.browserCpuMs - before.browserCpuMs)) / wall;

  const pages = (await (await connect(port)).pages()).filter((t) => t.url.includes('/heavy'));
  for (let i = 0; i < 30; i++) {
    await b.send('Target.activateTarget', { targetId: pages[i % pages.length].id });
    await sleep(400);
  }
  result.tabSwitchMs = await histogram(b, 'Browser.Tabs.TotalSwitchDuration3');
  b.close();
  stop(pid);
}
result = {
  firstPaintMs: median(firstPaint),
  firstContentMs: median(firstContent),
  ...result,
};
for (const k of Object.keys(result)) result[k] = result[k] === null ? null : Math.round(result[k] * 10) / 10;
console.log(JSON.stringify(result, null, 2));

if (process.argv.includes('--save')) {
  writeFileSync(BASELINE, JSON.stringify(result, null, 2) + '\n');
  console.log('saved as the baseline');
  process.exit(0);
}
if (!existsSync(BASELINE)) {
  console.log('no baseline yet; run with --save');
  process.exit(1);
}
// Worse by more than a quarter, and by more than the noise floor, fails.
const base = JSON.parse(readFileSync(BASELINE, 'utf8'));
const floor = { firstPaintMs: 100, firstContentMs: 100, newProfileFirstPaintMs: 300, memoryMB: 50,
  idleCpuPct: 1, idleBrowserCpuPct: 0.5, tabSwitchMs: 15, processes: 3 };
let failed = false;
for (const [k, slack] of Object.entries(floor)) {
  const now = result[k];
  const then = base[k];
  if (now === null || now === undefined) { console.log(`FAIL  ${k} not measured`); failed = true; continue; }
  const bad = then != null && now > then * 1.25 && now - then > slack;
  console.log(`${bad ? 'FAIL' : 'PASS'}  ${k} ${now} (baseline ${then})`);
  failed ||= bad;
}
process.exit(failed ? 1 : 0);
