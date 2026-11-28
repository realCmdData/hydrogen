// Dragging tiles and rows of the pinned list, with posted input. No drag may
// lose a tab or a pin, and tiles stay ahead of rows. The profile is new, with
// the sidebar expanded or collapsed, or a horizontal tab strip.
// Not part of regress.sh: the window comes to the front for each drag, and a real
// pointer over it ends the drag, even one that rests there. Run it while nobody
// uses the PC, with the test site on 8765, and start the browser (win.py start,
// with the test extension) at a place and size that keep clear of the pointer,
// for example --window-position=0,0 --window-size=1080,800. For horizontal the
// profile needs {"helium":{"browser":{"layout":0,"zen_mode":false}}}.
// Usage: node pindrag.mjs <port> <pid> expanded|collapsed|horizontal <screenshot folder>
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, layout, folder] = process.argv;
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const SITE = 'http://shop.test:8765/';
const NAMES = ['t1', 't2', 'r1', 'r2', 'r3', 'plain'];
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const ps = (script, name) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, pid, name], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
const win = (...args) => execFileSync('python', ['win.py', ...args]).toString();
const short = (url) => url.slice(SITE.length);
// The tabs in their order, as "t1* t2* r1* plain" with a star on each pin.
const state = async () => (await ext(`(await chrome.tabs.query({}))`)).map((t) => short(t.url || t.pendingUrl) + (t.pinned ? '*' : '')).join(' ');
const [left, top] = win('list', pid).match(/-?\d+/g).map(Number);
// Where each tab shows, in window pixels.
function views() {
  const found = {};
  for (const line of ps('controls.ps1', '').split(/\r?\n/)) {
    const [rect, label, kind] = line.split('|');
    // A tab is a TabView in the sidebar and a Tab in a horizontal strip.
    const name = ['TabView', 'Tab'].includes(kind) && NAMES.find((n) => new RegExp(`\\b${n}\\b`).test(label));
    if (!name) continue;
    const [x, y, width, height] = rect.split(' ').map(Number);
    found[name] = { x: x - left, y: y - top, width, height };
  }
  return found;
}
const middle = (v) => [Math.round(v.x + v.width / 2), Math.round(v.y + v.height / 2)];
async function drag(from, to, picture) {
  win('pdrag', pid, ...[...from, ...to].map(String), ...(picture ? [join(folder, `${picture}.png`)] : []));
  await sleep(2500);
}
async function menu(name, item) {
  for (let attempt = 0; ; attempt++) {
    const view = views()[name];
    win('pclick', pid, ...middle(view).map(String), 'right');
    await sleep(700);
    try {
      ps('menuitem.ps1', item);
      break;
    } catch (error) {
      if (attempt === 2) throw error;
      win('pkey', pid, 'esc');
    }
  }
  await sleep(1500);
}
// Whether the pins show as two tiles with a list of full-width rows below, in
// the order of the tabs.
function shownAs(order) {
  const seen = views();
  const [tiles, rows] = [order.slice(0, 2), order.slice(2)];
  if (order.some((n) => !seen[n] || seen[n].width < 10 || seen[n].height < 10)) return [false, seen];
  if (layout === 'horizontal') return [order.every((n, i) => !i || seen[n].x > seen[order[i - 1]].x), seen];
  if (layout === 'collapsed') return [order.every((n, i) => !i || seen[n].y > seen[order[i - 1]].y), seen];
  return [rows.every((n, i) => seen[n].width > seen[tiles[0]].width * 1.5 && seen[n].y > seen[i ? rows[i - 1] : tiles[0]].y)
    && seen[tiles[0]].y === seen[tiles[1]].y && seen[tiles[0]].x < seen[tiles[1]].x, seen];
}
async function expect(step, order, loose = 'plain') {
  const want = [...order.map((n) => `${n}*`), ...(loose ? loose.split(' ') : [])].join(' ');
  const got = await state();
  check(`${step}: tabs and pins`, got === want, { got, want });
  const [ok, seen] = shownAs(order);
  check(`${step}: shown in that order`, ok, seen);
}

await sleep(2500);
const [first] = await ext(`await chrome.tabs.query({})`);
await ext(`await chrome.tabs.update(${first.id}, {url: '${SITE}t1'})`);
const ids = [first.id];
for (const n of NAMES.slice(1)) ids.push(await ext(`(await chrome.tabs.create({url: '${SITE}${n}'})).id`));
await sleep(2000);
for (const id of ids.slice(0, 5)) {
  await ext(`await chrome.tabs.update(${id}, {pinned: true})`);
  await sleep(1200);
}
// Focus in the page: a revealed address bar hides on the first click and moves
// the pins out from under it.
win('pclick', pid, '600', '600');
await sleep(1500);
for (const n of ['r1', 'r2', 'r3']) await menu(n, 'Move to pinned list');
await expect('to begin with', ['t1', 't2', 'r1', 'r2', 'r3']);

const forward = (a, b) => {
  const v = views();
  return [middle(v[a]), middle(v[b])];
};
// Along the strip: past the middle of the target.
const beyond = ([from, to]) => {
  const step = layout === 'horizontal' ? 0 : 1;
  to[step] += to[step] > from[step] ? 8 : -8;
  return [from, to];
};

await drag(...beyond(forward('r1', 'r3')), `pindrag-${layout}-held`);
await expect('the first row dragged to the end', ['t1', 't2', 'r2', 'r3', 'r1']);
await drag(...beyond(forward('r1', 'r2')));
await expect('and back to the start', ['t1', 't2', 'r1', 'r2', 'r3']);
await drag(...beyond(forward('r2', 'r3')));
await expect('a middle row moved down one', ['t1', 't2', 'r1', 'r3', 'r2']);
await drag(...beyond(forward('r2', 'r3')));
await expect('and up one', ['t1', 't2', 'r1', 'r2', 'r3']);
await drag(...beyond(forward('r3', 't1')));
await expect('a row dragged onto the tiles becomes the first row', ['t1', 't2', 'r3', 'r1', 'r2']);
await drag(...beyond(forward('t1', 'r1')));
await expect('a tile dragged into the list becomes the last tile', ['t2', 't1', 'r3', 'r1', 'r2']);
await drag(...beyond(forward('t1', 't2')));
await expect('tiles swap', ['t1', 't2', 'r3', 'r1', 'r2']);

if (layout !== 'horizontal') {
  // Onto the ordinary tabs: the pin goes, the tab stays.
  const v = views();
  await drag(middle(v.r2), [middle(v.plain)[0], middle(v.plain)[1] + 12]);
  await expect('a row dragged among the ordinary tabs is unpinned', ['t1', 't2', 'r3', 'r1'], 'plain r2');
  const w = views();
  await drag(middle(w.r2), middle(w.r1));
  const got = await state();
  check('and dragged back it is a pin again, with no tab lost', got.split(' ').sort().join(' ') === 'plain r1* r2* r3* t1* t2*', got);
}
execFileSync('python', ['win.py', 'shot', pid, join(folder, `pindrag-${layout}.png`)]);
console.log(failures ? `${failures} failed` : `all pinned list drag checks pass (${layout})`);
process.exit(failures ? 1 : 0);
