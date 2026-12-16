// Base64 adds one third to each chunk. Keep the JSON under 4,500,000 bytes.
export const VIDEO_CHUNK_BYTES = 3 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 6 * VIDEO_CHUNK_BYTES;

async function encode(chunk) {
  const bytes = new Uint8Array(await chunk.arrayBuffer());
  const parts = [];
  for (let offset = 0; offset < bytes.length; offset += 32768)
    parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 32768)));
  return btoa(parts.join(''));
}

export async function uploadVideo(file, call, onProgress = () => {}) {
  if (!file?.size || !/\.mp4$/i.test(file.name) || (file.type && file.type !== 'video/mp4'))
    throw Error('MP4 video faylı seçin.');
  if (file.size > MAX_VIDEO_BYTES) throw Error('Video maksimum 18 MiB ola bilər.');
  onProgress(0);
  let id;
  for (let start = 0; start < file.size; start += VIDEO_CHUNK_BYTES) {
    const end = Math.min(file.size, start + VIDEO_CHUNK_BYTES);
    const content = await encode(file.slice(start, end));
    const result = await call('POST', JSON.stringify({
      id, size: file.size, index: start / VIDEO_CHUNK_BYTES, content,
    }), { video: 'chunk' });
    if (!result?.id || (id && result.id !== id))
      throw Error('Video yüklənmədi. Yenidən cəhd edin.');
    id = result.id;
    if (end === file.size) {
      const url = new URL(result.url);
      if (url.protocol !== 'https:' || url.searchParams.get('id') !== id + '.mp4')
        throw Error('Video üçün düzgün HTTPS ünvanı alınmadı.');
      onProgress(100);
      return url.href;
    }
    onProgress(Math.floor(100 * end / file.size));
  }
}
