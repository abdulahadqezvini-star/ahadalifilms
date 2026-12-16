import { serveVideo } from '../lib/video.mjs';

export default async function handler(request, context) {
  try {
    return await serveVideo(request, context);
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
