// Cloudflare Worker: runs the unchanged Netlify functions under the same
// /.netlify/functions/* paths, so pages, admin and saved content keep working.
import './fetch-compat.mjs';
import lowercase from './paths.mjs';
import { asset } from './assets.mjs';
import studio from '../netlify/functions/studio.mjs';
import engagement from '../netlify/functions/engagement.mjs';
import video from '../netlify/functions/video.mjs';
import yandex from '../netlify/functions/yandex.mjs';
import cover from '../netlify/functions/cover.mjs';
import adaptive from '../netlify/functions/adaptive.mjs';
import youtubeMeta from '../netlify/functions/youtube-meta.mjs';

const prefix = '/.netlify/functions/';
// name → [handler, rate limit binding] (same per-minute limits as on Netlify)
const routes = {
  studio: [studio, 'LIMIT_STUDIO'],
  engagement: [engagement, 'LIMIT_ENGAGEMENT'],
  video: [video, null],
  yandex: [yandex, 'LIMIT_MEDIA'],
  cover: [cover, 'LIMIT_MEDIA'],
  adaptive: [adaptive, 'LIMIT_MEDIA'],
  'youtube-meta': [youtubeMeta, 'LIMIT_YOUTUBE'],
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const name = url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length).replace(/\/$/, '') : '';
    if (!Object.hasOwn(routes, name)) return asset(request, env, lowercase);
    const [handler, limiter] = routes[name];
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (limiter && env[limiter] && !(await env[limiter].limit({ key: name + ':' + ip })).success) {
      return Response.json({ error: 'Çox sayda sorğu. Bir dəqiqə sonra cəhd edin.' },
        { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
    }
    const context = { ip, deploy: { context: 'production' } };
    if (name !== 'studio') return handler(request, context);
    // Failed sign-ins are counted in D1, so the limit holds across all servers.
    const since = Date.now() - 15 * 60_000;
    const failed = await env.DB.prepare('SELECT COUNT(*) AS n FROM failures WHERE ip=?1 AND at>?2')
      .bind(ip, since).first('n');
    if (failed >= 8) {
      return Response.json({ error: 'Çox sayda uğursuz giriş. 15 dəqiqə sonra cəhd edin.' },
        { status: 429, headers: { 'Retry-After': '900', 'Cache-Control': 'no-store' } });
    }
    const response = await handler(request, context);
    // A successful sign-in forgives this address's earlier typing mistakes.
    if (failed > 0 && (response.ok || response.status === 409 || response.status === 502)) {
      await env.DB.prepare('DELETE FROM failures WHERE ip=?1').bind(ip).run();
    }
    if (response.status === 401) {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM failures WHERE at<=?1').bind(since),
        env.DB.prepare('INSERT INTO failures (ip,at) VALUES (?1,?2)').bind(ip, Date.now()),
      ]);
    }
    return response;
  },
};
