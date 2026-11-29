// Saved tab groups keep each tab's separate login. The runs share a profile.
// Usage: node logingroups.mjs <port> <pid> first | restored | restarted | deleted
// The first run needs --hydrogen-separate-login=http://app.test:8765/switch,
// the second --restore-last-session.
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [port, pid, phase] = process.argv.slice(2);
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url || t.pendingUrl, groupId: t.groupId, discarded: t.discarded, status: t.status}))`);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
async function loaded(id) {
  await sleep(300);
  for (let i = 0; i < 50; i++) {
    const t = (await tabs()).find((x) => x.id === id);
    if (t && t.status === 'complete' && !t.discarded) break;
    await sleep(200);
  }
  await sleep(500);
}
// In front first: a tab of a reopened group only loads once shown.
async function run(id, js) {
  await ext(`await chrome.tabs.update(${id}, {active: true})`);
  await loaded(id);
  return ext(`(await chrome.scripting.executeScript({target: {tabId: ${id}}, func: ${js}}))[0].result`);
}
const who = (id) => run(id, `() => (/who=(\\w+)/.exec(document.cookie) ?? [])[1] ?? ''`);
const remember = (id, name) => run(id, `() => { document.cookie = 'who=${name}; path=/; max-age=3600'; }`);
const SEP = 'http://shop.test:8765/sep';
const NORM = 'http://shop.test:8765/norm';
// Chooses the entries of the app menu one after the other.
async function menu(...items) {
  execFileSync('python', ['win.py', 'pkey', pid, 'alt+f']);
  await sleep(1000);
  for (const item of ['Tab groups', ' Saved group - Closed', ...items]) {
    execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'menuitem.ps1', pid, item]);
    await sleep(1000);
  }
  await sleep(1500);
}
// The logins of the tabs that `items` open, by address.
async function open(...items) {
  const before = new Set((await tabs()).map((t) => t.id));
  await menu(...items);
  const opened = (await tabs()).filter((t) => !before.has(t.id));
  const result = {};
  for (const t of opened) result[t.url] = { id: t.id, grouped: t.groupId !== -1, who: await who(t.id) };
  return result;
}

await sleep(2000);
if (phase === 'restored') {
  // The tabs stay unloaded: the group connects to them as they are.
  await sleep(8000);
  const back = (await tabs()).filter((t) => (t.url === SEP || t.url === NORM) && t.groupId !== -1);
  check('session restore brings the open group back', back.length === 2, await tabs());
  console.log(failures ? `${failures} failed` : `all saved group login checks pass (${phase})`);
  process.exit(failures ? 1 : 0);
}
if (phase === 'first') {
  const source = (await tabs()).find((t) => t.url.endsWith('/switch')).id;
  const separate = await ext(`(await chrome.tabs.duplicate(${source})).id`);
  await ext(`await chrome.tabs.update(${separate}, {url: '${SEP}'})`);
  await loaded(separate);
  const window = await ext(`(await chrome.windows.create({tabId: ${separate}})).id`);
  const normal = await ext(`(await chrome.tabs.create({windowId: ${window}, url: '${NORM}'})).id`);
  await loaded(normal);
  await remember(separate, 'separate');
  await remember(normal, 'normal');
  check('the two logins differ', (await who(separate)) === 'separate' && (await who(normal)) === 'normal', [await who(separate), await who(normal)]);
  const group = await ext(`await chrome.tabs.group({tabIds: [${separate}, ${normal}], createProperties: {windowId: ${window}}})`);
  await ext(`await chrome.tabGroups.update(${group}, {title: 'Saved'})`);
  await sleep(1500);
  // Closing a window keeps its groups, saved.
  await ext(`await chrome.windows.remove(${window})`);
  await sleep(1500);

  for (const [entry, url, login] of [['sep', SEP, 'separate'], ['norm', NORM, 'normal']]) {
    const result = await open(entry);
    check(`a saved tab opened on its own keeps the ${login} login`, result[url]?.who === login && !result[url].grouped, result);
    if (result[url]) await ext(`await chrome.tabs.remove(${result[url].id})`);
    await sleep(500);
  }
}

const result = await open('Open group');
if (phase === 'deleted') {
  // Nothing used the login any more, so it was deleted after this start.
  check('a tab whose login was deleted does not get the normal one', result[SEP]?.who === '' && result[NORM]?.who === 'normal', result);
  if (result[SEP]) {
    await remember(result[SEP].id, 'again');
    check('and has a login of its own', (await who(result[NORM].id)) === 'normal', await who(result[NORM].id));
  }
} else {
  check(`a reopened group keeps each tab's login${phase === 'restarted' ? ' after a restart' : ''}`,
    result[SEP]?.grouped && result[SEP].who === 'separate' && result[NORM]?.who === 'normal', result);
}
// Give the cookie store time to write to disk.
if (phase === 'first') await sleep(35000);
console.log(failures ? `${failures} failed` : `all saved group login checks pass (${phase})`);
process.exit(failures ? 1 : 0);
