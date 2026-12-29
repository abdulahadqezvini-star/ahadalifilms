// End-to-end check of a running copy (local or test address, never the live site:
// it writes and then deletes a review and a small video).
// Usage: TEST_PASSWORD=... node cloudflare/test.mjs http://127.0.0.1:8787
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const base = process.argv[2];
const password = process.env.TEST_PASSWORD && 'test@example.com\n' + process.env.TEST_PASSWORD;
if (!base || !password) throw Error('Address and TEST_PASSWORD are required');
const content = JSON.parse(readFileSync(new URL('../data/content.json', import.meta.url), 'utf8'));
const origin = new URL(base).origin;
const fn = base + '/.netlify/functions/';
const auth = { Authorization: 'Studio ' + Buffer.from(password).toString('base64') };
const post = (url, body, headers = {}) => fetch(url, { method: 'POST', redirect: 'manual',
  headers: { 'Content-Type': 'application/json', Origin: origin, ...headers }, body: JSON.stringify(body) });
let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || detail === '' ? '' : ' → ' + detail));
}

for (const path of ['/', '/portfolio/', '/reviews/', '/software/', '/en/', '/ru/', '/admin/', '/js/site.js', '/sitemap.xml']) {
  const r = await fetch(base + path);
  check('page ' + path, r.status === 200, r.status);
  if (r.headers.get('content-type')?.startsWith('text/html'))
    check('security header ' + path, /default-src 'self'/.test(r.headers.get('content-security-policy') || ''));
}
check('missing page is 404', (await fetch(base + '/no-such-page/')).status === 404);

let r = await fetch(fn + 'studio?dashboard=stats', { headers: { Authorization: 'Bearer wrong-password' } });
check('wrong password rejected', r.status === 401, r.status);
r = await post(fn + 'studio', {}, { ...auth, Origin: 'https://example.com' });
check('foreign origin rejected', r.status === 403, r.status);

const marker = 'Sınaq rəyi ' + randomUUID();
r = await post(fn + 'engagement?kind=reviews', { name: 'Sınaq', text: marker, stars: 5 });
check('review accepted', r.status === 202, r.status + ' ' + await r.clone().text());
r = await post(fn + 'engagement?kind=reviews', { name: 'Sınaq', text: marker });
check('second review within a minute refused', r.status === 429, r.status);
const inbox = async state => (await (await fetch(fn + 'studio?dashboard=reviews&state=' + state, { headers: auth })).json()).reviews;
let row = (await inbox('pending'))?.find(x => x.text === marker);
check('review visible to admin', !!row);
r = await post(fn + 'studio?dashboard=reviews', { id: row?.id, from: 'pending', to: 'published' }, auth);
check('admin publishes review', r.status === 200, r.status);
const shown = await (await fetch(fn + 'engagement?kind=reviews&n=' + Date.now())).json();
check('review is public', shown.reviews.some(x => x.text === marker));
r = await post(fn + 'studio?dashboard=reviews', { id: row?.id, from: 'published', to: 'delete' }, auth);
check('admin deletes review', r.status === 200 && !(await inbox('published')).some(x => x.text === marker));

r = await post(fn + 'engagement?kind=visit', { visitor: randomUUID(), session: randomUUID() });
check('visit counted', r.status === 200, r.status);
const stats = await (await fetch(fn + 'studio?dashboard=stats', { headers: auth })).json();
check('statistics', stats.days?.length === 7 && stats.days[6].sessions >= 1, JSON.stringify(stats).slice(0, 200));

