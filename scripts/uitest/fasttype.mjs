// Typing at once after a new tab opens: the first keys used to go to the page
// while it loaded, before it opened the command bar, and were lost.
// Usage: node fasttype.mjs <port> <pid>   (profile with Ctrl+T opening the New Tab page)
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid] = process.argv;
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const active = () => worker.evaluate(`(async () => { const [t] = await chrome.tabs.query({active: true, currentWindow: true}); return t.pendingUrl || t.url; })()`);
const win = (...args) => execFileSync('python', ['win.py', ...args]).toString();
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};

await sleep(2500);
for (const n of [1, 2, 3]) {
  win('pkeytype', pid, 'ctrl+t', `http://other.test:8765/typed${n}\n`);
  await sleep(2500);
  const url = await active();
  check(`typed at once after Ctrl+T, round ${n}: every key reached the bar`, url === `http://other.test:8765/typed${n}`, url);
}
process.exit(failures ? 1 : 0);
