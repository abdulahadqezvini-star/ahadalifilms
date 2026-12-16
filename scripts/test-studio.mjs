import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scryptSync } from 'node:crypto';
import sharp from 'sharp';
import handler from '../netlify/functions/studio.mjs';

const data = JSON.parse(readFileSync(new URL('../data/content.json', import.meta.url)));
const revision = 'a'.repeat(40);
const nextRevision = 'b'.repeat(40);
const password = 'Test üçün uzun nümunə';
const salt = 'a'.repeat(32);
const origin = 'https://example.netlify.app';
const url = origin + '/.netlify/functions/studio';
const request = (method, body, options = {}) => new Request(url, {
  method,
  headers: {
    Authorization: 'Studio ' + Buffer.from(options.password ?? password).toString('base64'),
    Origin: options.origin ?? origin,
    'Content-Type': options.type ?? 'application/json',
  },
  ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
});

const unchanged = { data, uploads: {}, revision };
delete process.env.STUDIO_PASSWORD_HASH;
assert.equal((await handler(request('GET'), { ip: 'unconfigured' })).status, 503);
process.env.STUDIO_PASSWORD_HASH = salt + ':' + scryptSync(password, salt, 32).toString('hex');
process.env.STUDIO_GITHUB_REPO = 'example/test';
process.env.STUDIO_GITHUB_TOKEN = 'mock-not-real';
process.env.STUDIO_GITHUB_BRANCH = 'preview/qa';
const assets = fileURLToPath(new URL('../assets', import.meta.url));
const tree = readdirSync(assets, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => ({ path: 'assets/' + (entry.parentPath + '/' + entry.name).slice(assets.length + 1).replaceAll('\\', '/'), type: 'blob' }));
const calls = [];
let conflict = false;
let lastUpload;
global.fetch = async (url, options) => {
  const path = new URL(url).pathname.slice('/repos/example/test'.length);
  calls.push([path, options.method]);
  const body = options.body && JSON.parse(options.body);
  if (path === '/git/ref/heads/preview/qa') return Response.json({ object: { sha: revision } });
  if (path === '/contents/data/content.json') return Response.json({ content: Buffer.from(JSON.stringify(data)).toString('base64') });
  if (path === '/git/commits/' + revision) return Response.json({ tree: { sha: 'tree-base' } });
  if (path === '/git/trees/tree-base') return Response.json({ tree, truncated: false });
  if (path === '/git/blobs') {
    lastUpload = Buffer.from(body.content, 'base64');
    return Response.json({ sha: 'new-image' });
  }
  if (path === '/git/trees') return Response.json({ sha: 'tree-new' });
  if (path === '/git/commits') return Response.json({ sha: nextRevision });
  if (path === '/git/refs/heads/preview/qa') {
    assert.equal(body.force, false);
    return Response.json({}, { status: conflict ? 422 : 200 });
  }
  throw Error('Unexpected mock request ' + path);
};

for (let i = 0; i < 8; i++) {
  assert.equal((await handler(request('GET', undefined, { password: 'wrong' }), { ip: 'invalid-password' })).status, 401);
}
const limited = await handler(request('GET'), { ip: 'invalid-password' });
assert.equal(limited.status, 429);
assert(Number(limited.headers.get('Retry-After')) > 0);
assert.equal((await handler(request('POST', unchanged, { origin: 'https://other.example' }), { ip: 'origin' })).status, 403);
assert.equal(calls.length, 0);
const context = { ip: 'editor' };
let response = await handler(request('GET'), context);
assert.equal(response.status, 200);
assert.equal(response.headers.get('Cache-Control'), 'no-store');
assert.deepEqual(await response.json(), { data, revision });
assert.equal((await handler(request('POST', unchanged, { type: 'text/plain' }), context)).status, 415);
assert.equal((await handler(request('POST', 'a'.repeat(4_500_001)), context)).status, 413);
assert.equal((await handler(request('POST', 'null'), context)).status, 400);
assert.equal((await handler(request('POST', { ...unchanged, revision: 'c'.repeat(40) }), context)).status, 409);
assert.equal((await handler(request('POST', { ...unchanged, data: { ...data, calendar: ['2026-02-30'] } }), context)).status, 400);
response = await handler(request('POST', unchanged), context);
assert.equal(response.status, 200);
assert.equal((await response.json()).revision, nextRevision);

const editsData = imageEdits => ({ ...data, settings: { ...data.settings, imageEdits } });
assert.equal((await handler(request('POST', { ...unchanged, data: editsData({ aboutHero: { x: 50, y: 22, zoom: 1.3, h: 110 } }) }), context)).status, 200);
for (const bad of [{ nope: { x: 1, y: 1, zoom: 1 } }, { aboutHero: { x: 120, y: 1, zoom: 1 } }, { headerEmblem: { x: 1, y: 1, zoom: 5 } }])
  assert.equal((await handler(request('POST', { ...unchanged, data: editsData(bad) }), context)).status, 400);

const path = 'assets/uploads/10000000-1000-4000-8000-100000000000.webp';
const imageData = { ...data, settings: { ...data.settings, portrait: path } };
assert.equal((await handler(request('POST', { ...unchanged, data: imageData }), context)).status, 400);
const image = await sharp({
  create: { width: 80, height: 100, channels: 3, background: '#cfab66' },
}).webp().toBuffer();
const broken = image.subarray(0, 28);
const withImage = content => ({ data: imageData, revision, uploads: { [path]: content.toString('base64') } });
assert.equal((await handler(request('POST', withImage(broken)), context)).status, 400);
assert.equal((await handler(request('POST', withImage(image)), context)).status, 200);
const { format, width, height } = await sharp(lastUpload).metadata();
assert.deepEqual([format, width, height], ['webp', 80, 100]);
conflict = true;
assert.equal((await handler(request('POST', unchanged), context)).status, 409);
console.log('PASS: auth, rate limit, origin, size, JSON, revision, validation, decoded upload and non-force Git updates (mock).');
