// Settings > Appearance > Home screen (canvas.patch): the shortcut toggles, the
// background rows and the daily-question builder, which writes lines such as
// "08:00 gemini+claude, question" to hydrogen.home.summaries.
// Usage: node settingsui.mjs <port> <pid> [shots-dir]
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, shots] = process.argv;
const c = await connect(+port);
const shot = (name) => shots && execFileSync('python', ['win.py', 'shot', pid, `${shots}/${name}.png`]);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};

// A chrome:// address on the command line opens the New Tab page instead.
await fetch(`http://127.0.0.1:${port}/json/new?chrome://settings/appearance`, { method: 'PUT' });
await sleep(1500);
const page = await c.open((t) => t.type === 'page' && t.url.startsWith('chrome://settings'));
await sleep(1500);
// The appearance page, found through the shadow roots.
const find = `(() => {
  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.localName === 'settings-appearance-page') return el;
      if (el.shadowRoot) { const f = walk(el.shadowRoot); if (f) return f; }
    }
    return null;
  };
  return walk(document);
})()`;
const ap = `${find}.shadowRoot`;
const summaries = () => page.evaluate(`new Promise((ok) => chrome.settingsPrivate.getPref('hydrogen.home.summaries', (p) => ok(p.value)))`);

const toggles = await page.evaluate(`[...${ap}.querySelectorAll('settings-toggle-button')].map(t => t.label)`);
check('the page shows both shortcut toggles',
      toggles.includes('Your shortcuts') && toggles.includes('Suggested shortcuts'), toggles);
check('the remove buttons have an icon', await page.evaluate(`(() => {
  const icon = ${ap}.querySelector('.hydrogen-pick cr-icon-button')?.shadowRoot.querySelector('cr-icon');
  return !!icon && icon.shadowRoot.querySelector('svg') !== null;
})()`));
await page.evaluate(`[...${ap}.querySelectorAll('settings-toggle-button')].find(t => t.label === 'Shortcuts').scrollIntoView({block: 'start'})`);
await sleep(400);
shot('settings-home');
const rows = await page.evaluate(`${ap}.querySelectorAll('#hydrogenQuestions .hydrogen-question').length`);
check('the existing question shows as one row', rows === 1, rows);
const picks = await page.evaluate(`[...${ap}.querySelectorAll('#hydrogenQuestions .hydrogen-question md-select, #hydrogenQuestions .hydrogen-question select')].map(s => s.value)`);
check('with one dropdown per assistant', JSON.stringify(picks) === '["gemini","claude"]', picks);
await page.evaluate(`${ap}.querySelector('#hydrogenQuestions').scrollIntoView({block: 'center'})`);
await sleep(400);
shot('settings-questions');

// Add a question, set its time and text, and check the pref.
await page.evaluate(`[...${ap}.querySelectorAll('#hydrogenQuestions cr-button')].find(b => b.textContent.includes('Add a question')).click()`);
await sleep(300);
await page.evaluate(`(() => {
  const row = [...${ap}.querySelectorAll('#hydrogenQuestions .hydrogen-question')].at(-1);
  const time = row.querySelector('input[type=time]');
  time.value = '18:30';
  time.dispatchEvent(new Event('change', {bubbles: true}));
  const text = [...row.querySelectorAll('input')].find(i => i.type !== 'time');
  text.value = 'What happened in sport today?';
  text.dispatchEvent(new Event('change', {bubbles: true}));
})()`);
await sleep(500);
const after = await summaries();
check('a new question is saved as its own line', /^18:30 \w+(\+\w+)*, What happened in sport today\?$/m.test(after), after);
check('the first question is unchanged', after.split('\n')[0] === "08:00 gemini+claude, summarise today's tech news in 100 words or less.", after);
await page.evaluate(`${ap}.querySelector('#hydrogenQuestions').scrollIntoView({block: 'center'})`);
await sleep(300);
shot('settings-added');

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
