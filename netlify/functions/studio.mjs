import {cover18} from '../lib/cover18.mjs';
import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import {folder18} from '../lib/folder18.mjs';
import sharp from 'sharp';
import { uploadChunk } from '../lib/video.mjs';
import { engagementUnavailable, studioEngagement } from '../lib/engagement.mjs';
import {
  MAX_REQUEST_BYTES,
  MAX_IMAGE_EDGE,
  assetReferences,
  validateContent,
  validateUploads,
} from '../../js/studio-content.mjs';

const limits = new Map();
const windowMs = 60_000;
const maxAttempts = 8;
const oversized = Symbol();
const functionHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex',
};
const reply = (body, status = 200, headers = {}) =>
  Response.json(body, {
    status,
    headers: { ...functionHeaders, ...headers },
  });

function configuration() {
  const {
    STUDIO_PASSWORD_HASH: passwordHash,
    STUDIO_GITHUB_REPO: repo,
    STUDIO_GITHUB_TOKEN: token,
  } = process.env;
  const branch = process.env.STUDIO_GITHUB_BRANCH || 'main';
  if (
    !/^(?:h1:)?[a-f0-9]{32}:[a-f0-9]{64}$/.test(passwordHash || '') ||
    !/^[\w.-]+\/[\w.-]+$/.test(repo || '') ||
    !token ||
    !/^[\w./-]+$/.test(branch) ||
    branch
      .split('/')
      .some(
        (part) =>
          !part ||
          part.startsWith('.') ||
          part.endsWith('.') ||
          part.endsWith('.lock') ||
          part.includes('..'),
      )
  ) {
    return null;
  }
  return { passwordHash, repo, token, branch };
}

function authorized(req, passwordHash) {
  const header = req.headers.get('authorization');
  if (!header || header.length > 1400) return false;
  let password;
  if (header.startsWith('Studio ')) {
    const encoded = header.slice(7);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0)
      return false;
    try {
      password = new TextDecoder('utf-8', { fatal: true }).decode(
        Buffer.from(encoded, 'base64'),
      );
    } catch {
      return false;
    }
  } else if (header.startsWith('Bearer ')) password = header.slice(7);
  if (!password || password.length > 256) return false;
  // "h1:salt:hash" is the Cloudflare login: the text is "email\npassword" and the
  // hash is a fast HMAC, because scrypt exceeds the free Worker CPU limit. The
  // hash is only a Worker secret, and failed sign-ins are limited in the Worker.
  const fast = passwordHash.startsWith('h1:');
  const [salt, hash] = passwordHash.slice(fast ? 3 : 0).split(':');
  return timingSafeEqual(
    fast ? createHmac('sha256', salt).update(password).digest() : scryptSync(password, salt, 32),
    Buffer.from(hash, 'hex'),
  );
}

function checkAccess(req, context, passwordHash) {
  const now = Date.now();
  const ip = context?.ip || 'unknown';
  if (limits.size >= 1000) {
    for (const [key, entry] of limits)
      if (entry.until <= now) limits.delete(key);
  }
  let entry = limits.get(ip);
  if (entry?.until <= now) {
    limits.delete(ip);
    entry = undefined;
  }
  if (entry?.count >= maxAttempts || (!entry && limits.size >= 1000)) {
    const wait = entry ? Math.ceil((entry.until - now) / 1000) : 60;
    return reply(
      { error: 'Çox sayda uğursuz giriş. Bir dəqiqə sonra cəhd edin.' },
      429,
      { 'Retry-After': String(wait) },
    );
  }
  if (authorized(req, passwordHash)) {
    limits.delete(ip);
    return null;
  }
  entry ||= { count: 0, until: now + windowMs };
  entry.count++;
  limits.set(ip, entry);
  return reply({ error: 'Parol düzgün deyil.' }, 401);
}

