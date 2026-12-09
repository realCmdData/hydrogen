// The home screen's arrangement (canvas.patch): parts move, scale and hide
// while arranging, the layout is saved and survives a reload, and the command
// bar then opens over the moved search box. Also the daily answer cards stay
// centred, one or several.
// Usage: node canvas.mjs <port> <pid> [shots-dir]
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, shots] = process.argv;
const c = await connect(+port);
const win = (...args) => execFileSync('python', ['win.py', ...args]).toString();
const shot = (name) => shots && win('shot', pid, `${shots}/${name}.png`);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};

const page = await c.open((t) => t.type === 'page' && t.url.startsWith('chrome://new'));
const app = `document.querySelector('ntp-app').shadowRoot`;
const rect = (selector) => page.evaluate(`(() => {
  const r = ${app}.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
  return {x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2};
})()`);
const mouse = async (type, x, y) => page.send('Input.dispatchMouseEvent',
  { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
const drag = async (x1, y1, x2, y2) => {
  await mouse('mousePressed', x1, y1);
  for (let i = 1; i <= 10; i++) {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1 + (x2 - x1) * i / 10, y: y1 + (y2 - y1) * i / 10, button: 'left', buttons: 1 });
  }
  await mouse('mouseReleased', x2, y2);
};
const tap = async (selector) => {
  const r = await rect(selector);
  await mouse('mousePressed', r.cx, r.y + r.h / 2);
  await mouse('mouseReleased', r.cx, r.y + r.h / 2);
};

await sleep(1500);
const width = await page.evaluate(`${app}.querySelector('#rhsContent').clientWidth`);
const cards = await page.evaluate(`[...${app}.querySelectorAll('.hydrogen-summary')].map(a => {
  const r = a.getBoundingClientRect(); return r.x + r.width / 2; })`);
check('the cards are centred', cards.length && cards.every((x) => Math.abs(x - width / 2) < 2), { cards, width });
const cited = await page.evaluate(`${app}.querySelector('[data-assistant="claude"] p')?.innerText || ''`);
check('a citation chip left in an answer is not shown',
      !cited.includes('bytebrief') && !cited.includes('') && cited.endsWith('record number of flaws.'), cited);

await tap('#hydrogenArrange');
await sleep(400);
check('arranging shows a frame per part',
      await page.evaluate(`${app}.querySelectorAll('.hydrogen-frame').length`) >= 5);
shot('arrange');

// Clock: 200 pixels away from the page's middle (where it would snap);
// search box: wider, then 100 pixels down (widened first, as the tiles below
// would take a drag on its corner); greeting hidden.
const clock = await rect('[data-frame="clock"]');
const dx = clock.cx < width / 2 ? -200 : 200;
await drag(clock.cx, clock.y + 20, clock.cx + dx, clock.y + 20);
const clockAfter = await rect('#hydrogenClock');
check('the clock follows the pointer', Math.abs(clockAfter.cx - (clock.cx + dx)) < 3, { clock, clockAfter });
const search = await rect('[data-frame="search"]');
await drag(search.x + search.w - 4, search.y + search.h - 4, search.x + search.w + 96, search.y + search.h - 4);
const widened = await rect('[data-frame="search"]');
await drag(widened.cx, widened.y + 30, widened.cx, widened.y + 130);
const searchAfter = await rect('#hydrogenSearch');
check('the search box moved down and widened',
      Math.abs(searchAfter.y - (search.y + 8 + 100)) < 3 && searchAfter.w > search.w, { search, searchAfter });
await tap('[data-frame="greeting"] .hydrogen-frame-hide');
shot('arranged');
await tap('.hydrogen-edit-action[data-primary]');
await sleep(500);
const saved = await page.evaluate(`(async () => {
  const layout = JSON.parse(document.querySelector('ntp-app').hydrogenLayout_ ? JSON.stringify(document.querySelector('ntp-app').hydrogenLayout_) : 'null');
  return layout;
})()`);
check('the greeting is hidden', saved?.greeting?.hide === true, saved);
check('the greeting no longer shows',
      await page.evaluate(`getComputedStyle(${app}.querySelector('[data-part="greeting"]')).display`) === 'none');

// After a reload the layout comes from the pref.
await page.send('Page.reload');
await sleep(2500);
const page2 = await c.open((t) => t.type === 'page' && t.url.startsWith('chrome://new'));
const again = await page2.evaluate(`(() => {
  const r = ${app}.querySelector('#hydrogenSearch').getBoundingClientRect();
  return {y: r.y, w: r.width, placed: ${app}.querySelector('#rhsContent').hasAttribute('data-placed')};
})()`);
check('the layout survives a reload',
      again.placed && Math.abs(again.y - searchAfter.y) < 3 && Math.abs(again.w - searchAfter.w) < 3, { again, searchAfter });
shot('reloaded');

// Reset puts back the standard column.
await page2.evaluate(`${app}.querySelector('#hydrogenArrange').click()`);
await sleep(300);
await page2.evaluate(`${app}.querySelector('.hydrogen-edit-action').click()`);
await sleep(300);
check('Reset returns to the standard column',
      !(await page2.evaluate(`${app}.querySelector('#rhsContent').hasAttribute('data-placed')`)));

console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
