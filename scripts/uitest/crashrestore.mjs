// After a crash the last session comes back by itself (tether.patch), where
// Chromium asked "Restore pages?". regress.sh starts the browser with two
// pages, kills it, and starts it again on the same profile without a page.
// Usage: node crashrestore.mjs <port>
import { sleep } from './cdp.mjs';

const port = +process.argv[2];
let pages = [];
for (let t = 0; t < 20000 && pages.length < 2; t += 1000) {
  await sleep(1000);
  pages = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json())
      .filter((t) => t.type === 'page' && /shop\.test:8765\/(links|theme)\.html/.test(t.url))
      .map((t) => t.url);
}
const ok = pages.length === 2;
console.log(`${ok ? 'PASS' : 'FAIL'}  the crashed session's pages came back without asking${ok ? '' : '  ' + JSON.stringify(pages)}`);
process.exit(ok ? 0 : 1);
