// Home screen backgrounds (canvas.patch): a picture from the folder or the web
// addresses chosen in Settings arrives as a JPEG data: URL of at most 2560
// pixels, and the next New Tab page shows the next one. Also checks that the
// cards side by side are centred.
// Usage: node backdrop.mjs <port> <pid> <folder|web> [shots-dir]
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, kind, shots] = process.argv;
const c = await connect(+port);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const app = `document.querySelector('ntp-app').shadowRoot`;
const backdrop = (page) => page.evaluate(`(async () => {
  for (let i = 0; i < 50; i++) {
    const layers = ${app}.querySelectorAll('.hydrogen-backdrop');
    if (layers.length) {
      const url = layers[layers.length - 1].style.backgroundImage.slice(5, -2);
      const image = new Image();
      image.src = url;
      await image.decode();
      return {head: url.slice(0, 23), length: url.length, width: image.naturalWidth,
              picture: ${app}.querySelector('#rhsContent').hasAttribute('data-hydrogen-picture')};
    }
    await new Promise((ok) => setTimeout(ok, 200));
  }
  return null;
})()`);

const first = await c.open((t) => t.type === 'page' && t.url.startsWith('chrome://new'));
await sleep(1000);
const one = await backdrop(first);
check(`a ${kind} picture shows, as a JPEG`, one?.head === 'data:image/jpeg;base64,' && one.picture, one);
check('no wider than 2560 pixels', one && one.width <= 2560, one);

const width = await first.evaluate(`${app}.querySelector('#rhsContent').clientWidth`);
const rows = await first.evaluate(`[...${app}.querySelectorAll('.hydrogen-summary')].map(a => {
  const r = a.getBoundingClientRect(); return {x: r.x, right: r.right, y: r.y}; })`);
const left = Math.min(...rows.map((r) => r.x));
const right = Math.max(...rows.map((r) => r.right));
check('the cards side by side are centred', rows.length === 2 && rows[0].y === rows[1].y &&
      Math.abs((left + right) / 2 - width / 2) < 2, { rows, width });
if (shots) execFileSync('python', ['win.py', 'shot', pid, `${shots}/backdrop-${kind}.png`]);

// The next New Tab page takes the next picture.
await fetch(`http://127.0.0.1:${port}/json/new?chrome://newtab`, { method: 'PUT' });
await sleep(2000);
const pages = (await c.pages()).filter((t) => t.url.startsWith('chrome://new'));
const second = await c.session(pages.find((t) => t.id !== first.id));
const two = await backdrop(second);
if (kind === 'folder') {
  check('the next New Tab page shows another picture', two && two.length !== one?.length, { one, two });
} else {
  check('the next New Tab page shows a picture too', two?.head === 'data:image/jpeg;base64,', two);
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
