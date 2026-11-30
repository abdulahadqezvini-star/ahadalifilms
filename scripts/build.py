from pathlib import Path
from bs4 import BeautifulSoup as B
from html import escape as E
import json,os,shutil,re,hashlib,base64,sys
R=Path(__file__).resolve().parents[1]; OUT=R/'dist'; D=json.loads((R/'data/content.json').read_text()); S=D['settings']; BASE=(os.getenv('SITE_URL') or S.get('siteUrl') or 'https://ahadalifilms.netlify.app').rstrip('/'); HANDLE=(re.search(r'tiktok\.com/(@[^/?#]+)',S['tiktok']) or re.search(r'()','')).group(1) or '@ahadalifilms'
DESC={'portfolio': ('Toy, nişan, xına və tədbir çəkilişlərindən seçilmiş işlər — AHADALIFILMS portfolio.', 'Избранные работы: свадьбы, помолвки, хна и мероприятия — портфолио AHADALIFILMS.'), 'music': ('Müğənnilər üçün musiqi klipləri — AHADALIFILMS rejissor və montaj işləri.', 'Музыкальные клипы для исполнителей — режиссура и монтаж AHADALIFILMS.'), 'shorts': ('Sosial şəbəkələr üçün qısa videolar, Reels və TikTok işləri.', 'Короткие видео для соцсетей: Reels и TikTok.'), 'services': ('Toy, reklam, klip, dron çəkilişi və montaj xidmətləri. Masallı, Bakı və regionlar.', 'Услуги: свадьбы, реклама, клипы, дрон и монтаж. Масаллы, Баку и регионы.'), 'equipment': ('AHADALIFILMS çəkiliş avadanlığı: kameralar, linzalar, dron, işıq və səs.', 'Съёмочное оборудование AHADALIFILMS: камеры, объективы, дрон, свет и звук.'), 'studio': ('AHADALIFILMS studio və post-production imkanları.', 'Студия и постпродакшн AHADALIFILMS.'), 'bts': ('Çəkiliş prosesindən görüntülər — AHADALIFILMS.', 'Кадры из процесса съёмок — AHADALIFILMS.'), 'about': ('Əhəd Əliyev — 2022-ci ildən videograf. Toy, reklam və musiqi layihələri.', 'Эхад Алиев — видеограф с 2022 года. Свадьбы, реклама и музыкальные проекты.'), 'booking': ('Çəkiliş sifarişi: tarixi seçin və WhatsApp ilə müraciət göndərin.', 'Заказ съёмки: выберите дату и отправьте заявку в WhatsApp.'), 'contact': ('AHADALIFILMS ilə əlaqə: WhatsApp, sosial şəbəkələr, Masallı.', 'Контакты AHADALIFILMS: WhatsApp, соцсети, Масаллы.'), 'reviews': ('AHADALIFILMS müştəri rəyləri.', 'Отзывы клиентов AHADALIFILMS.'), 'search': ('AHADALIFILMS saytında axtarış.', 'Поиск по сайту AHADALIFILMS.')}
for _p in D['projects']:
 if _p.get('platform')=='tiktok':_p['url']=re.sub(r'tiktok\.com/@[^/]+/','tiktok.com/'+HANDLE+'/',_p['url']); PREFIX=re.sub(r'^https?://[^/]+','',BASE).rstrip('/')+'/'
if OUT.exists():shutil.rmtree(OUT)
OUT.mkdir(); hashes=set(); urls=[]
GHP=bool(os.getenv('GITHUB_PAGES'));ADMINLINK='' if GHP else '<a href="'+PREFIX+'admin/">Studio Admin</a>'
for folder in ['assets','css','js']+([] if GHP else ['admin']):shutil.copytree(R/folder,OUT/folder)
(OUT/'data').mkdir(); public={k:([x for x in v if not isinstance(x,dict) or x.get('published',True)] if isinstance(v,list) else v) for k,v in D.items()}; (OUT/'data/content.json').write_text(json.dumps(public,ensure_ascii=False)); (OUT/'.nojekyll').touch()
public_text=json.dumps(public,ensure_ascii=False)
for f in (OUT/'assets/uploads').glob('*'):
 if str(f.relative_to(OUT)) not in public_text:f.unlink()
