// Badges that a pinned site sets with the web Badging API, from its page and
// from its service worker.
// Usage: node webbadge.mjs <port> <pid> [logins]
// "logins" needs --hydrogen-separate-login=http://localhost:8765/badge.html?separate
// and http://localhost:8765/badge.html?normal as the first tab.
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const pid = process.argv[3];
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const SITE = 'http://localhost:8765/badge.html';
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
// How much of the badge colour the sidebar shows.
let shot = 0;
function pink(...range) {
  const file = join(tmpdir(), 'hydrogen-uitest', `badge-${shot++}.png`);
  execFileSync('python', ['win.py', 'shot', pid, file]);
  return +execFileSync('python', ['badgepixels.py', file, ...range]).toString();
}

await sleep(2000);
if (process.argv[4] === 'logins') {
  // Two Essentials of one address, the left one with the normal login.
  const all = await ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url}))`);
  const pins = ['normal', 'separate'].map((name) => all.find((t) => t.url === `${SITE}?${name}`));
  for (const pin of pins) await ext(`await chrome.tabs.update(${pin.id}, {pinned: true})`);
  await ext(`await chrome.tabs.create({url: 'about:blank'})`);
  await sleep(1500);
  const sides = () => [pink('0', '108'), pink('108', '220')];
  const pages = {};
  for (const name of ['normal', 'separate']) {
    pages[name] = await c.open((t) => t.type === 'page' && t.url === `${SITE}?${name}`);
    await pages[name].evaluate(`navigator.serviceWorker.register('/badge-worker.js').then(() => navigator.serviceWorker.ready).then(() => true)`);
  }
  const post = async (name, count) => {
    await pages[name].evaluate(`navigator.serviceWorker.ready.then((r) => r.active.postMessage(${count}))`);
    await sleep(1200);
    return sides();
  };
  check('no badge to begin with', sides().every((n) => n === 0), sides());
  for (const [name, side] of [['normal', 0], ['separate', 1]]) {
    const shown = await post(name, 7);
    check(`a service worker of the ${name} login badges only its own Essential`, shown[side] > 40 && shown[1 - side] === 0, shown);
    check('and clears it', (await post(name, 0)).every((n) => n === 0), sides());
    await pages[name].evaluate(`navigator.setAppBadge(3)`);
    await sleep(1200);
    const own = sides();
    check(`so does the page of the ${name} login`, own[side] > 40 && own[1 - side] === 0, own);
    await pages[name].evaluate(`navigator.clearAppBadge()`);
    await sleep(800);
  }
  for (const page of Object.values(pages)) page.close();
  console.log(failures ? `${failures} failed` : 'all badge login checks pass');
  process.exit(failures ? 1 : 0);
}
const tab = (await ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url}))`)).find((t) => t.url === SITE);
await ext(`await chrome.tabs.update(${tab.id}, {pinned: true})`);
await ext(`await chrome.tabs.create({url: 'about:blank'})`);
await sleep(1500);
const page = await c.open((t) => t.type === 'page' && t.url === SITE);
const set = async (js) => { await page.evaluate(`(async () => { await ${js}; })()`); await sleep(800); return pink(); };

check('no badge to begin with', pink() === 0, pink());
const counted = await set('navigator.setAppBadge(5)');
check('a count shows on the tile', counted > 40, counted);
const dot = await set('navigator.setAppBadge()');
check('a badge without a count is a smaller dot', dot > 10 && dot < counted, [dot, counted]);
check('clearing removes it', (await set('navigator.clearAppBadge()')) === 0, shot);
check('so does a count of zero', (await set('navigator.setAppBadge(4).then(() => navigator.setAppBadge(0))')) === 0, shot);

await set(`navigator.serviceWorker.register('/badge-worker.js').then(() => navigator.serviceWorker.ready)`);
const fromWorker = await set('navigator.serviceWorker.ready.then((r) => r.active.postMessage(7))');
check('the service worker sets it too', fromWorker > 40, fromWorker);
check('and clears it', (await set('navigator.serviceWorker.ready.then((r) => r.active.postMessage(0))')) === 0, shot);

await set('navigator.setAppBadge(2)');
await page.send('Page.reload');
await sleep(1500);
check('it stays through a reload', pink() > 40, shot);
await page.send('Page.navigate', { url: 'http://127.0.0.1:8765/badge.html' });
await sleep(1500);
check('and goes when the tile leaves the site', pink() === 0, shot);
page.close();

console.log(failures ? `${failures} failed` : 'all badge checks pass');
process.exit(failures ? 1 : 0);
