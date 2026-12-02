// An Essential's tile resized from its menu, and an unloaded tab that loads
// again when the pointer rests on it.
// Usage: node tiles.mjs <port> <pid> [hover]
// The hover part is outside the regression: posted pointer moves don't hold a
// hover, as Windows reports the pointer leaving while the real one is elsewhere.
// Run it with the real pointer resting off the window and expect some noise.
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, part] = process.argv;
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tab = (id) => ext(`(({discarded, status}) => ({discarded, status}))(await chrome.tabs.get(${id}))`);
const win = (...args) => execFileSync('python', ['win.py', ...args]).toString();
const ps = (script, name) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, pid, name]).toString().trim();
const controls = (name) => ps('controls.ps1', name).split(/\r?\n/).filter((l) => l !== 'absent').map((line) => {
  const [rect, label, kind] = line.split('|');
  const [x, y, width, height] = rect.split(' ').map(Number);
  return { x, y, width, height, label, kind };
});
const tabView = (title) => controls(title).find((v) => v.kind.includes('Tab'));
const at = (view) => {
  const [left, top] = win('list', pid).match(/-?\d+/g).map(Number);
  return [String(Math.round(view.x + view.width / 2 - left)), String(Math.round(view.y + view.height / 2 - top))];
};
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
async function menu(title, item) {
  win('pclick', pid, ...at(tabView(title)), 'right');
  ps('menuitem.ps1', item);
  await sleep(1500);
}

await sleep(2000);
const [links] = await ext(`(await chrome.tabs.query({url: 'http://shop.test/*'})).map(t => t.id)`);
await ext(`await chrome.tabs.update(${links}, {pinned: true})`);
await sleep(1500);
const small = tabView('Links');
await menu('Links', 'Make tile 2×2');
const large = tabView('Links');
check('"Make tile 2x2" in the tile\'s menu makes it larger', large && large.height > small.height * 1.5, { small, large });
await menu('Links', 'Make tile 3×3');
await menu('Links', 'Make tile 1×1');
const back = tabView('Links');
check('and the menu goes round to 1x1', back && Math.abs(back.height - small.height) < 4, { small, back });

if (part !== 'hover') {
  console.log(failures ? `${failures} failed` : 'all tile checks pass');
  process.exit(failures ? 1 : 0);
}

// Two unloaded tabs: one the pointer rests on, one it doesn't.
const ids = await ext(`await Promise.all(['theme', 'icon'].map(async (p) => (await chrome.tabs.create({url: 'http://shop.test:8765/' + p + '.html', active: false})).id))`);
await sleep(2500);
// Discarding gives a tab a new id.
const unloaded = [];
for (const id of ids) unloaded.push(await ext(`(await chrome.tabs.discard(${id})).id`));
await sleep(1000);
const [rested, passed] = unloaded;
check('both tabs are unloaded', (await tab(rested)).discarded && (await tab(passed)).discarded, [await tab(rested), await tab(passed)]);
win('pmove', pid, ...at(tabView('Favicon colour')), ...at(tabView('Theme colour')));
await sleep(2000);
check('the tab the pointer rests on loads', !(await tab(rested)).discarded, await tab(rested));
check('the one it passed over stays unloaded', (await tab(passed)).discarded, await tab(passed));
console.log(failures ? `${failures} failed` : 'all tile and hover checks pass');
process.exit(failures ? 1 : 0);