// Upload a small but structurally valid MP4 in 3 MB chunks and read it back.
const box = (type, ...body) => {
  const data = Buffer.concat(body), head = Buffer.alloc(8);
  head.writeUInt32BE(data.length + 8); head.write(type, 4, 'latin1');
  return Buffer.concat([head, data]);
};
const movie = Buffer.concat([
  box('ftyp', Buffer.from('isom\0\0\0\0isommp41', 'latin1')),
  box('moov', box('trak', box('mdia', box('hdlr', Buffer.concat([Buffer.alloc(8), Buffer.from('vide'), Buffer.alloc(13)]))))),
  box('mdat', randomBytes(4_000_000)),
]);
const size = movie.length, chunk = 3 * 1024 * 1024;
let id, url;
for (let index = 0; index * chunk < size; index++) {
  r = await post(fn + 'studio?video=chunk', { size, index, id,
    content: movie.subarray(index * chunk, (index + 1) * chunk).toString('base64') }, auth);
  const data = await r.json();
  if (r.status !== 200) { check('video chunk ' + index, false, r.status + ' ' + data.error); break; }
  ({ id } = data); url = data.url || url;
}
check('video uploaded', !!url);
if (url) {
  const address = base + new URL(url).pathname + new URL(url).search;
  const sha = b => createHash('sha256').update(b).digest('hex');
  r = await fetch(address);
  check('video identical', sha(Buffer.from(await r.arrayBuffer())) === sha(movie), r.status);
  r = await fetch(address, { headers: { Range: 'bytes=3145000-3146999' } });
  check('video range', r.status === 206 && sha(Buffer.from(await r.arrayBuffer())) === sha(movie.subarray(3145000, 3147000)), r.status);
}

const download = content.software?.download || 'https://disk.yandex.com.tr/d/-9IjzcBb1jW9TA';
r = await fetch(fn + 'yandex?url=' + encodeURIComponent(download), { redirect: 'manual' });
check('Yandex download redirect', r.status === 302 && /downloader\.disk\.yandex/.test(r.headers.get('location') || ''), r.status + ' ' + (r.status === 302 ? '' : await r.text()));
r = await fetch(fn + 'yandex?url=' + encodeURIComponent('https://example.com/x'), { redirect: 'manual' });
check('foreign link refused', r.status === 400, r.status);
const reel = content.settings.homeReel?.wide?.adaptive ? 'home-reel-wide' : 'peyman-toy-klipi';
r = await fetch(fn + 'adaptive?id=' + reel + '&quality=auto');
check('adaptive video list', r.status === 200 && (await r.text()).startsWith('#EXTM3U'), reel + ' ' + r.status);
r = await fetch(fn + 'adaptive?id=' + reel + '&quality=hd');
check('adaptive HD stream', r.status === 200 && /storage\.yandex\.net/.test(await r.text()), reel + ' ' + r.status);
const youtube = content.projects.find(p => p.platform === 'youtube' && p.published);
const videoId = youtube?.url.match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/)?.[1] || 'dQw4w9WgXcQ';
r = await fetch(fn + 'youtube-meta?id=' + videoId);
check('YouTube title', r.status === 200, r.status);
r = await fetch(fn + 'studio', { headers: auth });
if (r.status === 502) console.log('NOT CONNECTED GitHub yet: the panel cannot load or save content');
else check('content loads from GitHub', r.status === 200, r.status);
for (const video of ['/assets/instagram/Dde-IaFN0hZ-v12.mp4', '/assets/instagram/DY8nCD4qwlO-v12.mp4']) {
  r = await fetch(base + video, { headers: { Range: 'bytes=0-1' } });
  check('iPhone range ' + video, r.status === 206 && (await r.arrayBuffer()).byteLength === 2 && /^bytes 0-1\/\d+$/.test(r.headers.get('content-range') || ''), r.status);
}
const mixed = content.projects.find(p => p.published && /[A-Z]/.test(p.id));
if (mixed) check('lowercase project link', (await fetch(base + '/project/' + mixed.id.toLowerCase() + '/')).status === 200);
r = await fetch(base + '/google0225ff8a03459f51.html', { redirect: 'manual' });
check('Google verification file', r.status === 200, r.status);
r = await fetch(base + '/assets/favicon.svg');
check('asset caching', r.headers.get('cache-control') === 'public, max-age=604800', r.headers.get('cache-control'));
check('security header on 404', /default-src 'self'/.test((await fetch(base + '/no-such/')).headers.get('content-security-policy') || ''));

console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
process.exitCode = failed ? 1 : 0;
