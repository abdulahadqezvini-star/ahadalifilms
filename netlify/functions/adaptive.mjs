import yandex from './yandex.mjs';
import content from '../../data/content.json' with { type: 'json' };
import { validateAdaptive } from '../../js/adaptive-schema.mjs';
import { variants as peyman } from '../lib/peyman-hls.mjs';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};
const legacyVariants = {
  hd: { ...peyman.hd, width:1920, height:1080 },
  uhd: { ...peyman.uhd, width:3840, height:2160 },
};
const legacyId = 'peyman-toy-klipi';
const legacyUrl = 'https://disk.yandex.ru/i/ebROm-TkJ_dikg';
const fail = (status, error, extra = {}) =>
  Response.json({ error }, { status, headers: { ...headers, ...extra } });

function master(variants, id) {
  const endpoint = '/.netlify/functions/adaptive?' + (id ? 'id=' + encodeURIComponent(id) + '&' : '') + 'quality=';
  const lines = ['#EXTM3U', '#EXT-X-VERSION:7'];
  for (const key of ['hd', 'uhd']) {
    const { bandwidth, average, codecs, width, height } = variants[key];
    const resolution = width + 'x' + height;
    lines.push(
      '#EXT-X-STREAM-INF:BANDWIDTH=' + bandwidth + ',AVERAGE-BANDWIDTH=' + average +
        ',RESOLUTION=' + resolution + ',FRAME-RATE=30.000,CODECS="' + codecs + '"',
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
  const id = params.get('id');
  if (params.size !== (id === null ? 1 : 2) ||
      (id !== null && !/^[A-Za-z0-9_-]{1,100}$/.test(id)) ||
      !['auto', 'hd', 'uhd'].includes(quality)) {
    return fail(400, 'Video keyfiyyəti düzgün deyil.');
  }
  const unavailable = () => fail(404,'Video tapılmadı.');
  let variants;
  const reel = id?.match(/^home-reel-(wide|tall)$/);
  if (reel) {
    const home = content.settings.homeReel;
    variants = home?.hidden ? undefined : home?.[reel[1]]?.adaptive;
    if (!validateAdaptive(variants)) return unavailable();
  } else {
    const project = content.projects.find(p => p.id === (id ?? legacyId));
    if (project?.published !== true || project.platform !== 'mp4' || project.localVideo ||
        content.settings.hiddenPages?.includes(project.section)) return unavailable();
    const legacy = project.id === legacyId && project.url === legacyUrl;
    variants = project.adaptive === undefined && legacy ? legacyVariants : project.adaptive;
    if (!validateAdaptive(variants) || (project.adaptive &&
        project.url !== variants.hd.url && project.url !== variants.uhd.url)) return unavailable();
  }
  let body;
  if (quality === 'auto') {
    body = master(variants, id);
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
