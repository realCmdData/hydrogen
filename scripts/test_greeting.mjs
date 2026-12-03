// Checks the New Tab page's greeting (hydrogen_greeting.ts) without a browser.
//   node scripts/test_greeting.mjs      (Node 22.18+ runs the TypeScript as is)
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const file = path.resolve(import.meta.dirname,
    '../build/src/chrome/browser/resources/new_tab_page/hydrogen_greeting.ts');
const {hydrogenGreeting, hydrogenSiteOf} = await import(pathToFileURL(file));

// Wednesday 2026-12-02 at the given hour, local time.
const at = (hour, day = 2) => new Date(2026, 11, day, hour, 30);
const greet = (hour, hosts = [], sky = null, day) =>
    hydrogenGreeting({now: at(hour, day), hosts, sky});
const times = (n, host) => Array(n).fill(host);

assert.equal(hydrogenSiteOf('www.github.com'), 'github.com');
assert.equal(hydrogenSiteOf('gist.github.com'), 'github.com');
assert.equal(hydrogenSiteOf('music.youtube.com'), 'music.youtube.com');
assert.equal(hydrogenSiteOf('en.wikipedia.org'), 'wikipedia.org');
assert.equal(hydrogenSiteOf('a.b.example.co'), 'example.co');

assert.equal(greet(9), 'Good morning');
assert.equal(greet(15), 'Good afternoon');
assert.equal(greet(20), 'Good evening');
assert.match(greet(2), /late|midnight|quiet/);
assert.equal(greet(2, times(12, 'example.com').map((h, i) => i + h)),
             'Still going strong, 12 tabs in');

// One site many times wins over its kind.
assert.match(greet(10, times(6, 'github.com')), /GitHub/);
// Many sites of one kind.
assert.match(greet(10, ['github.com', 'gitlab.com', 'stackoverflow.com',
                        'pypi.org', 'example.com']),
             /Shipping|code zone|hacking/);
assert.match(greet(21, ['youtube.com', 'netflix.com', 'twitch.tv',
                        'vimeo.com']),
             /Movie night|Something good/);
// A kind needs half the tabs.
assert.equal(greet(10, ['github.com', 'gitlab.com', 'pypi.org', 'crates.io',
                        ...['a', 'b', 'c', 'd', 'e'].map(l => l + '.org')]),
             'Good morning');
// Many tabs.
assert.match(greet(15, times(25, 0).map((_, i) => `s${i}.example${i}.com`)),
             /25 tabs/);
assert.match(greet(15, times(45, 0).map((_, i) => `s${i}.example${i}.com`)),
             /45 tabs/);

// Weather.
assert.equal(greet(9, [], {code: 63, celsius: 9}).startsWith('Rainy morning') ||
             greet(9, [], {code: 63, celsius: 9}) === 'Good morning, rain or not',
             true);
assert.equal(greet(9, [], {code: 73, celsius: -1}), 'Snowy morning. Stay warm');
assert.equal(greet(15, [], {code: 95, celsius: 20}),
             'Stormy afternoon. Good time to stay in');
assert.equal(greet(15, [], {code: 2, celsius: -8}), "Bundle up, it's -8°");
assert.equal(greet(15, [], {code: 1, celsius: 31}), 'A warm afternoon, 31°');
assert.equal(greet(9, [], {code: 0, celsius: 15}), 'Clear skies this morning');

// Days of the week: 2026-11-30 is a Monday, 12-04 a Friday, 12-05 a Saturday.
assert.match(hydrogenGreeting({now: new Date(2026, 10, 30, 9), hosts: [], sky: null}),
             /week/);
assert.match(greet(16, [], null, 4), /weekend|Friday/);
assert.equal(greet(9, [], null, 5), 'Happy Saturday');
assert.equal(greet(19, [], null, 6), 'Good evening, enjoy the weekend');

// The same line all day.
assert.equal(greet(10, times(6, 'youtube.com')),
             hydrogenGreeting({now: new Date(2026, 11, 2, 23, 0),
                               hosts: times(6, 'youtube.com'), sky: null}));
console.log('greeting: all checks passed');
