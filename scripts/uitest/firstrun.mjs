// The end of first-time setup opens hydrogen.surf, in the setup's own tab.
// The browser is started with {"helium":{"completed_onboarding":false}} and no
// page, and needs the internet for hydrogen.surf.
// Usage: node firstrun.mjs <port> defaults|finish
//   defaults  "Use defaults" on the first page
//   finish    the primary button on every page, then the last page's
import { connect, sleep } from './cdp.mjs';

const [, , port, path] = process.argv;
const c = await connect(+port);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${path}: ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};

await sleep(2000);
const setup = await c.open((t) => t.type === 'page');
check('setup opens on first start', await setup.evaluate('!/^https?:/.test(location.href) && !!document.querySelector(".onboarding-page")').catch(() => false),
  (await c.pages()).map((t) => t.url));
// The visible page's buttons, by text, with where they are.
// The page's own, and the shared Back and Next below the middle pages.
const buttons = () => setup.evaluate(`[...document.querySelectorAll('button')]
  .filter((b) => b.offsetParent && !b.closest('.onboarding-page:not(.visible)'))
  .map((b) => { const r = b.getBoundingClientRect(); return {text: b.textContent.trim(), primary: /primary/.test(b.className),
    inPage: !!b.closest('.onboarding-page'), disabled: b.disabled, x: r.x + r.width / 2, y: r.y + r.height / 2}; })`);
const press = async (b) => {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await setup.send('Input.dispatchMouseEvent', { type, x: b.x, y: b.y, button: 'left', clickCount: 1 });
  }
};
const pageId = () => setup.evaluate(`document.querySelector('.onboarding-page.visible')?.id`).catch(() => 'gone');
const surf = async () => (await c.pages()).find((t) => t.url.startsWith('https://hydrogen.surf/'));

// The first page waits for its intro before its buttons work.
let list = [];
for (let i = 0; i < 40 && !list.length; i++) {
  await sleep(250);
  list = await buttons().catch(() => []);
}
await sleep(2500);
const seen = [];
if (path === 'defaults') {
  const b = (await buttons()).find((x) => x.text === 'Use defaults' && !x.disabled);
  check('the first page offers "Use defaults"', !!b, await buttons());
  if (b) await press(b);
} else {
  for (let i = 0; i < 20 && !(await surf()); i++) {
    const id = await pageId();
    if (id === 'gone') break;
    seen.push(id);
    if (process.env.FR_SHOT && id === 'finish-page') {
      const { data } = await setup.send('Page.captureScreenshot', { format: 'png' });
      (await import('node:fs')).writeFileSync(process.env.FR_SHOT, Buffer.from(data, 'base64'));
    }
    let all = await buttons();
    // The first and last pages have their own; the others share Next.
    const own = id === 'welcome-page' || id === 'finish-page';
    let b = all.find((x) => x.primary && x.inPage === own);
    // A page whose Next waits for a choice: the first one.
    if (b?.disabled) {
      const choice = all.find((x) => x.inPage && !x.disabled && !x.primary);
      if (choice) await press(choice);
      await sleep(800);
      all = await buttons();
      b = all.find((x) => x.primary && !x.inPage) ?? b;
    }
    if (!b || b.disabled) { console.log('stuck on', id, JSON.stringify(all)); break; }
    await press(b);
    await sleep(1500);
  }
  check('the setup ends on its last page', seen.includes('finish-page'), seen);
}
let done = null;
for (let i = 0; i < 40 && !done; i++) {
  await sleep(500);
  done = await surf();
}
check('then hydrogen.surf opens', !!done, (await c.pages()).map((t) => t.url));
if (done) {
  await sleep(2500);
  const site = await c.session(done);
  const title = await site.evaluate('document.title').catch((e) => String(e));
  check('and loads (not an error page)', !!title && !/not available|can't be reached|error/i.test(title), title);
  check('in the setup\'s own tab, with no setup tab left', (await c.pages()).filter((t) => !/^devtools:/.test(t.url)).length === 1,
    (await c.pages()).map((t) => t.url));
}
process.exit(failures ? 1 : 0);
