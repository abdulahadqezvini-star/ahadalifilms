import assert from 'node:assert/strict';
import { randomUUID, scryptSync } from 'node:crypto';
import { setEnvironmentContext } from '@netlify/blobs';
import publicHandler from '../netlify/functions/engagement.mjs';
import studioHandler from '../netlify/functions/studio.mjs';

const origin = 'https://example.netlify.app';
const password = 'Test only';
const salt = 'a'.repeat(32);
process.env.STUDIO_PASSWORD_HASH = salt + ':' + scryptSync(password, salt, 32).toString('hex');
process.env.STUDIO_GITHUB_REPO = 'example/test';
process.env.STUDIO_GITHUB_TOKEN = 'mock';
const context = { ip: 'test', deploy: { context: 'production' } };
const blobs = new Map();
let revision = 0;
setEnvironmentContext({
  siteID: 'test-site', token: 'mock', edgeURL: 'https://blobs.example',
  uncachedEdgeURL: 'https://blobs.example', primaryRegion: 'us-east-1',
});

global.fetch = async (input, options) => {
  const url = new URL(input);
  assert.equal(url.hostname, 'blobs.example');
  const path = decodeURIComponent(url.pathname);
  const current = blobs.get(path);
  const headers = new Headers(options.headers);
  if (options.method === 'put') {
    if ((headers.get('if-match') && headers.get('if-match') !== current?.etag) ||
        (headers.get('if-none-match') === '*' && current)) return new Response(null, { status: 412 });
    const etag = '"' + (++revision) + '"';
    blobs.set(path, { body: options.body, etag });
    return new Response(null, { status: 200, headers: { etag } });
  }
  if (url.searchParams.has('prefix')) {
    const prefix = url.searchParams.get('prefix');
    const entries = [...blobs.keys()].filter(key => key.startsWith(path + '/' + prefix));
    // Exercise iteration beyond the first page as well as an empty bucket.
    const i = Number(url.searchParams.get('cursor') || 0);
    return Response.json({
      blobs: entries.slice(i, i + 1).map(entry => ({ key: entry.slice(path.length + 1), etag: blobs.get(entry).etag })),
      next_cursor: i + 1 < entries.length ? String(i + 1) : undefined,
    });
  }
  return current ? new Response(current.body, { headers: { etag: current.etag } }) : new Response(null, { status: 404 });
};

function request(path, payload, authorized = false) {
  return new Request(origin + '/.netlify/functions/' + path, {
    method: payload ? 'POST' : 'GET',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      ...(authorized ? { Authorization: 'Studio ' + Buffer.from(password).toString('base64') } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
}

const engagement = (kind, payload) => publicHandler(request('engagement?kind=' + kind, payload), context);
const dashboard = (what, payload) => studioHandler(request('studio?dashboard=' + what, payload, true), context);
const rows = async (response) => (await response.json()).reviews;

assert.equal((await studioHandler(request('studio?dashboard=stats'), context)).status, 401);
const visitor = randomUUID();
const session = randomUUID();
assert.equal((await engagement('visit', { visitor, session })).status, 200);
assert.equal((await engagement('visit', { visitor, session })).status, 200);
assert.equal((await engagement('visit', { visitor, session: randomUUID() })).status, 200);
const stats = await (await dashboard('stats')).json();
assert.equal(stats.days.length, 7);
assert.equal(stats.days.at(-1).visitors, 1);
assert.equal(stats.days.at(-1).sessions, 2);

assert.equal((await engagement('reviews', { name: 'X', text: 'Qısa' })).status, 400);
assert.equal((await engagement('reviews', { name: 'Test istifadəçisi', text: 'Bu mətn yalnız lokal sınaq üçündür.' })).status, 202);
assert.deepEqual(await rows(await engagement('reviews')), []);
const [item] = await rows(await dashboard('reviews'));
assert.equal(item.state, 'pending');
assert.equal((await dashboard('reviews', { id: item.id, from: 'pending', to: 'published' })).status, 200);
assert.equal((await rows(await engagement('reviews'))).length, 1);
assert.equal((await dashboard('reviews', { id: item.id, from: 'published', to: 'hidden' })).status, 200);
assert.deepEqual(await rows(await engagement('reviews')), []);
assert.equal((await dashboard('reviews', { id: item.id, from: 'hidden', to: 'delete' })).status, 200);
assert.deepEqual(await rows(await dashboard('reviews&state=hidden')), []);

// A comment for one project is moderated like a review but never shows on the site-wide list.
const projectId = '_UyseScmQWY';
const commentOn = (ip, body) => publicHandler(request('engagement?reviews=1', body), { ...context, ip });
assert.equal((await commentOn('p0', { name: 'Test', text: 'Layihə üçün sınaq şərhi.', projectId: 'yoxdur' })).status, 400);
assert.equal((await commentOn('p1', { name: 'Test', text: 'Layihə üçün sınaq şərhi.', projectId })).status, 202);
const [comment] = await rows(await dashboard('reviews&scope=project'));
assert.equal(comment.projectId, projectId);
assert.equal((await dashboard('reviews', { id: comment.id, from: 'pending', to: 'published' })).status, 200);
assert.deepEqual(await rows(await engagement('reviews')), []);
assert.equal((await rows(await publicHandler(request('engagement?reviews=1&project=' + projectId), context))).length, 1);
assert.equal((await dashboard('reviews', { id: comment.id, from: 'published', to: 'delete' })).status, 200);
console.log('Engagement tests passed: private moderation, publishing, hiding, deletion, project comments and deduplicated traffic.');
