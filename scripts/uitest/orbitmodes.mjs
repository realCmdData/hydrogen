// The Orbit New Tab page in the modes orbit.mjs doesn't cover. The browser is
// started on about:blank with the mode's switches; the test opens the page in a
// new tab and leaves pictures in the folder.
// Usage: node orbitmodes.mjs <port> <pid> <mode> <folder>
//   motion   (no switches)                    the intro plays, the comet moves
//   reduced  --force-prefers-reduced-motion   no intro, nothing moves, tiles fade
//   contrast --force-high-contrast            no backdrop, system colours
//   picture  a home background picture        no backdrop under the picture
//   nowebgl  --disable-3d-apis                no backdrop, no error, the ring stays
//   drag     custom links                     a shortcut dragged along the ring
import { execFile, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, mode, folder] = process.argv;
const c = await connect(+port);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${mode}: ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
// Mean brightness (0–255) of a rectangle of each picture, in CSS pixels.
const mean = (scale, rect, ...files) => JSON.parse(execFileSync('python', ['-c', `
import sys, json
from PIL import Image, ImageStat
s = float(sys.argv[1]); x, y, w, h = map(float, sys.argv[2].split(','))
box = tuple(round(v * s) for v in (x, y, x + w, y + h))
print(json.dumps([ImageStat.Stat(Image.open(f).convert('L').crop(box)).mean[0] for f in sys.argv[3:]]))
`, String(scale), rect.join(), ...files]).toString());

await sleep(2000);
const blank = await c.open((t) => t.type === 'page');
const { targetId } = await blank.send('Target.createTarget', { url: 'about:blank' });
const page = await c.open((t) => t.id === targetId);
const errors = [];
await page.send('Runtime.enable');
// cdp.mjs keeps no events: watch for page errors from inside the page instead.
await page.send('Page.enable');
await page.send('Page.addScriptToEvaluateOnNewDocument', {
  // Also what the backdrop gives its shader each frame: the intro's progress
  // and the clock that moves the comet.
  source: `window.__errors = []; addEventListener('error', (e) => __errors.push(String(e.message)));
           addEventListener('unhandledrejection', (e) => __errors.push(String(e.reason)));
           window.__intro = []; window.__time = []; window.__drag = [];
           for (const n of ['dragstart', 'dragenter', 'dragover', 'drop', 'dragend'])
             document.addEventListener(n, (e) => __drag.push(n + ' ' + Math.round(e.clientX) + ',' + Math.round(e.clientY)), true);
           const G = WebGL2RenderingContext.prototype, find = G.getUniformLocation, set = G.uniform1f;
           G.getUniformLocation = function(p, n) { const l = find.call(this, p, n); if (l) l.__name = n; return l; };
           G.uniform1f = function(l, v) {
             if (l?.__name === 'uIntro') __intro.push([performance.now(), v]);
             if (l?.__name === 'uTime') __time.push(v);
             return set.call(this, l, v);
           };`,
});
await page.send('Page.navigate', { url: 'chrome://newtab/' });
const app = `document.querySelector('ntp-app').shadowRoot`;
const shot = async (name) => {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
  const file = `${folder}/orbit-${mode}-${name}.png`;
  writeFileSync(file, Buffer.from(data, 'base64'));
  return file;
};

