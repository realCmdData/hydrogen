// Signs a mini installer for the updater and writes the appcast.xml that goes
// beside it in the same GitHub release:
//   node scripts/appcast.mjs <installer.exe> <version> <tag>
// The private key is read from %HYDROGEN_UPDATE_KEY%, or ~/.hydrogen/update_ed25519.pem.
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const [installer, version, tag] = process.argv.slice(2);
if (!tag || !/^\d+(\.\d+){3}$/.test(version)) {
  console.error('usage: node scripts/appcast.mjs <installer.exe> <version a.b.c.d> <tag>');
  process.exit(2);
}
const keyFile = process.env.HYDROGEN_UPDATE_KEY || join(homedir(), '.hydrogen', 'update_ed25519.pem');
const key = createPrivateKey(readFileSync(keyFile));

// Builds trust only the public key in gn.py; an appcast signed with another key
// would be refused by every installed copy without a word.
const built = readFileSync(new URL('gn.py', import.meta.url), 'utf8').match(/HYDROGEN_ED_KEY = '([^']+)'/)[1];
const mine = createPublicKey(key).export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64');
if (mine !== built) {
  console.error(`${keyFile} does not match HYDROGEN_ED_KEY in scripts/gn.py`);
  process.exit(1);
}

const payload = readFileSync(installer);
const signature = sign(null, payload, key);
if (!verify(null, payload, createPublicKey(key), signature)) throw new Error('signature check failed');

const name = basename(installer);
const url = `https://github.com/realCmdData/hydrogen/releases/download/${tag}/${encodeURIComponent(name)}`;
const xml = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle">
  <channel>
    <title>Hydrogen</title>
    <item>
      <title>Hydrogen ${version}</title>
      <link>https://github.com/realCmdData/hydrogen/releases/tag/${tag}</link>
      <pubDate>${new Date().toUTCString()}</pubDate>
      <sparkle:version>${version}</sparkle:version>
      <enclosure url="${url}" sparkle:os="windows-x64" length="${statSync(installer).size}"
                 type="application/octet-stream" sparkle:edSignature="${signature.toString('base64')}"/>
    </item>
  </channel>
</rss>
`;
const out = join(dirname(installer), 'appcast.xml');
writeFileSync(out, xml);
console.log(`wrote ${out}`);
