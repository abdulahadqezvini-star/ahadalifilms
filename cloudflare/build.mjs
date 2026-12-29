// Builds the site for Cloudflare: the normal Python build, then adjusts the
// output for how Cloudflare serves files.
// Usage: node cloudflare/build.mjs           test copy, hidden from search engines
//        node cloudflare/build.mjs --live    ahadalifilms.az, after the domain is approved
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const live = process.argv.includes('--live');
const env = {
  ...process.env,
  SITE_URL: live ? 'https://ahadalifilms.az' : 'https://ahadalifilms-test.abdulahad-qezvini.workers.dev',
  // The build's flag for "server functions are available".
  NETLIFY: 'true',
  SITE_NOINDEX: live ? '' : '1',
};
execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['scripts/build.py'],
  { cwd: root, env, stdio: 'inherit' });

const file = root + 'dist/_headers';
let headers = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
// The hashes only cover JSON-LD data blocks, which script-src does not govern,
// and they push the line past Cloudflare's 2000 character limit.
headers = headers.replace(/ 'sha256-[A-Za-z0-9+/=]+'/g, '');
// Cloudflare joins the headers of every matching rule; drop the general
// Cache-Control before a more specific one, so only one value is sent.
headers = headers.replace(/^(\/(?:assets|admin)\S*\n(?:[ \t]+.*\n)*?)([ \t]+)(Cache-Control:)/gm,
  '$1$2! Cache-Control\n$2$3');
if (headers.split('\n').some(line => line.length > 2000)) throw Error('A _headers line is too long');
writeFileSync(file, headers);

// Netlify treats page addresses case-insensitively: map lowercase to real.
const paths = {};
for (const entry of readdirSync(root + 'dist', { recursive: true })) {
  const name = entry.replace(/\\/g, '/');
  if (!name.endsWith('index.html')) continue;
  const path = '/' + name.slice(0, -'index.html'.length);
  paths[path.toLowerCase()] = path;
}
writeFileSync(root + 'cloudflare/paths.mjs', 'export default ' + JSON.stringify(paths) + ';\n');
console.log('Cloudflare build ready for ' + env.SITE_URL + ', ' + Object.keys(paths).length + ' pages');