async function readPayload(req) {
  if (Number(req.headers.get('content-length')) > MAX_REQUEST_BYTES)
    return oversized;
  if (!req.body) throw Error('Məlumat paketi boşdur.');
  const reader = req.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return oversized;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

async function prepareImages(uploads) {
  const images = [];
  for (const [path, content] of Object.entries(uploads)) {
    try {
      const bytes = Buffer.from(content, 'base64');
      if (
        bytes.toString('base64') !== content ||
        bytes.length < 20 ||
        bytes.toString('ascii', 0, 4) !== 'RIFF' ||
        bytes.toString('ascii', 8, 12) !== 'WEBP' ||
        bytes.readUInt32LE(4) !== bytes.length - 8
      )
        throw Error();
      const input = sharp(bytes, {
        limitInputPixels: MAX_IMAGE_EDGE ** 2,
        failOn: 'warning',
      });
      const { format, width, height, pages } = await input.metadata();
      if (
        format !== 'webp' ||
        !width ||
        !height ||
        Math.max(width, height) > MAX_IMAGE_EDGE ||
        (pages && pages !== 1)
      )
        throw Error();
      const image = await input.webp({ quality: 87 }).toBuffer();
      images.push({ path, content: image.toString('base64') });
    } catch {
      throw Error(
        'Şəkil açılmadı və ya ölçü limitini keçdi. Şəkli yenidən seçin.',
      );
    }
  }
  return images;
}

function github({ repo, token }) {
  const root = 'https://api.github.com/repos/' + repo;
  return async (path, method = 'GET', body) => {
    const response = await fetch(root + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
        // GitHub answers 403 without it, and Cloudflare Workers send none.
        'User-Agent': 'ahadalifilms-studio',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      const error = Error(
        'GitHub əməliyyatı uğursuz oldu (' + response.status + ').',
      );
      error.status = response.status;
      throw error;
    }
    return response.json();
  };
}

export default async function handler(req, context) {
  const { method } = req;
  if (!['GET', 'POST'].includes(method))
    return reply({ error: 'Metod dəstəklənmir.' }, 405, { Allow: 'GET, POST' });
  const config = configuration();
  if (!config)
    return reply(
      { error: 'Admin serveri qurulmayıb. README_AZ.md təlimatına baxın.' },
      503,
    );
  if (
    method === 'POST' &&
    req.headers.get('origin') !== new URL(req.url).origin
  ) {
    return reply({ error: 'Origin rədd edildi.' }, 403);
  }
  const denied = checkAccess(req, context, config.passwordHash);
  if (denied) return denied;
  const url = new URL(req.url);
  const dashboard = url.searchParams.get('dashboard');
  const video = url.searchParams.get('video');
  if (video && (video !== 'chunk' || dashboard || method !== 'POST'))
    return reply({ error: 'Video sorğusu düzgün deyil.' }, 400);
  if (dashboard) {
    try {
      if (dashboard === 'cover') return await cover18(req);
      if (dashboard === 'folder') return await folder18(req);
      return await studioEngagement(req, context, dashboard);
    } catch {
      return engagementUnavailable();
    }
  }

  let payload;
  if (method === 'POST') {
    if (
      !/^application\/json(?:\s*;|$)/i.test(
        req.headers.get('content-type') || '',
      )
    ) {
      return reply({ error: 'JSON məlumatı tələb olunur.' }, 415);
    }
    try {
      payload = await readPayload(req);
    } catch {
      return reply({ error: 'JSON məlumatı oxunmadı.' }, 400);
    }
    if (payload === oversized) {
      return reply(
        { error: video ? 'Video hissəsi çox böyükdür.' : 'Paket çox böyükdür. Daha az şəkillə saxlayın.' },
        413,
      );
    }
    if (video) {
      try {
        return await uploadChunk(payload, context, url.origin, reply);
      } catch {
        return reply({ error: 'Video yaddaşı əlçatan deyil. Sonra yenidən cəhd edin.' }, 503);
      }
    }
    try {
      validateContent(payload?.data);
      if (payload.data.projects.some(item => [item.url, item.localVideo, item.cover].some(value =>
        value && new URL(value, url.origin).hostname.replace(/\.$/, '') === 'local-video.invalid')))
        throw Error('Lokal videonu yayımlamaq üçün əvvəlcə serverə yükləyin.');
      validateUploads(payload.data, payload.uploads);
      if (
        typeof payload.revision !== 'string' ||
        !/^[a-f0-9]{40,64}$/.test(payload.revision)
      )
        throw Error('Versiya nömrəsi düzgün deyil.');
    } catch (error) {
      return reply({ error: error.message }, 400);
    }
  }

  const gh = github(config);
  const refPath =
    'heads/' + config.branch.split('/').map(encodeURIComponent).join('/');
  try {
    const ref = await gh('/git/ref/' + refPath);
    const revision = ref.object.sha;
    if (method === 'GET') {
      let file = await gh(
        '/contents/data/content.json?ref=' + encodeURIComponent(revision),
      );
      // The contents API omits inline base64 for large catalogs with adaptive indexes.
      if (!file.content && file.sha && file.size <= MAX_REQUEST_BYTES * 2)
        file = await gh('/git/blobs/' + file.sha);
      return reply({
        data: JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')),
        revision,
      });
    }
    if (payload.revision !== revision) {
      return reply(
        {
          error:
            'Repository dəyişib. Backup çıxarın, yenidən daxil olun və dəyişiklikləri birləşdirin.',
        },
        409,
      );
    }
    let images;
    try {
      images = await prepareImages(payload.uploads);
    } catch (error) {
      return reply({ error: error.message }, 400);
    }
    const commit = await gh('/git/commits/' + revision);
    const currentTree = await gh(
      '/git/trees/' + commit.tree.sha + '?recursive=1',
    );
    if (currentTree.truncated)
      return reply(
        {
          error: 'GitHub fayl siyahısı tam alınmadı. Dəyişikliklər saxlanmadı.',
        },
        502,
      );
    const files = new Set(
      currentTree.tree
        .filter((item) => item.type === 'blob')
        .map((item) => item.path),
    );
    for (const { path } of images) files.add(path);
    for (const path of assetReferences(payload.data)) {
      if (!files.has(path))
        return reply({ error: 'Media faylı tapılmadı: ' + path }, 400);
    }
    const tree = [
      {
        path: 'data/content.json',
        mode: '100644',
        type: 'blob',
        content: JSON.stringify(payload.data, null, 2) + '\n',
      },
    ];
    const blobs = await Promise.all(
      images.map(async ({ path, content }) => {
        const blob = await gh('/git/blobs', 'POST', {
          content,
          encoding: 'base64',
        });
        return { path, mode: '100644', type: 'blob', sha: blob.sha };
      }),
    );
    const nextTree = await gh('/git/trees', 'POST', {
      base_tree: commit.tree.sha,
      tree: [...tree, ...blobs],
    });
    const next = await gh('/git/commits', 'POST', {
      message: 'Studio Admin: update content',
      tree: nextTree.sha,
      parents: [revision],
    });
    try {
      await gh('/git/refs/' + refPath, 'PATCH', {
        sha: next.sha,
        force: false,
      });
    } catch (error) {
      if ([409, 422].includes(error.status))
        return reply(
          {
            error:
              'Repository yenilənib və ya branch qorunur. Backup çıxarıb yenidən daxil olun.',
          },
          409,
        );
      throw error;
    }
    return reply({ revision: next.sha });
  } catch (error) {
    return reply(
      {
        error: error.status
          ? error.message
          : 'GitHub ilə əlaqə və ya server cavabı xətası.',
      },
      502,
    );
  }
}

export const config = {
  rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
