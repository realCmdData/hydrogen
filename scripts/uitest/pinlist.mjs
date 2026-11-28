// The pinned list, the second kind of pin: rows below the tiles that go
// anywhere and offer to return to their pinned page.
// Usage: node pinlist.mjs <port> <pid> first <screenshot folder> | again
//        node pinlist.mjs <port> <pid> collapsed | horizontal    (that layout, new profile)
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const [pid, phase, folder] = process.argv.slice(3);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url || t.pendingUrl, title: t.title, pinned: t.pinned, active: t.active}))`);
const SITE = 'http://shop.test:8765/links.html';
const THEME = 'http://shop.test:8765/theme.html';
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const done = () => {
  console.log(failures ? `${failures} failed` : `all pinned list checks pass (${phase})`);
  process.exit(failures ? 1 : 0);
};
const ps = (script, name) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, pid, name]).toString().trim();
// The browser's controls whose name starts with `name`.
const controls = (name) => ps('controls.ps1', name).split(/\r?\n/).filter((l) => l !== 'absent').map((line) => {
  const [rect, label, kind] = line.split('|');
  const [x, y, width, height] = rect.split(' ').map(Number);
  return { x, y, width, height, label, kind };
});
const tabView = (title) => controls(title).find((v) => v.kind.includes('Tab'));
// Chooses `item` in the menu of the tab titled `title`.
async function menu(title, item) {
  const view = tabView(title);
  if (!view) throw new Error(`no tab view ${title}: ${JSON.stringify(controls(title))}`);
  const [left, top] = execFileSync('python', ['win.py', 'list', pid]).toString().match(/-?\d+/g).map(Number);
  execFileSync('python', ['win.py', 'pclick', pid, String(Math.round(view.x + view.width / 2 - left)), String(Math.round(view.y + view.height / 2 - top)), 'right']);
  ps('menuitem.ps1', item);
  await sleep(2000);
}
const pins = async () => (await tabs()).filter((t) => t.pinned).map((t) => t.url);
async function loaded(url) {
  for (let i = 0; i < 40; i++) {
    const t = (await tabs()).find((x) => x.url === url);
    if (t) return t;
    await sleep(250);
  }
}
async function clickIn(url, selector) {
  const before = (await tabs()).length;
  const page = await c.open((t) => t.type === 'page' && t.url === url);
  await page.click(selector);
  page.close();
  await sleep(2500);
  return (await tabs()).length - before;
}
const isRow = (row, tile) => row && tile && row.width > tile.width * 1.5 && row.y >= tile.y + tile.height;

await sleep(2500);
if (phase === 'again') {
  const urls = await pins();
  check('the pins are back after a restart, the list last', urls.length === 4 && urls[3] === SITE, urls);
  check('and it is still a row', isRow(tabView('Links'), tabView('Theme colour')), [tabView('Links'), tabView('Theme colour')]);
  await menu('Links', 'Move to Essentials');
  check('"Move to Essentials" makes it a tile', !isRow(tabView('Links'), tabView('Theme colour')), [tabView('Links'), tabView('Theme colour')]);
  const links = (await tabs()).find((t) => t.url === SITE);
  await ext(`await chrome.tabs.update(${links.id}, {active: true})`);
  await sleep(2000);
  check('which splits links to other sites off again', (await clickIn(SITE, '#other')) === 1 && (await pins()).includes(SITE), await tabs());
  done();
}

const [first] = await tabs();
await ext(`await chrome.tabs.update(${first.id}, {pinned: true})`);
const theme = await ext(`(await chrome.tabs.create({url: '${THEME}'})).id`);
await sleep(1500);
await ext(`await chrome.tabs.update(${theme}, {pinned: true})`);
await sleep(1500);
const second = await ext(`(await chrome.tabs.create({url: 'http://shop.test:8765/second'})).id`);
await sleep(1500);
await ext(`await chrome.tabs.update(${second}, {pinned: true})`);
await sleep(1500);
await menu('Links', 'Move to pinned list');
if (phase === 'collapsed' || phase === 'horizontal') {
  // Neither has room for rows: every pin shows like the others, in order.
  const seen = ['Theme colour', 'second', 'Links'].map(tabView);
  const along = phase === 'horizontal' ? 'x' : 'y';
  check(`${phase}: every pin shows`, seen.every((v) => v && v.width >= 20 && v.height >= 20), seen);
  check(`${phase}: the list pin last, like the others`, seen.every((v, i) => v && (!i || v[along] > seen[i - 1]?.[along]) && v.width === seen[0]?.width), seen);
  done();
}
let urls = await pins();
check('a pin moved to the list goes behind the tiles', urls.length === 3 && urls[0] === THEME && urls[2] === SITE, urls);
check('and shows as a row below them', isRow(tabView('Links'), tabView('Theme colour')), [tabView('Links'), tabView('Theme colour')]);
check('on its pinned page it has no back button', controls('Back to pinned page').length === 0, controls('Back to pinned page'));

await ext(`await chrome.tabs.update(${first.id}, {active: true})`);
await sleep(1000);
const spawned = await clickIn(SITE, '#same');
check('a new-tab link of the same site opens a tab', spawned === 1, await tabs());
for (const t of (await tabs()).filter((t) => t.url.includes('landed.html'))) await ext(`await chrome.tabs.remove(${t.id})`);
await ext(`await chrome.tabs.update(${first.id}, {active: true})`);
await sleep(1000);
const added = await clickIn(SITE, '#other');
const moved = (await tabs()).find((t) => t.id === first.id);
check('a link to another site stays in the row', added === 0 && moved?.url.startsWith('http://other.test'), [added, moved]);
execFileSync('python', ['win.py', 'shot', pid, join(folder, 'pinlist.png')]);
check('which then offers to go back', controls('Back to pinned page').length === 1, controls('Back to pinned page'));
ps('menuitem.ps1', 'Back to pinned page');
await sleep(2500);
check('and does', (await tabs()).find((t) => t.id === first.id)?.url === SITE, await tabs());
check('and the button goes', controls('Back to pinned page').length === 0, controls('Back to pinned page'));

const third = await ext(`(await chrome.tabs.create({url: 'http://shop.test:8765/third'})).id`);
await sleep(1500);
await ext(`await chrome.tabs.update(${third}, {pinned: true})`);
await sleep(2000);
urls = await pins();
check('a new Essential goes before the list', urls.length === 4 && urls[3] === SITE, urls);

const fourth = await ext(`(await chrome.tabs.create({url: 'http://shop.test:8765/fourth'})).id`);
await sleep(1500);
await menu('fourth', 'Pin to list');
urls = await pins();
check('"Pin to list" pins a tab at the end of the list', urls.length === 5 && urls[4].endsWith('/fourth'), urls);
await menu('fourth', 'Unpin');
check('and it unpins like any pin', (await pins()).length === 4, await pins());
await sleep(1000);
done();
