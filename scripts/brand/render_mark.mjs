// Draws the Hydrogen mark with the brand guide's own code, so the artwork
// follows the guide exactly. Writes the SVGs, and PNGs drawn from the vector at
// each size by a running Hydrogen (start one with scripts/uitest/win.py).
//   node render_mark.mjs <guide.html> <devtools port> <out dir> [hybrid] [mark]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { connect } from '../uitest/cdp.mjs';

const [, , guide, port, out, hybrid = 'subzero', mark = 'orbital1'] = process.argv;
const html = readFileSync(guide, 'utf8');
const start = html.indexOf('const HYBRIDS = {');
const end = html.indexOf('function buildMeshCSS');
if (start < 0 || end < start) {
  throw new Error('the guide no longer has HYBRIDS ... buildMeshCSS');
}
const guideCode = vm.runInNewContext(
    `${html.slice(start, end)}\n({HYBRIDS, buildVolumetricSVG})`);
if (!guideCode.HYBRIDS[hybrid]) {
  throw new Error(`no hybrid ${hybrid}`);
}
// The guide's highlight (near white) and shadow (navy) at half strength: at full
// strength the two ends clash on a dark taskbar, where the navy disappears.
const soften = (svg) => svg.replace(
    /(<radialGradient id="[^"]*-(?:spec|shad)"[\s\S]*?<\/radialGradient>)/g,
    (block) => block.replace(/stop-opacity="([\d.]+)"/g,
                             (_, o) => `stop-opacity="${(+o / 2).toFixed(2)}"`));
const svg = (uid) => soften(guideCode.buildVolumetricSVG(hybrid, mark, 'transparent', { uid }));

mkdirSync(out, { recursive: true });
const icon = svg('h2');
writeFileSync(join(out, 'app_icon.svg'),
    icon.replace('width="100%" height="100%"', 'width="1024" height="1024"'));
// The setup page's logo is a Svelte component: ids from $props.id(), cropped
// to the mark like the one it replaces.
writeFileSync(join(out, 'onboarding_logo.svelte'),
    `<!-- Hydrogen mark (${guideCode.HYBRIDS[hybrid].name}), replacing the setup page's HeliumLogoRaw. -->
<script lang="ts">
    const uid = $props.id();
</script>

${svg('{uid}').replace('viewBox="0 0 120 120" width="100%" height="100%"',
                       'viewBox="10 10 100 100" width="256" height="256"')}
`);

const sizes = [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 128, 256, 512, 1024];
const c = await connect(+port);
const page = await c.open((t) => t.type === 'page');
const pngs = await page.evaluate(`(async () => {
  const image = new Image();
  image.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(icon).toString('base64'))};
  await image.decode();
  const out = {};
  for (const size of ${JSON.stringify(sizes)}) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d').drawImage(image, 0, 0, size, size);
    out[size] = canvas.toDataURL('image/png').split(',')[1];
  }
  return out;
})()`);
for (const size of sizes) {
  writeFileSync(join(out, `mark_${size}.png`), Buffer.from(pngs[size], 'base64'));
}
console.log(`wrote ${sizes.length} sizes of ${guideCode.HYBRIDS[hybrid].name} to ${out}`);
process.exit(0);
