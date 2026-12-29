// Copies the reviews (published, pending, hidden, with replies) from the Netlify
// site into Cloudflare D1. Run once, right before the switch. It replaces the
// review inbox on Cloudflare. The owner types the Netlify admin password.
// Usage: node cloudflare/copy-reviews.mjs
import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

let hidden = false;
const input = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const write = input._writeToOutput.bind(input);
input._writeToOutput = text => { if (!hidden) write(text); };
process.stdout.write('Netlify admin parolu: ');
hidden = true;
const password = await new Promise(resolve => input.question('', resolve));
hidden = false;
input.close();
process.stdout.write('\n');

const headers = { Authorization: 'Studio ' + Buffer.from(password).toString('base64') };
const rows = [];
for (const state of ['pending', 'published', 'hidden']) {
  const response = await fetch('https://ahadalifilms.netlify.app/.netlify/functions/studio?dashboard=reviews&state=' + state, { headers });
  if (!response.ok) throw Error('Netlify cavabı: ' + response.status);
  rows.push(...(await response.json()).reviews);
}
rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));

const hex = Buffer.from(JSON.stringify(rows)).toString('hex');
const sql = join(tmpdir(), 'ahadalifilms-reviews.sql');
writeFileSync(sql, [
  "DELETE FROM chunks WHERE store='studio-reviews' AND key='inbox';",
  "DELETE FROM blobs WHERE store='studio-reviews' AND key='inbox';",
  "INSERT INTO blobs (store,key,etag) VALUES ('studio-reviews','inbox','copied-" + Date.now() + "');",
  "INSERT INTO chunks (store,key,part,data) VALUES ('studio-reviews','inbox',0,X'" + hex + "');",
].join('\n'));
const result = spawnSync('npx wrangler d1 execute ahadalifilms-sayt --remote -y --file "' + sql + '"', {
  cwd: fileURLToPath(new URL('..', import.meta.url)), shell: true, stdio: 'inherit',
});
rmSync(sql, { force: true });
console.log(result.status === 0 ? rows.length + ' rəy köçürüldü.' : 'Alınmadı. Yuxarıdakı xətaya baxın.');
