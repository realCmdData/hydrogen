// Auto-grouping. Usage: node group.mjs <port>
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const w = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => w.evaluate(`(async () => (${js}))()`);
const state = () => ext(`({
  tabs: (await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url, g: t.groupId, pinned: t.pinned})),
  groups: (await chrome.tabGroups.query({})).map(g => ({id: g.id, title: g.title, color: g.color}))})`);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const open = (url) => ext(`(await chrome.tabs.create({url: '${url}', active: false})).id`);
const on = (s, site) => s.tabs.filter((t) => t.url.includes(site));

await open('http://news.test:8765/1');
await open('http://www.news.test:8765/2');
await open('http://docs.test:8765/1');
await sleep(2500);
let s = await state();
check('two tabs of a site are not grouped', s.groups.length === 0, s);
await open('http://m.news.test:8765/3');
await sleep(2500);
s = await state();
const news = on(s, 'news.test');
check('three tabs of a site (across subdomains) are grouped', s.groups.length === 1 && news.length === 3 && news.every((t) => t.g === s.groups[0].id) && s.groups[0].title === 'News', s);
check('other sites stay out of the group', on(s, 'docs.test')[0].g === -1, s);
const fourth = await open('http://news.test:8765/4');
await sleep(2500);
s = await state();
check('a later tab of the site joins the group', s.groups.length === 1 && s.tabs.find((t) => t.id === fourth).g === s.groups[0].id, s);
await ext(`await chrome.tabs.ungroup(${fourth})`);
await ext(`await chrome.tabs.update(${fourth}, {url: 'http://news.test:8765/5'})`);
await sleep(2500);
s = await state();
check('a tab taken out of the group is left out', s.tabs.find((t) => t.id === fourth).g === -1, s);
const color = s.groups[0]?.color;
console.log('group colour:', color);
console.log(failures ? `${failures} failed` : 'all grouping checks pass');
process.exit(failures ? 1 : 0);
