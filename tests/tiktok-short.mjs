import assert from 'node:assert/strict';
import {cover18} from '../netlify/lib/cover18.mjs';
const full='https://www.tiktok.com/@demo.author/video/7532900036032744722';
const vm='https://vm.tiktok.com/ZTestABC/';
const vt='https://vt.tiktok.com/ZTestDEF/';
const web='https://www.tiktok.com/t/ZTestGHI/';
const request=(url,resolveShort=true)=>cover18(new Request('https://example.org/',{
  method:'POST',headers:{'Content-Type':'application/json'},body: JSON.stringify({url,resolveShort}),
}));
const original=globalThis.fetch;
let calls,targets;
function reset(...steps){calls=[];targets=steps}
try {
  globalThis.fetch=async (url,opts)=>{
    calls.push(url);
    assert.equal(opts.redirect,'manual');
    assert.equal(opts.credentials,'omit');
    assert(!opts.headers && opts.signal);
    const destination=targets.shift();
    return destination ? new Response(null,{status:302,headers:{location:destination}}) : new Response();
  };
  for(const start of [vm,vt,web,'https://tiktok.com/t/ZTestGHI/']){
    reset(full+'?tracking_id=unused#fragment');
    assert.deepEqual(await (await request(start+'?ref=unused')).json(),{url:full});
    assert.deepEqual(calls,[start]);
  }
  reset(web,vt,full);
  assert.deepEqual(await (await request(vm)).json(),{url:full});
  assert.deepEqual(calls,[vm,web,vt]);
  reset();
  assert.equal((await request(vm,false)).status,400);
  assert.deepEqual(calls,[]);
  for(const invalid of ['https://example.org/','https://vm.tiktok.com.example.org/ZTest/',
    'http://vm.tiktok.com/ZTest/', 'https://user@vm.tiktok.com/ZTest/',
    'https://vt.tiktok.com:8080/ZTest/', 'https://www.tiktok.com/anything',
    'https://www.tiktok.com/@demo/photo/7532900036032744722', 'https://www.tiktok.com/@demo/video/abc']){
    reset();
    assert.equal((await request(invalid)).status,422);
    assert.deepEqual(calls,[]);
    reset(invalid);
    assert.equal((await request(vm)).status,422);
    assert.deepEqual(calls,[vm]);
  }
  for(const steps of [[vm],[vt,vm],[vt,web,'https://vt.tiktok.com/ZTestNEW/',full],[]]){
    reset(...steps);
    assert.equal((await request(vm)).status,422);
    assert(calls.length<=3);
  }
  console.log('PASS: TikTok short links, canonical URL, redirect restrictions and fallback.');
}finally{globalThis.fetch=original}
