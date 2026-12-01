// A group that grouping by site made, still open when the browser closes, is
// not left behind as a saved "Closed" group; one the user made is.
// Usage: node autogroup.mjs <port> <pid> first | again
// The second run keeps the profile, with --hydrogen-auto-close-seconds=10.
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [port, pid, phase] = process.argv.slice(2);
const c = await connect(+port);
const w = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => w.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, host: new URL(t.url || t.pendingUrl).hostname, groupId: t.groupId}))`);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const ps = (script, ...args) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, pid, ...args]).toString().trim();

if (phase === 'first') {
  for (const path of ['/1', '/2', '/3']) {
    await ext(`await chrome.tabs.create({url: 'http://news.test:8765${path}', active: false})`);
  }
  const kept = await ext(`(await chrome.tabs.create({url: 'http://kept.test:8765/1', active: false})).id`);
  await sleep(2000);
  await ext(`await chrome.tabGroups.update(await chrome.tabs.group({tabIds: [${kept}]}), {title: 'Kept'})`);
  await sleep(2000);
  const news = (await tabs()).filter((t) => t.host === 'news.test');
  check('three tabs of a site are grouped', news.length === 3 && news[0].groupId !== -1 && news.every((t) => t.groupId === news[0].groupId), news);
  // The housekeeper notes its groups once a minute.
  await sleep(65000);
} else {
  await sleep(25000);
  execFileSync('python', ['win.py', 'pkey', pid, 'alt+f']);
  await sleep(1000);
  ps('menuitem.ps1', 'Tab groups');
  await sleep(1500);
  const keptEntry = ps('findname.ps1', ' Kept group - Closed');
  const newsEntry = ps('findname.ps1', ' News group - Closed');
  execFileSync('python', ['win.py', 'pkey', pid, 'escape']);
  execFileSync('python', ['win.py', 'pkey', pid, 'escape']);
  check('a group the user made stays saved', keptEntry === 'shown', keptEntry);
  check('the group grouping made is no longer saved', newsEntry === 'absent', newsEntry);
}
console.log(failures ? `${failures} failed` : `all auto-group checks pass (${phase})`);
process.exit(failures ? 1 : 0);
