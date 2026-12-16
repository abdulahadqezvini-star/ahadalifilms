import content from '../../data/content.json' with {type:'json'};
import {resolveCover} from '../lib/cover18.mjs';

export default async function cover(req) {
  const params = new URL(req.url).searchParams;
  const platform = params.get('platform'), id = params.get('id');
  const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'};
  const unavailable = () => new Response(null,{status:404,headers});
  if (req.method!=='GET' || !['instagram','tiktok'].includes(platform)) return unavailable();
  const project=content.projects.find(p=>p.id===id && p.platform===platform && p.published && !p.localVideo);
  if(!project || content.settings.hiddenPages?.includes(project.section))return unavailable();
  try {
    const parts = new URL(project.url).pathname.split('/').filter(Boolean);
    const prefix=platform==='instagram'?parts.at(-2):parts[0];
    const result=platform==='instagram' ? await resolveCover(platform,id,prefix==='reels'?'reel':prefix)
      : await resolveCover(platform,id,'reel',prefix.slice(1));
    if (!result?.image) return unavailable();
    return new Response(null,{status:302,headers:{...headers,Location:result.image,
      'Cache-Control':'public,max-age=300','Netlify-CDN-Cache-Control':'public,s-maxage=900'}});
  } catch {return unavailable()}
}
export const config={rateLimit:{windowLimit:90,windowSize:60,aggregateBy:['ip','domain']}};
