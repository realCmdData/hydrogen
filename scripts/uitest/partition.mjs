// Separate-login partition: extensions apply and storage is apart.
// Browser runs with --hydrogen-separate-login=<URL>. Usage: node partition.mjs <port> [again]
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
const URL_ = 'http://app.test:8765/login.html';
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const separate = await c.open((t) => t.type === 'page' && t.url === URL_);
const created = await (await fetch(`http://127.0.0.1:${process.argv[2]}/json/new?${URL_}`, { method: 'PUT' })).json();
const normal = await c.open((t) => t.id === created.id);
await sleep(2500);

if (process.argv[3] === 'again') {
  const kept = await separate.evaluate(`document.cookie + '|' + localStorage.getItem('who')`);
  check('the separate login survives a restart', kept.includes('who=separate') && kept.endsWith('|separate'), kept);
  const other = await normal.evaluate(`document.cookie + '|' + localStorage.getItem('who')`);
  check('the normal profile still has its own', other.includes('who=normal') && !other.includes('separate'), other);
  process.exit(failures ? 1 : 0);
}

const probe = `(async () => {
  const load = (src) => new Promise((done) => { const s = document.createElement('script'); s.onload = () => done('loaded'); s.onerror = () => done('blocked'); s.src = src; document.head.append(s); setTimeout(() => done('timeout'), 5000); });
  return {
    contentScript: document.documentElement.dataset.helper ?? null,
    dnr: window.probeLoaded ? 'loaded' : 'blocked',
    ublock: await load('http://pagead2.googlesyndication.com:8765/pagead/js/adsbygoogle.js?again'),
    control: await load('http://control.test:8765/pagead/js/adsbygoogle.js'),
  };
})()`;
const a = await normal.evaluate(probe);
const b = await separate.evaluate(probe);
console.log('normal tab  ', JSON.stringify(a));
console.log('separate tab', JSON.stringify(b));
check('the extension content script runs in the partition', b.contentScript === 'applied', b);
check('declarativeNetRequest blocking applies in the partition', b.dnr === 'blocked', b);
check('uBlock Origin blocks in a normal tab', a.ublock === 'blocked' && a.control === 'loaded', a);
check('uBlock Origin blocks in the partition', b.ublock === 'blocked' && b.control === 'loaded', b);

await separate.evaluate(`document.cookie = 'who=separate; path=/; max-age=3600'; localStorage.setItem('who', 'separate')`);
const seen = await normal.evaluate(`document.cookie + '|' + localStorage.getItem('who')`);
check('a normal tab cannot see the separate login', !seen.includes('separate'), seen);
await normal.evaluate(`document.cookie = 'who=normal; path=/; max-age=3600'; localStorage.setItem('who', 'normal')`);
const mine = await separate.evaluate(`document.cookie + '|' + localStorage.getItem('who')`);
check('the partition keeps its own login', mine === 'who=separate|separate', mine);

// Across a navigation to another site and back.
await separate.send('Page.enable');
await separate.send('Page.navigate', { url: 'http://other.test:8765/away' });
await sleep(2000);
await separate.send('Page.navigate', { url: URL_ });
await sleep(2500);
const back = await separate.evaluate(`document.cookie + '|' + localStorage.getItem('who')`);
check('it stays in the partition across sites', back === 'who=separate|separate', back);
// Give the cookie store time to write to disk.
await sleep(35000);
console.log(failures ? `${failures} failed` : 'all partition checks pass');
process.exit(failures ? 1 : 0);
