// Auto-close safety. Browser runs with --hydrogen-auto-close-seconds=40.
// Usage: node autoclose.mjs <port>
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const w = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => w.evaluate(`(async () => (${js}))()`);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const open = async (host, path, active = true) => {
  await ext(`await chrome.tabs.create({url: 'http://${host}:8765${path}', active: ${active}})`);
  await sleep(1200);
  return c.open((t) => t.type === 'page' && t.url.includes(host));
};

(await open('plain.test', '/plain', false)).close();
(await open('pinned.test', '/pinned')).close();
await ext(`await chrome.tabs.update((await chrome.tabs.query({})).find(t => t.url.includes('pinned.test')).id, {pinned: true})`);

// A tab with text typed into a form.
const form = await open('form.test', '/form.html');
await form.click('#t');
await form.send('Input.insertText', { text: 'unsaved words' });
await sleep(500);

// A tab that asks before it is left.
const unload = await open('unload.test', '/form.html');
await unload.click('#t');
await unload.evaluate(`window.onbeforeunload = (e) => { e.preventDefault(); return 'stay'; }, true`);

// A tab playing sound.
const audio = await open('audio.test', '/audio');
await audio.evaluate(`(async () => { const a = new AudioContext(); const o = a.createOscillator(); const g = a.createGain(); g.gain.value = 0.002; o.connect(g).connect(a.destination); o.start(); await a.resume(); window.a = a; return a.state; })()`);
await sleep(1500);

// Detach, so that only the page's own state protects each tab.
for (const page of [form, unload, audio]) page.close();

// The tab left showing.
(await open('shown.test', '/shown')).close();
const hosts = async () => (await ext(`(await chrome.tabs.query({})).map(t => new URL(t.url).hostname)`));
const start = await hosts();
console.log('start', start.join(' '));
await sleep(95000);
const end = await hosts();
console.log('end  ', end.join(' '));
check('an unused tab is closed', !end.includes('plain.test') && !end.includes('shop.test'), end);
check('the showing tab stays', end.includes('shown.test'), end);
check('a pinned tab stays', end.includes('pinned.test'), end);
check('a tab with typed form text stays', end.includes('form.test'), end);
check('a tab with a beforeunload handler stays', end.includes('unload.test'), end);
check('a tab playing sound stays', end.includes('audio.test'), end);
await ext(`await chrome.sessions?.restore?.()`).catch(() => {});
console.log(failures ? `${failures} failed` : 'all auto-close checks pass');
process.exit(failures ? 1 : 0);
