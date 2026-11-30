from pathlib import Path
from bs4 import BeautifulSoup as B
from urllib.parse import urlsplit,unquote
import json,hashlib,re,base64,os
R=Path(__file__).resolve().parents[1];D=R/'dist';source=json.loads((R/'data/content.json').read_text()); PFX=re.sub(r'^https?://[^/]+','',os.getenv('SITE_URL','')).rstrip('/')+'/'
PFX='' if PFX=='/' else PFX
errors=[]; pages=list(D.rglob('index.html')); headers=(D/'_headers').read_text()
for f in pages:
 s=B(f.read_text(),'html.parser'); ids=[e['id'] for e in s.select('[id]')];
 if len(ids)!=len(set(ids)):errors.append(f'{f.relative_to(D)} duplicate ID')
 for e in s.select('[href],[src]'):
  for a in ['href','src']:
   u=e.get(a,''); p=urlsplit(u)
   if p.scheme or not u.startswith('/') or u.startswith('//'):continue
   if PFX and p.path.startswith(PFX):p=p._replace(path='/'+p.path[len(PFX):])
   target=D/unquote(p.path.lstrip('/')); target=target/'index.html' if p.path.endswith('/') else target
   if not target.exists():errors.append(f'{f.relative_to(D)} missing {u}')
 for sc in s.select('script[type="application/ld+json"]'):
  sha=base64.b64encode(hashlib.sha256(sc.string.encode()).digest()).decode()
  if sha not in headers:errors.append(f'{f.relative_to(D)} CSP hash')
 if 'ahadaliyevv' in f.read_text() and '@ahadaliyevv' not in source['settings']['tiktok']:errors.append(f'{f.relative_to(D)} old TikTok')
for l in ['', 'ru/']:
 for section,n in [('portfolio',6),('music',3),('shorts',17)]:
  s=B((D/l/section/'index.html').read_text(),'html.parser'); actual=len(s.select('.searchable'))
  if actual!=n:errors.append(f'{l}{section} count {actual} != {n}')
print('Pages:',len(pages),'Static errors:',len(errors));print('\n'.join(errors[:40])); assert not errors