# unused superseded covers and JPGs are preserved in source but excluded from published output
used={p.get('cover') for p in D['projects']}
for p in (OUT/'assets/instagram').glob('*.jpg'):p.unlink()
for p in (OUT/'assets/tiktok-covers').glob('*.webp'):
 if str(p.relative_to(OUT)) not in used:p.unlink()
def h(s):return E(str(s),quote=True)
def path(s):return s if s.startswith('https://') else PREFIX+s.lstrip('../').lstrip('/')
def t(obj,l):return obj.get(l) or obj.get('az','') if isinstance(obj,dict) else str(obj or '')
labels={'home':('Ana səhifə','Главная'),'portfolio':('Portfolio','Портфолио'),'music':('Musiqi klipləri','Клипы'),'shorts':('Qısa videolar','Короткие видео'),'services':('Xidmətlər','Услуги'),'equipment':('Avadanlıqlar','Оборудование'),'studio':('Post-production & AI','Постпродакшн и AI'),'bts':('Backstage / BTS','Backstage / BTS'),'about':('Haqqımda','Обо мне'),'booking':('Sifariş','Заказать'),'contact':('Əlaqə','Контакты'),'reviews':('Rəylər','Отзывы'),'search':('Axtarış','Поиск'),'privacy':('Məxfilik','Конфиденциальность')}
catlabels={'camera':('Kameralar və BTS','Камеры и BTS'),'lens':('Obyektivlər','Объективы'),'drone':('Dronlar','Дроны'),'light':('İşıq sistemləri','Освещение'),'audio':('Səs sistemləri','Звук'),'gimbal':('Stabilizatorlar','Стабилизаторы'),'software':('Montaj proqramları','Программы монтажа'),'ai':('AI alətləri','AI-инструменты')}
nav=['home','portfolio','music','shorts','services','equipment','studio','bts','about','booking','contact','reviews','search']; hidden=set(S.get('hiddenPages',[]))
def loc(l,key='home'):return (('ru/' if l=='ru' else '')+('' if key=='home' else key+'/'))
def link(l,key):return PREFIX+loc(l,key)
def tr(l,a,r):return a if l=='az' else r
def label(l,k):return labels[k][l=='ru']
def heading(l,title,desc=''):return f'<div class="wrap page-heading"><a class="crumb" href="{link(l,"home")}">← {label(l,"home")}</a><p class="eyebrow">AHADALIFILMS / STUDIO</p><h1>{h(title)}</h1><p>{h(desc)}</p></div>'
def projectcard(p,l,detail=True):
 title=h(t(p['title'],l)); tag=h(t(p.get('category',{}),l)); desc=h(t(p.get('description',{}),l)); ratio=p['ratio']; platform=p['platform']; short=p['section']=='shorts' or ratio=='9:16'; external=platform=='instagram' and not p.get('localVideo'); cover=path(p.get('cover') or 'assets/video-preview.svg'); url=h(p['url']); c='short' if short else 'video'; w,ht=(1080,1920) if ratio=='9:16' else (1920,1080) if ratio=='16:9' else (1080,1080) if ratio=='1:1' else (1080,1350)
 cls='short-cover original-social-cover' if short else 'video-cover'; attrs=f'data-platform="{h(platform)}" data-id="{h(p["id"])}" data-title="{title}" data-url="{url}" data-ratio="{ratio}" data-cover="{h(cover)}" data-local="{h(path(p["localVideo"])) if p.get("localVideo") else ""}"'; caption=tr(l,'Orijinalda izlə ↗','Смотреть оригинал ↗') if external else tr(l,'Saytda izlə','Смотреть на сайте'); img=f'<img class="{"tiktok-original-poster" if platform=="tiktok" else "instagram-local-poster" if platform=="instagram" else ""}" src="{h(cover)}" alt="{title}" width="{w}" height="{ht}" loading="lazy" decoding="async">'; overlay=f'<span class="play-icon" aria-hidden="true">{"↗" if external else "▣" if platform=="image" else "▶"}</span>'
 if short:overlay+=f'<span class="platform-stamp">{h(platform.upper())}</span><span class="short-cover-label">{caption}</span>'
 control=f'<a class="{cls} ratio-{ratio.replace(":","-")}" href="{url}" target="_blank" rel="noopener noreferrer">{img}{overlay}</a>' if external else f'<button type="button" class="{cls} media-play ratio-{ratio.replace(":","-")}" {attrs} aria-label="{caption}: {title}">{img}{overlay}</button>'
 if short:control=f'<div class="social-cover-host short-cover ratio-{ratio.replace(":","-")}">{control}</div>'
 detail_link=f'<a href="{link(l,"project/"+p["id"])}">{tr(l,"Ətraflı","Подробнее")} →</a>' if detail else ''
 return f'<article class="{c}-card searchable" data-short-platform="{platform}" data-category="{tag}">{control}<div class="card-content"><span class="tag">{tag}</span><h3>{title}</h3><p>{desc}</p><div class="card-footer"><a href="{url}" target="_blank" rel="noopener noreferrer">{caption} ↗</a>{detail_link}</div></div></article>'

