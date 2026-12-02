// Private memory per process type, after opening the benchmark's ten tabs:
//   node memsplit.mjs     (needs testsite.py on port 8765)
// For finding which process grew when bench.mjs reports more memory.
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const here = new URL('.', import.meta.url);
const out = execFileSync('python', ['win.py', 'start', 'bench', '{}',
  '--host-resolver-rules=MAP *.test 127.0.0.1', 'about:blank'], { cwd: here, encoding: 'utf8' });
const [, pid, port] = out.match(/pid=(\d+) port=(\d+)/).map(Number);
const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
const b = await (await connect(port)).session({ webSocketDebuggerUrl });
for (let i = 0; i < 10; i++) {
  await b.send('Target.createTarget', { url: `http://s${i}.test:8765/heavy` });
}
await sleep(55000);
const rows = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command',
  'Get-CimInstance Win32_Process -Filter "Name=\'hydrogen.exe\' or Name=\'chrome.exe\'" | Select-Object ProcessId,ParentProcessId,PrivatePageCount,CommandLine | ConvertTo-Json -Compress'],
{ encoding: 'utf8', maxBuffer: 64 << 20 }));
const tree = new Set([pid]);
for (let grew = true; grew;) {
  grew = false;
  for (const r of rows) {
    if (!tree.has(r.ProcessId) && tree.has(r.ParentProcessId)) {
      tree.add(r.ProcessId);
      grew = true;
    }
  }
}
const kinds = {};
for (const r of rows.filter((x) => tree.has(x.ProcessId))) {
  const type = (r.CommandLine.match(/--type=([\w-]+)/) || [, 'browser'])[1];
  const sub = (r.CommandLine.match(/--utility-sub-type=([\w.]+)/) || [, ''])[1];
  const ext = r.CommandLine.includes('--extension-process') ? ' (extension)' : '';
  const key = type + (sub ? ` ${sub}` : '') + ext;
  kinds[key] = kinds[key] || { count: 0, mb: 0 };
  kinds[key].count++;
  kinds[key].mb += +r.PrivatePageCount / 2 ** 20;
}
for (const [k, v] of Object.entries(kinds).sort((a, c) => c[1].mb - a[1].mb)) {
  console.log(`${v.mb.toFixed(0).padStart(6)} MB  ${v.count}x ${k}`);
}
b.close();
execFileSync('python', ['win.py', 'stop', String(pid)], { cwd: here });
