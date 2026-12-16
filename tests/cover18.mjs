import assert from 'node:assert/strict';
import {cover18,resolveCover} from '../netlify/lib/cover18.mjs';
const ig='https://www.instagram.com/reel/Dg3UOgSNo0q/';
const tt='https://www.tiktok.com/@ahadalifilms/video/7532900036032744722';
const pic='https://scontent-otp1-1.cdninstagram.com/video.jpg?v=1&n=2';
const thumbnail='https://p16-sign.tiktokcdn.com/poster.jpeg';
const request=url=>cover18(new Request('https://example.org',{method:'POST',body:JSON.stringify({url}),headers:{'Content-Type':'application/json'}}));
const html=text=>new Response(text,{headers:{'content-type':'text/html; charset=utf-8'}});
const original=globalThis.fetch;
let calls=[],reply;
try{
  globalThis.fetch=async (url,opts)=>{
    assert.equal(opts.redirect,'error');
    assert.ok(opts.signal);
    calls.push(url);
    return reply();
  };
  for(const bad of [ig+'path','https://www.instagram.com.evil.org/reel/id/',tt+'wrong','http://127.0.0.1/',ig.repeat(250)])assert.equal((await request(bad)).status,400);
  assert.equal(calls.length,0);
  reply=()=>html('<meta content="A &amp; B &#x2665;" property="og:title"><meta property="og:image" content="'+pic.replace('&','&amp;')+'">');
  assert.deepEqual(await (await request(ig+'?utm_source=test')).json(),{image:pic,title:'A & B ♥'});
  assert.equal(calls[0],ig);
  reply=()=>Response.json({type:'video',title:'Title',thumbnail_url:thumbnail});
  assert.deepEqual(await (await request(tt)).json(),{image:thumbnail,title:'Title'});
  assert.equal(calls[1],'https://www.tiktok.com/oembed?url='+encodeURIComponent(tt));
  reply=()=>calls.at(-1).includes('oembed')?Response.json({type:'video'}):html('<img src="'+thumbnail+'" alt="Video Cover">');
  assert.deepEqual(await resolveCover('tiktok','7532900036032744722'),{image:thumbnail});
  for(const image of [pic.replace('.com/','.com.invalid/'),pic.replace('https:','http:'),pic.replace('.jpg','.mp4'),thumbnail]){
    reply=()=>html('<meta property="og:image" content="'+image+'">');
    assert.equal((await request(ig)).status,422);
  }
  for(const cb of [()=>html('a'.repeat(1500001)),()=>new Response(null,{status:302}),()=>html(''),()=>{throw new Error()}]){
    reply=cb;
    assert.equal(await resolveCover('instagram','Dg3UOgSNo0q'),null);
  }
  console.log('PASS public cover metadata, canonical links, size, unavailable and redirect checks');
}finally{globalThis.fetch=original}
