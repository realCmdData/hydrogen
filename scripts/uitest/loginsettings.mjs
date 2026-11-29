// Settings and the data of separate logins: the All sites list, a site's
// "Delete data", and the "Delete browsing data" dialog.
// Usage: node loginsettings.mjs <port> <pid>
// Needs --hydrogen-separate-login=http://shop.test:8765/switch and the page to
// pin as the first tab.
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [port, pid] = process.argv.slice(2);
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url || t.pendingUrl, pinned: t.pinned, discarded: t.discarded, status: t.status}))`);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
// In front first: a page that was replaced or unloaded only loads once shown.
async function run(id, js) {
  await ext(`await chrome.tabs.update(${id}, {active: true})`);
  await loaded(id);
  return ext(`(await chrome.scripting.executeScript({target: {tabId: ${id}}, func: ${js}}))[0].result`);
}
async function loaded(id) {
  await sleep(300);
  for (let i = 0; i < 50; i++) {
    const t = (await tabs()).find((x) => x.id === id);
    if (t && t.status === 'complete' && !t.discarded) break;
    await sleep(200);
  }
  await sleep(500);
}
async function go(id, url) {
  await ext(`await chrome.tabs.update(${id}, {url: '${url}'})`);
  await loaded(id);
  return id;
}
async function reload(id) {
  await ext(`await chrome.tabs.reload(${id})`);
  await loaded(id);
}
// A cookie, local storage, a database and a cached response of the tab's site.
const remember = (id) => run(id, `async () => {
  document.cookie = 'who=me; path=/; max-age=3600';
  localStorage.setItem('who', 'me');
  await new Promise((ok) => {
    const open = indexedDB.open('kept');
    open.onupgradeneeded = () => open.result.createObjectStore('s');
    open.onsuccess = () => {
      const t = open.result.transaction('s', 'readwrite');
      t.objectStore('s').put('me', 'k');
      t.oncomplete = () => { open.result.close(); ok(); };
    };
  });
}`);
const kept = (id) => run(id, `async () => [
  document.cookie.includes('who=me') && 'cookie',
  localStorage.getItem('who') && 'storage',
  (await indexedDB.databases()).some((d) => d.name === 'kept') && 'database',
].filter(Boolean).join(' ')`);
const ALL = 'cookie storage database';
const stamp = (id) => run(id, `async () => (await fetch('/stamp')).text()`);

// Runs `js` in the settings page with $ and $$ looking through shadow roots.
const deep = (page, js) => page.evaluate(`(() => {
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector),
    ...[...root.querySelectorAll('*')].flatMap((e) => e.shadowRoot ? $$(selector, e.shadowRoot) : [])];
  const $ = (selector, root) => $$(selector, root)[0];
  return (${js});
})()`);
async function until(page, js) {
  for (let i = 0; i < 40; i++) {
    const value = await deep(page, js);
    if (value) return value;
    await sleep(250);
  }
  return null;
}
async function settings(path) {
  const created = await (await fetch(`http://127.0.0.1:${port}/json/new?chrome://settings/${path}`, { method: 'PUT' })).json();
  const page = await c.open((t) => t.id === created.id);
  await sleep(2500);
  return page;
}
async function closeSettings(page) {
  const id = page.id;
  page.close();
  await fetch(`http://127.0.0.1:${port}/json/close/${id}`);
  await sleep(500);
}
const sites = `$$('site-entry').map((e) => e.shadowRoot.querySelector('#displayName')?.textContent.trim() ?? '')`;

await sleep(2000);
const first = (await tabs()).find((t) => t.url.endsWith('/links.html'));
await ext(`await chrome.tabs.update(${first.id}, {pinned: true, active: true})`);
await sleep(1500);
execFileSync('python', ['win.py', 'pclick', pid, '108', '50', 'right']);
execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'menuitem.ps1', pid, 'Use separate login']);
await sleep(2500);
const pin = (await tabs()).find((t) => t.pinned);
await loaded(pin.id);

