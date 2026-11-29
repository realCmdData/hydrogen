// "Delete saved data" in the address bar's site information acts on the login of
// the tab it is opened from, and on no other.
// Usage: node siteinfo.mjs <port> <pid>
// Needs --hydrogen-separate-login=http://shop.test:8765/switch.
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [port, pid] = process.argv.slice(2);
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url || t.pendingUrl, status: t.status}))`);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
async function show(id) {
  await ext(`await chrome.tabs.update(${id}, {active: true})`);
  await sleep(300);
  for (let i = 0; i < 50 && (await tabs()).find((t) => t.id === id)?.status !== 'complete'; i++) await sleep(200);
  await sleep(500);
}
async function run(id, js) {
  await show(id);
  return ext(`(await chrome.scripting.executeScript({target: {tabId: ${id}}, func: ${js}}))[0].result`);
}
const remember = (id) => run(id, `() => { document.cookie = 'who=me; path=/; max-age=3600'; localStorage.setItem('who', 'me'); }`);
const kept = (id) => run(id, `() => [document.cookie.includes('who=me') && 'cookie', localStorage.getItem('who') && 'storage'].filter(Boolean).join(' ')`);
async function reload(id) {
  await ext(`await chrome.tabs.reload(${id})`);
  await sleep(500);
  await show(id);
}
const key = (combo) => execFileSync('python', ['win.py', 'pkey', pid, combo]);
const press = (name) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'menuitem.ps1', pid, name]);
// Deletes the site's data from the site information of the tab `id`.
async function deleteFrom(id) {
  await reload(id);
  // The dialog lists what the page has used since it loaded.
  await kept(id);
  key('ctrl+l');
  await sleep(1000);
  for (const name of ['Not secure', 'Cookies and site data', 'Manage on-device site data\n1 site allowed', 'Delete saved data for shop.test', 'Done']) {
    press(name);
    await sleep(1200);
  }
  key('esc');
  key('esc');
  await sleep(2000);
}

await sleep(2000);
const separate = (await tabs()).find((t) => t.url.endsWith('/switch')).id;
const normal = await ext(`(await chrome.tabs.create({url: 'http://shop.test:8765/norm'})).id`);
await show(normal);
for (const [name, from, other] of [['separate', separate, normal], ['normal', normal, separate]]) {
  for (const id of [from, other]) await remember(id);
  const before = [await kept(from), await kept(other)];
  check(`both logins have data before (${name})`, before.every((has) => has === 'cookie storage'), before);
  await deleteFrom(from);
  await reload(from);
  await reload(other);
  const result = [await kept(from), await kept(other)];
  check(`site information of a tab with the ${name} login deletes that login's data`, result[0] === '', result);
  check('and leaves the other login', result[1] === 'cookie storage', result);
}

console.log(failures ? `${failures} failed` : 'all site information checks pass');
process.exit(failures ? 1 : 0);
