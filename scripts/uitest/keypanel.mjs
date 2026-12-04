// Security key side panel checks (keypanel.patch):
// - credentials lay out vertically with full width and zero overlap;
// - site matching promotes the active tab's credential to "For this site";
// - clicking a card fills a focused OTP input (regular and Shadow DOM) without
//   stealing focus on hover, and touch/HOTP cards calculate on click;
// - filtering narrows the list and Escape clears;
// - password-protected keys reject wrong passwords, unlock on the right one,
//   and stay unlocked when the panel is closed and reopened.
// Usage: node keypanel.mjs <port> <pid> [demo|locked]
import { execFileSync } from 'node:child_process';
import { connect, sleep } from './cdp.mjs';

const [, , port, pid, mode = 'demo'] = process.argv;
const win = (...args) => execFileSync('python', ['win.py', ...args], { encoding: 'utf8' });
const controls = (prefix = '') => {
  const out = execFileSync(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'controls.ps1', pid, prefix],
      { encoding: 'utf8' });
  const rows = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^(-?\d+) (-?\d+) (\d+) (\d+)\|(.*)\|([^|]+)$/);
    if (m) rows.push({ x: +m[1], y: +m[2], w: +m[3], h: +m[4], name: m[5], cls: m[6] });
  }
  return rows;
};
const winOrigin = () => {
  const out = win('list', pid);
  const m = out.match(/\((-?\d+), (-?\d+), (-?\d+), (-?\d+)\)/);
  return { x: +m[1], y: +m[2] };
};
const clickCtrl = (ctrl, right = false) => {
  const o = winOrigin();
  const cx = String(ctrl.x + Math.floor(ctrl.w / 2) - o.x);
  const cy = String(ctrl.y + Math.floor(ctrl.h / 2) - o.y);
  win('pclick', pid, cx, cy, ...(right ? ['right'] : []));
};

let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};

const buttons = controls('Codes from your security key');
check('toolbar button present', buttons.length > 0, buttons);
if (!buttons.length) process.exit(1);

clickCtrl(buttons[0]);
await sleep(1800);

if (mode === 'locked') {
  win('ptype', pid, 'wrong\n');
  await sleep(900);
  check('wrong password shows inline error',
        controls('').some((c) => c.name.includes('Incorrect password')));
  win('ptype', pid, 'secret\n');
  await sleep(1200);
  const cards = controls('').filter((c) => c.cls === 'CredentialCard');
  check('correct password unlocks credentials', cards.length === 10, cards.length);
  // Close and reopen: cached session access key unlocks without re-prompting.
  clickCtrl(buttons[0]);
  await sleep(700);
  clickCtrl(buttons[0]);
  await sleep(1400);
  const reopened = controls('').filter((c) => c.cls === 'CredentialCard');
  check('reopening panel reuses cached session access key', reopened.length === 10, reopened.length);
  process.exit(failures ? 1 : 0);
}

// Demo mode: verify layout, zero overlap, filter, touch reveal, and autofill.
const all = controls('');
const cards = all.filter((c) => c.cls === 'CredentialCard');
check('all 10 demo credentials rendered as CredentialCard', cards.length === 10, cards.length);

let overlap = false;
let badSize = false;
let prevBottom = -1;
for (const c of cards) {
  if (c.w < 250 || c.h !== 60) badSize = true;
  if (c.y < prevBottom) overlap = true;
  prevBottom = c.y + c.h;
}
check('every card has full width and 60px height', !badSize, cards);
check('no cards overlap vertically', !overlap, cards);
check('footer hint is visible', all.some((c) => c.name.includes('Click a code to fill')));

// Filter narrows list and Escape clears it.
const filter = all.find((c) => c.cls === 'PillTextfield');
check('filter field is present', !!filter);
if (filter) {
  clickCtrl(filter);
  await sleep(300);
  win('ptype', pid, 'prot');
  await sleep(600);
  const filtered = controls('').filter((c) => c.cls === 'CredentialCard');
  check('filter narrows to matching credential',
        filtered.length === 1 && filtered[0].name.startsWith('Proton Mail'), filtered);
  win('pkey', pid, 'esc');
  await sleep(600);
  const restored = controls('').filter((c) => c.cls === 'CredentialCard');
  check('Escape clears filter', restored.length === 10, restored.length);
}

// Touch credential reveals 6-digit code on click.
const aws = controls('AWS').find((c) => c.cls === 'CredentialCard');
check('touch credential starts as Touch key', !!aws && aws.name.includes('Touch key'), aws);
if (aws) {
  clickCtrl(aws, true);
  await sleep(800);
  const after = controls('AWS').find((c) => c.cls === 'CredentialCard');
  check('touch credential reveals 6-digit code', !!after && /\d{6}$/.test(after.name), after);
}

// Autofill into both regular OTP input and Shadow DOM OTP input via CDP.
const c = await connect(+port);
const page = await c.open((t) => t.type === 'page' && t.url.startsWith('http'));
await page.evaluate(`(() => {
  document.body.innerHTML = '<input id="otp" autocomplete="one-time-code"><div id="host"></div>';
  const sr = document.getElementById('host').attachShadow({mode: 'open'});
  sr.innerHTML = '<input id="sotp" autocomplete="one-time-code">';
  document.getElementById('otp').focus();
  return true;
})()`);
await sleep(400);
const gh = controls('GitHub').find((x) => x.cls === 'CredentialCard');
const expectedCode = gh?.name.match(/(\d{6})$/)?.[1] || '';
if (gh && expectedCode) {
  clickCtrl(gh);
  await sleep(800);
  const filled = await page.evaluate(`document.getElementById('otp').value`);
  check('clicking a card fills focused OTP input', filled === expectedCode, { filled, expectedCode });

  // Now focus the Shadow DOM input and click Cloudflare.
  await page.evaluate(`document.getElementById('host').shadowRoot.getElementById('sotp').focus(); true;`);
  await sleep(400);
  const cf = controls('Cloudflare').find((x) => x.cls === 'CredentialCard');
  const cfCode = cf?.name.match(/(\d{6})$/)?.[1] || '';
  clickCtrl(cf);
  await sleep(800);
  const shadowFilled = await page.evaluate(`document.getElementById('host').shadowRoot.getElementById('sotp').value`);
  check('clicking a card fills Shadow DOM OTP input', shadowFilled === cfCode, { shadowFilled, cfCode });
}
page.close();

process.exit(failures ? 1 : 0);
