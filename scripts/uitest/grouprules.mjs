// The user's grouping rules, written on the settings page.
// Usage: node grouprules.mjs <port>
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const open = (url) => ext(`(await chrome.tabs.create({url: '${url}', active: false})).id`);
// The group title of every tab, by address.
async function groups() {
  await sleep(2500);
  return ext(`await (async () => {
    const titles = new Map((await chrome.tabGroups.query({})).map(g => [g.id, g.title]));
    return Object.fromEntries((await chrome.tabs.query({})).map(t => [(t.url || t.pendingUrl).replace(/^http:\\/\\/|:8765/g, ''), titles.get(t.groupId) ?? '']));
  })()`);
}

await sleep(2000);
await ext(`await chrome.tabs.create({url: 'chrome://settings/appearance'})`);
const settings = await c.open((t) => t.type === 'page' && t.url.startsWith('chrome://settings'));
await sleep(2500);
// An element of the page by id, through the shadow roots.
const find = `(id) => { const walk = (root) => root.getElementById?.(id) ?? [...root.querySelectorAll('*')].reduce((found, e) => found ?? (e.shadowRoot ? walk(e.shadowRoot) : null), null); return walk(document); }`;
const field = `(${find})('hydrogenGroupRules')`;
const problem = () => settings.evaluate(`${field}.parentElement.querySelector('[role=status]').textContent.trim()`);
async function write(text) {
  await settings.evaluate(`(() => { const area = ${field}.shadowRoot.querySelector('textarea'); area.scrollIntoView(); area.focus(); area.select(); })()`);
  await settings.send('Input.insertText', { text });
}
const leave = () => settings.evaluate(`${field}.shadowRoot.querySelector('textarea').blur()`);

check('the settings have a field for rules', await settings.evaluate(`!!${field}`), await settings.evaluate('location.href'));
await write('Docs: docs.test/team, title:invoice\nnonsense\nNews: news.test');
check('a line that is no rule is named', (await problem()).includes('line 2'), await problem());
await open('http://news.test:8765/early');
let now = await groups();
check('rules wait until the field is left', now['news.test/early'] === '', now);
await leave();
now = await groups();
check('then one matching tab is enough for a group', now['news.test/early'] === 'News', now);

await open('http://docs.test:8765/team/a');
await open('http://docs.test:8765/teams');
await open('http://a.test:8765/invoice');
await open('http://news.test:8765/invoice');
now = await groups();
check('a path rule takes that path', now['docs.test/team/a'] === 'Docs' && now['docs.test/teams'] === '', now);
check('a title rule takes the title', now['a.test/invoice'] === 'Docs', now);
check('the first matching rule wins', now['news.test/invoice'] === 'Docs', now);
for (const n of [1, 2, 3]) await open(`http://other.test:8765/${n}`);
now = await groups();
check('other sites are still grouped by site', [1, 2, 3].every((n) => now[`other.test/${n}`] === 'Other'), now);
check('and a name is used for one group only', (await ext(`(await chrome.tabGroups.query({})).map(g => g.title).sort()`)).join() === 'Docs,News,Other', now);

const tab = await ext(`(await chrome.tabs.query({})).find(t => t.url.endsWith('/invoice') && t.url.includes('a.test')).id`);
await ext(`await chrome.tabs.ungroup(${tab})`);
await ext(`await chrome.tabs.update(${tab}, {url: 'http://news.test:8765/by-hand'})`);
now = await groups();
check('a tab taken out by hand is left out', now['news.test/by-hand'] === '', now);

await settings.send('Page.reload');
await sleep(3000);
check('the rules are there when the page is opened again', (await settings.evaluate(`${field}.value`)).startsWith('Docs: docs.test/team'), await settings.evaluate(`${field}.value`));
settings.close();
console.log(failures ? `${failures} failed` : 'all grouping rule checks pass');
process.exit(failures ? 1 : 0);
