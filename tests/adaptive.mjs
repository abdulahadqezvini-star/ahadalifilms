import assert from 'node:assert/strict';
import content from '../data/content.json' with { type: 'json' };
import { validateAdaptive } from '../js/adaptive-schema.mjs';
import { sections, validateContent } from '../js/studio-content.mjs';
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
  const pair = {
    hd:{...variants.hd, width:1080,height:1920,url:'https://disk.yandex.ru/i/example-1080'},
    uhd:{...variants.uhd, width:2160,height:3840,url:'https://disk.yandex.ru/d/example-2160?path=%2FUHD.mp4'}
  };
  assert(validateAdaptive(pair));
  const draft = structuredClone(content);
  const item = draft.projects.find(p=>p.id==='adil-toy-klipi');
  Object.assign(item,{adaptive:pair,url:pair.hd.url,alsoIn:[]});
  for (const section of sections) {
    item.section=section;
    for(const ratio of ['9:16','auto']){
      item.ratio=ratio;
      validateContent(draft);
    }
  }
  item.ratio='16:9';
  assert.throws(()=>validateContent(draft),/1080p/);
  item.ratio='auto';
  item.url='https://disk.yandex.ru/i/example-other';
  assert.throws(()=>validateContent(draft),/1080p/);
  for(const bad of [
    {url:'https://example.org/file.mp4'}, {url:pair.uhd.url}, {width:1920,height:1080},
    {width:null}, {height:720}, {frameRate:60}, {codecs:'avc1.640029,mp4a.40.2"\n#EXT-X-KEY'},
    {average:-1}, {bandwidth:'9999999'}, {bandwidth:Infinity}, {extra:1},
    ...[
      '#EXT-X-KEY:METHOD=AES-128,URI="https://example.org/"\n#EXT-X-MAP:',
      '#EXT-X-MAP:URI="evil",', '#EXT-X-MAP:BAD'
    ].map(tag=>({playlist:pair.hd.playlist.replace('#EXT-X-MAP:',tag)})),
    {playlist:pair.hd.playlist.replace('#EXTINF:2.000000,','#EXTINF:1.000000,')},
    {playlist:pair.hd.playlist.replace(/#EXT-X-BYTERANGE:\d+@\d+/,'#EXT-X-BYTERANGE:100@2')},
    {playlist:pair.hd.playlist.replace('#EXT-X-ENDLIST','https://example.org/')}
  ])assert.equal(validateAdaptive({...pair,hd:{...pair.hd,...bad}}),false);
  const project={id:'sample-Adaptive_7',platform:'mp4',published:true,section:'test',url:pair.uhd.url,adaptive:pair};
  content.projects.push(project);
  try {
    const prefix='id='+project.id+'&quality=';
    for(const query of ['id=&quality=auto','id=a&id=a&quality=hd','id=a/b&quality=hd',
      'id='+project.id+'&quality=auto&url=x'])assert.equal((await request(query)).status,400);
    assert.equal((await request('id=unknown&quality=hd')).status,404);
    const body=await (await request(prefix+'auto')).text();
    assert.match(body,/RESOLUTION=1080x1920/);
    assert.match(body,/RESOLUTION=2160x3840/);
    assert.deepEqual(body.trim().split('\n').filter(line=>line.startsWith('/')),
      ['hd','uhd'].map(k=>'/.netlify/functions/adaptive?'+prefix+k));
    for(const bad of [{published:false},{platform:'youtube'},{localVideo:'override.mp4'},
      {url:'https://disk.yandex.ru/i/mismatched'}, {adaptive:undefined},
      {adaptive:{...pair,uhd:{...pair.uhd,playlist:'#EXTM3U'}}}]) {
      content.projects[content.projects.length-1]={...project,...bad};
      assert.equal((await request(prefix+'hd')).status,404);
    }
    assert.equal(calls,0);
    content.projects[content.projects.length-1]=project;
    for(const key of ['hd','uhd']){
      project.url=pair[key].url;
      const ref=publicRef(project.url);
      let requests=0;
      globalThis.fetch=async input=>{
        const url=new URL(input);
        requests++;
        if(requests===1){
          assert.equal(url.searchParams.get('public_key'),ref.key);
          assert.equal(url.searchParams.get('path'),ref.path??null);
          const file='https://downloader.disk.yandex.ru/disk/demo?filename=file.mp4';
          return Response.json({type:'file',mime_type:'video/mp4',file,href:file});
        }
        return new Response(null,{status:302,headers:{Location:signed}});
      };
      const response=await request(prefix+key);
      assert.equal(response.status,200);
      assert((await response.text()).includes('URI="'+signed+'"'));
      assert.equal(requests,2);
    }
  }finally{content.projects.pop();}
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
