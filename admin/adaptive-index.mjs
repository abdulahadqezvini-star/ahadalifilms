import {isDiskVideo} from '../js/studio-content.mjs';

const formatError = 'Hazırlanmış fMP4 tələb olunur. Hər iki faylı 30 kadr/s, H.264 və AAC səsi ilə yenidən hazırlayın.';
function ensure(ok, message = formatError) {
  if (!ok) throw new Error(message);
}
const tag = (v, i) => String.fromCharCode(...new Uint8Array(v.buffer, v.byteOffset + i, 4));
const uint = (v,i) => v.getUint32(i);
const slice = (v,i,n=v.byteLength-i) => {
  ensure(n>=0 && i>=0 && i+n<=v.byteLength);
  return new DataView(v.buffer,v.byteOffset+i,n);
};
// Only the layout emitted by our preparation tool is supported. Never
// download the mdat payload or interpret MP4 text as playlist directives.
function boxes(view,type,offset=0) {
  const result=[];
  for (let p=offset;p<view.byteLength;) {
    const len=uint(view,p);
    ensure(len>=8 && len<=view.byteLength-p);
    if(tag(view,p+4)===type)result.push(slice(view,p+8,len-8));
    p+=len;
  }
  return result;
}
function one(view,type,offset) {
  const entries=boxes(view,type,offset);
  ensure(entries.length===1);
  return entries[0];
}
function tracks(moov) {
  one(moov,'mvex');
  const streams=boxes(moov,'trak');
  ensure(streams.length===2);
  const info={};
  for(const trak of streams) {
    const tk=one(trak,'tkhd'), mdia=one(trak,'mdia'),md=one(mdia,'mdhd');
    const kind=tag(one(mdia,'hdlr'),8);
    const id=uint(tk,tk.getUint8(0)?20:12);
    const scale=uint(md,md.getUint8(0)?20:12);
    ensure(id && scale && !info[kind]);
    info[kind]={id,scale};
    const desc=one(one(one(mdia,'minf'),'stbl'),'stsd');
    ensure(uint(desc,4)===1);
    if(kind==='vide') {
      const entry=one(desc,'avc1',8);
      const codec=one(entry,'avcC',78);
      info.width=entry.getUint16(24);
      info.height=entry.getUint16(26);
      info.codecs='avc1.'+[1,2,3].map(i=>codec.getUint8(i).toString(16).padStart(2,'0')).join('')+',mp4a.40.2';
    } else {
      ensure(kind==='soun');
      const es=one(one(desc,'mp4a',8),'esds',28);
      // AudioSpecificConfig descriptor (0x05), variable-length size, AAC LC.
      let aac=false;
      for(let i=4;i+2<es.byteLength;i++)if(es.getUint8(i)===5){
        let j=i+1;
        while(j<es.byteLength && j<i+5 && es.getUint8(j)&128)j++;
        if(j+1<es.byteLength && es.getUint8(j)>=2 && (es.getUint8(j+1)>>3)===2)aac=true;
      }
      ensure(aac);
    }
  }
  ensure(info.vide && info.soun && info.vide.id!==info.soun.id);
  return info;
}
function fragment(moof,info,mdatBytes) {
  const trafs=boxes(moof,'traf');
  ensure(trafs.length===2);
  const result={};
  let total=0;
  for(const traf of trafs) {
    const tfhd=one(traf,'tfhd'),tfdt=one(traf,'tfdt'),run=one(traf,'trun');
    const id=uint(tfhd,4),kind=id===info.vide.id?'vide':'soun';
    const scale=info[kind].scale;
    ensure(info[kind].id===id && !result[kind]);
    const flags=uint(tfhd,0);
    ensure((flags&0x20000) && !(flags&1));
    let i=8+((flags&2)?4:0);
    const duration=flags&8?uint(tfhd,i):0;
    if(flags&8)i+=4;
    const size=flags&16?uint(tfhd,i):0;
    if(flags&16)i+=4;
    let first=flags&32?uint(tfhd,i):0;
    const time=tfdt.getUint8(0)?Number(tfdt.getBigUint64(4)):uint(tfdt,4);
    const f=uint(run,0),count=uint(run,4);
    ensure(count>0 && count<=1024 && Number.isSafeInteger(time));
    i=8+((f&1)?4:0);
    if(f&4){first=uint(run,i);i+=4;}
    let ticks=0;
    for(let n=0;n<count;n++){
      const d=f&256?uint(run,i):duration;
      if(f&256)i+=4;
      const bytes=f&512?uint(run,i):size;
      if(f&512)i+=4;
      if(f&1024){if(!n)first=uint(run,i);i+=4;}
      if(f&2048)i+=4;
      ensure(d && bytes && (kind!=='vide'||Math.abs(30*d-scale)<=30));
      total+=bytes;ticks+=d;
    }
    ensure(i===run.byteLength && (kind!=='vide'||!(first&0x10000)));
    result[kind]={time:time/scale,duration:ticks/scale};
  }
  ensure(total===mdatBytes);
  return result;
}
async function fetchChecked(url,options={}) {
  try {
    const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000),...options});
    if(r.ok)return r;
    if(r.status===429)throw new Error('Yandex sorğu limiti doldu. Bir az sonra yenidən yoxlayın.');
  } catch(e) {
    if(e.message?.startsWith('Yandex'))throw e;
  }
  throw new Error('Yandex faylı açılmadı. Açıq paylaşım linkini və endirmə icazəsini yoxlayın.');
}
async function variant(url,level) {
  const resolver=await fetchChecked('/.netlify/functions/yandex?url='+encodeURIComponent(url)+'&play=1');
  const src=new URL((await resolver.json()).src);
  ensure(src.protocol==='https:' && src.hostname.endsWith('.storage.yandex.net') && !src.username && !src.password && !src.port,'Yandex fayl ünvanı etibarsızdır.');
  const head=await fetchChecked(src.href,{method:'HEAD'});
  const length=Number(head.headers.get('content-length'));
  ensure(Number.isSafeInteger(length)&&length>128,'Faylın ölçüsü alınmadı. Yandex linkini yoxlayın.');
  async function range(start,amount) {
    const end=Math.min(length,start+amount);
    const r=await fetchChecked(src.href,{headers:{Range:'bytes='+start+'-'+(end-1)}});
    if(r.status!==206 || Number(r.headers.get('content-length'))!==end-start){
      await r.body?.cancel();
      throw new Error('Yandex fayl hissələrini qaytarmadı. Faylı və paylaşım icazəsini yoxlayın.');
    }
    const bytes=await r.arrayBuffer();
    ensure(bytes.byteLength===end-start);
    return new DataView(bytes);
  }
  const initial=await range(0,16384);
  ensure(tag(initial,4)==='ftyp');
  const start=uint(initial,0);
  ensure(tag(initial,start+4)==='moov');
  const init=start+uint(initial,start);
  const info=tracks(slice(initial,start+8,init-start-8));
  const {width,height,codecs}=info;
  const hd=level==='HD';
  ensure(Math.min(width,height)===(hd?1080:2160)&&Math.max(width,height)===(hd?1920:3840),
    hd?'Birinci fayl 1920×1080 və ya 1080×1920 olmalıdır.':'İkinci fayl 3840×2160 və ya 2160×3840 olmalıdır.');
  const name=level+'.mp4';
  const lines=['#EXTM3U','#EXT-X-VERSION:7','#EXT-X-TARGETDURATION:2','#EXT-X-MEDIA-SEQUENCE:0','#EXT-X-PLAYLIST-TYPE:VOD','#EXT-X-INDEPENDENT-SEGMENTS','#EXT-X-MAP:URI="'+name+'",BYTERANGE="'+init+'@0"'];
  let offset=init,time=0,audio=0,peak=0;
  const timeline=[];
  while(offset<length){
    const part=offset===init?slice(initial,offset):await range(offset,8192);
    const size=uint(part,0);
    if(tag(part,4)==='mfra' && offset+size===length)break;
    ensure(timeline.length<300,'Video 300 hissədən uzundur. Daha qısa klip seçin.');
    ensure(tag(part,4)==='moof' && tag(part,size+4)==='mdat');
    const mdat=uint(part,size),bytes=size+mdat;
    ensure(mdat>8 && offset+bytes<=length);
    const {vide,soun}=fragment(slice(part,8,size-8),info,mdat-8);
    ensure(Math.abs(vide.time-time)<.001 && Math.abs(soun.time-audio)<.001 &&
      Math.abs(audio-time)<.12 && Math.abs(time-2*timeline.length)<.001 && vide.duration<=2.001,
      'Kadrlar və səs hissələri 2 saniyəlik intervallarla uyğunlaşdırılmalıdır.');
    lines.push('#EXTINF:'+vide.duration.toFixed(6)+',','#EXT-X-BYTERANGE:'+bytes+'@'+offset,name);
    time+=vide.duration;audio+=soun.duration;
    // A partial last GOP below half the target duration is not a peak window.
    if(vide.duration>=1)peak=Math.max(peak,8*bytes/vide.duration);
    timeline.push(time);
    offset+=bytes;
  }
  ensure(time>0 && Math.abs(audio-time)<.12);
  lines.push('#EXT-X-ENDLIST');
  const average=Math.ceil((offset-init)*8/time/1000)*1000;
  const bandwidth=Math.max(average,Math.ceil(peak/1000)*1000);
  return {timeline,config:{url,playlist:lines.join('\n')+'\n',bandwidth,average,codecs,width,height}};
}
export async function prepareAdaptive(hdUrl,uhdUrl){
  ensure(isDiskVideo(hdUrl)&&isDiskVideo(uhdUrl)&&hdUrl!==uhdUrl,'İki fərqli açıq Yandex Disk video linki daxil edin.');
  const [a,b]=await Promise.all([hdUrl,uhdUrl].map(async(url,i)=>{
    const label=i?'UHD':'HD';
    try{return await variant(url,label);}
    catch(e){throw new Error(label+' · '+(e instanceof RangeError||e instanceof TypeError||e instanceof SyntaxError?formatError:e.message));}
  }));
  ensure(a.config.width*2===b.config.width&&a.config.height*2===b.config.height,'Hər iki video eyni istiqamətdə olmalıdır.');
  ensure(a.timeline.length===b.timeline.length&&a.timeline.every((t,i)=>Math.abs(t-b.timeline[i])<.001),
    'İki videonun müddəti və hissə sərhədləri eyni olmalıdır.');
  return {hd:a.config,uhd:b.config};
}
