import assert from 'node:assert/strict';
import {folder18} from '../netlify/lib/folder18.mjs';
import resolve from '../netlify/functions/yandex.mjs';

const root='https://disk.yandex.com/d/example123';
const endpoint='https://example.org/.netlify/functions/';
const list=(url=root+'/Toy',offset=0)=>folder18(new Request(endpoint+'studio?dashboard=folder',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url,offset,media:'video'})
}));
const play=(url,extra='')=>resolve(new Request(endpoint+'yandex?url='+encodeURIComponent(url)+extra));
const file='https://downloader.disk.yandex.ru/disk/test?signature=private';
const entry=(name,mime_type)=>({name,type:'file',path:'/Toy/'+name,mime_type,file});
const videos=[entry("Bəy + gəlin #1's & 2.MP4",'video/mp4'),entry('test.m4v','video/x-m4v'),entry('test.webm','video/webm')];
const all=[...videos,videos[1],{type:'dir'},entry('photo.jpg','image/jpeg'),entry('wrong.mp4','text/html'),
  entry('bad.webm','video/mp4'),entry('movie.avi','video/x-msvideo'),entry('x'.repeat(2000)+'.mp4'),
  entry('../bad.mp4'),entry('line\nbreak.mp4'),{...videos[1],path:'/Other/test.m4v'}];
const original=globalThis.fetch;
let response,params;
globalThis.fetch=async(raw,options)=>{
  const u=new URL(raw);
  assert.equal(u.origin+u.pathname,'https://cloud-api.yandex.net/v1/disk/public/resources');
  assert.equal(options.redirect,'error');
  params=u.searchParams;
  return Response.json(response);
};
try {
  response={type:'dir',_embedded:{offset:0,total:all.length+2,items:all}};
  const result=await (await list()).json();
  assert.equal(params.get('public_key'),root);
  assert.equal(params.get('path'),'/Toy');
  assert.equal(result.folders,1);
  assert.equal(result.skipped,all.length-4);
  assert.equal(result.next,all.length);
  assert.deepEqual(result.items,videos.map(v=>({title:v.name,url:root+'?path='+encodeURIComponent(v.path).replace(/'/g,'%27')})));
  for (const [i,item] of result.items.entries()) {
    response={...videos[i],preview:'https://example.org/injected'};
    const res=await play(item.url);
    assert.equal(res.status,302);
    assert.equal(res.headers.get('location'),file);
    assert.equal(params.get('path'),videos[i].path);
    assert.equal(params.get('public_key'),root);
    assert.equal((await play(item.url,'&width=640')).status,422);
  }
  response={type:'dir',_embedded:{offset:all.length,total:all.length+2,items:[entry('a.mp4'),entry('b.m4v','application/octet-stream')]}};
  const next=await (await list(root+'?path=%2FToy',result.next)).json();
  assert.equal(next.next,null);
  assert.equal(next.items.length,2);
  assert.equal(params.get('offset'),String(all.length));
  const url=result.items[0].url;
  for (const [change,status] of [[{type:'dir'},422],[{mime_type:'image/jpeg'},422],[{mime_type:'text/html'},422],
    [{file:'https://downloader.disk.yandex.ru.invalid/disk/path'},502],[{file:'https://downloader.disk.yandex.ru/preview/abc'},422]]) {
    response={...videos[0],...change};
    assert.equal((await play(url)).status,status);
  }
  for (const tail of ['?path=%2F..%2Ftest.mp4','?path=%2Fok.mp4&evil=1','?path=%2Fbad%00.mp4']) {
    assert.equal((await play(root+tail)).status,400);
  }
  console.log('PASS video folder pagination, stable paths, formats, filtering and safe redirects');
} finally {globalThis.fetch=original;}
