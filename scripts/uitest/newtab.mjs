// The New Tab page: the command bar opens in the place of its search box, so only
// one ever shows. Also: no zen mode, whatever the profile says (see regress.sh),
// one set of window buttons, and a tab's menu adds it to the Essentials.
// Usage: node newtab.mjs <port> <pid> [screenshot-folder]
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, shots] = process.argv;
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({currentWindow: true})).map(t => ({id: t.id, url: t.pendingUrl || t.url, title: t.title, pinned: t.pinned, active: t.active}))`);
const SITE = 'http://shop.test:8765/links.html';
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const win = (...args) => execFileSync('python', ['win.py', ...args]).toString();
const ps = (script, name) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, pid, name]).toString().trim();
const shown = (name) => ps('findname.ps1', name) === 'shown';
const barOpen = () => shown('Command bar');
const shot = (name) => { if (shots) win('shot', pid, `${shots}/${name}.png`); };
const controls = (name) => ps('controls.ps1', name).split(/\r?\n/).filter((l) => l !== 'absent').map((line) => {
  const [rect, label, kind] = line.split('|');
  const [x, y, width, height] = rect.split(' ').map(Number);
  return { x, y, width, height, label, kind };
});
function click(view, ...how) {
  const [left, top] = win('list', pid).match(/-?\d+/g).map(Number);
  win('pclick', pid, String(Math.round(view.x + view.width / 2 - left)), String(Math.round(view.y + view.height / 2 - top)), ...how);
}

await sleep(2500);
check('the toolbar shows although the profile asks for zen mode', shown('Address and search bar'), null);
const sidebarButtons = ['Minimize', 'Maximize', 'Close'].flatMap((name) => controls(name)).filter((v) => v.kind.includes('WindowButton'));
check('the sidebar has no window buttons of its own', sidebarButtons.length === 0, sidebarButtons);
const button = controls('New Tab').find((v) => v.kind.includes('Button'));
check('the sidebar has a New Tab button', !!button, controls('New Tab'));
click(button);
await sleep(2500);
let now = await tabs();
check('it opens a tab', now.length === 2 && now[1].active, now);
check('with the command bar open for typing', barOpen(), null);
win('pkey', pid, 'esc');
await sleep(800);

const page = await c.open((t) => t.type === 'page' && t.url.startsWith('chrome://newtab'));
const boxShows = () => page.evaluate(`getComputedStyle(document.querySelector('ntp-app').shadowRoot.querySelector('#hydrogenSearch')).visibility === 'visible'`);
// A person's click on the page's box, posted to the window. Where the page lies
// in the window comes from a first click on its empty space, left of the
// Orbit's ring (the box lies under it).
await page.evaluate(`addEventListener('mousedown', (e) => window.hit = [e.clientX, e.clientY], true)`);
win('pclick', pid, '350', '250');
await sleep(700);
const [hitX, hitY] = await page.evaluate('window.hit');
const clickBox = async () => {
  const [x, y] = await page.evaluate(`(() => { const r = document.querySelector('ntp-app').shadowRoot.querySelector('#hydrogenSearch').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  win('pclick', pid, String(Math.round(x + 350 - hitX)), String(Math.round(y + 250 - hitY)));
  await sleep(1000);
};
check('the page shows its search box', await boxShows(), null);
shot('newtab');
await clickBox();
check('a click on it opens the command bar', barOpen(), null);
check("in the box's place, which hides", !(await boxShows()), null);
shot('newtab-open');
win('pkey', pid, 'esc');
await sleep(800);
check('Escape closes the bar', !barOpen(), null);
check('and the box is back', await boxShows(), null);

win('pkey', pid, 'ctrl+t');
await sleep(800);
check('Ctrl+T there takes the place of the box too', barOpen() && !(await boxShows()), null);
win('pkey', pid, 'ctrl+t');
await sleep(800);
check('and gives it back', !barOpen() && (await boxShows()), null);

await clickBox();
await ext(`await chrome.tabs.update(${now[0].id}, {active: true})`);
await sleep(1500);
check('switching to a page closes the bar', !barOpen(), null);
await ext(`await chrome.tabs.update(${now[1].id}, {active: true})`);
await sleep(1500);
check('switching back shows the box alone', !barOpen() && (await boxShows()), null);

// The bar's window reaches past its box, for the shadow; the assistant buttons
// just below the box must still get the pointer.
await clickBox();
const assistant = await page.evaluate(`(() => {
  const root = document.querySelector('ntp-app').shadowRoot;
  const button = root.querySelector('.hydrogen-assistant');
  if (!button) return null;
  button.addEventListener('mousedown', () => window.assistantHit = true);
  const r = button.getBoundingClientRect();
  return [r.x + r.width / 2, r.y + r.height / 2,
          r.y - root.querySelector('#hydrogenSearch').getBoundingClientRect().bottom];
})()`);
if (assistant) {
  win('pclick', pid, String(Math.round(assistant[0] + 350 - hitX)), String(Math.round(assistant[1] + 250 - hitY)));
  await sleep(1000);
}
check(`an assistant button below the open bar takes a click (${assistant?.[2]} px below the box)`, !!assistant && await page.evaluate('!!window.assistantHit'), assistant);
win('pkey', pid, 'esc');
await sleep(800);

await clickBox();
win('ptype', pid, 'other.test:8765/typed');
await sleep(800);
shot('newtab-typing');
win('pkey', pid, 'enter');
await sleep(2000);
now = await tabs();
check('an address loads in the same tab', now.length === 2 && now[1].url === 'http://other.test:8765/typed', now);
check('and the bar closes', !barOpen(), null);

const view = controls('Links').find((v) => v.kind.includes('Tab'));
click(view, 'right');
ps('menuitem.ps1', 'Add to Essentials');
await sleep(2000);
now = await tabs();
check('"Add to Essentials" pins the tab', now.some((t) => t.pinned && t.url === SITE), now);

console.log(failures ? `${failures} failed` : 'all new tab checks pass');
process.exit(failures ? 1 : 0);
