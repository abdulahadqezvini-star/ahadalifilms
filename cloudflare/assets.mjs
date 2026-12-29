// What Netlify does for files and Cloudflare assets do not: byte ranges (iPhone
// needs them to play MP4), lowercase links, and the 404 page.
export async function asset(request, env, lowercase) {
  const url = new URL(request.url);
  const at = path => new Request(new URL(path + url.search, url), request);

  // Google's ownership file must answer 200 at its .html address.
  if (/^\/google[0-9a-f]+\.html$/.test(url.pathname))
    return env.ASSETS.fetch(at(url.pathname.slice(0, -5)));

  const response = await env.ASSETS.fetch(request);
  if (response.status === 404) {
    const path = url.pathname.replace(/\/?$/, '/').toLowerCase();
    const real = Object.hasOwn(lowercase, path) ? lowercase[path] : null;
    if (real && real !== url.pathname) return Response.redirect(new URL(real + url.search, url).href, 301);
    const page = await env.ASSETS.fetch(new URL('/404', url));
    return new Response(request.method === 'HEAD' ? null : page.body, { status: 404, headers: page.headers });
  }
  if (response.status === 200 && url.pathname.endsWith('.mp4')) return ranged(request, response);
  return response;
}

async function ranged(request, response) {
  const headers = new Headers(response.headers);
  headers.set('Accept-Ranges', 'bytes');
  const match = /^bytes=(\d*)-(\d*)$/i.exec(request.headers.get('range') || '');
  if (!match || (!match[1] && !match[2]) || request.method !== 'GET')
    return new Response(response.body, { status: 200, headers });

  const size = Number(response.headers.get('content-length'));
  let body = response.body;
  let bytes;
  // Without a declared size the file (at most 25 MB) is read once to learn it.
  if (!size) { bytes = new Uint8Array(await response.arrayBuffer()); body = null; }
  const total = size || bytes.length;
  const start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
  if (start > end) {
    await body?.cancel();
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + total } });
  }
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + total);
  headers.set('Content-Length', String(end - start + 1));
  if (bytes) return new Response(bytes.subarray(start, end + 1), { status: 206, headers });

  // Stream just the requested bytes; FixedLengthStream keeps Content-Length.
  const { readable, writable } = new FixedLengthStream(end - start + 1);
  const writer = writable.getWriter();
  const reader = body.getReader();
  (async () => {
    let offset = 0;
    while (offset <= end) {
      const { done, value } = await reader.read();
      if (done) break;
      const from = Math.max(0, start - offset);
      const to = Math.min(value.length, end + 1 - offset);
      if (to > from) await writer.write(value.subarray(from, to));
      offset += value.length;
    }
    await reader.cancel();
    await writer.close();
  })().catch(error => writer.abort(error).catch(() => {}));
  return new Response(readable, { status: 206, headers });
}