// The first picture as soon as the backdrop has its size, for the intro.
let first = null;
for (let i = 0; i < 100 && !first; i++) {
  const ready = await page.evaluate(`!!document.querySelector('ntp-app')?.shadowRoot?.querySelector('#hydrogenOrbit')?.offsetWidth`).catch(() => false);
  if (ready) first = await shot('first');
  else await sleep(30);
}
await sleep(2500);
const facts = () => page.evaluate(`(() => {
  const root = ${app};
  const canvas = root.querySelector('#hydrogenDither');
  const orbit = root.querySelector('#hydrogenOrbit').getBoundingClientRect();
  const mv = root.querySelector('cr-most-visited');
  const tiles = [...mv.shadowRoot.querySelectorAll('.tile:not([hidden])')];
  const icon = (t) => { const r = t.querySelector('.tile-icon').getBoundingClientRect(); return {x: r.x + r.width / 2, y: r.y + r.height / 2}; };
  return {
    scale: devicePixelRatio,
    orbit: {left: orbit.left, top: orbit.top, width: orbit.width, x: orbit.x + orbit.width / 2, y: orbit.y + orbit.height / 2, r: orbit.width * 0.45},
    ring: getComputedStyle(root.querySelector('#hydrogenOrbit'), '::before').borderTopStyle,
    aurora: getComputedStyle(root.querySelector('.hydrogen-aurora')).display,
    canvas: [canvas.clientWidth, canvas.clientHeight],
    dither: !!document.querySelector('ntp-app').hydrogenDither_,
    webgl2: !!document.createElement('canvas').getContext('webgl2'),
    forced: matchMedia('(forced-colors: active)').matches,
    still: matchMedia('(prefers-reduced-motion: reduce)').matches,
    clock: getComputedStyle(root.querySelector('#hydrogenClock')).color,
    tileAnimation: tiles[0] && getComputedStyle(tiles[0]).animationName,
    titles: tiles.map((t) => t.querySelector('.tile-title')?.textContent.trim()),
    icons: tiles.map(icon),
    inline: tiles.map((t) => t.getAttribute('style') || ''),
    errors: window.__errors,
    intro: window.__intro,
    time: [...new Set(window.__time)].length,
  };
})()`);
const f = await facts();
const later = await shot('later');
await sleep(1500);
const last = await shot('last');
// Beside the ring, left of it at its middle: the glow and the ring's light.
const beside = [Math.max(0, f.orbit.left - 140), f.orbit.y - 60, 120, 120];
const [a, b, z] = mean(f.scale, beside, first, later, last);
const onRing = (icons) => icons.map((p) => Math.abs(Math.hypot(p.x - f.orbit.x, p.y - f.orbit.y) - f.orbit.r));

