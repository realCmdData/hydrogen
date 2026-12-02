// Fixes of 2026-12-02 (lumen.patch):
// - an assistant on the same domain as an Essential (gemini.google.com beside
//   tasks.google.com) opens in a new tab, not in the Essential; an assistant
//   kept as an Essential of its own still answers in its tile;
// - "claude+gemini, …" gives a daily answer card per assistant, in its colours;
// - a playing video in an Essential goes to picture-in-picture on a tab switch.
// The "claude" search points at testsite.py /assistant on ai.shop.test, the
// same domain as the mail.shop.test Essential. Needs testsite.py's https port
// (8766) and --ignore-certificate-errors --autoplay-policy=no-user-gesture-required.
// Usage: node lumen.mjs <port> <pid>
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid] = process.argv;
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const tabs = () => ext(`(await chrome.tabs.query({})).map(t => ({id: t.id, url: t.url, title: t.title, pinned: t.pinned, active: t.active}))`);
const win = (...args) => execFileSync('python', ['win.py', ...args]);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const ask = async (text) => {
  win('pkey', pid, 'ctrl+t');
  await sleep(800);
  win('ptype', pid, text);
  await sleep(600);
  win('pkey', pid, 'enter');
  await sleep(5000);
};

await sleep(2000);
// An Essential at mail.shop.test, and an ordinary page to ask from.
const mail = (await tabs())[0];
await ext(`await chrome.tabs.update(${mail.id}, {pinned: true})`);
const page = await ext(`(await chrome.tabs.create({url: 'http://idle.test:8765/idle'})).id`);
await sleep(2000);

await ask('claude, hello');
let now = await tabs();
check('an assistant of the same domain leaves the Essential alone',
      now.find((t) => t.id === mail.id).url.includes('mail.shop.test'), now);
check('and opens in a tab of its own',
      now.some((t) => !t.pinned && new URL(t.url).hostname === 'ai.shop.test'), now);

// An assistant kept as an Essential still answers in its tile.
for (const t of now) {
  if (!t.pinned && t.id !== page) await ext(`await chrome.tabs.remove(${t.id})`);
}
const tile = await ext(`(await chrome.tabs.create({url: 'http://ai.shop.test:8765/assistant', active: false})).id`);
await sleep(1500);
await ext(`await chrome.tabs.update(${tile}, {pinned: true})`);
await ext(`await chrome.tabs.update(${page}, {active: true})`);
await sleep(1000);
const before = (await tabs()).length;
await ask('claude, again');
now = await tabs();
check('an assistant kept as an Essential answers in its tile',
      now.length === before && now.find((t) => t.id === tile).title === 'SENT again', now);

// Daily answers: a card per assistant of "23:59 claude+gemini, daily news".
await ext(`await chrome.tabs.create({url: 'chrome://newtab/'})`);
await sleep(2500);
const ntp = await c.open((t) => t.type === 'page' && /^(chrome|hydrogen):\/\/new-?tab/.test(t.url));
const cards = await ntp.evaluate(`[...document.querySelector('ntp-app').shadowRoot
    .querySelectorAll('.hydrogen-summary')].map(card => ({
      assistant: card.dataset.assistant,
      brand: getComputedStyle(card).getPropertyValue('--brand').trim(),
      at: card.querySelector('.hydrogen-summary-at')?.innerText.trim(),
      name: card.querySelector('.hydrogen-summary-name')?.innerText.trim()}))`);
check('a card per assistant joined with +',
      cards.map((x) => x.assistant).join() === 'claude,gemini', cards);
check('each card in its assistant\'s colour, with its name and time',
      cards.length === 2 && cards[0].brand !== cards[1].brand &&
      cards.every((x) => /11:59|23:59/.test(x.at)) && cards[1].name === 'Gemini', cards);
ntp.close();
await ext(`await chrome.tabs.remove((await chrome.tabs.query({active: true, currentWindow: true}))[0].id)`);

// Picture-in-picture: a playing video in an Essential, on a tab switch.
const inPip = async (url) => {
  const target = await c.open((t) => t.type === 'page' && t.url === url);
  const playing = await target.evaluate(`!document.getElementById('v').paused`);
  await ext(`await chrome.tabs.update(${page}, {active: true})`);
  let pip = false;
  for (let i = 0; i < 10 && !pip; i++) {
    await sleep(500);
    pip = await target.evaluate('!!document.pictureInPictureElement');
  }
  target.close();
  return { playing, pip };
};
const VIDEO = 'https://video.test:8766/video.html';
const video = await ext(`(await chrome.tabs.create({url: '${VIDEO}'})).id`);
await sleep(1500);
await ext(`await chrome.tabs.update(${video}, {pinned: true})`);
await sleep(3000);
const pinned = await inPip(VIDEO);
check('a playing video in an Essential goes to picture-in-picture', pinned.playing && pinned.pip, pinned);

// For comparison: Chromium's own rule for ordinary tabs (a site needs high
// media engagement) is left as it is.
await ext(`await chrome.tabs.update(${video}, {active: true})`);
await sleep(1500);
await ext(`await chrome.tabs.remove(${video})`);
const OTHER = 'https://clip.test:8766/video.html';
await ext(`await chrome.tabs.create({url: '${OTHER}'})`);
await sleep(4000);
const ordinary = await inPip(OTHER);
console.log(`INFO  an ordinary tab of a new site: ${JSON.stringify(ordinary)}`);

process.exit(failures ? 1 : 0);
