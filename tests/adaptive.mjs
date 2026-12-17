import assert from 'node:assert/strict';
import adaptive from '../netlify/functions/adaptive.mjs';
import { variants } from '../netlify/lib/peyman-hls.mjs';
import { publicRef } from '../netlify/lib/folder18.mjs';

const root = 'https://example.org/.netlify/functions/adaptive?';
const request = (query, method='GET') => adaptive(new Request(root + query, {method}));
const fetchOriginal = globalThis.fetch;
let calls = 0;
const signed = 'https://mds.storage.yandex.net/get-disk/file?sig=abc%2B&flag=1';
try {
  globalThis.fetch = async () => { calls++; throw Error('Unexpected request'); };
  for (const query of ['', 'quality=unknown', 'quality=__proto__', 'quality=hd&quality=uhd',
    'quality=hd&url=https://example.org', 'quality=auto&extra']) {
    assert.equal((await request(query)).status, 400);
  }
  assert.equal((await request('quality=hd','POST')).status,405);
  const master = await request('quality=auto');
  assert.equal(master.status,200);
  assert.match(master.headers.get('cache-control'),/no-store/);
  assert.equal(master.headers.get('content-type'),'application/vnd.apple.mpegurl');
  const lines = (await master.text()).trim().split('\n');
  assert.equal(lines[0],'#EXTM3U');
  const urls = lines.filter(line=>!line.startsWith('#'));
  assert.deepEqual(urls,['hd','uhd'].map(key=>'/.netlify/functions/adaptive?quality='+key));
  assert.equal(await (await request('quality=auto','HEAD')).text(),'');
  assert.equal(calls,0);
  for (const [index,key] of ['hd','uhd'].entries()) {
    const variant = variants[key];
    const info = lines[lines.indexOf(urls[index])-1];
    assert(info.includes('RESOLUTION=' + ['1920x1080','3840x2160'][index]));
    assert(info.includes('BANDWIDTH='+variant.bandwidth+',AVERAGE-BANDWIDTH='+variant.average));
    assert(info.includes('CODECS="'+variant.codecs+'"'));
    assert(variant.average>0 && variant.bandwidth>=variant.average);
    const ref = publicRef(variant.url);
    assert(ref,'Missing valid Yandex public link: '+key);
    let api=0,hop=0;
    const target='https://downloader.disk.yandex.ru/disk/key?filename='+key+'.mp4';
    globalThis.fetch = async (input,options)=>{
      const url=new URL(input);
      if(url.hostname==='cloud-api.yandex.net'){
        api++;
        assert.equal(url.searchParams.get('public_key'),ref.key);
        assert.equal(url.searchParams.get('path'),ref.path||null);
        return Response.json({type:'file',mime_type:'video/mp4',file:target,href:target});
      }
      hop++;
      assert.equal(url.href,target);
      assert.equal(options.redirect,'manual');
      assert.equal(options.headers.Range,'bytes=0-1');
      return new Response(null,{status:302,headers:{Location:signed}});
    };
    const response=await request('quality='+key);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-type'),'application/vnd.apple.mpegurl');
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.equal(api,1);
    assert.equal(hop,1);
    const text=await response.text();
    const entries=text.trim().split('\n');
    assert.equal(entries[0],'#EXTM3U');
    assert.equal(entries.at(-1),'#EXT-X-ENDLIST');
    const map=entries.find(line=>line.startsWith('#EXT-X-MAP:'));
    assert(map?.includes('URI="'+signed+'"'));
    assert.match(map,/BYTERANGE="[0-9]+@0"/);
    const ranges=s=>s.split(/\r?\n/).filter(line=>/^#(EXTINF:|EXT-X-BYTERANGE:)/.test(line));
    assert.deepEqual(ranges(text),ranges(variant.playlist));
    const segments=entries.filter(line=>line && !line.startsWith('#'));
    assert(segments.length>0 && segments.every(line=>line===signed));
    assert.equal(segments.length,entries.filter(line=>line.startsWith('#EXT-X-BYTERANGE:')).length);
    assert.equal(await (await request('quality='+key,'HEAD')).text(),'');
  }
  globalThis.fetch=async()=>new Response(null,{status:429});
  assert.equal((await request('quality=hd')).status,429);
  console.log('PASS HLS master, both byte-range variants, one redirect per request, invalid requests and rate limits');
} finally {
  globalThis.fetch=fetchOriginal;
}