def grid(items,l,short=False):return '<div class="'+('short-grid' if short else 'work-grid')+'">'+''.join(projectcard(p,l) for p in items)+'</div>'
def visible(k):return [x for x in D[k] if x.get('published',True)]
def cards(items,l,typ):
 result=''
 for i,x in enumerate(items):
  name=t(x.get('title',x.get('name','')),l); desc=t(x.get('description',{}),l); img=x.get('image',''); n=x.get('quantity'); result+=f'<article class="service-card searchable"><span class="service-number">{i+1:02}</span>'+ (f'<img class="gear-photo" src="{h(path(img))}" alt="{h(name)}" loading="lazy">' if img else '')+f'<h3>{h(name)}</h3>'+ (f'<span class="tag">{n} {tr(l,"ədəd / komplekt","шт. / комплект")}</span>' if n else '')+f'<p>{h(desc)}</p>'+ (f'<a class="text-link" href="{link(l,"gear/"+x["id"])}">{tr(l,"Ətraflı","Подробнее")} ↗</a>' if typ=='equipment' else '')+'</article>'
 return '<div class="services-grid">'+result+'</div>'
def wrap(c):return '<section class="section"><div class="wrap">'+c+'</div></section>'
def empty(l):return '<p class="empty">'+tr(l,'Bu bölməyə yeni materiallar əlavə ediləcək.','В этом разделе появятся новые материалы.')+'</p>'
def original(l,sel):
 s=B((R/'templates'/f'{l}.html').read_text().replace('@ahadaliyevv',HANDLE).replace('https://www.youtube.com/channel/UCJ3XVbEwehOk-S_25l2FIIw',S['youtube']),'html.parser');return s.select_one(sel)
