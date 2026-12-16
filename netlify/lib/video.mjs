import { randomUUID } from 'node:crypto';
import { getDeployStore, getStore } from '@netlify/blobs';
import { MAX_VIDEO_BYTES, VIDEO_CHUNK_BYTES } from '../../admin/video11.js';

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const validSize = n => Number.isSafeInteger(n) && n > 0 && n <= MAX_VIDEO_BYTES;
const partKey = (id, index) => id + '/part-' + index;

function videos(context) {
  const mode = context?.deploy?.context || process.env.CONTEXT;
  const options = { name: 'studio-videos', consistency: 'strong' };
  return mode && mode !== 'production' ? getDeployStore(options) : getStore(options);
}

function mp4Header(bytes) {
  if (bytes.length < 16 || bytes.toString('latin1', 4, 8) !== 'ftyp') return false;
  const size = bytes.readUInt32BE();
  if (size < 16 || size > Math.min(4096, bytes.length) || size % 4) return false;
  for (let i = 8; i < size; i += 4)
    if (i !== 12 && /^(?:isom|iso[2-9]|mp4[12]|avc1|M4V |dash|MSNV)$/.test(bytes.toString('latin1', i, i + 4)))
      return true;
  return false;
}

// Check ISO BMFF box boundaries and a real video track, including moov at EOF.
function validMovie(bytes) {
  let video = false, media = false, boxes = 0;
  function walk(start, end, level) {
    while (start < end) {
      if (++boxes > 50000 || end - start < 8) return false;
      let size = bytes.readUInt32BE(start);
      const type = bytes.toString('latin1', start + 4, start + 8);
      let body = start + 8;
      if (size === 1) {
        if (end - start < 16) return false;
        size = Number(bytes.readBigUInt64BE(body));
        body += 8;
      } else if (!size) size = end - start;
      const next = start + size;
      if (next < body || next > end) return false;
      if (!level && type === 'mdat' && next > body) media = true;
      if (level === 3 && type === 'hdlr' && next - body >= 24 &&
          bytes.toString('latin1', body + 8, body + 12) === 'vide') video = true;
      if (type === ['moov', 'trak', 'mdia'][level] && !walk(body, next, level + 1)) return false;
      start = next;
    }
    return true;
  }
  return mp4Header(bytes) && walk(0, bytes.length, 0) && video && media;
}

export async function uploadChunk(payload, context, origin, reply) {
  const { size, index, content, id } = payload ?? {};
  const invalid = () => reply({ error: 'Video hissəsi düzgün deyil.' }, 400);
  const conflict = () => reply({ error: 'Yükləmə ardıcıllığı pozuldu. Yenidən başlayın.' }, 409);
  const badMovie = () => reply({ error: 'MP4 faylında düzgün video tapılmadı.' }, 422);
  if (!validSize(size) || !Number.isSafeInteger(index) || index < 0) return invalid();
  const offset = index * VIDEO_CHUNK_BYTES;
  const length = Math.min(VIDEO_CHUNK_BYTES, size - offset);
  if (length <= 0 ||
      (index === 0 ? id !== undefined : typeof id !== 'string' || !uuid.test(id)) ||
      typeof content !== 'string' || content.length !== 4 * Math.ceil(length / 3)) return invalid();
  const bytes = Buffer.from(content, 'base64');
  if (bytes.length !== length || bytes.toString('base64') !== content) return invalid();
  if (!index && !mp4Header(bytes)) return badMovie();

  const key = id ?? randomUUID();
  const store = videos(context);
  const pending = key + '/pending';
  if (index) {
    const state = await store.get(pending, { type: 'json' });
    if (state?.size !== size || state.next !== index) return conflict();
  }
  // Immutable parts avoid replacing the bytes behind an already published URL.
  const saved = await store.set(partKey(key, index), bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + length), { onlyIfNew: true });
  if (!saved.modified) return conflict();
  if (offset + length < size) {
    await store.setJSON(pending, { size, next: index + 1 });
    return reply({ id: key });
  }
  const previous = await Promise.all(Array.from({ length: index }, (_, i) =>
    store.get(partKey(key, i), { type: 'arrayBuffer' })));
  if (previous.some(chunk => chunk?.byteLength !== VIDEO_CHUNK_BYTES)) return conflict();
  const movie = Buffer.concat([...previous.map(chunk => Buffer.from(chunk)), bytes]);
  if (!validMovie(movie)) {
    await Promise.allSettled([pending, ...Array.from({ length: index + 1 }, (_, i) =>
      partKey(key, i))].map(path => store.delete(path)));
    return badMovie();
  }
  // Only complete, validated uploads have a manifest visible to the reader.
  await store.setJSON(key + '/ready', { size }, { onlyIfNew: true });
  if (index) await store.delete(pending).catch(() => {});
  const url = new URL('/.netlify/functions/video', origin);
  url.protocol = 'https:';
  url.searchParams.set('id', key + '.mp4');
  return reply({ id: key, url: url.href });
}

function parseRange(value, size) {
  if (value === null) return [0, size - 1];
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end ? [start, end] : null;
}

export async function serveVideo(request, context) {
  const headers = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
  };
  const fail = status => new Response(null, { status, headers });
  if (!['GET', 'HEAD'].includes(request.method)) {
    headers.Allow = 'GET, HEAD';
    return fail(405);
  }
  const name = new URL(request.url).searchParams.get('id');
  const id = name?.slice(0, -4);
  if (!name?.endsWith('.mp4') || !uuid.test(id)) return fail(404);
  const store = videos(context);
  const ready = await store.get(id + '/ready', { type: 'json' });
  if (!validSize(ready?.size)) return fail(404);
  const { size } = ready;
  headers['Accept-Ranges'] = 'bytes';
  const range = request.headers.get('range');
  const bounds = parseRange(range, size);
  if (!bounds) {
    headers['Content-Range'] = 'bytes */' + size;
    return fail(416);
  }
  const [start, end] = bounds;
  if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
  headers['Content-Type'] = 'video/mp4';
  headers['Content-Length'] = String(end - start + 1);
  headers['Cache-Control'] = 'private, max-age=3600, no-transform';
  let index = Math.floor(start / VIDEO_CHUNK_BYTES);
  const body = request.method === 'HEAD' ? null : new ReadableStream({
    async pull(controller) {
      const offset = index * VIDEO_CHUNK_BYTES;
      const part = await store.get(partKey(id, index++), { type: 'arrayBuffer' });
      if (part?.byteLength !== Math.min(VIDEO_CHUNK_BYTES, size - offset))
        throw Error('Video hissəsi oxunmadı.');
      controller.enqueue(new Uint8Array(part).subarray(Math.max(0, start - offset), end + 1 - offset));
      if (offset + part.byteLength > end) controller.close();
    },
  });
  return new Response(body, { status: range ? 206 : 200, headers });
}
