// Read public post metadata only. Only short TikTok links allow validated redirects.
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex'};
const decode=s=>s.replace(/&(amp|quot|apos|lt|gt|#(?:x[\da-f]+|\d+));/gi,(_,key)=>{
  const named={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'};
  if(named[key])return named[key];
  const n=key[1]==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
  return Number.isInteger(n)&&n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
});
async function read(res,limit){
  if(!res.body||Number(res.headers.get('content-length'))>limit)throw Error();
  const reader=res.body.getReader(),decoder=new TextDecoder();
  let size=0,out='';
  for(;;){
    const {done,value}=await reader.read();
    if(done)return out+decoder.decode();
    size+=value.byteLength;
    if(size>limit){await reader.cancel();throw Error();}
    out+=decoder.decode(value,{stream:true});
  }
}
function cleanResult(platform,image,title){
  if(typeof image!=='string'||image.length>1999||/[\s"'<>\\]/.test(image))return null;
  const u=new URL(image);
  const domains=platform==='instagram'?['cdninstagram.com','fbcdn.net']:['tiktokcdn.com','tiktokcdn-us.com','tiktokcdn-eu.com','tiktokv.com','muscdn.com'];
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||
    !domains.some(d=>u.hostname===d||u.hostname.endsWith('.'+d))||/\.(mp4|m3u8|webm|mov)$/i.test(u.pathname))return null;
  const result={image:u.href};
  if(typeof title==='string'&&title.trim())result.title=title.trim().slice(0,500);
  return result;
}
function textResult(title,description){
  const result={};
  if(typeof title==='string' && title.trim())result.title=title.trim().slice(0,500);
  if(typeof description==='string' && description.trim())result.description=description.trim().slice(0,8000);
  return result.title || result.description ? result : null;
}
function htmlMetadata(platform,text,id,textOnly){
  const meta=new Map();
  for(const [tag] of text.matchAll(/<(?:meta|img)\b[^>]{1,8192}>/ig)){
    const attrs=Object.create(null);
    for(const [,name,d,s] of tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))attrs[name.toLowerCase()]=decode(d??s);
    if(platform==='tiktok'&&attrs.alt==='Video Cover'&&attrs.src)meta.set('og:image',attrs.src);
    const k=attrs.property||attrs.name;
    if(k&&attrs.content&&!meta.has(k))meta.set(k,attrs.content);
  }
  const canonical=meta.get('og:url');
  if(canonical&&!new URL(canonical).pathname.split('/').includes(id))return null;
  if(textOnly)return textResult(meta.get('og:title')||meta.get('twitter:title'),
    meta.get('og:description')||meta.get('twitter:description')||meta.get('description'));
  return cleanResult(platform,meta.get('og:image')||meta.get('twitter:image'),meta.get('og:title'));
}

export async function resolveCover(platform,id,kind='reel',username='ahadalifilms',textOnly=false){
  if(typeof id!=='string')return null;
  const signal=AbortSignal.timeout(9000);
  const get=async (url,json=false)=>{
    const res=await fetch(url,{redirect:'error',signal,headers:{Accept:json?'application/json':'text/html'}});
    if(!res.ok||!(json?/^application\/json\b/i:/^text\/html\b/i).test(res.headers.get('content-type')||''))throw Error();
    return read(res,json?80000:1500000);
  };
  try{
    if(platform==='instagram'&&/^[\w-]{1,100}$/.test(id)&&['p','reel','reels','tv'].includes(kind)){
      const url='https://www.instagram.com/'+(kind==='reels'?'reel':kind)+'/'+id+'/';
      return htmlMetadata(platform,await get(url),id,textOnly);
    }
    if(platform==='tiktok'&&/^\d{8,30}$/.test(id)&&/^[\w.]{1,64}$/.test(username)){
      const url='https://www.tiktok.com/@'+username+'/video/'+id;
      const data=JSON.parse(await get('https://www.tiktok.com/oembed?url='+encodeURIComponent(url),true));
      if(data.embed_product_id&&String(data.embed_product_id)!==id)return null;
      if(textOnly && data.type==='video')return textResult(data.title,data.description);
      if(!textOnly && data.thumbnail_url)return cleanResult(platform,data.thumbnail_url,data.title);
      if(data.type==='video')return htmlMetadata(platform,await get('https://www.tiktok.com/player/v1/'+id),id);
    }
  }catch{}
  return null;
}

// Never forward a caller-supplied query, cookie or header to the shortener.
// Each fetch URL is constructed from an exact TikTok origin and short-code path.
function shortURL(url) {
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  const short = ['vm.tiktok.com','vt.tiktok.com'].includes(url.hostname);
  if (!short && !['www.tiktok.com','tiktok.com','m.tiktok.com'].includes(url.hostname)) return null;
  const pattern = short ? /^\/[\w-]{4,100}\/?$/ : /^\/t\/[\w-]{4,100}\/?$/;
  return pattern.test(url.pathname) ? url.origin + url.pathname : null;
}

async function expandTikTok(link) {
  const signal = AbortSignal.timeout(6000);
  const seen = new Set();
  let current = shortURL(new URL(link));
  while (current && seen.size < 3 && !seen.has(current)) {
    seen.add(current);
    const response = await fetch(current, { redirect:'manual', credentials:'omit', signal });
    await response.body?.cancel();
    if (![301,302,303,307,308].includes(response.status)) return null;
    const target = response.headers.get('location');
    if (!target || target.length > 4096) return null;
    const next = new URL(target, current);
    if (next.protocol !== 'https:' || next.port || next.username || next.password) return null;
    if (['www.tiktok.com','m.tiktok.com','tiktok.com'].includes(next.hostname)) {
      const video = next.pathname.match(/^\/@([\w.]{1,64})\/video\/(\d{8,30})\/?$/);
      if (video) return 'https://www.tiktok.com/@' + video[1] + '/video/' + video[2];
    }
    current = shortURL(next);
  }
  return null;
}

export async function cover18(req){
  const fail=(status,error)=>Response.json({error},{status,headers});
  if(req.method!=='POST')return fail(405,'Yalnız POST sorğusu qəbul edilir.');
  if(!/^application\/json\b/i.test(req.headers.get('content-type')||''))return fail(415,'JSON məlumatı tələb olunur.');
  let link,textOnly=false,resolveShort=false;
  try{
    const body=JSON.parse(await read(req,10000));
    link=body.url;
    textOnly=body.textOnly===true;
    resolveShort=body.resolveShort===true;
  }catch{}
  if(typeof link!=='string'||link.length>2048)return fail(400,'Paylaşım linkini yoxlayın.');
  if(resolveShort){
    try {
      const url=await expandTikTok(link.trim());
      if(url)return Response.json({url},{headers});
    } catch {}
    return fail(422,'Qısa keçid açılmadı. TikTok videosunu brauzerdə açıb tam linki daxil edin.');
  }
  const ig=link.trim().match(/^https:\/\/(?:www\.|m\.)?instagram\.com\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]{1,100})\/?(?:[?#].*)?$/);
  const tt=link.trim().match(/^https:\/\/(?:www\.|m\.)?tiktok\.com\/@([\w.]{1,64})\/video\/(\d{8,30})\/?(?:[?#].*)?$/);
  if(!ig&&!tt)return fail(400,'Instagram və ya TikTok paylaşımının tam linkini daxil edin.');
  const result=ig?await resolveCover('instagram',ig[2],ig[1],undefined,textOnly):await resolveCover('tiktok',tt[2],'reel',tt[1],textOnly);
  return result?Response.json(result,{headers}):fail(422,textOnly?'Açıq mətn alınmadı.':'Platforma açıq örtük təqdim etmədi. İstəsəniz ayrıca şəkil linki əlavə edin.');
}
