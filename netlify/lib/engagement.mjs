import { createHmac } from 'node:crypto';
import { getDeployStore, getStore } from '@netlify/blobs';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const baku = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baku', year: 'numeric', month: '2-digit', day: '2-digit' });
const dayKey = (date) => baku.format(date);
const digest = (salt, value) => createHmac('sha256', salt).update(value).digest('hex');

function store(context, name) {
  const mode = context?.deploy?.context || process.env.CONTEXT;
  const options = { name, consistency: 'strong' };
  return mode && mode !== 'production' ? getDeployStore(options) : getStore(options);
}

async function readSmallJson(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') || '')) return null;
  if (!req.body || Number(req.headers.get('content-length')) > 8192) return null;
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return null;
  }
}

async function updateReviews(store, change) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await store.getWithMetadata('inbox', { type: 'json' });
    const rows = current?.data ?? [];
    const error = change(rows);
    if (error) return error;
    const saved = await store.setJSON('inbox', rows, current
      ? { onlyIfMatch: current.etag }
      : { onlyIfNew: true });
    if (saved.modified) return null;
  }
  return reply({ error: 'Siyahı yenilənir. Yenidən cəhd et.' }, 409);
}

export async function publicEngagement(req, context) {
  const action = new URL(req.url).searchParams.get('kind');
  if (action === 'reviews' && req.method === 'GET') {
    const reviews = store(context, 'studio-reviews');
    const rows = await reviews.get('inbox', { type: 'json' }) || [];
    return reply({ reviews: rows.filter(row => row.state === 'published').slice(0, 100)
      .map(({ name, text, date }) => ({ name, text, date })) });
  }
  if (req.method !== 'POST') return reply({ error: 'Metod dəstəklənmir.' }, 405);
  if (req.headers.get('origin') !== new URL(req.url).origin) return reply({ error: 'Origin rədd edildi.' }, 403);
  const data = await readSmallJson(req);
  if (!data || typeof data !== 'object') return reply({ error: 'Məlumat düzgün deyil.' }, 400);

  if (action === 'visit') {
    if (!uuid.test(data.visitor || '') || !uuid.test(data.session || '')) return reply({ error: 'Məlumat düzgün deyil.' }, 400);
    const secret = process.env.STUDIO_PASSWORD_HASH;
    if (!secret) return reply({ error: 'Statistika əlçatan deyil.' }, 503);
    const day = dayKey(new Date());
    const visitor = digest(secret, day + ':' + data.visitor);
    const session = digest(secret, day + ':' + data.session);
    await store(context, 'studio-visits').set(day + '/' + visitor + '/' + session, '', { onlyIfNew: true });
    return reply({ ok: true });
  }
  if (action !== 'reviews') return reply({ error: 'Bölmə tapılmadı.' }, 404);
  if (data.website) return reply({ ok: true }, 202);
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const text = typeof data.text === 'string' ? data.text.trim() : '';
  if (name.length < 2 || name.length > 80 || text.length < 10 || text.length > 1200) {
    return reply({ error: 'Ad 2–80, rəy 10–1200 simvol olmalıdır.' }, 400);
  }
  const secret = process.env.STUDIO_PASSWORD_HASH;
  if (!secret) return reply({ error: 'Rəy göndərmək mümkün deyil.' }, 503);
  const now = new Date();
  const minute = Math.floor(now.getTime() / 60_000);
  const reviews = store(context, 'studio-reviews');
  const id = digest(secret, 'review:' + minute + ':' + (context?.ip || 'unknown')).slice(0, 40);
  // Netlify supplies the request IP. Only an opaque, minute-specific key is stored.
  const row = { id: minute + '-' + id, name, text, date: now.toISOString(), state: 'pending' };
  const result = await updateReviews(reviews, rows => {
    if (rows.some(existing => existing.id === row.id))
      return reply({ error: 'Bir dəqiqə sonra yenidən cəhd et.' }, 429);
    if (rows.length >= 500) return reply({ error: 'Rəy qutusu hazırda doludur.' }, 503);
    if (rows.filter(existing => existing.state === 'pending').length >= 150)
      return reply({ error: 'Rəy qutusu hazırda doludur.' }, 503);
    rows.unshift(row);
  });
  return result || reply({ ok: true }, 202);
}

export async function studioEngagement(req, context, action) {
  if (action === 'stats' && req.method === 'GET') {
    const visits = store(context, 'studio-visits');
    const now = Date.now();
    const days = await Promise.all(Array.from({ length: 7 }, async (_, i) => {
      const date = dayKey(new Date(now - (6 - i) * 86_400_000));
      let sessions = 0;
      const visitors = new Set();
      for await (const page of visits.list({ prefix: date + '/', paginate: true })) {
        for (const { key } of page.blobs) {
          sessions += 1;
          visitors.add(key.split('/')[1]);
        }
      }
      return { date, visitors: visitors.size, sessions };
    }));
    return reply({ days, timezone: 'Asia/Baku' });
  }
  if (action !== 'reviews') return reply({ error: 'Bölmə tapılmadı.' }, 404);
  const reviews = store(context, 'studio-reviews');
  const states = ['pending', 'published', 'hidden'];
  if (req.method === 'GET') {
    const state = new URL(req.url).searchParams.get('state') || 'pending';
    if (!states.includes(state)) return reply({ error: 'Status düzgün deyil.' }, 400);
    const rows = await reviews.get('inbox', { type: 'json' }) || [];
    return reply({ reviews: rows.filter(row => row.state === state) });
  }
  const body = await readSmallJson(req);
  if (!body || !/^\d{7,12}-[a-f0-9]{40}$/.test(body.id || '') || !states.includes(body.from) ||
      !['published', 'hidden', 'delete'].includes(body.to) || body.from === body.to) {
    return reply({ error: 'Rəy əməliyyatı düzgün deyil.' }, 400);
  }
  const result = await updateReviews(reviews, rows => {
    const index = rows.findIndex(row => row.id === body.id && row.state === body.from);
    if (index < 0) return reply({ error: 'Rəy dəyişib. Siyahını yenilə.' }, 409);
    if (body.to === 'delete') rows.splice(index, 1);
    else rows[index].state = body.to;
  });
  return result || reply({ ok: true });
}

export function engagementUnavailable() {
  return reply({ error: 'Xidmət müvəqqəti əlçatan deyil.' }, 503);
}
