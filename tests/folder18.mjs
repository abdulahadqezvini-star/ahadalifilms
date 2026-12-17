import assert from 'node:assert/strict';
import {folder18, publicRef} from '../netlify/lib/folder18.mjs';
import resolve from '../netlify/functions/yandex.mjs';

const base='https://disk.yandex.ru/d/test1234';
const endpoint='https://example.org/.netlify/functions/';
const folder=(url=base,offset=0)=>folder18(new Request(endpoint+'studio?dashboard=folder',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url,offset})
}));
const photo=(url,extra='')=>resolve(new Request(endpoint+'yandex?url='+encodeURIComponent(url)+extra));
const preview='https://downloader.disk.yandex.ru/preview/abc?size=640x';
const file='https://downloader.disk.yandex.ru/disk/test?filename=test.jpg';
const item={type:'file',mime_type:'image/jpeg',name:"Bəy+gəlin #1's.jpg",path:"/Toy/Bəy+gəlin #1's.jpg"};
const media={...item,preview,file};
const original=globalThis.fetch;
let calls=0,params,respond;
globalThis.fetch=async (raw,opts)=>{
  const url=new URL(raw);
  assert.equal(url.origin+url.pathname,'https://cloud-api.yandex.net/v1/disk/public/resources');
  assert.equal(opts.redirect,'error');
  assert.ok(opts.signal);
  params=url.searchParams;
  calls++;
  return respond();
};
try{
  for(const invalid of [base+'?foo=1',base+'?path=%2F..%2Fa.jpg',base+'?path=%2F%2Ffoo',base+'#f',base+'?path=%2Ffile&path=%2Fother',base.replace('.ru/','.ru.invalid/'),'file:///tmp','http://disk.yandex.ru/d/abcdef']){
    assert.equal(publicRef(invalid,true),null);
    assert.equal((await folder(invalid)).status,400);
    assert.equal((await photo(invalid)).status,400);
  }
  for(const extra of ['&width=2','&width=-1','&width=3000','&width=500&width=510','&width=640&other=1'])assert.equal((await photo(base,extra)).status,400);
  assert.equal((await folder(base,-3)).status,400);
  assert.equal(calls,0);
  const entries=[item,item,{type:'dir'}, {...item,mime_type:'video/mp4'}, {...item,mime_type:'image/svg+xml'}];
  respond=()=>Response.json({type:'dir',_embedded:{offset:0,total:25,items:entries}});
  let r=await folder(base+'/Toy');
  assert.equal(r.status,200);
  assert.match(r.headers.get('cache-control'),/no-store/);
  const payload=await r.json();
  assert.equal(params.get('public_key'),base);
  assert.equal(params.get('path'),'/Toy');
  assert.equal(payload.next,5);
  assert.equal(payload.folders,1);
  assert.equal(payload.skipped,3);
  assert.equal(payload.items.length,1);
  const [{image,title}]=payload.items;
  assert.equal(title,item.name);
  assert.equal(image,base+'?path='+encodeURIComponent(item.path).replace(/'/g,'%27'));
  assert.deepEqual(publicRef(image),{key:base,path:item.path});
  const twenty=Array.from({length:20},(_,i)=>({...item,name:i+'.jpg',path:'/Toy/'+i+'.jpg'}));
  respond=()=>Response.json({type:'dir',_embedded:{offset:5,total:25,items:twenty}});
  r=await folder(base+'?path=%2FToy',5);
  assert.equal(params.get('offset'),'5');
  const page=await r.json();
  assert.equal(page.items.length,20);
  assert.equal(page.next,null);
  // Public resource paths are relative to the shared directory, not the account.
  // Exercise a root photo and an explicitly selected, URL-encoded subdirectory.
  const album='/Toy/Çəkiliş + 1';
  for(const path of ['',album]){
    const direct={...item,path:path+'/'+item.name};
    const entries=[
      direct,
      {...direct,path:'/Other/'+item.name},
      {...direct,path:path+'/nested/'+item.name},
      {...direct,name:'not-the-returned-name.jpg'},
      {...direct,name:'not-a-photo.mp4',path:path+'/not-a-photo.mp4'},
      {type:'dir',name:'nested',path:path+'/nested'}
    ];
    respond=()=>Response.json({type:'dir',path:path||'/',_embedded:{offset:0,limit:100,total:entries.length,items:entries}});
    const result=await folder(path?base+'?path='+encodeURIComponent(path):base);
    assert.equal(result.status,200);
    assert.equal(params.get('path'),path||null);
    const listed=await result.json();
    assert.equal(listed.items.length,1);
    assert.equal(listed.skipped,4);
    assert.equal(listed.folders,1);
    assert.equal(listed.next,null);
    assert.deepEqual(publicRef(listed.items[0].image),{key:base,path:direct.path});
    respond=()=>Response.json({...direct,preview,file});
    assert.equal((await photo(listed.items[0].image,'&width=640')).headers.get('location'),preview);
    assert.equal(params.get('path'),direct.path);
  }
  // A partial final page is valid. An empty continuation while total says more
  // files remain must fail instead of silently committing a truncated selection.
  for(const invalid of [
    {items:[],total:101}, {items:[item],total:100}, {items:[item],total:'101'},
    {items:[item],total:101,limit:0}, {items:[item,item],total:102,limit:1}
  ]){
    respond=()=>Response.json({type:'dir',_embedded:{offset:100,...invalid}});
    const failure=await folder(base+'/Toy',100);
    assert.equal(failure.status,502);
    assert.ok((await failure.json()).error);
  }
  for(const items of [[],[item]]){
    respond=()=>Response.json({type:'dir',_embedded:{items,offset:100,limit:100,total:100+items.length}});
    const final=await folder(base+'/Toy',100);
    assert.equal(final.status,200);
    const last=await final.json();
    assert.equal(last.items.length,items.length);
    assert.equal(last.next,null);
  }
  respond=()=>Response.json(media);
  assert.equal((await photo(image,'&width=640')).headers.get('location'),preview);
  assert.equal(params.get('preview_size'),'640x');
  assert.equal(params.get('path'),item.path);
  assert.equal((await photo(image)).headers.get('location'),file);
  assert.equal((await folder()).status,422);
  respond=()=>Response.json({...media,preview:undefined});
  assert.equal((await photo(image,'&width=640')).headers.get('location'),file);
  respond=()=>Response.json({...media,preview:'https://untrusted.invalid/preview/xyz'});
  assert.equal((await photo(image,'&width=640')).status,502);
  respond=()=>Response.json({...media,mime_type:'image/svg+xml'});
  assert.equal((await photo(image)).status,422);
  for(const status of [403,404,429]){
    respond=()=>new Response('',{status});
    assert.equal((await folder()).status,status);
    assert.equal((await photo(image)).status,status);
  }
  console.log('PASS Yandex folder paging, 20 photos, dedupe, encoding, redirects, invalid and unavailable links');
} finally{globalThis.fetch=original}