check('no error on the page', f.errors.length === 0, f.errors);
// When the intro's progress, from the first frame, passes a value; null if never.
const at = (v) => { const i = f.intro.findIndex(([, p]) => p >= v); return i < 0 ? null : (f.intro[i][0] - f.intro[0][0]) / 1000; };
if (mode === 'motion') {
  const p = f.intro.map(([, v]) => v);
  check('the intro starts dark and only grows', p.length > 5 && p[0] < 0.1 && p.every((v, i) => !i || v >= p[i - 1]), p.slice(0, 8));
  check('most of it by 0.4–1.2 s, all of it by 2.5 s', at(0.9) > 0.4 && at(0.9) < 1.2 && at(1) !== null && at(1) < 2.5, { '90%': at(0.9), '100%': at(1) });
  check('then the comet keeps moving', f.time > 10, f.time);
}
if (mode === 'reduced') {
  check('reduced motion is on', f.still, f);
  check('no intro: every frame fully there', f.intro.length > 0 && f.intro.every(([, v]) => v === 1), f.intro.slice(0, 5));
  check('the comet stands still', f.time === 1, f.time);
  const same = execFileSync('python', ['-c', `
import sys
from PIL import Image, ImageChops
s = float(sys.argv[3]); x, y, w, h = map(float, sys.argv[4].split(','))
box = tuple(round(v * s) for v in (x, y, x + w, y + h))
d = ImageChops.difference(Image.open(sys.argv[1]).convert('RGB').crop(box), Image.open(sys.argv[2]).convert('RGB').crop(box))
print(d.getbbox() is None)
`, later, last, String(f.scale), [0, 0, f.orbit.left - 20, f.orbit.y + f.orbit.r].join()]).toString().trim();
  check('nothing in the backdrop moves', same === 'True', same);
  check('the shortcuts only fade in', f.tileAnimation === 'orbit-fade-in', f.tileAnimation);
}
if (mode === 'contrast') {
  check('forced colours are on', f.forced, f);
  check('no backdrop', f.aurora === 'none', f.aurora);
  check('the ring stays', f.ring === 'dashed', f.ring);
}
if (mode === 'picture') {
  check('no backdrop under the picture', f.aurora === 'none' && f.canvas[0] === 0, f);
  check('the ring and the shortcuts stay', f.ring === 'dashed' && f.icons.length > 0 && onRing(f.icons).every((d) => d < 2), f);
}
if (mode === 'nowebgl') {
  check('no WebGL2', !f.webgl2, f);
  check('no backdrop object, the page\'s colour instead', !f.dither, f);
  check('the ring and the shortcuts stay', f.ring === 'dashed' && f.icons.length > 0 && onRing(f.icons).every((d) => d < 2), f);
}
if (mode === 'drag') {
  // Through DevTools: posted input can't drive the system's drag loop, which
  // follows the real pointer. The page's own drag handlers still run.
  const from = f.icons[0], to = f.icons[2];
  const mouse = (type, p, buttons) => page.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons, clickCount: 1 });
  await page.send('Input.setInterceptDrags', { enabled: true });
  const intercepted = page.once('Input.dragIntercepted');
  await mouse('mouseMoved', from, 0);
  await mouse('mousePressed', from, 1);
  for (let i = 1; i <= 5; i++) await mouse('mouseMoved', { x: from.x + i * 3, y: from.y + i * 3 }, 1);
  const got = await Promise.race([intercepted, sleep(3000).then(() => null)]);
  check('a drag starts from a shortcut on the ring', !!got, got);
  let held = null;
  if (got) {
    const data = got.data;
    await page.send('Input.dispatchDragEvent', { type: 'dragEnter', x: from.x, y: from.y, data });
    for (let i = 1; i <= 20; i++) {
      const p = { x: from.x + (to.x - from.x) * i / 20, y: from.y + (to.y - from.y) * i / 20 };
      await page.send('Input.dispatchDragEvent', { type: 'dragOver', ...p, data });
      await sleep(20);
    }
    await sleep(300);
    held = await page.evaluate(`(() => {
      const t = ${app}.querySelector('cr-most-visited').shadowRoot.querySelector('.tile.dragging');
      if (!t) return null;
      const r = t.querySelector('.tile-icon').getBoundingClientRect();
      return {x: r.x + r.width / 2, y: r.y + r.height / 2};
    })()`);
    await shot('held');
    await page.send('Input.dispatchDragEvent', { type: 'drop', x: to.x, y: to.y, data });
  }
  await mouse('mouseReleased', to, 0);
  await sleep(1200);
  // Against the last place the page was told of: drag-overs sent while one is
  // still on its way are dropped, which a real pointer makes up for.
  const told = await page.evaluate(`__drag.filter((d) => d.startsWith('dragover')).pop()?.split(' ')[1].split(',').map(Number)`);
  check('the held shortcut follows the pointer', !!held && !!told && Math.hypot(held.x - told[0], held.y - told[1]) < 3, { held, told });
  check('and the page is told of the drop', await page.evaluate(`__drag.some((d) => d.startsWith('drop'))`), await page.evaluate('__drag.slice(-3)'));
  const g = await facts();
  const want = [f.titles[1], f.titles[2], f.titles[0], ...f.titles.slice(3)];
  check('dropped two places on, the others moved up', g.titles.join() === want.join(), { was: f.titles, now: g.titles });
  check('every shortcut back on the ring, evenly', onRing(g.icons).every((d) => d < 2) && g.inline.every((s) => !/left|top|position/.test(s)), g);
  await page.evaluate('location.reload()').catch(() => {});
  await sleep(3500);
  const h = await facts();
  check('the new order is kept', h.titles.join() === want.join(), h.titles);
  await shot('after');
}
process.exit(failures ? 1 : 0);
