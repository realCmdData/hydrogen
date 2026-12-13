// The New Tab page's shortcuts and search box (settle.patch): the shortcuts'
// tiles lie inside their glass tile whatever its width and the page tells the
// browser where the search box is again after the page scrolls (a scroll in
// the page's shadow root never reached the listener on the document, so the
// command bar was left where the box had been).
// Usage: node settle.mjs <port> <pid> [shots-dir]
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
await sleep(2500);

// 1. The shortcuts stay inside their tile, at two widths of the window.
const inside = () => page.evaluate(`(() => {
  const tile = ${app}.querySelector('#hydrogenShortcuts').getBoundingClientRect();
  const mv = ${app}.querySelector('cr-most-visited');
  const grid = mv.shadowRoot.querySelector('#container').getBoundingClientRect();
  const tiles = [...mv.shadowRoot.querySelectorAll('.tile, a.tile')].map((e) => e.getBoundingClientRect());
  // On the Orbit's ring (orbit.mjs) the tiles reach past the invisible tile:
  // there they only have to stay in the window.
  const [left, right] = mv.hasAttribute('orbit') ? [0, innerWidth] : [tile.left, tile.right];
  const out = tiles.filter((r) => r.left < left - 1 || r.right > right + 1);
  return {tile: [left, right], grid: mv.hasAttribute('orbit') ? [left, right] : [grid.left, grid.right], tiles: tiles.length, out: out.length};
})()`);
for (const width of [1400, 900]) {
  await page.send('Emulation.setDeviceMetricsOverride',
      { width, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(1200);
  const r = await inside();
  check(`at ${width} px the shortcuts' grid lies inside their tile`,
        r.tiles > 0 && r.grid[0] >= r.tile[0] - 1 && r.grid[1] <= r.tile[1] + 1 && r.out === 0, r);
  shot(`settle-shortcuts-${width}`);
}
await page.send('Emulation.clearDeviceMetricsOverride');
await sleep(800);

// 2. A scroll of the page is reported again, with the box 16 px from the top.
await page.evaluate(`(() => {
  const handler = ${app}.host.pageHandler_;
  window.__reports = [];
  const report = handler.reportSearchBox.bind(handler);
  handler.reportSearchBox = (...args) => { window.__reports.push(args); return report(...args); };
})()`);
await page.send('Emulation.setDeviceMetricsOverride',
    { width: 1200, height: 300, deviceScaleFactor: 1, mobile: false });
await sleep(1200);
const tall = await page.evaluate(`(() => {
  const content = ${app}.querySelector('#rhsContent');
  return content.scrollHeight - content.clientHeight;
})()`);
if (tall > 40) {
  await page.evaluate(`${app}.querySelector('#rhsContent').scrollTo(0, ${Math.min(tall, 600)})`);
  await sleep(800);
  const reports = await page.evaluate(`window.__reports`);
  check('scrolling the page reports the search box again', reports.length > 0, reports);
  // What the browser was last told is where the box is now.
  const now = await page.evaluate(`(() => { const r = ${app}.querySelector('#hydrogenSearch').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`);
  const last = reports.at(-1) ?? [];
  check('and the last report is where the box is', [0, 1, 2, 3].every((i) => Math.abs(last[i] - now[i]) < 1.5), {last, now});
  shot('settle-scrolled');
} else {
  console.log('SKIP  the page is too short to scroll in this window');
}

await page.send('Emulation.clearDeviceMetricsOverride');

process.exit(failures ? 1 : 0);
