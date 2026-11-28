// After a restart: a new tab of a grouped site joins the restored group.
// Usage: node restoregroup.mjs <port>
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const w = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => w.evaluate(`(async () => (${js}))()`);
await ext(`await chrome.tabs.create({url: 'http://news.test:8765/after', active: false})`);
await sleep(3000);
const s = await ext(`({
  tabs: (await chrome.tabs.query({})).map(t => ({url: t.url, g: t.groupId})),
  groups: (await chrome.tabGroups.query({})).map(g => ({id: g.id, title: g.title}))})`);
const news = s.tabs.filter((t) => t.url.includes('news.test') && !t.url.endsWith('/5'));
const ok = s.groups.length === 1 && s.groups[0].title === 'News' && news.length === 4 && news.every((t) => t.g === s.groups[0].id);
console.log(`${ok ? 'PASS' : 'FAIL'}  a new tab joins the restored group${ok ? '' : '  ' + JSON.stringify(s)}`);
process.exit(ok ? 0 : 1);
