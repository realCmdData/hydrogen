// Folder sync (atlas.patch): two profiles share one folder, as two computers
// would through a cloud drive's app. The first turns sync on with a password
// and writes its tabs and a bookmark; the second is refused a wrong password,
// unlocks with the right one, and then shows the first's tabs and has both
// computers' bookmarks.
// Usage: node foldersync.mjs <port> <pid> <folder> first|second
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { connect, sleep } from './cdp.mjs';

const [, , port, , folder, mode] = process.argv;
const c = await connect(+port);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + JSON.stringify(detail)}`);
  if (!ok) failures++;
};
const PASSWORD = 'correct horse battery';

const open = async (url) => {
  await fetch(`http://127.0.0.1:${port}/json/new?${url}`, { method: 'PUT' });
  await sleep(2000);
  return c.open((t) => t.type === 'page' && t.url.startsWith(url));
};
const bookmarks = await open('chrome://bookmarks');
// Each computer has a bookmark of its own before it joins; neither may be lost.
await bookmarks.evaluate(`new Promise((ok) => chrome.bookmarks.create({parentId: '1', title: '${mode}', url: 'http://${mode}.test/'}, ok))`);
const hasBookmark = (url) => bookmarks.evaluate(`new Promise((ok) => chrome.bookmarks.search({url: '${url}'}, (r) => ok(r.length)))`);

const settings = await open('chrome://settings/sync');
await sleep(1000);
const el = `(() => {
  const walk = (root) => {
    for (const e of root.querySelectorAll('*')) {
      if (e.localName === 'hydrogen-sync') return e;
      if (e.shadowRoot) { const f = walk(e.shadowRoot); if (f) return f; }
    }
    return null;
  };
  return walk(document);
})()`;
check('Settings shows the sync page', await settings.evaluate(`!!${el}?.state_?.available`));
const drives = await waitForDrives();
check('which looks for cloud drives on this computer', Array.isArray(drives), null);
// Each found drive shows the logo Windows has for its folder (on this PC
// OneDrive, and apps registered through the cloud files API, are found).
check('with each drive\'s own icon', Array.isArray(drives) &&
      drives.every((d) => d.icon.startsWith('data:image/png;base64,')),
      drives?.map((d) => `${d.name}: ${d.icon ? 'icon' : 'no icon'}`).join(', '));
check('and offers what syncs', await settings.evaluate(`(() => {
  const page = ${el}.getRootNode().host;
  return ['Bookmarks', 'History', 'Open tabs'].every((label) =>
      [...page.shadowRoot.querySelectorAll('settings-toggle-button')].some((t) => t.label === label));
})()`));

async function waitForDrives() {
  for (let t = 0; t < 10000; t += 500) {
    const drives = await settings.evaluate(`${el}.drives_`);
    if (drives) return drives;
    await sleep(500);
  }
  return null;
}
const setPref = (name, value) => settings.evaluate(
    `new Promise((ok) => chrome.settingsPrivate.setPref('${name}', ${value}, '', ok))`);

const turnOn = (secret, folderMethod) => settings.evaluate(`(async () => {
  const s = ${el};
  s.folder_ = ${JSON.stringify(folder)};
  s.folderMethod_ = ${JSON.stringify(folderMethod)};
  s.method_ = 'password';
  s.secret_ = s.confirm_ = ${JSON.stringify(secret)};
  await s.onTurnOnClick_();
  return s.error_;
})()`);
const waitFor = async (what, ms = 20000) => {
  for (let t = 0; t < ms; t += 500) {
    const v = await settings.evaluate(what);
    if (v) return v;
    await sleep(500);
  }
  return null;
};

if (mode === 'first') {
  check('a short password is refused', (await turnOn('short', '')).includes('8 characters'));
  const error = await turnOn(PASSWORD, '');
  check('sync turns on with a password', error === '', error);
  await waitFor(`${el}.state_.on && ${el}.state_.lastSync > 0`);
  const root = join(folder, 'Hydrogen Sync');
  check('the folder holds keyinfo.json', existsSync(join(root, 'keyinfo.json')));
  const files = existsSync(join(root, 'devices')) ? readdirSync(join(root, 'devices')) : [];
  check('and one encrypted file for this computer', files.length === 1 && files[0].endsWith('.hsync'), files);
  const bytes = files.length ? readFileSync(join(root, 'devices', files[0])) : Buffer.alloc(0);
  check('which starts HSY1 and holds no plain addresses',
        bytes.subarray(0, 4).toString() === 'HSY1' && !bytes.includes('first.test') && !bytes.includes('shop.test'),
        bytes.subarray(0, 16).toString('hex'));
} else {
  // Picking a drive from the list reads how its folder is locked.
  await settings.evaluate(`(() => {
    const s = ${el};
    s.drives_ = [{service: 'onedrive', name: 'OneDrive', folder: ${JSON.stringify(folder)}}];
    s.onDriveClick_({currentTarget: {dataset: {index: '0'}}});
  })()`);
  const picked = await waitFor(`${el}.folderMethod_ ? [${el}.folder_, ${el}.folderMethod_, ${el}.folderNote_()] : null`, 5000);
  check('a drive from the list is picked, locked with a password',
        picked?.[0] === folder && picked?.[1] === 'password' && picked?.[2].startsWith('This folder already holds'), picked);
  await settings.evaluate(`${el}.onCancelClick_()`);
  // The chooser would report how the folder is locked; set it as it would.
  const wrong = await turnOn('not the password', 'password');
  check('a wrong password is refused', wrong !== '', wrong);
  check('and sync stays off', !(await settings.evaluate(`${el}.state_.on`)));
  const error = await turnOn(PASSWORD, 'password');
  check('the right password turns sync on', error === '', error);
  const devices = await waitFor(`${el}.state_.devices.length ? ${el}.state_.devices : null`);
  check('the other computer shows up', devices?.length === 1, devices);
  check('with its open tab', devices?.[0]?.tabs.some((t) => t.url.includes('shop.test')), devices?.[0]?.tabs);
  check('its bookmark arrived', await hasBookmark('http://first.test/') === 1);
  check("and this computer's own bookmark stayed", await hasBookmark('http://second.test/') === 1);
  // Leaving open tabs out: the others' aren't taken in either.
  await setPref('hydrogen.sync.tabs', false);
  const shared = await waitFor(`${el}.state_.devices[0]?.tabsShared === false ? ${el}.syncingText_() : null`);
  check("leaving open tabs out hides the other computer's tabs", shared !== null, shared);
  check('and says what still syncs', shared === 'Syncing bookmarks and history, encrypted with your password.', shared);
  await setPref('hydrogen.sync.tabs', true);
  await settings.evaluate(`${el}.onTurnOffClick_()`);
  await sleep(1500);
  const left = readdirSync(join(folder, 'Hydrogen Sync', 'devices'));
  check('turning off removes only this computer\'s file', left.length === 1, left);
}

console.log(failures ? `foldersync ${mode}: ${failures} failed` : `foldersync ${mode}: all passed`);
process.exit(failures ? 1 : 0);
