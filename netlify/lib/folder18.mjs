// Keep only stable public references. Neither API credentials nor signed media URLs
// are returned by the folder listing. The authenticated Studio handler calls it.
const root = /^https:\/\/(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)\/([id])\/[A-Za-z0-9_-]{6,128}(?=\/|\?|$)/i;
const headers = { 'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex' };
const fail = (status,error) => Response.json({error},{status,headers});
const validPath = s => typeof s==='string' && s.startsWith('/') &&
  !/[\u0000-\u001f\u007f\\]/.test(s) && s.slice(1).split('/').every(x=>x && x!=='.' && x!=='..');
const encoded = x => encodeURIComponent(x).replace(/'/g,'%27');

// A missing/generic MIME is common for public uploads. Explicitly conflicting
// types must not turn into playable files by changing their extension.
export function videoFile(path,mime) {
  if (!validPath(path) || !/\.(mp4|m4v|webm)$/i.test(path)) return false;
  if (!mime || mime==='application/octet-stream') return true;
  if (typeof mime!=='string') return false;
  return /\.webm$/i.test(path) ? /^video\/webm$/i.test(mime)
    : /^video\/(mp4|x-m4v|m4v)$/i.test(mime);
}

export function publicRef(link,folder=false) {
  if(typeof link!=='string' || link.length>4096 || link.includes('#')) return null;
  const match=link.match(root);
  if(!match || (folder && match[1]!=='d')) return null;
  const key=new URL(match[0]).href;
  const tail=link.slice(match[0].length);
  if(!tail||tail==='/') return {key};
  try {
    let path;
    if(/^\/?\?path=[^&]+$/.test(tail))path=decodeURIComponent(tail.split('?path=')[1].replace(/\+/g,' '));
    else if(folder && tail.startsWith('/') && !tail.includes('?'))path=decodeURIComponent(tail.replace(/\/$/,''));
    return match[1]==='d' && validPath(path) ? {key,path}:null;
  } catch {return null}
}

export async function diskMeta(ref,params) {
  const query=new URLSearchParams({public_key:ref.key,...(ref.path?{path:ref.path}:{}),...params});
  return fetch('https://cloud-api.yandex.net/v1/disk/public/resources?'+query,{
    redirect:'error',signal:AbortSignal.timeout(10000),headers:{Accept:'application/json'}
  });
}

export async function folder18(req){
  if(req.method!=='POST')return fail(405,'Qovluq üçün POST sorğusu lazımdır.');
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return fail(415,'JSON məlumatı tələb olunur.');
  if(Number(req.headers.get('content-length'))>12000)return fail(413,'Sorğu çox böyükdür.');
  const input=await req.json().catch(()=>null);
  const video=input?.media==='video';
  const ref=publicRef(typeof input?.url==='string'?input.url.trim():'',true);
  const offset=input?.offset??0;
  if(!ref || !Number.isSafeInteger(offset)||offset<0||offset>100000)return fail(400,'Açıq Yandex Disk qovluğunun paylaşım linkini daxil edin.');
  const limit=100;
  try {
    const upstream=await diskMeta(ref,{limit,offset,sort:'name',
      fields:'type,_embedded.items.name,_embedded.items.path,_embedded.items.mime_type,_embedded.items.type,_embedded.total,_embedded.offset,_embedded.limit'});
    if(upstream.status===429)return fail(429,'Yandex Disk limiti dolub. Bir qədər sonra yenidən sınayın.');
    if([401,403,404,410].includes(upstream.status))return fail(upstream.status,'Qovluq tapılmadı və ya paylaşım icazəsi yoxdur.');
    if(!upstream.ok)return fail(502,'Yandex Disk qovluğu oxuna bilmədi.');
    const data=await upstream.json(), page=data?._embedded;
    if(data?.type!=='dir')return fail(422,'Tək fayl əvəzinə qovluğun açıq linkini seçin.');
    if(!Array.isArray(page?.items)||page.items.length>limit || (page.offset!==undefined && page.offset!==offset))return fail(502,'Yandex Disk siyahısı düzgün deyil.');
    const end=offset+page.items.length;
    // An incomplete page must not look like a successful end of the import.
    if((page.total!==undefined && (!Number.isSafeInteger(page.total) || page.total<end ||
          (!page.items.length && page.total>end))) ||
       (page.limit!==undefined && (!Number.isSafeInteger(page.limit) || page.limit<1 || page.limit<page.items.length)))
      return fail(502,'Yandex Disk siyahısı yarımçıqdır. Qovluğu yenidən oxuyun.');
    const items=[],seen=new Set();
    let folders=0;
    for(const file of page.items){
      if(file?.type==='dir'){folders++;continue}
      if(file?.type!=='file'||!validPath(file.path)||typeof file.name!=='string'||!file.name)continue;
      // The UI explicitly skips subfolders. A result must belong to this level.
      if(file.name.includes('/') || file.path!==(ref.path || '')+'/'+file.name)continue;
      if(video){
        if(!videoFile(file.path,file.mime_type))continue;
        const url=ref.key+'?path='+encoded(file.path);
        if(url.length>=2000||seen.has(url))continue;
        seen.add(url);
        items.push({url,title:file.name});
        continue;
      }
      if(videoFile(file.path))continue;
      if(file.mime_type?!/^image\/(jpeg|png|webp|gif|avif)$/i.test(file.mime_type):!/[.](jpe?g|png|webp|gif|avif)$/i.test(file.name))continue;
      const image=ref.key+'?path='+encoded(file.path);
      if(image.length>4096||seen.has(image))continue;
      seen.add(image);
      items.push({image,title:file.name});
    }
    const more=Number.isInteger(page.total)?page.total>end:page.items.length===(page.limit||limit);
    return Response.json({items,next:more&&end>offset?end:null,folders,skipped:page.items.length-items.length-folders},{headers});
  }catch(error){
    if(error?.name==='TimeoutError')return fail(504,'Yandex Disk vaxtında cavab vermədi.');
    return fail(502,'Yandex Disk ilə əlaqə qurulmadı.');
  }
}
