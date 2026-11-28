// Per-Essential separate login, switched through the tab menu of its tile.
// The first run starts with SITE as the only tab and pins it; the later ones
// reuse that profile.
// Usage: node logins.mjs <port> first <pid> | restored | fresh
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const phase = process.argv[3] ?? 'first';
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url || t.pendingUrl, pinned: t.pinned, active: t.active, win: t.windowId, discarded: t.discarded, status: t.status}))`);
const SITE = 'http://shop.test:8765/links.html';
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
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
async function go(id, url) {
  await ext(`await chrome.tabs.update(${id}, {url: '${url}'})`);
  await sleep(300);
  await loaded(id);
}
// Which login the tab sees on shop.test: 'separate', 'normal' or ''.
const who = async (id) => (/who=(\w+)/.exec(await run(id, 'document.cookie')) ?? [])[1] ?? '';
const setWho = (id, name) => run(id, `{ document.cookie = 'who=${name}; domain=shop.test; path=/; max-age=3600'; }`);
const create = async (url) => {
  const id = await ext(`(await chrome.tabs.create({url: '${url}'})).id`);
  await loaded(id);
  return id;
};
// The tabs that `action` opens.
async function opened(action) {
  const before = new Set((await tabs()).map((t) => t.id));
  await action();
  await sleep(2500);
  const added = (await tabs()).filter((t) => !before.has(t.id));
  for (const t of added) await loaded(t.id);
  return added;
}
const done = () => {
  console.log(failures ? `${failures} failed` : `all login checks pass (${phase})`);
  process.exit(failures ? 1 : 0);
};

await sleep(2000);
const essential = async () => (await tabs()).find((t) => t.pinned);
if (phase === 'first') {
  await ext(`await chrome.tabs.update(${(await tabs())[0].id}, {pinned: true})`);
  await sleep(1500);
}
let pin = await essential();
check('the Essential is there', pin && pin.url === SITE, await tabs());
if (!pin) done();

// Chooses `item` in the menu of the Essential's tile.
async function menu(item) {
  const pid = process.argv[4];
  execFileSync('python', ['win.py', 'pclick', pid, '108', '103', 'right']);
  execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'menuitem.ps1', pid, item]);
  await sleep(2000);
  pin = await essential();
}

if (phase !== 'first') {
  await show(pin.id);
  check('the Essential has its separate login after a restart', (await who(pin.id)) === 'separate', await who(pin.id));
  const normal = await create('http://shop.test:8765/normal');
  check('the normal login is still its own', (await who(normal)) === 'normal', await who(normal));
  if (phase === 'restored') {
    const kept = (await tabs()).find((t) => !t.pinned && t.url.includes('landed.html?same'));
    check('the unpinned separate tab was restored', !!kept, await tabs());
    if (kept) {
      await show(kept.id);
      check('and it kept the separate login', (await who(kept.id)) === 'separate', await who(kept.id));
    }
  } else {
    await ext(`await chrome.tabs.remove(${normal})`);
  }
  done();
}

// The normal login comes first, so that a fallback to it would show.
const normal = await create('http://shop.test:8765/normal');
await setWho(normal, 'normal');
await show(pin.id);
check('an Essential starts with the normal login', (await who(pin.id)) === 'normal', await who(pin.id));
await show(normal);
const old = pin.id;
await menu('Use separate login');
check('the toggle replaces the page of the Essential', pin && pin.id !== old, await tabs());
await show(pin.id);
check('the Essential does not see the normal login', (await who(pin.id)) === '', await who(pin.id));
await setWho(pin.id, 'separate');
check('the normal login is untouched', (await who(normal)) === 'normal', await who(normal));

async function clickInPin(selector, options) {
  await show(pin.id);
  const page = await c.open((t) => t.type === 'page' && t.url === SITE);
  const added = await opened(() => page.click(selector, options));
  page.close();
  return added;
}
let added = await clickInPin('#same', { modifiers: 2 });
check('ctrl+click on the same site opens one tab', added.length === 1, added);
const spawned = added[0]?.id;
check('and it keeps the separate login', spawned && (await who(spawned)) === 'separate', spawned && await who(spawned));

added = await clickInPin('#other');
check('a link to another site opens one tab', added.length === 1, added);
if (added[0]) {
  await go(added[0].id, 'http://shop.test:8765/from-other');
  check('and that tab uses the normal login', (await who(added[0].id)) === 'normal', await who(added[0].id));
  await ext(`await chrome.tabs.remove(${added[0].id})`);
}

await show(spawned);
added = await opened(() => run(spawned, `{ window.open('http://www.shop.test:8765/noopener', '_blank', 'noopener'); }`));
check('a noopener window on the same site keeps it', added.length === 1 && (await who(added[0].id)) === 'separate', added);
for (const t of added) await ext(`await chrome.tabs.remove(${t.id})`);
await show(spawned);
added = await opened(() => run(spawned, `{ window.open('http://other.test:8765/noopener', '_blank', 'noopener'); }`));
if (added[0]) await go(added[0].id, 'http://shop.test:8765/after-noopener');
check('a noopener window on another site is normal', added.length === 1 && (await who(added[0].id)) === 'normal', added);
for (const t of added) await ext(`await chrome.tabs.remove(${t.id})`);

// Prerendering would load the page with the normal login and swap it in.
await show(spawned);
await run(spawned, `{ const s = document.createElement('script'); s.type = 'speculationrules'; s.textContent = JSON.stringify({prerender: [{source: 'list', urls: ['/prerendered'], eagerness: 'immediate'}]}); document.head.append(s); }`);
await sleep(3000);
await run(spawned, `{ location.href = '/prerendered'; }`);
await sleep(300);
await loaded(spawned);
check('a prerender does not replace the separate login', (await who(spawned)) === 'separate', await who(spawned));
check('the page was not prerendered', (await run(spawned, `performance.getEntriesByType('navigation')[0].activationStart`)) === 0, 'activated');

// A link of the same site from a separate tab, as a tab of its own.
async function spawn(path) {
  await show(spawned);
  const url = `http://shop.test:8765/${path}`;
  const [tab] = await opened(() => run(spawned, `{ window.open('${url}', '_blank', 'noopener'); }`));
  return tab.id;
}
// Away and back, as the address bar would (Page.navigate) or the page itself.
// An extension's navigation is not used here: Chromium runs the about:blank it
// makes with the extension, outside of the partition (see PLAN.md).
for (const [i, [name, detour, byPage]] of [['about:blank', 'about:blank'], ['about:blank from the page', 'about:blank', true], ['a browser page', 'chrome://version'], ['an error page', 'http://nowhere.invalid/']].entries()) {
  const id = await spawn(`detour-${i}`);
  const page = await c.open((t) => t.type === 'page' && t.url.endsWith(`/detour-${i}`));
  if (byPage) await run(id, `{ location.href = '${detour}'; }`);
  else await page.send('Page.navigate', { url: detour });
  await sleep(2000);
  await page.send('Page.navigate', { url: 'http://shop.test:8765/after-detour' });
  await sleep(2000);
  page.close();
  await loaded(id);
  check(`${name} keeps the separate login`, (await who(id)) === 'separate', await who(id));
  await ext(`await chrome.tabs.remove(${id})`);
}
await go(spawned, 'http://shop.test:8765/landed.html?same');

