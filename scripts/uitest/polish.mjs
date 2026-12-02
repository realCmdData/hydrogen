// Home screen fixes: the picture background wins over the wash, the clock
// follows its 12/24-hour setting, and the weather is fetched by the browser,
// which refuses any address but Open-Meteo's. No request leaves the machine:
// the refused address is never fetched. Usage: node polish.mjs <port>
import { connect, sleep } from './cdp.mjs';

const c = await connect(+process.argv[2]);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};

await sleep(2000);
const ntp = await c.open((t) => t.type === 'page' && /^(chrome|hydrogen):\/\/new-?tab/.test(t.url));
const got = await ntp.evaluate(`(async () => {
  const app = document.querySelector('ntp-app');
  const rhs = app.shadowRoot.querySelector('#rhsContent');
  const layer = [...app.shadowRoot.querySelectorAll('.hydrogen-backdrop')].at(-1);
  const refused = await app.pageHandler_.fetchWeather('https://example.com/');
  return {
    // The picture lies on a backdrop layer, and the wash steps aside for it.
    background: rhs.hasAttribute('data-hydrogen-picture') && layer ?
        getComputedStyle(layer).backgroundImage.slice(0, 40) : 'none',
    time: app.hydrogenTime_,
    refused: refused.body,
  };
})()`);
check('the picture background shows', got.background.startsWith('url("data:image/jpeg'), got.background);
check('the clock shows 12 hours with AM/PM', /^\d{1,2}:\d\d\s?(AM|PM)$/.test(got.time), got.time);
check('the weather fetch refuses other sites', got.refused === null, got.refused);
process.exit(failures ? 1 : 0);