def render(l,key,main,title=None,desc=None,image=None):
 raw=(R/'templates'/f'{l}.html').read_text().replace('@ahadaliyevv',HANDLE).replace('https://www.youtube.com/channel/UCJ3XVbEwehOk-S_25l2FIIw',S['youtube']).replace('https://www.tiktok.com/@ahadalifilms"',S['tiktok']+'"'); soup=B(raw,'html.parser'); soup.html['data-base']=PREFIX
 soup.main.clear();soup.main.append(B(main,'html.parser')); soup.main['id']='main';soup.select_one('.skip')['href']='#main';soup.select_one('.brand')['href']=link(l,'home'); soup.select_one('.brand small').string='FILM & LIVE PRODUCTION'; n=soup.select_one('#mainNav');n.clear()
 for k in nav:
  if k in hidden:continue
  a=soup.new_tag('a',href=link(l,k));a.string=label(l,k);a['aria-current']='page' if key==k else 'false';n.append(a)
 for a in soup.select('[data-lang]'):a['href']=link(a['data-lang'],key)
 for a in soup.select('a[href]'):
  u=a['href']; k=u.lstrip('#');
  if u.startswith('#') and k in labels and k!='home':a['href']=link(l,k)
  elif u=='#top' and 'brand' in a.get('class',[]):a['href']=link(l,'home')
 for elem in soup.select('[src],[href]'):
  for attr in ('src','href'):
   u=elem.get(attr,''); clean=u.removeprefix('../');
   if clean.startswith(('assets/','css/','js/')):elem[attr]=path(clean).replace('?v=12','?v=13')
 for img in soup.select('img.about-portrait'):img['src']=path(S['portrait']);img['width']='1025';img['height']='1534';img['alt']=tr(l,'Əhəd Əliyev — videograf','Ахад Алиев — видеограф')
 if l=='ru':
  for img in soup.select('.footer-brand img'):img['alt']='Официальный логотип AHADALIFILMS'
  for img in soup.select('.hero img'):img['alt']='Свадебная видеосъёмка'
  for img in soup.select('.about-story-video img'):img['alt']='История видеографа — видео с AI'
 foot=soup.select_one('footer .footer');foot.append(B(f'<a href="{link(l,"privacy")}">{label(l,"privacy")}</a>{ADMINLINK}','html.parser'))
 title=(title or (label(l,key) if key in labels else key))+' | AHADALIFILMS';desc=desc or DESC.get(key,(None,None))[1 if l=='ru' else 0] or tr(l,'Professional video istehsalı, Masallı, Bakı və Azərbaycan.','Профессиональное видеопроизводство в Масаллы, Баку и Азербайджане.'); canon=BASE+'/'+loc(l,key)
 soup.title.string=title
 if key in hidden:soup.select_one('meta[name=robots]')['content']='noindex, follow'
 for sel,value in [('meta[name=description]',desc),('meta[property="og:title"]',title),('meta[property="og:description"]',desc),('meta[property="og:url"]',canon),('meta[property="og:image"]',image if image and image.startswith('https://') else BASE+'/'+(image or 'assets/og-image.jpg').lstrip('/')),('meta[name="twitter:title"]',title),('meta[name="twitter:description"]',desc)]:
  tag=soup.select_one(sel)
  if tag:tag['content']=value
 soup.select_one('link[rel=canonical]')['href']=canon
 for a in soup.select('link[hreflang]'):a['href']=BASE+'/'+loc('ru' if a['hreflang']=='ru' else 'az',key)
 for js in soup.select('script[type="application/ld+json"]'):
  obj=json.loads(js.string);obj['url']=BASE+'/';obj['sameAs']=[S['youtube'],S['tiktok']]+[u for u in obj.get('sameAs',[]) if 'youtube' not in u and 'tiktok' not in u];js.string=json.dumps(obj,ensure_ascii=False).replace('<','\\u003c');hashes.add(base64.b64encode(hashlib.sha256(js.string.encode()).digest()).decode())
 soup.head.append(B(f'<link rel="stylesheet" href="{PREFIX}css/v13.css"><script defer src="{PREFIX}js/v13.js"></script>','html.parser'))
 if S.get('analyticsId') and re.fullmatch(r'G-[A-Z0-9]+',S['analyticsId']):soup.html['data-analytics']=S['analyticsId']
 out=OUT/loc(l,key);out.mkdir(parents=True,exist_ok=True);(out/'index.html').write_text(str(soup));urls.append(canon) if key not in hidden else None
