// The data of separate logins: the warning before a switch loses input,
// Clear browsing data, and deletion once an Essential is gone. The runs share a
// profile, which regress.sh checks on disk in between.
// Usage: node logindata.mjs <port> first|kept <pid> | unpinned | closed
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const [phase, pid] = process.argv.slice(3);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url || t.pendingUrl, pinned: t.pinned, active: t.active, discarded: t.discarded, status: t.status}))`);
const SITE = 'http://shop.test:8765/links.html';
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const done = () => {
  console.log(failures ? `${failures} failed` : `all login data checks pass (${phase})`);
  process.exit(failures ? 1 : 0);
};
const run = (id, js) => ext(`(await chrome.scripting.executeScript({target: {tabId: ${id}}, func: () => ${js}}))[0].result`);
async function loaded(id) {
  for (let i = 0; i < 50; i++) {
    const t = (await tabs()).find((x) => x.id === id);
    if (t && t.status === 'complete' && !t.discarded) break;
    await sleep(200);
  }
  await sleep(500);
}
async function show(id) {
  await ext(`await chrome.tabs.update(${id}, {active: true})`);
  await loaded(id);
}
const who = async (id) => (/who=(\w+)/.exec(await run(id, 'document.cookie')) ?? [])[1] ?? '';
const stored = (id) => run(id, `localStorage.getItem('kept') ?? ''`);
const remember = (id, name) => run(id, `{ document.cookie = 'who=${name}; domain=shop.test; path=/; max-age=3600'; localStorage.setItem('kept', '${name}'); }`);
const essential = async () => (await tabs()).find((t) => t.pinned);
const ui = (script, name) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, pid, name]).toString().trim();
// Chooses `item` in the menu of the Essential's tile.
async function menu(item) {
  execFileSync('python', ['win.py', 'pclick', pid, '108', '103', 'right']);
  ui('menuitem.ps1', item);
  await sleep(2000);
  const pin = await essential();
  if (pin) await loaded(pin.id);
  return pin;
}

await sleep(2000);
if (phase === 'unpinned') {
  // Longer than the sweep.
  await sleep(8000);
  const tab = (await tabs()).find((t) => t.url === SITE);
  check('the tab of a removed Essential is restored', !!tab, await tabs());
  if (tab) {
    await show(tab.id);
    check('and keeps its login while it is open', (await who(tab.id)) === 'separate', await who(tab.id));
    await ext(`await chrome.tabs.create({url: 'about:blank'})`);
    await ext(`await chrome.tabs.remove(${tab.id})`);
    await sleep(1000);
  }
  done();
}
if (phase === 'closed') {
  await sleep(10000);
  done();
}

if (phase === 'first') {
  await ext(`await chrome.tabs.update(${(await tabs())[0].id}, {pinned: true})`);
  await sleep(1500);
}
let pin = await essential();
check('the Essential is there', pin && pin.url === SITE, await tabs());
if (!pin) done();

if (phase === 'kept') {
  // The sweep has run: this pin uses the normal login, but keeps its own.
  await sleep(8000);
  await show(pin.id);
  check('the switched-off login is not the one in use', (await who(pin.id)) !== 'separate', await who(pin.id));
  pin = await menu('Use separate login');
  check('a login that was switched off survives a restart', (await who(pin.id)) === 'separate' && (await stored(pin.id)) === 'separate', [await who(pin.id), await stored(pin.id)]);
  // Removing the Essential leaves its tab, with the login.
  await ext(`await chrome.tabs.update(${pin.id}, {pinned: false})`);
  await sleep(1500);
  check('unpinning keeps the login', (await who(pin.id)) === 'separate', await who(pin.id));
  await sleep(35000);
  done();
}

const normal = (await ext(`(await chrome.tabs.create({url: 'http://shop.test:8765/normal'})).id`));
await loaded(normal);
await show(pin.id);
pin = await menu('Use separate login');
await show(pin.id);
await remember(pin.id, 'separate');
await remember(normal, 'normal');

// Typed into a form, then asked to switch.
const page = await c.open((t) => t.type === 'page' && t.url === SITE);
await page.click('input[name=q]');
for (const key of 'unsaved') {
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, text: key });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key });
}
const typed = () => page.evaluate(`document.querySelector('input[name=q]').value`);
const before = await typed();
page.close();
await sleep(2000);
const old = pin.id;
pin = await menu('Use normal login');
check('switching with typed input asks first', ui('findname.ps1', 'Switch login') === 'shown', await tabs());
ui('menuitem.ps1', 'Cancel');
await sleep(1500);
pin = await essential();
check('cancel keeps the page', pin.id === old && (await run(pin.id, `document.querySelector('input[name=q]').value`)) === before && (await who(pin.id)) === 'separate', [pin.id, old, before]);
await menu('Use normal login');
ui('menuitem.ps1', 'Switch login');
await sleep(2500);
pin = await essential();
await loaded(pin.id);
check('confirming switches', pin.id !== old && (await who(pin.id)) === 'normal', [pin.id, old, await who(pin.id)]);
pin = await menu('Use separate login');
check('without input it switches at once', (await who(pin.id)) === 'separate', await who(pin.id));

await ext(`await chrome.browsingData.remove({since: 0}, {cookies: true, localStorage: true})`);
await sleep(4000);
await ext(`await chrome.tabs.reload(${pin.id})`);
await sleep(500);
await loaded(pin.id);
check('Clear browsing data clears the normal login', (await who(normal)) === '', await who(normal));
check('and the cookies of a separate login', (await who(pin.id)) === '', await who(pin.id));
check('and its storage', (await stored(pin.id)) === '', await stored(pin.id));

// A removal of another site leaves it alone.
await remember(pin.id, 'separate');
await ext(`await chrome.browsingData.remove({origins: ['http://other.test:8765']}, {cookies: true, localStorage: true})`);
await sleep(3000);
check('clearing another site leaves it', (await who(pin.id)) === 'separate', await who(pin.id));

// Left switched off for the next run.
await sleep(1000);
await menu('Use normal login');
await sleep(35000);
done();
