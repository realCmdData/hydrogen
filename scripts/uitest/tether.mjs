// Workspaces keep what they hold across switches (tether.patch): switching
// away and back keeps the tab groups, from kept tabs and from recorded pages,
// and the Essentials stay loaded rather than coming back unloaded.
// Usage: node tether.mjs <port> <pid>
// Start the browser with tether.mjs's prefs (see regress.sh): a Work workspace
// whose recorded pages are in a group.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid] = process.argv;
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const uia = (name) => {
  try {
    return execFileSync('powershell', ['-NoProfile', '-File', fileURLToPath(new URL('./workspaces.ps1', import.meta.url)),
                                       pid, 'invoke', name], { encoding: 'utf8' }).trim();
  } catch (e) {
    return 'absent';
  }
};
const page = (suffix) => c.open((t) => t.type === 'page' && t.url.endsWith(suffix));
// The tabs of the group with that title, by address.
const group = (title) => ext(`await (async () => {
  const [g] = await chrome.tabGroups.query({title: '${title}'});
  if (!g) return null;
  return (await chrome.tabs.query({groupId: g.id})).map((t) => (t.url || t.pendingUrl).split('?')[1]).sort();
})()`);
const pinned = () => ext(`(await chrome.tabs.query({pinned: true})).map((t) => (t.url || t.pendingUrl).split('?')[1] ?? t.url)`);

await sleep(2000);
// Home: an Essential and two pages in a group, each marked in its page.
const essential = await ext(`(await chrome.tabs.create({url: 'http://shop.test:8765/landed.html?essential', active: false})).id`);
const a = await ext(`(await chrome.tabs.create({url: 'http://news.test:8765/landed.html?g1', active: false})).id`);
const b = await ext(`(await chrome.tabs.create({url: 'http://news.test:8765/landed.html?g2', active: false})).id`);
await sleep(2500);
await ext(`await chrome.tabs.update(${essential}, {pinned: true})`);
await ext(`await (async () => {
  const g = await chrome.tabs.group({tabIds: [${a}, ${b}]});
  await chrome.tabGroups.update(g, {title: 'Reading', color: 'green'});
})()`);
await sleep(1500);
await (await page('?essential')).evaluate('window.kept = 7');
await (await page('?g1')).evaluate('window.kept = 8');
check('Home has its Essential and its group', (await pinned()).includes('essential') &&
      JSON.stringify(await group('Reading')) === '["g1","g2"]', [await pinned(), await group('Reading')]);

check('switching to Work', uia('Switch to Work') === 'invoked');
await sleep(3000);
check("Work's recorded pages come back in their group", JSON.stringify(await group('Research')) === '["w1","w2"]',
      await group('Research'));
check("Home's Essential and group are away", !(await pinned()).includes('essential') && (await group('Reading')) === null,
      [await pinned(), await group('Reading')]);

check('switching back to Home', uia('Switch to Home') === 'invoked');
await sleep(3000);
check("Home's group is back", JSON.stringify(await group('Reading')) === '["g1","g2"]', await group('Reading'));
check("Home's Essential is back", (await pinned()).includes('essential'), await pinned());
const essentialKept = await (await page('?essential')).evaluate('window.kept');
check('and stayed loaded, as it was', essentialKept === 7, essentialKept);
const tabKept = await (await page('?g1')).evaluate('window.kept');
check('so did the grouped tab', tabKept === 8, tabKept);

check('switching to Work again', uia('Switch to Work') === 'invoked');
await sleep(3000);
check("Work's kept tabs come back in their group too", JSON.stringify(await group('Research')) === '["w1","w2"]',
      await group('Research'));

console.log(failures ? `tether: ${failures} failed` : 'tether: all passed');
process.exit(failures ? 1 : 0);
