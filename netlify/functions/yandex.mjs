import {publicRef, diskMeta, videoFile} from '../lib/folder18.mjs';
const api = 'https://cloud-api.yandex.net/v1/disk/public/resources/download';
const cdn = new Set(['downloader.disk.yandex.ru', 'downloader.disk.yandex.com']);
const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};
const fail = (status, error, extra = {}) =>
  Response.json({ error }, { status, headers: { ...headers, ...extra } });

export default async function yandex(request) {
  if (request.method !== 'GET') return fail(405, 'Yalnız GET sorğusu qəbul edilir.', { Allow: 'GET' });
  const params = new URL(request.url).searchParams;
  const link = params.get('url')?.trim();
  const width = params.get('width');
  const playback = params.get('play') === '1' && width === null;
  const ref = publicRef(link);
  if (!ref || params.getAll('url').length!==1 || params.size !== (width===null && !playback ? 1:2) ||
      (width!==null && (!/^\d{3,4}$/.test(width) || +width<160 || +width>2048))) {
    return fail(400, 'Bir fayl üçün açıq Yandex Disk keçidi daxil edin.');
  }

  try {
    // Never fetch a user-supplied URL or follow an upstream redirect.
    const metadata = !!(width || ref.path);
    const result = metadata ? await diskMeta(ref,{
      fields:'type,mime_type,preview,file', ...(width ? {preview_size:width+'x', preview_crop:'false'} : {})
    }) : await fetch(api + '?public_key=' + encodeURIComponent(ref.key), {
      redirect: 'error', signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' },
    });
    if (result.status === 429) {
      return fail(429, 'Yandex Disk sorğu limitini aşmısınız. Bir qədər sonra yenidən cəhd edin.', { 'Retry-After': '60' });
    }
    if ([401, 403].includes(result.status)) return fail(403, 'Faylı endirməyə icazə yoxdur.');
    if ([404, 410].includes(result.status)) return fail(404, 'Fayl tapılmadı və ya keçidin müddəti bitib.');
    if ([400, 409, 422].includes(result.status)) return fail(422, 'Keçidi və faylın paylaşım icazəsini yoxlayın.');
    if (result.status !== 200) return fail(502, 'Yandex Disk hazırda əlçatan deyil.');

    const data = await result.json();
    if (metadata) {
      const video = !width && ref.path && link.length<2000 && videoFile(ref.path,data?.mime_type);
      const image = !videoFile(ref.path) && /^image\/(jpeg|png|webp|gif|avif)$/i.test(data?.mime_type);
      if (data?.type !== 'file' || !(image || video))
        return fail(422,width?'Açıq şəkil faylı seçin.':'Açıq şəkil və ya MP4, M4V, WebM video faylı seçin.');
      data.href = width && data.preview || data.file;
    }
    if (typeof data?.href !== 'string' || data.href.length > 8192 ||
        (data.method && data.method !== 'GET') || data.templated) {
      return fail(502, 'Yandex Disk etibarlı endirmə keçidi qaytarmadı.');
    }
    const target = new URL(data.href);
    if (target.protocol !== 'https:' || !cdn.has(target.hostname) || target.username ||
        target.password || target.port || target.hash) {
      return fail(502, 'Yandex Disk endirmə ünvanı təsdiqlənmədi.');
    }
    // Folder downloads are archives. Accept only individual Disk file routes.
    const bad = () => fail(422, 'Qovluq əvəzinə bir faylın açıq keçidini verin.');
    if (!( /^\/disk\/.+/.test(target.pathname) || (width && /^\/preview\/.+/.test(target.pathname)) ) || data.type === 'dir') return bad();
    if (/\.zip$/i.test(target.searchParams.get('filename') || '') ||
        /zip/i.test(target.searchParams.get('content_type') || '')) {
      // A shared folder downloads as a zip too: let one through only when Yandex says it is a single .zip file.
      if (width || playback) return bad();
      const info = await diskMeta(ref, { fields: 'type,name' });
      const meta = info.status === 200 ? await info.json() : null;
      if (meta?.type !== 'file' || !/\.zip$/i.test(meta.name || '')) return bad();
    }
    if (playback) {
      // Resolve only a verified Yandex file route. Never proxy the video or
      // follow arbitrary redirects. The short-lived URL is not cached.
      const hop = await fetch(target, {
        method: 'GET', headers: {Range: 'bytes=0-1'}, redirect: 'manual',
        signal: AbortSignal.timeout(5000)
      });
      await hop.body?.cancel();
      const location = hop.headers.get('location');
      if (![301,302,303,307,308].includes(hop.status) || !location)
        return fail(502, 'Yandex video ünvanını qaytarmadı.');
      const file = new URL(location);
      if (file.protocol !== 'https:' || file.username || file.password || file.port || file.hash ||
          !(file.hostname === 'mds.storage.yandex.net' || file.hostname.endsWith('.storage.yandex.net')))
        return fail(502, 'Yandex video ünvanı təsdiqlənmədi.');
      return Response.json({src:file.href}, {headers});
    }
    return new Response(null, { status: 302, headers: { ...headers, Location: target.href } });
  } catch (error) {
    if (error.name === 'TimeoutError') return fail(504, 'Yandex Disk vaxtında cavab vermədi.');
    return fail(502, 'Yandex Disk keçidini əldə etmək mümkün olmadı.');
  }
}

export const config = {
  rateLimit: { windowLimit: 90, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
