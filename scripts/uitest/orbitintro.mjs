// Pictures of the Orbit intro: opens a New Tab page in a new tab and takes
// pictures of the page as fast as they come, for looking at by eye.
// Usage: node orbitintro.mjs <port> <folder>
import { writeFileSync } from 'node:fs';
import { connect } from './cdp.mjs';

const [, , port, folder] = process.argv;
const c = await connect(+port);
const any = await c.open((t) => t.type === 'page');
const { targetId } = await any.send('Target.createTarget', { url: 'chrome://newtab/' });
const page = await c.open((t) => t.id === targetId);
const start = Date.now();
for (let i = 0; i < 14; i++) {
  const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
  writeFileSync(`${folder}/intro-${String(i).padStart(2, '0')}-${Date.now() - start}ms.jpg`, Buffer.from(data, 'base64'));
}
process.exit(0);
