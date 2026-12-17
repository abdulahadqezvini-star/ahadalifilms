import assert from 'node:assert/strict';
import {existsSync, readFileSync, openSync, readSync, closeSync, statSync} from 'node:fs';
import {prepareAdaptive} from '../admin/adaptive-index.mjs';
import {validateAdaptive} from '../js/adaptive-schema.mjs';
const urls=['https://disk.yandex.ru/i/valid_hd','https://disk.yandex.ru/i/valid_uhd'];
const prior=globalThis.fetch;
const path=i=>new URL('../../../../outputs/Portfolio-11/Peyman-'+(i?'UHD':'HD')+'.mp4',import.meta.url);
let data;
function mock(url,opts){
  assert.equal(opts.referrerPolicy,'no-referrer');
  if(url.startsWith('/.netlify/functions/yandex?')){
    const query=new URL(url,'https://example.org').searchParams;
    assert.equal(query.get('play'),'1');
    return Response.json({src:'https://mds.storage.yandex.net/'+urls.indexOf(query.get('url'))});
  }
  const i=Number(url.at(-1)),item=data?.[i],length=item?.length??statSync(path(i)).size;
  if(opts.method==='HEAD')return new Response(null,{headers:{'content-length':length}});
  const [,start,end]=opts.headers.Range.match(/^bytes=(\d+)-(\d+)$/).map(Number);
  const n=end-start+1;
  assert(n<=16384);
  const bytes=Buffer.alloc(n);
  if(item)item.copy(bytes,0,start,end+1);
  else {
    const fd=openSync(path(i),'r');
    try{assert.equal(readSync(fd,bytes,0,n,start),n);}finally{closeSync(fd);}
  }
  return new Response(bytes,{status:206,headers:{'content-length':n}});
}
// Structural fixtures exercise both orientations without bundling user videos.
function sample(scale,vertical=false,frames=60,tail=false){
 const u=(...ns)=>{const buf=Buffer.alloc(ns.length*4);ns.forEach((n,i)=>buf.writeUInt32BE(n,i*4));return buf;};
 const box=(name,...items)=>{const payload=Buffer.concat(items);return Buffer.concat([u(payload.length+8),Buffer.from(name),payload]);};
 const dimensions=[1920*scale,1080*scale];
 if(vertical)dimensions.reverse();
 const video=Buffer.alloc(78);
 video.writeUInt16BE(dimensions[0],24);video.writeUInt16BE(dimensions[1],26);
 const avc=box('avc1',video,box('avcC',Buffer.from([1,100,0,41])));
 const aac=box('mp4a',Buffer.alloc(28),box('esds',u(0),Buffer.from([5,2,18,16])));
 const track=(id,kind,entry)=>box('trak',box('tkhd',u(0,0,0,id)),
  box('mdia',box('mdhd',u(0,0,0,30)),box('hdlr',u(0,0),Buffer.from(kind)),
  box('minf',box('stbl',box('stsd',u(0,1),entry)))));
 const fragment=(start,n,size)=>{
   const frag=id=>box('traf',box('tfhd',u(0x20038,id,1,size,0x2000000)),box('tfdt',u(0,start)),box('trun',u(0,n)));
   return [box('moof',frag(1),frag(2)),box('mdat',Buffer.alloc(2*n*size))];
 };
 return Buffer.concat([box('ftyp'),box('moov',track(1,'vide',avc),track(2,'soun',aac),box('mvex')),
   ...fragment(0,frames,1),...(tail?fragment(frames,12,100):[])]);
}
try{
 globalThis.fetch=mock;
 await assert.rejects(prepareAdaptive(urls[0],urls[0]),/fərqli/);
 await assert.rejects(prepareAdaptive(urls[0],'https://example.org/bad'),/fərqli/);
 data=[Buffer.alloc(512),Buffer.alloc(512)];
 await assert.rejects(prepareAdaptive(...urls),/fMP4/);
 for(const vertical of [true,false]){
  data=[sample(1,vertical),sample(2,vertical)];
  const pair=await prepareAdaptive(...urls);
  assert(validateAdaptive(pair));
  assert.equal(pair.hd.width,vertical?1080:1920);
 }
 data=[sample(1),sample(2)];
 data[0][data[0].indexOf(Buffer.from([5,2,18,16]))+2]=10;
 await assert.rejects(prepareAdaptive(...urls),/AAC/);
 data=[sample(1,false,60,true),sample(2,false,60,true)];
 const shortPair=await prepareAdaptive(...urls);
 assert.equal(shortPair.hd.bandwidth,shortPair.hd.average);
 data=[sample(1),sample(2,true)];
 await assert.rejects(prepareAdaptive(...urls),/istiqamət/);
 data=[sample(1),sample(2,false,59)];
 await assert.rejects(prepareAdaptive(...urls),/müddəti/);
 data=[sample(2),sample(1)];
 await assert.rejects(prepareAdaptive(...urls),/olmalıdır/);
 console.log('PASS orientations, invalid links, mismatched timelines, swapped sizes');
 if(existsSync(path(0))&&existsSync(path(1))){
  data=null;
  const pair=await prepareAdaptive(...urls);
  assert(validateAdaptive(pair));
  for(const [i,key] of ['hd','uhd'].entries()){
   const expected=readFileSync(new URL(path(i).href.replace('.mp4','.m3u8')),'utf8').replaceAll('Peyman-','');
   assert.equal(pair[key].playlist,expected);
  }
  console.log('PASS all 50 encoded ranges');
 }
}finally{globalThis.fetch=prior;}
