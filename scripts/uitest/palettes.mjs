// Frame palettes, chosen on the settings page: your own colours, colours from
// an image and the wallpaper. The wallpaper is read, never changed.
// Usage: node palettes.mjs <port> <pid> <stripes.png> <screenshot-folder>
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, image, shots] = process.argv;
const c = await connect(+port);
const worker = await c.open((t) => t.type === 'service_worker' && t.url.endsWith('/worker.js'));
await worker.evaluate(`chrome.tabs.create({url: 'chrome://settings/appearance'})`);
await sleep(3000);
const page = await c.open((t) => t.type === 'page' && t.url.startsWith('chrome://settings/appearance'));
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
// An element of the settings page, through its shadow roots.
const find = (id) => `(() => { const find = (root) => root.querySelector('#${id}') ?? [...root.querySelectorAll('*')].map((e) => e.shadowRoot && find(e.shadowRoot)).find(Boolean) ?? null; return find(document); })()`;
const pref = (name) => page.evaluate(`chrome.settingsPrivate.getPref('${name}').then((p) => p.value)`);
const shown = () => page.evaluate(`getComputedStyle(${find('hydrogenColors')}).display !== 'none'`);
async function choose(value) {
  await page.evaluate(`(() => { const s = ${find('hydrogenPalette')}.shadowRoot.querySelector('select'); s.value = '${value}'; s.dispatchEvent(new Event('change')); })()`);
  await sleep(1500);
}
// The colour of the empty sidebar near its top and near its bottom.
function frame(name) {
  const file = `${shots}/${name}.png`;
  execFileSync('python', ['win.py', 'shot', pid, file]);
  return JSON.parse(execFileSync('python', ['-c', `from PIL import Image; import json; i = Image.open(r'${file}'); print(json.dumps([i.getpixel((60, 260)), i.getpixel((100, 880))]))`]).toString());
}

check('the colour wells are hidden with the Hydrogen palette', !(await shown()), null);
const brand = frame('palette-hydrogen');

await choose(3);
check('"Your colours" is saved', (await pref('hydrogen.theme.palette')) === 3, await pref('hydrogen.theme.palette'));
check('and shows the colour wells', await shown(), null);
for (const [index, colour] of ['#00c000', '#00c000', '#00c000'].entries()) {
  await page.evaluate(`(() => { const i = ${find('hydrogenColors')}.querySelector('input[data-index="${index}"]'); i.value = '${colour}'; i.dispatchEvent(new Event('input')); })()`);
  await sleep(300);
}
await sleep(1000);
check('picked colours are saved', (await pref('hydrogen.theme.colors')) === '#00c000,#00c000,#00c000', await pref('hydrogen.theme.colors'));
const green = frame('palette-green');
// How much green leads red and blue: the brand palette is cyan, high in green too.
const greenness = (p) => p[1] - Math.max(p[0], p[2]);
check('the frame takes the picked colour', green.every((p, i) => greenness(p) > greenness(brand[i]) + 4), { brand, green });

const input = await page.send('Runtime.evaluate', { expression: find('hydrogenImage') });
await page.send('DOM.setFileInputFiles', { objectId: input.result.objectId, files: [image] });
await sleep(2000);
const taken = await pref('hydrogen.theme.colors');
const rgb = taken.split(',').map((x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)));
check('colours from an image come top to bottom', rgb[0][0] > 180 && rgb[0][2] < 80 && rgb[1][1] > 120 && rgb[1][0] < 80 && rgb[2][2] > 180 && rgb[2][0] < 80, taken);

// The browser is started with --hydrogen-wallpaper=<stripes.png>.
await choose(2);
await sleep(3000);
check('"Wallpaper" is saved and hides the wells', (await pref('hydrogen.theme.palette')) === 2 && !(await shown()), null);
const paper = frame('palette-wallpaper');
check('the frame takes the colours of the wallpaper', paper.some((p, i) => p.some((v, k) => Math.abs(v - brand[i][k]) > 6)), { brand, paper });

await choose(0);
const back = frame('palette-back');
check('back to the Hydrogen palette', back.every((p, i) => p.every((v, k) => Math.abs(v - brand[i][k]) <= 3)), { brand, back });

console.log(failures ? `${failures} failed` : 'all palette checks pass');
process.exit(failures ? 1 : 0);
