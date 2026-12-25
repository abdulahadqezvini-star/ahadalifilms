import assert from 'node:assert/strict';
import yandex, { config } from '../netlify/functions/yandex.mjs';

const original = globalThis.fetch;
const link = 'https://disk.yandex.ru/i/abc_123-Z';
const href = 'https://downloader.disk.yandex.ru/disk/key/file%3D?filename=film.mp4&sig=ab%2B';
const root = 'https://example.org/.netlify/functions/yandex?url=';
const request = (url = link, method = 'GET', extra = '') =>
  yandex(new Request(root + encodeURIComponent(url) + extra, { method }));
let count = 0;
async function rejected(result, status) {
  assert.equal(result.status, status);
  assert.equal(result.headers.has('location'), false);
  assert.ok((await result.json()).error);
  count++;
}
try {
  let calls = 0;
  let reply;
  let last;
  globalThis.fetch = async (url, options) => {
    calls++;
    last = { url, options };
    return reply();
  };
  await rejected(await request(link, 'POST'), 405);
  for (const bad of ['', 'http://yadi.sk/d/abcdef', link + '/file', link + '?foo', link + '#x',
    'https://disk.yandex.ru.evil.org/i/abcdef', 'https://x@yadi.sk/d/abcdef',
    'https://yadi.sk/d/abc', 'https://yadi.sk/d/' + 'x'.repeat(129),
    'https://yadi.sk:8080/d/abcdef', 'https://yadi.sk/d/../i/abcdef']) {
    await rejected(await request(bad), 400);
  }
  await rejected(await request(link, 'GET', '&url=x'), 400);
  await rejected(await request(link, 'GET', '&path=extra'), 400);
  assert.equal(calls, 0);

  reply = () => Response.json({ href, method: 'GET', templated: false });
  for (const host of ['disk.yandex.ru', 'disk.yandex.com', 'disk.yandex.az', 'disk.360.yandex.ru', 'yadi.sk']) {
    for (const route of ['i', 'd']) {
      const key = 'https://' + host + '/' + route + '/example-_1';
      const res = await request(key + '/');
      assert.equal(res.status, 302);
      assert.equal(res.headers.get('location'), href);
      assert.match(res.headers.get('cache-control'), /no-store/);
      assert.equal(last.url, 'https://cloud-api.yandex.net/v1/disk/public/resources/download?public_key=' + encodeURIComponent(key));
      assert.equal(last.options.redirect, 'error');
      assert.ok(last.options.signal instanceof AbortSignal);
      count++;
    }
  }
  assert.equal(calls, 10);
  for (const bad of [undefined, 'invalid', href.replace('https:', 'http:'), href.replace('.ru/', '.ru.evil.org/'),
    href.replace('.ru/', '.ru:8080/'), href.replace('downloader', 'x@downloader'), 'https://example.org/disk/test']) {
    reply = () => Response.json({ href: bad });
    await rejected(await request(), 502);
  }
  for (const folder of [href.replace('/disk/', '/zip/'), href.replace('.mp4', '.zip'), href + '&content_type=application%2Fzip']) {
    reply = () => Response.json({ href: folder });
    await rejected(await request(), 422);
  }
  const zip = href.replace('.mp4', '.zip') + '&content_type=application%2Fzip';
  for (const [meta, ok] of [[{ type: 'file', name: 'Proqram.zip' }, true], [{ type: 'dir', name: 'Qovluq.zip' }, false], [{ type: 'dir', name: 'Qovluq' }, false]]) {
    globalThis.fetch = async url => Response.json(String(url).includes('/resources/download') ? { href: zip } : meta);
    const res = await request();
    if (ok) { assert.equal(res.status, 302); assert.equal(res.headers.get('location'), zip); count++; }
    else await rejected(res, 422);
    await rejected(await request(link, 'GET', '&play=1'), 422);
  }
  globalThis.fetch = async (url, options) => { calls++; last = { url, options }; return reply(); };
  for (const [status, expected] of [[403,403], [404,404], [409,422], [429,429], [500,502], [302,502]]) {
    reply = () => new Response(null, { status });
    const res = await request();
    if (status === 429) assert.equal(res.headers.get('retry-after'), '60');
    await rejected(res, expected);
  }
  reply = () => { throw new DOMException('timeout', 'TimeoutError'); };
  await rejected(await request(), 504);
  reply = () => new Response('invalid');
  await rejected(await request(), 502);
  const direct='https://mds.storage.yandex.net/get-disk/file?sig=temporary';
  for (const src of [direct,'https://mds.storage.yandex.net.example.org/file','http://mds.storage.yandex.net/video']) {
    globalThis.fetch=async(url,options)=>{
      if(String(url).startsWith('https://cloud-api.yandex.net/'))return Response.json({href});
      assert.equal(String(url),href);
      assert.equal(options.redirect,'manual');
      assert.equal(options.headers.Range,'bytes=0-1');
      return new Response(null,{status:302,headers:{location:src}});
    };
    const r=await request(link,'GET','&play=1');
    if(src===direct){
      assert.deepEqual(await r.json(),{src});
      assert.match(r.headers.get('cache-control'),/no-store/);
    }else await rejected(r,502);
  }
  await rejected(await request(link,'GET','&play=1&width=200'),400);
  await rejected(await request(link,'GET','&play=1&play=1'),400);
  assert.deepEqual(config.rateLimit, { windowLimit: 90, windowSize: 60, aggregateBy: ['ip', 'domain'] });
  console.log('Yandex Disk mock checks passed:', count);
} finally {
  globalThis.fetch = original;
}
