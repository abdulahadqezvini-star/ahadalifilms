import yandex from './yandex.mjs';
import { variants } from '../lib/peyman-hls.mjs';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};
const sizes = { hd: '1920x1080', uhd: '3840x2160' };
const endpoint = '/.netlify/functions/adaptive?quality=';
const fail = (status, error, extra = {}) =>
  Response.json({ error }, { status, headers: { ...headers, ...extra } });

function master() {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:7'];
  for (const key of ['hd', 'uhd']) {
    const { bandwidth, average, codecs } = variants[key];
    lines.push(
      '#EXT-X-STREAM-INF:BANDWIDTH=' + bandwidth + ',AVERAGE-BANDWIDTH=' + average +
        ',RESOLUTION=' + sizes[key] + ',FRAME-RATE=30.000,CODECS="' + codecs + '"',
      endpoint + key,
    );
  }
  return lines.join('\n') + '\n';
}

function media(playlist, src) {
  // All init and media byte ranges address the same signed file. Never use
  // filenames from the build machine or rewrite offsets or durations.
  return playlist.trim().split(/\r?\n/).map(line => {
    if (line.startsWith('#EXT-X-MAP:')) {
      return line.replace(/URI="[^"]*"/, () => 'URI="' + src + '"');
    }
    return !line || line.startsWith('#') ? line : src;
  }).join('\n') + '\n';
}

export default async function adaptive(request) {
  if (!['GET', 'HEAD'].includes(request.method)) {
    return fail(405, 'Yalnız GET və HEAD sorğuları qəbul edilir.', { Allow: 'GET, HEAD' });
  }
  const params = new URL(request.url).searchParams;
  const quality = params.get('quality');
  if (params.size !== 1 || !['auto', 'hd', 'uhd'].includes(quality)) {
    return fail(400, 'Video keyfiyyəti düzgün deyil.');
  }
  let body;
  if (quality === 'auto') {
    body = master();
  } else {
    // The client can only select a rendition. The resolver performs host
    // validation and returns a short-lived URL without relaying any segments.
    const { url, playlist } = variants[quality];
    const resolver = new URL('https://internal.invalid/.netlify/functions/yandex');
    resolver.searchParams.set('url', url);
    resolver.searchParams.set('play', '1');
    const resolved = await yandex(new Request(resolver));
    if (!resolved.ok) return resolved;
    const { src } = await resolved.json();
    body = media(playlist, src);
  }
  return new Response(request.method === 'HEAD' ? null : body, {
    headers: { ...headers, 'Content-Type': 'application/vnd.apple.mpegurl' },
  });
}

export const config = {
  rateLimit: { windowLimit: 90, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
