// Compares the WEBP checker with the real sharp on every image in assets/.
// Usage: node cloudflare/test-images.mjs <folder that has sharp in node_modules>
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import shim from './sharp.mjs';

const assets = fileURLToPath(new URL('../assets', import.meta.url));
const real = createRequire(join(process.argv[2], 'package.json'))('sharp');
const files = readdirSync(assets, { recursive: true }).filter(f => f.endsWith('.webp'));
const bad = [];
for (const file of files) {
  const bytes = readFileSync(join(assets, file));
  try {
    const a = await shim(bytes).metadata(), b = await real(bytes).metadata();
    const out = await shim(bytes).webp().toBuffer();
    const same = (await real(out).raw().toBuffer()).equals(await real(bytes).raw().toBuffer());
    if (a.width !== b.width || a.height !== b.height || !same) bad.push(file + ' differs');
  } catch (error) { bad.push(file + ' ' + error.message); }
}
console.log(files.length + ' WEBP files, problems: ' + bad.length, bad.slice(0, 5));
for (const [name, bytes] of [['not an image', Buffer.from('RIFF\x08\0\0\0WEBPabcd', 'latin1')],
  ['cut file', readFileSync(join(assets, files[0])).subarray(0, 40)]]) {
  try { await shim(bytes).metadata(); console.log('FAIL accepted: ' + name); }
  catch { console.log('PASS rejected: ' + name); }
}
