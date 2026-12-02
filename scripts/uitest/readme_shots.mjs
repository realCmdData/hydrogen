// Takes the README's pictures: docs/essentials.png, docs/assistant.png and
// docs/daily-answers.png. Start the browser in dark mode, with sample daily
// answers and no assistant reachable, then run this from scripts/uitest:
//   python testsite.py 8765 &
//   python win.py start shots "$(node readme_shots.mjs prefs)" --force-dark-mode \
//     "--host-resolver-rules=MAP *.test 127.0.0.1,MAP claude.ai ~NOTFOUND,MAP chatgpt.com ~NOTFOUND,MAP gemini.google.com ~NOTFOUND" \
//     "--load-extension=$(cygpath -w "$PWD/ext")" about:blank
//   node readme_shots.mjs <port> <pid>
// The Essentials are real sites, loaded signed out, for their icons.
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const QUESTION = 'one small idea to make today better';
if (process.argv[2] === 'prefs') {
  const asked = new Date();
  asked.setHours(8, 1, 0, 0);
  const answer = (text, url) => ({ time: asked.getTime() / 1000, text, url, pending: false });
  console.log(JSON.stringify({ hydrogen: { home: {
    summaries: `08:00 claude+gemini+chatgpt, ${QUESTION}`,
    summary_results: {
      [`08:00 claude, ${QUESTION}`]: answer('Try a single-tasking block: pick one task, close every other tab and set a 25-minute timer. When it rings, write one line about what you finished and what comes next. Small, visible progress tends to carry the rest of the day.', 'https://claude.ai/'),
      [`08:00 gemini, ${QUESTION}`]: answer('Cook one new dish from what is already in your kitchen. Pick a staple you always buy, look up a cuisine you rarely eat, and combine them. It costs nothing extra and turns an ordinary evening into a small experiment.', 'https://gemini.google.com/'),
      [`08:00 chatgpt, ${QUESTION}`]: answer('Take a 15-minute walk without your phone, ideally before lunch. Daylight and a short break from screens help focus in the afternoon, and you will probably come back with an idea you did not have at your desk.', 'https://chatgpt.com/'),
    },
  } } }));
  process.exit(0);
}

const [, , port, pid] = process.argv;
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
const ext = (js) => worker.evaluate(`(async () => (${js}))()`);
const win = (...args) => execFileSync('python', ['win.py', ...args]).toString();
const ps = (script, name) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, pid, name]).toString().trim();
const tabView = (title) => ps('controls.ps1', title).split(/\r?\n/).filter((l) => l !== 'absent')
  .map((line) => {
    const [rect, , kind] = line.split('|');
    const [x, y, width, height] = rect.split(' ').map(Number);
    return { x, y, width, height, kind };
  }).find((v) => v.kind.includes('Tab'));
const at = (view) => {
  const [left, top] = win('list', pid).match(/-?\d+/g).map(Number);
  return [String(Math.round(view.x + view.width / 2 - left)), String(Math.round(view.y + view.height / 2 - top))];
};

await sleep(2000);
const sites = ['https://calendar.google.com/', 'https://mail.google.com/', 'https://github.com/',
  'https://www.youtube.com/', 'https://web.whatsapp.com/', 'https://www.notion.so/', 'https://open.spotify.com/'];
const first = (await ext(`(await chrome.tabs.query({})).map(t => t.id)`))[0];
const ids = [];
for (const url of sites) {
  ids.push(await ext(`(await chrome.tabs.create({url: '${url}', active: false})).id`));
}
await sleep(8000);
for (const id of ids) {
  await ext(`await chrome.tabs.update(${id}, {pinned: true})`);
  await sleep(400);
}
await sleep(1500);
// Calendar as a large tile.
const title = await ext(`(await chrome.tabs.get(${ids[0]})).title`);
win('pclick', pid, ...at(tabView(title.slice(0, 12))), 'right');
ps('menuitem.ps1', 'Make tile 2×2');
await sleep(1500);

await ext(`await chrome.tabs.update(${first}, {url: 'chrome://newtab/', active: true})`);
await sleep(4000);
win('shot', pid, '../../docs/daily-answers.png');

// An Essential open, then the command bar over it with a question.
await ext(`await chrome.tabs.update(${ids[2]}, {active: true})`);
await sleep(3000);
win('shot', pid, '../../docs/essentials.png');
win('pkey', pid, 'ctrl+t');
await sleep(1000);
win('ptype', pid, 'claude, explain HTTP/3 in two short paragraphs');
await sleep(1500);
win('shot', pid, '../../docs/assistant.png');
win('pkey', pid, 'escape');
console.log('done');
