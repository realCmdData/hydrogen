// The New Tab page's Orbit: the search box drawn as the command bar draws its
// box (so the bar opening over it changes nothing to see), the shortcuts evenly
// round the orbit, and the dithered backdrop drawn by WebGL2.
// Usage: node orbit.mjs <port> <pid> [screenshot-folder], the browser started
// on about:blank: the test opens the New Tab page in a new tab, as a person
// would, so that the command bar opens over it. (A new profile's very first
// New Tab page can come before its assistants are added, and say other words.)
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, shots = process.env.TEMP] = process.argv;
const c = await connect(+port);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const win = (...args) => execFileSync('python', ['win.py', ...args]).toString();
const controls = (name) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'controls.ps1', pid, name])
  .toString().trim().split(/\r?\n/).filter((l) => l !== 'absent').map((line) => {
    const [x, y, width, height] = line.split('|')[0].split(' ').map(Number);
    return { x, y, width, height };
  });

await sleep(3000);
const blank = await c.open((t) => t.type === 'page');
const { targetId } = await blank.send('Target.createTarget', { url: 'chrome://newtab/' });
await sleep(3000);
const page = await c.open((t) => t.id === targetId);
const app = `document.querySelector('ntp-app').shadowRoot`;
const facts = await page.evaluate(`(() => {
  const root = ${app};
  const box = getComputedStyle(root.querySelector('#hydrogenSearch'));
  const orbit = root.querySelector('#hydrogenOrbit').getBoundingClientRect();
  const mv = root.querySelector('cr-most-visited');
  const icons = [...mv.shadowRoot.querySelectorAll('.tile:not([hidden]) .tile-icon')].map((i) => i.getBoundingClientRect());
  const canvas = root.querySelector('#hydrogenDither');
  return {
    box: [box.height, box.borderTopLeftRadius, box.borderTopWidth, box.backdropFilter],
    orbit: {x: orbit.x + orbit.width / 2, y: orbit.y + orbit.height / 2, r: orbit.width * 0.45},
    icons: icons.map((r) => ({x: r.x + r.width / 2, y: r.y + r.height / 2})),
    gl: !!canvas.getContext('webgl2'),
    canvas: [canvas.width, canvas.height, Math.round(canvas.clientWidth * devicePixelRatio), Math.round(canvas.clientHeight * devicePixelRatio)],
    scale: devicePixelRatio,
  };
})()`);

check('the search box is the command bar\'s box: 68 high, radius 16, a 1-pixel edge, blurred',
  facts.box.join() === '68px,16px,1px,blur(30px)', facts.box);
const { orbit, icons } = facts;
const off = icons.map((p) => Math.abs(Math.hypot(p.x - orbit.x, p.y - orbit.y) - orbit.r));
check('every shortcut sits on the orbit', icons.length > 0 && off.every((d) => d < 2), { icons: icons.length, off });
const angles = icons.map((p) => Math.atan2(p.y - orbit.y, p.x - orbit.x));
const steps = angles.map((a, i) => ((angles[(i + 1) % angles.length] - a + 2 * Math.PI) % (2 * Math.PI)));
check('evenly spaced, the first at the top', icons.length < 2 ||
  (Math.abs(angles[0] + Math.PI / 2) < 0.02 && steps.slice(0, -1).every((s) => Math.abs(s - steps[0]) < 0.02)), { angles, steps });
check('the backdrop is drawn by WebGL2 at the screen\'s resolution',
  facts.gl && facts.canvas[0] === facts.canvas[2] && facts.canvas[1] === facts.canvas[3], facts);

// The bar opened over the box with the new tab, then the box alone: inside
// the box nothing should change.
const field = controls('Command bar')[0];
check('the command bar is open over the page', !!field, null);
if (field) {
  const [left, top] = win('list', pid).match(/-?\d+/g).map(Number);
  const pad = Math.round(8 * facts.scale);
  const rect = [field.x - left - pad, field.y - top - pad, field.x - left + field.width + pad, field.y - top + field.height + pad];
  win('shot', pid, `${shots}/orbit-bar.png`);
  win('pkey', pid, 'esc');
  await sleep(600);
  win('shot', pid, `${shots}/orbit-box.png`);
  // Strongly different pixels within the box. The text starts on the same
  // pixel in both, but views and Blink rasterize it a little differently (about
  // 2.4% of the box at 150%), so some difference is allowed.
  const differ = +execFileSync('python', ['-c', `
from PIL import Image, ImageChops
a, b = (Image.open(r'${shots}/orbit-' + n + '.png').convert('RGB').crop(${JSON.stringify(rect)}) for n in ('bar', 'box'))
d = ImageChops.difference(a, b).convert('L')
print(sum(1 for v in d.getdata() if v > 48) / (d.width * d.height))
`]).toString();
  check('the page\'s box looks as the bar does (under 3.5% of its pixels differ)', differ < 0.035, { differ, rect });
}

process.exit(failures ? 1 : 0);
