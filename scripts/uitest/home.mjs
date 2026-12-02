// The home screen and assistants: a new tab gives the typing to the command bar,
// "claude, …" types the question into the assistant's page and presses Enter,
// and a daily question's answer shows on the New Tab page. The profile's
// "claude" search points at the local stand-in (testsite.py /assistant, with
// --hydrogen-assistant-url), so no
// question leaves the machine. Usage: node home.mjs <port> <pid>
import { execFileSync } from 'node:child_process';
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
const win = (...args) => execFileSync('python', ['win.py', ...args]);
const barOpen = () => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'findname.ps1', pid, 'Command bar']).toString().trim() === 'shown';
const titles = async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json())
  .filter((t) => t.type === 'page').map((t) => t.title);

await sleep(2000);
await ext(`await chrome.tabs.create({url: 'chrome://newtab/'})`);
await sleep(2500);
check('a new tab opens the command bar for typing', barOpen());

win('ptype', pid, 'claude, hello there');
await sleep(500);
win('pkey', pid, 'enter');
await sleep(8000);
const sent = await titles();
check('the question was typed into the assistant and sent', sent.includes('SENT hello there'), sent);

// The daily question "00:00 claude, daily news" is due at once; the schedule
// first looks 20 seconds after the window opened.
let answer = '';
for (let i = 0; i < 30 && !answer.includes('Answer to: daily news'); i++) {
  await sleep(2000);
  await ext(`await chrome.tabs.create({url: 'chrome://newtab/'})`);
  await sleep(1500);
  const ntp = await c.open((t) => t.type === 'page' && /^(chrome|hydrogen):\/\/new-?tab/.test(t.url));
  answer = await ntp.evaluate(`document.querySelector('ntp-app')?.shadowRoot?.querySelector('#hydrogenSummaries')?.innerText || ''`);
  await ext(`await chrome.tabs.remove((await chrome.tabs.query({active: true, currentWindow: true}))[0].id)`);
}
check('the daily answer shows on the New Tab page', answer.includes('Answer to: daily news'), answer);
// Assistant pages don't take a question in a hidden tab, so its tab renders as
// if showing.
check('the daily question was asked in a tab rendered as visible',
      answer.includes('daily news (visible)'), answer);
const left = await titles();
check('the tab that asked was closed', !left.some((t) => t.startsWith('SENT daily news')), left);

// The assistant buttons show logos, and the cog opens Settings > Appearance.
await ext(`await chrome.tabs.create({url: 'chrome://newtab/'})`);
await sleep(2000);
const home = await c.open((t) => t.type === 'page' && /^(chrome|hydrogen):\/\/new-?tab/.test(t.url));
const logos = await home.evaluate(`(async () => {
  const app = document.querySelector('ntp-app').shadowRoot;
  const urls = [...app.querySelectorAll('.hydrogen-assistant-logo')].map((e) =>
      getComputedStyle(e).getPropertyValue('--hydrogen-logo').match(/url\\("?([^")]*)"?\\)/)?.[1]);
  const loads = (url) => new Promise((done) => {
    const image = new Image();
    image.onload = () => done(true);
    image.onerror = () => done(false);
    image.src = url;
  });
  return {urls, loaded: (await Promise.all(urls.map(loads))).filter(Boolean).length};
})()`);
check('each assistant button has a logo that loads',
      logos.urls.length > 0 && logos.loaded === logos.urls.length, logos);
await home.evaluate(`document.querySelector('ntp-app').shadowRoot.querySelector('#hydrogenSettings').click()`);
await sleep(2500);
const pages = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).map((t) => t.url);
check('the cog opens Settings > Appearance', pages.some((u) => /\/\/settings\/appearance/.test(u)), pages);

process.exit(failures ? 1 : 0);