added = await opened(() => ext(`await chrome.tabs.create({url: 'http://shop.test:8765/by-extension'})`));
check('a tab that an extension opens is normal', added.length === 1 && (await who(added[0].id)) === 'normal', added);
for (const t of added) await ext(`await chrome.tabs.remove(${t.id})`);
await show(spawned);

added = await opened(() => ext(`await chrome.tabs.duplicate(${spawned})`));
check('a duplicated tab keeps the separate login', added.length === 1 && (await who(added[0].id)) === 'separate', added);
for (const t of added) await ext(`await chrome.tabs.remove(${t.id})`);

// Closed and reopened.
await ext(`await chrome.tabs.remove(${spawned})`);
await sleep(1000);
added = await opened(() => ext(`await chrome.sessions.restore()`));
check('a reopened tab keeps the separate login', added.length === 1 && (await who(added[0].id)) === 'separate', added);
const reopened = added[0]?.id;

// Unloaded by Memory Saver and loaded again.
await show(normal);
pin = await essential();
for (const [name, id] of [['tab', reopened], ['Essential', pin.id]]) {
  const before = new Set((await tabs()).map((t) => t.id));
  await ext(`await chrome.tabs.discard(${id})`);
  await sleep(1500);
  const now = (await tabs()).find((t) => (id === pin.id ? t.pinned : !before.has(t.id)));
  check(`the ${name} was unloaded`, now?.discarded, await tabs());
  await show(now.id);
  check(`the unloaded ${name} comes back with the separate login`, (await who(now.id)) === 'separate', await who(now.id));
  await show(normal);
}

// The Essential in a second window.
const win = await ext(`(await chrome.windows.create({})).id`);
await sleep(3000);
const copy = (await tabs()).find((t) => t.pinned && t.win === win);
check('a new window has the Essential', !!copy, await tabs());
if (copy) {
  await show(copy.id);
  check('with the separate login', (await who(copy.id)) === 'separate', await who(copy.id));
}
await ext(`await chrome.windows.remove(${win})`);
await sleep(1000);

// Switched while it's showing, the Essential loads the other login right away.
pin = await essential();
await show(pin.id);
await menu('Use normal login');
await loaded(pin.id);
check('back to the normal login', (await who(pin.id)) === 'normal', await who(pin.id));
await menu('Use separate login');
await loaded(pin.id);
check('and the separate login is still there', (await who(pin.id)) === 'separate', await who(pin.id));
// Give the cookie store time to write to disk.
await sleep(35000);
done();
