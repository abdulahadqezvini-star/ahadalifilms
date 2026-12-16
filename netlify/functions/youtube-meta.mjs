// Netlify CDN and warm function cache are both keyed by the validated YouTube ID.
const cache = new Map();
const pending = new Map();

function reply(data, status = 200) {
  return Response.json(data, { status, headers: {
    'Cache-Control': status === 200 ? 'public, max-age=3600' : 'no-store',
    'Netlify-CDN-Cache-Control': status === 200
      ? 'public, durable, s-maxage=86400, stale-while-revalidate=3600' : 'no-store',
    'Netlify-Vary': 'query=id',
    'X-Content-Type-Options': 'nosniff',
  } });
}

function meta(page, name) {
  const tag = page.match(new RegExp('<meta\\b[^>]*?(?:property|name)=["\']' + name + '["\'][^>]*>', 'i'))?.[0];
  const text = tag?.match(/\bcontent=(["'])(.*?)\1/is)?.[2] || '';
  const named = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
  return text.replace(/&(amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi, (match, key) => {
    if (key[0] !== '#') return named[key.toLowerCase()];
    const n = Number(key.slice(1).replace(/^x/i, '0x'));
    return n <= 0x10ffff ? String.fromCodePoint(n) : match;
  }).trim();
}

function clean(title, description = '') {
  if (typeof title !== 'string' || !title.trim() || title.length > 500 ||
      /^(?:youtube|before you continue to youtube|video unavailable|private video|deleted video)$/i.test(title.trim())) return null;
  return { title: title.trim(), description: typeof description === 'string' ? description.trim().slice(0, 8000) : '' };
}

async function watch(id) {
  const response = await fetch('https://www.youtube.com/watch?v=' + id, {
    headers: { 'Accept-Language': 'az,en;q=0.8' },
    signal: AbortSignal.timeout(2300),
  });
  if (!response.ok) return null;
  const page = await response.text();
  // The player response contains the complete description, unlike Open Graph previews.
  const player = page.match(/\bytInitialPlayerResponse\s*=\s*(\{.*?\})\s*;\s*<\/script>/s);
  if (player) {
    try {
      const details = JSON.parse(player[1]).videoDetails;
      if (details?.videoId === id && details.title) return clean(details.title, details.shortDescription);
    } catch {}
  }
  const canonical = meta(page, 'og:url');
  if (canonical && new URL(canonical).searchParams.get('v') !== id) return null;
  return clean(meta(page, 'og:title'), meta(page, 'og:description'));
}

async function lookup(id) {
  const metadata = await watch(id).catch(() => null);
  if (metadata) return metadata;
  const url = encodeURIComponent('https://www.youtube.com/watch?v=' + id);
  const response = await fetch('https://www.youtube.com/oembed?url=' + url + '&format=json', {
    signal: AbortSignal.timeout(1900),
  });
  if (!response.ok) return null;
  return clean((await response.json()).title);
}

export default async (request) => {
  if (request.method !== 'GET') return reply({ error: 'Method not allowed' }, 405);
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return reply({ error: 'Invalid video ID' }, 400);
  const entry = cache.get(id);
  if (entry?.until > Date.now()) return reply(entry.data);
  try {
    if (!pending.has(id)) pending.set(id, lookup(id));
    const result = await pending.get(id);
    if (result) {
      const data = { id, ...result };
      if (cache.size >= 256) cache.delete(cache.keys().next().value);
      cache.set(id, { data, until: Date.now() + 3600000 });
      return reply(data);
    }
    return reply({ error: 'YouTube metadata unavailable' }, 404);
  } catch {
    return reply({ error: 'YouTube metadata unavailable' }, 502);
  } finally {
    pending.delete(id);
  }
};

export const config = {
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