for l in ['az','ru']:
 p=visible('projects'); hero=original(l,'.hero'); hero.h1.clear();hero.h1.string=t(S['heroTitle'],l); hero.select_one('.hero-description').string=t(S['heroText'],l); btn=hero.select_one('.media-play'); show=next((x for x in p if x['id']==S['showreel'] and x['platform']=='youtube'),None)
 if btn and show:btn['data-id']=show['id'];btn['data-title']=t(show['title'],l);btn['data-url']=show['url'];btn['data-ratio']='16:9';btn.img['src']=show['cover'];btn.img['alt']=t(show['title'],l)
 quick=''.join(f'<a class="service-card section-link" href="{link(l,k)}"><span class="tag">0{i+1}</span><h3>{label(l,k)}</h3><span>↗</span></a>' for i,k in enumerate(['portfolio','shorts','music','equipment','studio','services','about','booking']) if k not in hidden)
 render(l,'home',str(hero)+wrap(f'<p class="eyebrow">SELECTED WORKS</p><h2>{tr(l,"Seçilmiş layihələr","Избранные проекты")}</h2>'+grid([x for x in p if x.get('featured')],l)+f'<a class="btn btn-gold" href="{link(l,"portfolio")}">{label(l,"portfolio")} ↗</a>')+wrap('<div class="services-grid">'+quick+'</div>'),title=tr(l,'Film və video istehsalı','Кино и видеопроизводство'))
 for k in ['portfolio','music','shorts','bts']:
  items=[x for x in p if x['section']==k]; filters=''
  if k=='shorts':filters=f'<div class="filters" id="shortFilters">'+''.join(f'<button class="filter {"active" if i==0 else ""}" aria-pressed="{str(i==0).lower()}" data-filter="{a}">{b}</button>' for i,(a,b) in enumerate([('all',tr(l,'Hamısı','Все')),('tiktok','TikTok'),('instagram','Instagram')]))+'</div><p id="filterStatus" aria-live="polite"></p>'
  if k=='portfolio':filters=f'<label>{tr(l,"Kateqoriya","Категория")} <select id="categoryFilter"><option value="">{tr(l,"Hamısı","Все")}</option>'+''.join(f'<option>{h(c)}</option>' for c in sorted({t(x['category'],l) for x in items}))+'</select></label>'
  render(l,k,heading(l,label(l,k))+wrap(filters+(grid(items,l,k=='shorts') if items else empty(l))))
 for x in p:
  render(l,'project/'+x['id'],heading(l,t(x['title'],l),t(x['description'],l))+wrap(projectcard(x,l,False)+f'<button class="btn btn-outline share-project">{tr(l,"Layihəni paylaş","Поделиться")} ↗</button><a class="text-link" href="{link(l,x["section"])}">← {label(l,x["section"])}</a>'),t(x['title'],l),t(x['description'],l),x['cover'])
 for key,field,cats in [('equipment','equipment',['camera','lens','drone','light','audio','gimbal']),('studio','tools',['software','ai'])]:
  content=''
  if key=='equipment':
   totals={c:sum(x['quantity'] for x in visible(field) if x['category']==c) for c in cats};content+=wrap('<div class="gear-totals">'+''.join(f'<div><strong>{n}</strong><span>{catlabels[c][l=="ru"]}</span></div>' for c,n in totals.items())+'</div>')
  for c in cats:
   items=[x for x in visible(field) if x['category']==c]; content+=wrap(f'<h2>{catlabels[c][l=="ru"]}</h2>'+cards(items,l,field))
  if key=='studio':
   content+=wrap(f'<h2>Before / After</h2>'+(''.join(f'<article class="comparison"><h3>{h(t(x["title"],l))}</h3><div class="compare-grid"><img src="{h(path(x["before"]))}" alt="Before"><img src="{h(path(x["after"]))}" alt="After"></div><label>Before / After <input type="range" min="0" max="100" value="50" class="compare-slider"></label></article>' for x in visible('comparisons')) or empty(l)))
  render(l,key,heading(l,label(l,key))+content)
 for x in visible('equipment'):
  render(l,'gear/'+x['id'],heading(l,x['name'],t(x['description'],l))+wrap(cards([x],l,'detail')+f'<a class="text-link" href="{link(l,"equipment")}">← {label(l,"equipment")}</a>'),x['name'],t(x['description'],l),x.get('image'))
 for x in visible('services'):
  if x['id']=='live-info':continue
  render(l,'service/'+x['id'],heading(l,t(x['title'],l),t(x['description'],l))+wrap(f'<a class="btn btn-gold" href="{link(l,"booking")}">{label(l,"booking")} ↗</a>'),t(x['title'],l),t(x['description'],l))
 render(l,'services',heading(l,label(l,'services'))+wrap(cards(visible('services'),l,'services')+''.join(f'<p><a class="text-link" href="{link(l,"service/"+x["id"])}">{h(t(x["title"],l))} ↗</a></p>' for x in visible('services') if x['id']!='live-info')+'<h2>FAQ</h2>'+''.join(f'<details><summary>{h(t(x["title"],l))}</summary><p>{h(t(x["description"],l))}</p></details>' for x in visible('faq'))))
 about=original(l,'#about');about.select_one('[data-i18n=aboutOne]').string=t(S['about'],l);render(l,'about',heading(l,label(l,'about'))+str(about))
 booking=original(l,'#booking');render(l,'booking',heading(l,label(l,'booking'))+str(booking)+wrap(f'<h2>{tr(l,"Məşğul tarixlər","Занятые даты")}</h2><p>{tr(l,"Tarix yalnız əlaqədən sonra təsdiqlənir.","Дата подтверждается после связи.")}</p><div id="availabilityCalendar" data-dates="{h(json.dumps(D["calendar"]))}"></div>'))
 render(l,'contact',heading(l,label(l,'contact'))+str(original(l,'#contact'))+str(original(l,'#map')))
 render(l,'reviews',heading(l,label(l,'reviews'))+wrap(cards(visible('reviews'),l,'reviews') if visible('reviews') else empty(l)))
 render(l,'search',heading(l,label(l,'search'))+wrap(f'<input id="siteSearch" type="search" placeholder="{tr(l,"Video, avadanlıq, xidmət...","Видео, оборудование, услуги...")}" aria-label="{label(l,"search")}"><div id="searchResults"></div>'))
 render(l,'privacy',heading(l,label(l,'privacy'))+wrap('<p>'+tr(l,'Sifariş forması WhatsApp-a keçid hazırlayır; mesaj yalnız göndərildikdən sonra çatır. Video və xəritə xidmətləri xarici platformalardır. Forma sessiyada yalnız xidmət və tarixi saxlayır.','Форма создаёт ссылку WhatsApp; сообщение доставляется только после отправки. Видео и карты используют внешние сервисы. В сессии сохраняются только услуга и дата.')+'</p>'))
