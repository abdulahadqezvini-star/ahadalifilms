// Node >=22.15. Run with node tests/video11.mjs. No network or external packages.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { uploadVideo, VIDEO_CHUNK_BYTES as chunk, MAX_VIDEO_BYTES } from '../admin/video11.js';

const data = JSON.parse(readFileSync(new URL('../data/content.json', import.meta.url)));
const maps = new Map();
globalThis.mockStore = name => {
  if (!maps.has(name)) maps.set(name, new Map());
  const map = maps.get(name);
  return {
    async get(key) { return map.get(key) ?? null; },
    async set(key, value, opts) {
      if (opts?.onlyIfNew && map.has(key)) return { modified: false };
      map.set(key, value);
      return { modified: true };
    },
    async setJSON(...args) { return this.set(...args); },
    async delete(key) { map.delete(key); },
  };
};
registerHooks({
  resolve(specifier, context, next) {
    const code = {
      sharp: 'export default function sharp(){throw Error("unexpected image")}',
      '@netlify/blobs': 'export const getStore=o=>mockStore(o.name),getDeployStore=o=>mockStore("preview-"+o.name);',
    }[specifier];
    return code ? { url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true }
      : next(specifier, context);
  }
});
const studio = (await import('../netlify/functions/studio.mjs')).default;
const video = (await import('../netlify/functions/video.mjs')).default;
const origin = 'https://example.netlify.app';
const context = { ip: 'test', deploy: { context: 'production' } };
const salt = 'a'.repeat(32);
process.env.STUDIO_PASSWORD_HASH = salt + ':' + scryptSync('editor', salt, 32).toString('hex');
process.env.STUDIO_GITHUB_REPO = 'mock/test';
process.env.STUDIO_GITHUB_TOKEN = 'mock';
globalThis.fetch = () => { throw Error('unexpected network request'); };
function post(body, query = { video: 'chunk' }, headers = {}) {
  return studio(new Request(origin + '/.netlify/functions/studio?' + new URLSearchParams(query), {
    method: 'POST', body,
    headers: { Authorization: 'Studio ' + btoa('editor'), Origin: origin, 'Content-Type': 'application/json', ...headers },
  }), context);
}
const get = (url, range, method = 'GET', ctx = context) =>
  video(new Request(url, { method, headers: range ? { Range: range } : {} }), ctx);

assert.equal((await post('{}', undefined, { Authorization: '' })).status, 401);
assert.equal((await post('{}', undefined, { Origin: 'https://other.example' })).status, 403);
assert.equal((await post('x'.repeat(4500001))).status, 413);
assert.equal((await post(JSON.stringify({size: MAX_VIDEO_BYTES + 1, index:0}))).status, 400);
assert.equal((await post(JSON.stringify({size: 1, index:0, content:'!!=='}))).status, 400);
const marker = 'https://local-video.invalid/demo.mp4';
data.projects[0] = {...data.projects[0], section:'portfolio', platform:'mp4', url:marker};
const blocked = await post(JSON.stringify({data, revision:'a'.repeat(40), uploads:{}}), {});
assert.equal(blocked.status, 400);
assert.match((await blocked.json()).error, /Lokal video/);

function box(type, ...parts) {
  const payload = Buffer.concat(parts);
  const header = Buffer.alloc(8);
  header.writeUInt32BE(payload.length + 8);
  header.write(type, 4);
  return Buffer.concat([header, payload]);
}
const ftyp = box('ftyp', Buffer.from('isom0000'));
const handler = box('hdlr', Buffer.alloc(8), Buffer.from('vide'), Buffer.alloc(12));
const moov = box('moov', box('trak', box('mdia', handler)));
const movie = Buffer.concat([ftyp, box('mdat', Buffer.alloc(chunk, 7)), moov]);
let requests = 0;
async function call(method, body, query) {
  assert.equal(method,'POST');
  assert.ok(body.length < 4500000);
  requests++;
  const response = await post(body, query);
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  if (!result.url) {
    const pending = origin + '/.netlify/functions/video?id=' + result.id + '.mp4';
    assert.equal((await get(pending)).status,404);
    const outOfOrder = {id:result.id, size:chunk + 2, index:1, content:'AAAA'.slice(0,3)+'='};
    assert.equal((await post(JSON.stringify(outOfOrder))).status,409);
  }
  return result;
}
const progress = [];
const url = await uploadVideo(new File([movie], 'film.MP4'), call, p => progress.push(p));
assert.equal(requests,2);
assert.deepEqual(progress,[0,99,100]);
assert.match(url,/^https:\/\/example\.netlify\.app\/\.netlify\/functions\/video\?id=[0-9a-f-]{36}\.mp4$/);
const full = await get(url);
assert.equal(full.status,200);
assert.equal(full.headers.get('Content-Type'),'video/mp4');
assert.deepEqual(Buffer.from(await full.arrayBuffer()),movie);
const head = await get(url,null,'HEAD');
assert.equal(head.body,null);
assert.equal(head.headers.get('Accept-Ranges'),'bytes');
assert.equal(Number(head.headers.get('Content-Length')),movie.length);
assert.equal((await get(url,null,'POST')).status,405);
assert.equal((await get(url,null,'GET',{deploy:{context:'deploy-preview'}})).status,404);
for (const [range,start,end] of [['0-1',0,1],['-9',movie.length-9,movie.length-1],
    [chunk+'-',chunk,movie.length-1],[(chunk-7)+'-'+(chunk+22),chunk-7,chunk+22]]) {
  const part = await get(url, 'bytes='+range);
  assert.equal(part.status,206);
  assert.equal(part.headers.get('Content-Range'),'bytes '+start+'-'+end+'/'+movie.length);
  assert.deepEqual(Buffer.from(await part.arrayBuffer()),movie.subarray(start,end+1));
}
for (const range of ['-0','99-1','3-5,7-11',movie.length+'-']) {
  const invalid = await get(url,'bytes='+range);
  assert.equal(invalid.status,416);
  assert.equal(invalid.headers.get('Content-Range'),'bytes */'+movie.length);
}
for (const invalid of [Buffer.from('<html>'),ftyp,Buffer.concat([ftyp,moov])])
  await assert.rejects(uploadVideo(new File([invalid],'bad.mp4'),call),/düzgün video/);
await assert.rejects(uploadVideo({name:'big.mp4',size:MAX_VIDEO_BYTES+1},call),/18 MiB/);
const maxMovie = Buffer.concat([ftyp, box('mdat', Buffer.alloc(MAX_VIDEO_BYTES - ftyp.length - moov.length - 8)), moov]);
const maxURL = await uploadVideo(new File([maxMovie], 'max.mp4'), call);
assert.deepEqual(Buffer.from(await (await get(maxURL)).arrayBuffer()), maxMovie);
if (process.argv.includes('--ffmpeg')) {
  const clip = execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','color=blue:s=64x64:d=1',
    '-c:v','libx264','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  const src = await uploadVideo(new File([clip],'test.mp4',{type:'video/mp4'}),call);
  assert.deepEqual(Buffer.from(await (await get(src)).arrayBuffer()),clip);
  console.log('PASS H.264 round trip');
}
console.log('PASS video authentication, origin, size, chunk order, format, publish, HEAD, ranges and local marker checks.');
