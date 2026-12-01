// Pinned tab (Essential) behaviour. Usage: node essentials.mjs <port>
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url, pinned: t.pinned, active: t.active, win: t.windowId}))`);
const short = (u) => u.replace(':8765', '');
const SITE = 'http://shop.test:8765/links.html';
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};

// One pinned tab on the links page and one other tab so the window stays.
const first = (await tabs())[0];
await ext(`await chrome.tabs.update(${first.id}, {url: '${SITE}'})`);
await sleep(1500);
await ext(`await chrome.tabs.update(${first.id}, {pinned: true})`);
await sleep(1500);
let pinId = first.id;

async function reset() {
  for (const t of await tabs()) {
    if (!t.pinned) await ext(`await chrome.tabs.remove(${t.id}).catch(() => {})`);
  }
  await ext(`await chrome.tabs.create({url: 'http://idle.test:8765/idle', active: false})`);
  const pin = (await tabs()).find((t) => t.pinned);
  pinId = pin.id;
  await ext(`await chrome.tabs.update(${pinId}, {url: '${SITE}', active: true})`);
  await sleep(1500);
}

async function act(selector, options) {
  await reset();
  const before = await tabs();
  const page = await c.open((t) => t.type === 'page' && t.url === SITE);
  await page.click(selector, options);
  await sleep(2500);
  page.close();
  const after = await tabs();
  const ids = new Set(before.map((t) => t.id));
  return { pin: after.find((t) => t.pinned), added: after.filter((t) => !ids.has(t.id)), after };
}

let r = await act('#same');
check('same-site target=_blank loads in the pin', r.added.length === 0 && short(r.pin.url) === 'http://www.shop.test/landed.html?same', r);
r = await act('#samehere');
check('same-site link stays in the pin', r.added.length === 0 && r.pin.url.includes('?samehere'), r);
r = await act('#other');
check('cross-site click opens a new tab, pin stays', r.added.length === 1 && r.added[0].url.includes('other.test') && r.added[0].active && r.pin.url === SITE, r);
r = await act('#othernew');
check('cross-site target=_blank opens a new tab', r.added.length === 1 && r.added[0].url.includes('other.test') && r.pin.url === SITE, r);
r = await act('#same', { modifiers: 2 });
check('ctrl+click opens a background tab', r.added.length === 1 && !r.added[0].active && r.pin.url === SITE, r);
r = await act('#same', { button: 'middle' });
check('middle click opens a background tab', r.added.length === 1 && !r.added[0].active && r.pin.url === SITE, r);
r = await act('#submit');
let data = '';
if (r.added.length === 1) {
  const p = await c.open((t) => t.type === 'page' && t.url.includes('/posted'));
  data = await p.evaluate(`document.querySelector('#data')?.textContent`);
  p.close();
}
check('form target=_blank still posts to a new tab', r.added.length === 1 && data === 'q=kept' && r.pin.url === SITE, { r, data });
await reset();
{
  const page = await c.open((t) => t.type === 'page' && t.url === SITE);
  await page.click('#popup');
  await sleep(2500);
  const opened = await page.evaluate('!!window.w && !window.w.closed');
  const pops = (await c.list()).filter((t) => t.url.includes('?popup'));
  check('window.open with features stays a pop-up with an opener', opened && pops.length === 1, { opened, pops: pops.length });
  await page.evaluate('window.w && window.w.close()');
  page.close();
}
r = await act('#redirect');
check('server redirect to another site stays in the pin', r.added.length === 0 && r.pin.url.includes('other.test') && r.pin.url.includes('redirected'), r);
r = await act('#scripted');
check('a window the page sends on opens as a tab (fusion.sophos.com)', r.added.length === 1 && r.added[0].url.includes('?scripted') && r.pin.url === SITE, r);
r = await act('#noopener');
check('same-site window.open with noopener loads in the pin', r.added.length === 0 && r.pin.url.includes('?noopener'), r);

console.log(failures ? `${failures} failed` : 'all essentials checks pass');
process.exit(failures ? 1 : 0);