# Search index and sitemap
(OUT/'data/search.json').write_text(json.dumps([dict(title=x['title'],url='project/'+x['id'],description=x['description']) for x in visible('projects')]+[dict(title=x['title'],url='services' if x['id']=='live-info' else 'service/'+x['id'],description=x['description']) for x in visible('services')]+[dict(title={'az':x['name'],'ru':x['name']},url='equipment',description=x['description']) for x in visible('equipment')],ensure_ascii=False))
(OUT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+h(u)+'</loc></url>' for u in urls)+'</urlset>');(OUT/'robots.txt').write_text(f'User-agent: *\nAllow: /\nDisallow: {PREFIX}admin/\nSitemap: {BASE}/sitemap.xml\n')
headers=(R/'templates/headers').read_text();headers=re.sub(r"(?:'sha256-[^']+'\s*)+",' '.join("'sha256-"+x+"'" for x in sorted(hashes))+' ',headers);headers=headers.replace('form-action https://wa.me',"form-action 'self' https://wa.me").replace('img-src \'self\' https://i.ytimg.com data:','img-src \'self\' https: data: blob:').replace("media-src 'self'","media-src 'self' https:").replace("connect-src 'self'","connect-src 'self' https://www.google-analytics.com https://region1.google-analytics.com").replace("script-src 'self'","script-src 'self' https://www.googletagmanager.com");(OUT/'_headers').write_text(headers+'\n/admin/*\n  X-Robots-Tag: noindex, nofollow\n  Cache-Control: no-store\n');(OUT/'404.html').write_text(f'<!doctype html><html lang="az"><meta charset="utf-8"><title>404</title><link rel="stylesheet" href="{PREFIX}css/style.css"><main class="wrap section"><h1>404</h1><p>Səhifə tapılmadı.</p><a class="btn btn-gold" href="{PREFIX}">Ana səhifə</a></main></html>')
print(f'Generated {len(urls)} pages, {len(D["projects"])} original projects, {len(D["equipment"])} equipment records.')