// The pin's login holds shop.test; the other one three sites; so does the
// normal login, but for only.test.
const url = (host) => `http://${host}:8765/data`;
const other = (await tabs()).find((t) => t.url.endsWith('/switch')).id;
const duplicate = async (host) => go(await ext(`(await chrome.tabs.duplicate(${other})).id`), url(host));
const create = async (host) => {
  const id = await ext(`(await chrome.tabs.create({url: '${url(host)}'})).id`);
  await loaded(id);
  return id;
};
const t = {
  pinShop: pin.id,
  switchShop: await duplicate('shop.test'),
  switchOther: await duplicate('other.test'),
  switchOnly: await duplicate('only.test'),
  normalShop: await create('shop.test'),
  normalOther: await create('other.test'),
};
const state = async () => {
  const result = {};
  for (const [name, id] of Object.entries(t)) {
    await reload(id);
    result[name] = await kept(id);
  }
  return result;
};
const only = (result, empty) => Object.entries(result).every(([name, has]) => has === (empty.includes(name) ? '' : ALL));
for (const id of Object.values(t)) await remember(id);
let now = await state();
check('every login has its data', only(now, []), now);
// Local storage is written to disk a few seconds late.
await sleep(10000);

let page = await settings('content/all');
const listed = await until(page, `${sites}.some((s) => s.includes('only.test')) && ${sites}`);
check('All sites lists a site that only a separate login has data for', !!listed, await deep(page, sites));
await closeSettings(page);

page = await settings(`content/siteDetails?site=${encodeURIComponent('http://only.test:8765')}`);
const usage = await until(page, `$('#storage') && !$('#storage').hidden && $('#usageDetails').textContent.trim()`);
check('and its page shows the data', !!usage, usage);
await closeSettings(page);

page = await settings(`content/siteDetails?site=${encodeURIComponent('http://shop.test:8765')}`);
await until(page, `$('#storage') && !$('#storage').hidden`);
await deep(page, `($('#clearStorage').click(), true)`);
const confirm = await until(page, `(() => { const b = $$('cr-dialog[open] .action-button')[0]; return b ? (b.click(), true) : false; })()`);
check("a site's Delete data asks first", confirm === true, confirm);
await sleep(4000);
await closeSettings(page);
now = await state();
const shop = ['pinShop', 'switchShop', 'normalShop'];
check("a site's Delete data clears it in every login", shop.every((n) => now[n] === ''), now);
check('and leaves the other sites of those logins', only(now, shop), now);

page = await settings('content/all');
const removed = await until(page, `(() => { const e = $$('site-entry').find((e) => e.shadowRoot.querySelector('#displayName')?.textContent.includes('only.test')); return e ? (e.shadowRoot.querySelector('#removeSiteButton').click(), true) : false; })()`);
await until(page, `(() => { const b = $$('cr-dialog[open] .action-button')[0]; return b ? (b.click(), true) : false; })()`);
await sleep(4000);
await closeSettings(page);
now = await state();
check('deleting a site in All sites clears a separate login', removed === true && now.switchOnly === '', [removed, now]);
check('and nothing else', only(now, [...shop, 'switchOnly']), now);

for (const id of Object.values(t)) await remember(id);
const before = {};
for (const [name, id] of Object.entries(t)) before[name] = [await stamp(id), await stamp(id)];
check('responses are cached', Object.values(before).every(([a, b]) => a && a === b), before);
now = await state();
check('every login has its data again', only(now, []), now);

page = await settings('clearBrowserData');
const dialog = await until(page, `$('#deleteBrowsingDataDialog')?.open && $$('settings-checkbox', $('#deleteBrowsingDataDialog').getRootNode()).filter((b) => b.checked).map((b) => b.getAttribute('pref-key'))`);
console.log('  deleted in the dialog:', JSON.stringify(dialog));
const clicked = await until(page, `(() => { const b = $('#deleteButton'); return b && !b.disabled ? (b.click(), true) : false; })()`);
await sleep(8000);
await closeSettings(page);
now = await state();
check('Delete browsing data clears every login', clicked === true && Object.values(now).every((has) => has === ''), [dialog, now]);
const after = {};
for (const [name, id] of Object.entries(t)) after[name] = await stamp(id);
check('and their caches', Object.entries(after).every(([name, value]) => value && value !== before[name][0]), [dialog, before, after]);

console.log(failures ? `${failures} failed` : 'all login settings checks pass');
process.exit(failures ? 1 : 0);
