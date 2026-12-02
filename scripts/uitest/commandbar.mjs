// The command bar (Ctrl+T), driven by keys and clicks posted to the window.
// The profile starts with two tabs: IDLE (active) and SITE. Assistants must not
// resolve (see regress.sh), so no question leaves the machine.
// Usage: node commandbar.mjs <port> <pid> [screenshot-folder]
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, shots] = process.argv;
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({currentWindow: true})).map(t => ({id: t.id, url: t.pendingUrl || t.url, pinned: t.pinned, active: t.active, split: t.splitViewId ?? -1}))`);
const active = async () => (await tabs()).find((t) => t.active);
const IDLE = 'http://idle.test:8765/idle';
const SITE = 'http://shop.test:8765/links.html';
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};

const win = (...args) => execFileSync('python', ['win.py', ...args]);
const key = async (combo) => { win('pkey', pid, combo); await sleep(300); };
const type = async (text) => { win('ptype', pid, text); await sleep(700); };
// Whether the bar is open: it's the only thing that takes the typing, so ask
// the accessibility tree for its focused field.
const barOpen = () => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'findname.ps1', pid, 'Command bar']).toString().trim() === 'shown';
const shot = (name) => { if (shots) win('shot', pid, `${shots}/${name}.png`); };
async function ask(text, combo = 'enter') {
  await key('ctrl+t');
  await type(text);
  await key(combo);
  await sleep(1500);
}

await sleep(2000);
const start = await tabs();
check('the profile starts with the two tabs', start.length === 2 && start[0].url === IDLE && start[0].active, start);

await key('ctrl+t');
// The window's first bar is made on first use, which can take longer.
await sleep(700);
check('Ctrl+T opens the bar', barOpen(), null);
check('without opening a tab', (await tabs()).length === 2, await tabs());
shot('bar-empty');
await key('esc');
await sleep(500);
check('Escape closes it', !barOpen(), null);

await key('ctrl+t');
await key('ctrl+t');
await sleep(500);
check('Ctrl+T closes it again', !barOpen() && (await tabs()).length === 2, await tabs());

await key('ctrl+t');
win('pclick', pid, '900', '700');
await sleep(700);
check('a click on the page closes it', !barOpen(), null);

await key('ctrl+t');
await key('enter');
await sleep(800);
check('Enter on the empty bar switches to the last tab', (await active()).url === SITE && (await tabs()).length === 2, await tabs());

await ask('http://other.test:8765/typed');
let now = await tabs();
check('an address opens in a new tab', now.length === 3 && (await active()).url === 'http://other.test:8765/typed', now);

await ask('idle.test:8765/idle');
now = await tabs();
check('the address of an open page opens it or switches to it', (await active()).url === IDLE, now);

await key('ctrl+t');
await type('duplicate');
shot('bar-command');
await key('down');
await key('enter');
await sleep(1500);
const before = now.length;
now = await tabs();
check('a browser command runs', now.length === before + 1, now);
await ext(`await chrome.tabs.remove(${(await active()).id})`);
await sleep(500);

await ext(`await chrome.tabs.update(${(await tabs())[0].id}, {active: true})`);
await sleep(500);
const count = (await tabs()).length;
await key('ctrl+t');
await type('claude, hello there');
shot('bar-assistant');
await key('enter');
await sleep(1500);
now = await tabs();
check('a question for an assistant opens its site in a new tab', now.length === count + 1 && (await active()).url === 'https://claude.ai/new?q=hello+there', await active());
await ext(`await chrome.tabs.remove(${(await active()).id})`);
await sleep(500);

await ext(`await chrome.tabs.update(${(await tabs())[0].id}, {active: true})`);
await sleep(500);
const page = (await active()).id;
await ask('chatgpt beside please', 'alt+enter');
now = await tabs();
const asked = now.find((t) => t.url.startsWith('https://chatgpt.com/?q=beside+please'));
const kept = now.find((t) => t.id === page);
check('Alt+Enter opens it beside the page', !!asked && asked.split !== -1 && asked.split === kept.split, { asked, kept });
shot('bar-split');

await ask('claude, in the split', 'alt+enter');
const after = await tabs();
check('in a split it takes the other side', after.length === now.length && after.some((t) => t.url === 'https://claude.ai/new?q=in+the+split' && t.split === kept.split), after);

// An assistant kept as an Essential opens in its tile.
for (const t of after) if (t.split !== -1) await ext(`await chrome.tabs.remove(${t.id})`);
await sleep(500);
const tile = await ext(`(await chrome.tabs.create({url: 'https://claude.ai/', active: false})).id`);
await sleep(1000);
await ext(`await chrome.tabs.update(${tile}, {pinned: true})`);
await sleep(1000);
const tiles = (await tabs()).length;
await ask('claude, from the tile');
now = await tabs();
check('an assistant pinned as an Essential answers in its tile', now.length === tiles && (await active()).pinned && (await active()).url === 'https://claude.ai/new?q=from+the+tile', now);

console.log(failures ? `${failures} failed` : 'all command bar checks pass');
process.exit(failures ? 1 : 0);
