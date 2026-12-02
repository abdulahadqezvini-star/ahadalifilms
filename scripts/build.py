from pathlib import Path
from copy import copy
from bs4 import BeautifulSoup as B
from html import escape as E
import json,os,shutil,re,hashlib,base64
from urllib.parse import urlsplit
R=Path(__file__).resolve().parents[1]
OUT=R/'dist'
D=json.loads((R/'data/content.json').read_text(encoding='utf-8'))
D.setdefault('gallery', [])
S=D['settings']
BASE=(os.getenv('SITE_URL') or os.getenv('URL') or 'https://ahadalifilms.netlify.app').rstrip('/')
parsed=urlsplit(BASE)
if (parsed.scheme not in ('http','https') or not parsed.hostname or parsed.username or parsed.password
    or parsed.query or parsed.fragment or not re.fullmatch(r'(?:/[A-Za-z0-9._~-]+)*',parsed.path)
    or any(part in ('.','..') for part in parsed.path.split('/'))):
 raise ValueError('SITE_URL: tam domen və ya GitHub Pages alt yolu tələb olunur.')
PREFIX=parsed.path+'/'
PREVIEW=os.getenv('SITE_NOINDEX')=='1' or os.getenv('CONTEXT') in ('deploy-preview','branch-deploy')
UPLOAD_PREFIX='assets/uploads/'

if OUT.exists():shutil.rmtree(OUT)
OUT.mkdir(); hashes=set(); urls=[]
for folder in ['assets','css','js','admin']:shutil.copytree(R/folder,OUT/folder)
admin_file=OUT/'admin/index.html'
admin=B(admin_file.read_text(encoding='utf-8'),'html.parser')
admin.select_one('link[rel=stylesheet]')['href']=PREFIX+'admin/admin.css'
admin.select_one('script[type=module]')['src']=PREFIX+'admin/admin.js'
admin.select_one('header a')['href']=PREFIX
admin_file.write_text(str(admin),encoding='utf-8')
(OUT/'data').mkdir()
public={k:([x for x in v if not isinstance(x,dict) or x.get('published',True)] if isinstance(v,list) else v) for k,v in D.items()}
if any(p['id']==S['showreel'] and not p['published'] for p in D['projects']):
 public['settings']={**S,'showreel':''}
(OUT/'data/content.json').write_text(json.dumps(public,ensure_ascii=False),encoding='utf-8')
(OUT/'.nojekyll').touch()

media = [S['portrait']]
media += [p[field] for p in public['projects'] for field in ('cover','localVideo')]
media += [x.get('image','') for group in ('equipment','tools','reviews','services','gallery') for x in public[group]]
media += [x[field] for x in public['comparisons'] for field in ('before','after')]
used_assets={path for path in media if path.startswith('assets/')}
for name in used_assets:
 if not (OUT/name).is_file():raise FileNotFoundError(f'Media faylı tapılmadı: {name}')
for f in (OUT/UPLOAD_PREFIX).iterdir() if (OUT/UPLOAD_PREFIX).is_dir() else ():
 if f.is_file() and f.relative_to(OUT).as_posix() not in used_assets:f.unlink()

def h(s):return E(str(s),quote=True)
def path(s):return s if s.startswith('https://') else PREFIX+s.removeprefix('../').lstrip('/')
def t(obj,l):return obj.get(l) or obj.get('az','') if isinstance(obj,dict) else str(obj or '')
labels={'home':('Ana səhifə','Главная'),'portfolio':('Portfolio','Портфолио'),'music':('Musiqi klipləri','Клипы'),'shorts':('Qısa videolar','Короткие видео'),'services':('Xidmətlər','Услуги'),'gallery':('Foto qalereya','Фотогалерея'),'equipment':('Avadanlıqlar','Оборудование'),'studio':('Post-production & AI','Постпродакшн и AI'),'bts':('Backstage / BTS','Backstage / BTS'),'about':('Haqqımda','Обо мне'),'booking':('Sifariş','Заказать'),'contact':('Əlaqə','Контакты'),'reviews':('Rəylər','Отзывы'),'search':('Axtarış','Поиск'),'privacy':('Məxfilik','Конфиденциальность')}
catlabels={'camera':('Kameralar və BTS','Камеры и BTS'),'lens':('Obyektivlər','Объективы'),'drone':('Dronlar','Дроны'),'light':('İşıq sistemləri','Освещение'),'audio':('Səs sistemləri','Звук'),'gimbal':('Stabilizatorlar','Стабилизаторы'),'software':('Montaj proqramları','Программы монтажа'),'ai':('AI alətləri','AI-инструменты')}
section_descriptions={
 'home':('Toy və tədbir çəkilişi, musiqi klipləri, reklam, dron və post-production. Masallı, Bakı və Azərbaycan.',
         'Съёмка свадеб и мероприятий, музыкальные клипы, реклама, аэросъёмка и постпродакшн. Масаллы, Баку и Азербайджан.'),
 'portfolio':('AHADALIFILMS-in toy, tədbir, reklam və yaradıcı video layihələri.','Свадьбы, мероприятия, реклама и творческие видеопроекты AHADALIFILMS.'),
 'music':('AHADALIFILMS-in çəkdiyi və montaj etdiyi musiqi klipləri.','Музыкальные клипы, снятые и смонтированные AHADALIFILMS.'),
 'shorts':('TikTok və Instagram üçün hazırlanmış qısa video və paylaşımlar.','Короткие видео и публикации для TikTok и Instagram.'),
 'equipment':('Çəkilişdə istifadə olunan kameralar, obyektivlər, dronlar, işıq və səs avadanlığı.','Камеры, объективы, дроны, свет и звук для съёмок.'),
 'services':('Video çəkilişi, foto, montaj, dron və canlı yayım xidmətləri.','Видеосъёмка, фотография, монтаж, аэросъёмка и прямые трансляции.'),
 'studio':('Montaj, rəng korreksiyası və süni intellekt alətləri.','Монтаж, цветокоррекция и инструменты искусственного интеллекта.'),
 'booking':('Çəkiliş üçün tarixi seçin və AHADALIFILMS-ə WhatsApp ilə müraciət edin.','Выберите дату съёмки и отправьте заявку AHADALIFILMS через WhatsApp.'),
 'contact':('AHADALIFILMS-in telefonu, sosial profilləri və Masallı, Qəzvinobada ünvanı.','Телефон, социальные сети и адрес AHADALIFILMS в Газвинобе, Масаллы.'),
}
nav=['home','portfolio','music','shorts','gallery','services','equipment','studio','bts','about','booking','contact','reviews','search']; hidden=set(S.get('hiddenPages',[]))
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
 if short or platform=='tiktok':control=f'<div class="social-cover-host {cls} ratio-{ratio.replace(":","-")}">{control}</div>'
 detail_link=f'<a href="{link(l,"project/"+p["id"])}">{tr(l,"Ətraflı","Подробнее")} →</a>' if detail else ''
 return f'<article class="{c}-card searchable" data-short-platform="{platform}" data-category="{tag}">{control}<div class="card-content"><span class="tag">{tag}</span><h3>{title}</h3><p>{desc}</p><div class="card-footer"><a href="{url}" target="_blank" rel="noopener noreferrer">{tr(l,"Orijinal paylaşım","Оригинал публикации")} ↗</a>{detail_link}</div></div></article>'

def grid(items,l,short=False):return '<div class="'+('short-grid' if short else 'work-grid')+'">'+''.join(projectcard(p,l) for p in items)+'</div>'
def visible(k):return [x for x in D[k] if x.get('published',True)]
def cards(items,l,typ):
 result=''
 for i,x in enumerate(items):
  name=t(x.get('title',x.get('name','')),l); desc=t(x.get('description',{}),l); img=x.get('image',''); n=x.get('quantity'); result+=f'<article class="service-card searchable"><span class="service-number">{i+1:02}</span>'+ (f'<img class="gear-photo" src="{h(path(img))}" alt="{h(name)}" loading="lazy">' if img else '')+f'<h3>{h(name)}</h3>'+ (f'<span class="tag">{n} {tr(l,"ədəd / komplekt","шт. / комплект")}</span>' if n else '')+f'<p>{h(desc)}</p>'+ (f'<a class="text-link" href="{link(l,"gear/"+x["id"])}">{tr(l,"Ətraflı","Подробнее")} ↗</a>' if typ=='equipment' else '')+'</article>'
 return '<div class="services-grid">'+result+'</div>'
def wrap(c):return '<section class="section"><div class="wrap">'+c+'</div></section>'
def empty(l):return '<p class="empty">'+tr(l,'Bu bölməyə yeni materiallar əlavə ediləcək.','В этом разделе появятся новые материалы.')+'</p>'
GEAR_CATEGORIES = ('camera', 'lens', 'drone', 'light', 'audio', 'gimbal')
GEAR_KITS = (
 (
  ('Toy və tədbir', 'Свадьбы и мероприятия'),
  ('Ümumi plan, yaxın kadrlar və nitqin ayrıca yazılması.',
   'Общий план, крупные кадры и отдельная запись речи.'),
  ('gear-1', 'gear-8', 'gear-22'),
 ),
 (
  ('Reklam və məhsul', 'Реклама и продукты'),
  ('Məhsul detalları üçün portret obyektivi və rəngli fon işığı.',
   'Портретный объектив для деталей продукта и цветной свет для фона.'),
  ('gear-10', 'gear-1', 'gear-20'),
 ),
 (
  ('Hava və hərəkət', 'Аэросъёмка и движение'),
  ('Məkanı havadan göstərən planlar və yer səviyyəsində sabit kamera hərəkəti.',
   'Планы локации с воздуха и плавное движение камеры на земле.'),
  ('gear-6', 'gear-25', 'gear-9'),
 ),
)
GEAR_ROLES = {
 'camera': ('Əsas və əlavə kamera rakursları.', 'Основной и дополнительные ракурсы.'),
 'lens': ('Çəkiliş məsafəsinə və kadrın kompozisiyasına görə seçilir.',
          'Выбор зависит от расстояния до объекта и композиции кадра.'),
 'drone': ('Məkanın və tədbir ərazisinin havadan ümumi planları.',
           'Общие планы локации и площадки с воздуха.'),
 'light': ('Səhnənin işıqlandırılması və kadrın atmosferinin qurulması.',
           'Освещение сцены и создание атмосферы кадра.'),
 'audio': ('Nitq, müsahibə və mühit səsinin ayrıca yazılması.',
           'Отдельная запись речи, интервью и окружающего звука.'),
 'gimbal': ('Hərəkətdə çəkilən kadrların sabitləşdirilməsi.',
            'Стабилизация кадров, снятых в движении.'),
}

def gear_photo(item, lang, eager=False):
 image = item.get('image')
 if not image:
  message = tr(lang, 'Model fotosu əlavə olunacaq', 'Фото модели будет добавлено')
  return f'<div class="gear-visual gear-visual-empty"><span>{message}</span></div>'
 loading = 'eager' if eager else 'lazy'
 alt = h(item['name'])
 return (f'<div class="gear-visual"><img src="{h(path(image))}" alt="{alt}" '
         f'width="720" height="480" loading="{loading}" decoding="async" data-gear-image>'
         f'<span hidden>{tr(lang, "Şəkil yüklənmədi", "Изображение недоступно")}</span></div>')

def gear_credit(item, lang):
 source, credit = item.get('imageSource'), item.get('imageCredit')
 if not source:
  return ''
 name = credit or tr(lang, 'Şəklin mənbəyi', 'Источник фото')
 return f'<a class="gear-credit" href="{h(source)}" target="_blank" rel="noopener noreferrer">{h(name)} ↗</a>'

def gear_description(item, lang):
 return t(item['description'], lang) or GEAR_ROLES[item['category']][lang == 'ru']

def gear_card(item, lang):
 href = link(lang, 'gear/' + item['id'])
 return (f'<article class="gear-card"><a href="{href}" class="gear-card-main">'
         + gear_photo(item, lang)
         + f'<div class="gear-card-copy"><h3>{h(item["name"])}</h3>'
         + f'<p>{h(gear_description(item, lang))}</p>'
         + f'<span class="gear-quantity">{item["quantity"]} {tr(lang, "ədəd / komplekt", "шт. / комплект")}</span>'
         + '<span class="gear-card-arrow" aria-hidden="true">↗</span></div></a>'
         + gear_credit(item, lang) + '</article>')

SECTION_ART = {key: 'assets/scenes/'+key+'.webp' for key in
               ('portfolio','music','shorts','bts','studio','services','booking','contact','reviews')}
SECTION_ART.update(equipment='assets/equipment/studio-room.webp', about=S['portrait'], gallery='assets/scenes/photo-service.webp')

def visual_link(lang, key):
 art = SECTION_ART.get(key)
 picture = f'<img src="{h(path(art))}" loading="lazy" alt="">' if art else ''
 return (f'<a class="section-link scene-link" href="{link(lang,key)}">{picture}'
         f'<h3>{label(lang,key)}</h3><span aria-hidden="true">↗</span></a>')

def picture_dialog(lang):
 return (f'<dialog class="picture-dialog"><button type="button">{tr(lang,"Bağla ×","Закрыть ×")}</button>'
         '<img alt=""><h2></h2><p></p></dialog>')

def gear_room(lang, indexed):
 shelves=[]
 for category in GEAR_CATEGORIES:
  models=[item for item in indexed.values() if item['category']==category]
  if not models:continue
  objects=''.join(f'<a class="shelf-object" data-detail="{h(gear_description(item,lang))}" href="{link(lang,"gear/"+item["id"])}">'
                  +gear_photo(item,lang)+f'<strong>{h(item["name"])}</strong></a>' for item in models)
  shelves.append(f'<section class="shelf"><h2>{catlabels[category][lang=="ru"]}</h2><div>{objects}</div></section>')
 return (f'<section class="shelf-room"><header><h1>{tr(lang,"Çəkiliş studiyası","Съёмочная студия")}</h1>'
         f'<p>{tr(lang,"Rəfdəki avadanlığa toxunaraq yaxından bax.","Выберите технику на полке, чтобы рассмотреть её.")}</p></header>'
         +''.join(shelves)+'</section>'+picture_dialog(lang))

def gear_catalog(lang, items):
 locale = lang == 'ru'
 indexed = {item['id']: item for item in items}
 kits = []
 for title, description, ids in GEAR_KITS:
  models = [indexed[key] for key in ids if key in indexed]
  if not models:
   continue
  visual = next((model for model in models if model.get('image')), models[0])
  links = ''.join(f'<a href="{link(lang, "gear/"+model["id"])}">{h(model["name"])}</a>' for model in models)
  kits.append(f'<article class="gear-kit">{gear_photo(visual, lang)}<div class="gear-kit-copy">'
              f'<h3>{title[locale]}</h3><p>{description[locale]}</p>'
              f'<div class="gear-kit-models">{links}</div>{gear_credit(visual, lang)}</div></article>')
 groups = {category: [item for item in items if item['category'] == category] for category in GEAR_CATEGORIES}
 nav_links = []
 sections = []
 for category, models in groups.items():
  if not models:
   continue
  title = catlabels[category][locale]
  count = sum(model['quantity'] for model in models)
  nav_links.append(f'<a href="#gear-{category}">{title} <span>{count}</span></a>')
  sections.append(f'<section id="gear-{category}" class="gear-category" aria-labelledby="gear-title-{category}">'
                  f'<h2 id="gear-title-{category}">{title}</h2>'
                  f'<div class="gear-grid-list">{"".join(gear_card(model, lang) for model in models)}</div></section>')
 kit_section = (f'<section class="gear-kits"><h2>{tr(lang, "Çəkilişə görə avadanlıq", "Оборудование по задачам")}</h2>'
                f'<div class="gear-grid-list">{"".join(kits)}</div></section>') if kits else ''
 catalog = (f'<nav class="gear-jumps" aria-label="{tr(lang, "Avadanlıq kateqoriyaları", "Категории оборудования")}">'
            f'{"".join(nav_links)}</nav>{"".join(sections)}') if sections else empty(lang)
 return f'<div class="wrap gear-catalog">{gear_room(lang,indexed)}{kit_section}{catalog}</div>'

def gear_detail(item, lang):
 category = item['category']
 href = link(lang, 'equipment') + '#gear-' + category
 return (f'<section class="section"><div class="wrap gear-detail">{gear_photo(item, lang, eager=True)}'
         f'<div><p class="eyebrow">{catlabels[category][lang == "ru"]}</p>'
         f'<p class="gear-detail-role">{h(gear_description(item, lang))}</p>'
         f'<p class="gear-quantity">{item["quantity"]} {tr(lang, "ədəd / komplekt", "шт. / комплект")}</p>'
         f'{gear_credit(item, lang)}'
         f'<a class="text-link" href="{href}">← {label(lang, "equipment")}</a></div></div></section>')

templates={l:B((R/'templates'/f'{l}.html').read_text(encoding='utf-8'),'html.parser') for l in ['az','ru']}
def original(l,sel):
 return copy(templates[l].select_one(sel))
def render(l,key,main,title=None,desc=None,image=None,parent=None):
 soup=copy(shells[l])
 soup.html['data-base']=PREFIX
 soup.body['data-page']=key
 soup.main.clear();soup.main.append(B(main,'html.parser')); soup.main['id']='main';skip=soup.select_one('.skip')
 art=SECTION_ART.get(key) or ((image or SECTION_ART.get(parent)) if parent=='services' else None)
 page_head=soup.select_one('.page-heading')
 if page_head and art:
  page_head['class'].append('scene-heading')
  page_head.insert(0,soup.new_tag('img',src=path(art),alt=''))
  eyebrow=page_head.select_one('.eyebrow')
  if eyebrow:eyebrow.decompose()
 skip['href']='#main'
 skip.string=tr(l,'Məzmuna keç','Перейти к содержанию')
 brand=soup.select_one('.brand')
 brand['href']=link(l,'home')
 del brand['aria-label']
 brand.select_one('.brand-emblem')['aria-hidden']='true'
 brand.small.string='FILM & LIVE PRODUCTION'
 n=soup.select_one('#mainNav')
 n.clear()
 for k in nav:
  if k in hidden:continue
  a=soup.new_tag('a',href=link(l,k));a.string=label(l,k);a['aria-current']='page' if key==k else 'false';n.append(a)
 for a in soup.select('[data-lang]'):
  a['href']=link(a['data-lang'],key)
  a['hreflang']=a['data-lang']
  a['lang']=a['data-lang']
  a['aria-label']='AZ — Azərbaycanca' if a['data-lang']=='az' else 'RU — По-русски'
 for a in soup.select('a[href]'):
  u=a['href']; k=u.lstrip('#');
  if u=='https://www.youtube.com/channel/UCJ3XVbEwehOk-S_25l2FIIw':a['href']=S['youtube']
  if u=='https://www.tiktok.com/@ahadaliyevv':
   a['href']=S['tiktok']
   if a.strong:a.strong.string=urlsplit(S['tiktok']).path.strip('/').split('/')[0]+' ↗'
  if u.startswith('#') and k in labels and k!='home':a['href']=link(l,k)
  elif u=='#top' and 'brand' in a.get('class',[]):a['href']=link(l,'home')
 for elem in soup.select('[src],[href]'):
  for attr in ('src','href'):
   u=elem.get(attr,''); clean=u.removeprefix('../');
   if clean.startswith(('assets/','css/','js/')):elem[attr]=path(clean).replace('?v=12','?v=13')
 for img in soup.select('img.about-portrait'):img['src']=path(S['portrait'] or 'assets/ehad-aliyev-portrait.webp');img['width']='1025';img['height']='1534';img['alt']=tr(l,'Əhəd Əliyev — videograf','Ахад Алиев — видеограф')
 if l=='ru':
  for img in soup.select('.footer-brand img'):img['alt']='Официальный логотип AHADALIFILMS'
  for img in soup.select('.hero img'):img['alt']='Свадебная видеосъёмка'
  for img in soup.select('.about-story-video img'):img['alt']='История видеографа — видео с AI'
 foot=soup.select_one('footer .footer');foot.append(B(f'<a href="{link(l,"privacy")}">{label(l,"privacy")}</a><a href="{PREFIX}admin/">Studio Admin</a>','html.parser'))
 title=(title or (label(l,key) if key in labels else key))+' | AHADALIFILMS'
 desc=desc or (section_descriptions[key][l=='ru'] if key in section_descriptions else title)
 canon=BASE+'/'+loc(l,key)
 indexable=not PREVIEW and key!='search' and (parent or key) not in hidden
 og_image=image if image and image.startswith('https://') else BASE+'/'+(image or 'assets/ahadalifilms-original-logo.webp').lstrip('/')
 soup.title.string=title
 if not indexable:soup.select_one('meta[name=robots]')['content']='noindex, follow'
 for field,value in {'description':desc,'og:title':title,'og:description':desc,'og:url':canon,'og:image':og_image,
   'og:locale:alternate':tr(l,'ru_RU','az_AZ'),'twitter:title':title,'twitter:description':desc,'twitter:image':og_image}.items():
  attr='property' if field.startswith('og:') else 'name'
  tag=soup.find('meta',attrs={attr:field})
  if not tag:
   tag=soup.new_tag('meta',attrs={attr:field})
   soup.head.append(tag)
  tag['content']=value
 soup.select_one('link[rel=canonical]')['href']=canon
 for a in soup.select('link[hreflang]'):a['href']=BASE+'/'+loc('ru' if a['hreflang']=='ru' else 'az',key)
 for js in soup.select('script[type="application/ld+json"]'):
  obj=json.loads(js.string);obj['url']=BASE+'/';obj['image']=BASE+'/assets/ahadalifilms-original-logo.webp';obj['sameAs']=[S['youtube'],S['tiktok']]+[u for u in obj.get('sameAs',[]) if 'youtube' not in u and 'tiktok' not in u];js.string=json.dumps(obj,ensure_ascii=False).replace('<','\\u003c');hashes.add(base64.b64encode(hashlib.sha256(js.string.encode()).digest()).decode())
 soup.head.append(B(f'<link rel="stylesheet" href="{PREFIX}css/v13.css"><script defer src="{PREFIX}js/v13.js"></script>','html.parser'))
 if S.get('analyticsId') and re.fullmatch(r'G-[A-Z0-9]+',S['analyticsId']):soup.html['data-analytics']=S['analyticsId']
 out=OUT/loc(l,key);out.mkdir(parents=True,exist_ok=True);(out/'index.html').write_text(str(soup),encoding='utf-8')
 if indexable:urls.append(canon)
shells={l:copy(template) for l,template in templates.items()}
for shell in shells.values():
 shell.main.clear()
 for external in shell.select('link[href^="https://fonts.googleapis.com"],link[href^="https://fonts.gstatic.com"]'):
  external.decompose()
 local_fonts=shell.new_tag('link',rel='stylesheet',href=PREFIX+'css/fonts.css')
 shell.select_one('link[href*="css/style.css"]').insert_before(local_fonts)
for l in ['az','ru']:
 p=visible('projects'); hero=original(l,'.hero'); hero.h1.clear();hero.h1.string=t(S['heroTitle'],l); hero.select_one('.hero-description').string=t(S['heroText'],l); btn=hero.select_one('.media-play'); show=next((x for x in p if x['id']==S['showreel'] and x['platform']=='youtube'),None)
 show_id=public['settings']['showreel']
 if btn and show_id:
  poster=(show.get('cover') if show else '') or f'https://i.ytimg.com/vi/{show_id}/maxresdefault.jpg'
  btn['data-id']=show_id
  btn['data-title']=t(show['title'],l) if show else tr(l,'Portfolio videosu','Видео портфолио')
  btn['data-url']=show['url'] if show else 'https://youtu.be/'+show_id
  btn['data-ratio']='16:9'
  btn['data-cover']=path(poster)
  btn.img['src']=path(poster)
  btn.img['alt']=btn['data-title']
  no_script=B(f'<noscript><a class="text-link" href="{h(btn["data-url"])}">{tr(l,"YouTube-da aç ↗","Открыть на YouTube ↗")}</a></noscript>','html.parser')
  hero.select_one('.hero-visual').append(no_script)
 elif btn:
  hero.select_one('.hero-visual').decompose()
 quick=''.join(visual_link(l,k) for k in ['portfolio','music','shorts','gallery','bts','equipment','studio','services','about','booking','contact','reviews'] if k not in hidden)
 render(l,'home',str(hero)+wrap(f'<p class="eyebrow">SELECTED WORKS</p><h2>{tr(l,"Seçilmiş layihələr","Избранные проекты")}</h2>'+grid([x for x in p if x.get('featured')],l)+f'<a class="btn btn-gold" href="{link(l,"portfolio")}">{label(l,"portfolio")} ↗</a>')+wrap('<div class="services-grid">'+quick+'</div>'),title=tr(l,'Film və video istehsalı','Кино и видеопроизводство'))
 for k in ['portfolio','music','shorts','bts']:
  items=[x for x in p if x['section']==k]; filters=''
  if k=='shorts':filters=f'<div class="filters" id="shortFilters">'+''.join(f'<button class="filter {"active" if i==0 else ""}" aria-pressed="{str(i==0).lower()}" data-filter="{a}">{b}</button>' for i,(a,b) in enumerate([('all',tr(l,'Hamısı','Все')),('tiktok','TikTok'),('instagram','Instagram')]))+'</div><p id="filterStatus" aria-live="polite"></p>'
  if k=='portfolio':filters=f'<label>{tr(l,"Kateqoriya","Категория")} <select id="categoryFilter"><option value="">{tr(l,"Hamısı","Все")}</option>'+''.join(f'<option>{h(c)}</option>' for c in sorted({t(x['category'],l) for x in items}))+'</select></label>'
  render(l,k,heading(l,label(l,k))+wrap(filters+(grid(items,l,k=='shorts') if items else empty(l))))
 for x in p:
  render(l,'project/'+x['id'],heading(l,t(x['title'],l),t(x['description'],l))+wrap(projectcard(x,l,False)+f'<button class="btn btn-outline share-project">{tr(l,"Layihəni paylaş","Поделиться")} ↗</button><a class="text-link" href="{link(l,x["section"])}">← {label(l,x["section"])}</a>'),t(x['title'],l),t(x['description'],l),x['cover'],parent=x['section'])
 gear_title=tr(l,'Çəkiliş avadanlıqları','Съёмочное оборудование')
 gear_intro=tr(l,'Kamera və obyektivlərdən işıq və səsə qədər çəkilişdə istifadə etdiyim avadanlıqlar.',
               'Мой комплект для съёмок: камеры, объективы, свет, звук и стабилизация.')
 render(l,'equipment',gear_catalog(l,visible('equipment')),gear_title,gear_intro)
 content=''
 for category in ('software','ai'):
  items=[x for x in visible('tools') if x['category']==category]
  content+=wrap(f'<h2>{catlabels[category][l=="ru"]}</h2>'+cards(items,l,'tools'))
 content+=wrap(f'<h2>Before / After</h2>'+(''.join(f'<article class="comparison"><h3>{h(t(x["title"],l))}</h3><div class="compare-grid"><img src="{h(path(x["before"]))}" alt="Before"><img src="{h(path(x["after"]))}" alt="After"></div><label>Before / After <input type="range" min="0" max="100" value="50" class="compare-slider"></label></article>' for x in visible('comparisons')) or empty(l)))
 render(l,'studio',heading(l,label(l,'studio'))+content)
 for x in visible('equipment'):
  render(l,'gear/'+x['id'],heading(l,x['name'])+gear_detail(x,l),x['name'],gear_description(x,l),x.get('image'),parent='equipment')
 def service_art(x):
  return x.get('image') or 'assets/scenes/services.webp'
 service_cards=[]
 for x in visible('services'):
  service_link=link(l,'booking' if x['id']=='live-info' else 'service/'+x['id'])
  gallery_link=f'<a class="text-link" href="{link(l,"gallery")}">{label(l,"gallery")} →</a>' if x['id']=='photo' else ''
  service_cards.append(f'<article class="service-scene"><img alt="" loading="lazy" src="{h(path(service_art(x)))}"><div><h3><a href="{service_link}">{h(t(x["title"],l))}</a></h3><p>{h(t(x["description"],l))}</p>{gallery_link}</div></article>')
  if x['id']=='live-info':continue
  photo_button=f'<a class="btn" href="{link(l,"gallery")}">{label(l,"gallery")}</a>' if x['id']=='photo' else ''
  render(l,'service/'+x['id'],heading(l,t(x['title'],l),t(x['description'],l))+wrap(f'<a class="btn btn-gold" href="{link(l,"booking")}">{label(l,"booking")} ↗</a>'+photo_button),t(x['title'],l),t(x['description'],l),image=service_art(x),parent='services')
 render(l,'services',heading(l,label(l,'services'))+wrap('<div class="services-grid">'+''.join(service_cards)+'</div><h2>FAQ</h2>'+''.join(f'<details><summary>{h(t(x["title"],l))}</summary><p>{h(t(x["description"],l))}</p></details>' for x in visible('faq'))))
 photos=[]
 for x in visible('gallery'):
  image=h(path(x['image'])); title=h(t(x['title'],l)); desc=h(t(x['description'],l))
  photos.append(f'<a class="gallery-photo" href="{image}" data-detail="{desc}"><img src="{image}" alt="{title}" loading="lazy" decoding="async"><strong>{title}</strong><p>{desc}</p></a>')
 photo_grid='<div class="photo-grid">'+''.join(photos)+'</div>'+picture_dialog(l) if photos else empty(l)
 render(l,'gallery',heading(l,tr(l,'Foto çəkilişlərimiz','Наши фотосъёмки'))+wrap(photo_grid))
 about=original(l,'#about');about.select_one('[data-i18n=aboutOne]').string=t(S['about'],l);render(l,'about',heading(l,label(l,'about'))+str(about))
 booking=original(l,'#booking');render(l,'booking',heading(l,label(l,'booking'))+str(booking)+wrap(f'<h2>{tr(l,"Məşğul tarixlər","Занятые даты")}</h2><p>{tr(l,"Tarix yalnız əlaqədən sonra təsdiqlənir.","Дата подтверждается после связи.")}</p><div id="availabilityCalendar" data-dates="{h(json.dumps(D["calendar"]))}"></div>'))
 render(l,'contact',heading(l,label(l,'contact'))+str(original(l,'#contact'))+str(original(l,'#map')))
 render(l,'reviews',heading(l,label(l,'reviews'))+wrap(cards(visible('reviews'),l,'reviews') if visible('reviews') else empty(l)))
 render(l,'search',heading(l,label(l,'search'))+wrap(f'<input id="siteSearch" type="search" placeholder="{tr(l,"Video, avadanlıq, xidmət...","Видео, оборудование, услуги...")}" aria-label="{label(l,"search")}"><div id="searchResults" aria-live="polite"></div>'))
 render(l,'privacy',heading(l,label(l,'privacy'))+wrap('<p>'+tr(l,'Sifariş forması WhatsApp-a keçid hazırlayır; mesaj yalnız göndərildikdən sonra çatır. Video və xəritə xidmətləri xarici platformalardır. Forma sessiyada yalnız xidmət və tarixi saxlayır.','Форма создаёт ссылку WhatsApp; сообщение доставляется только после отправки. Видео и карты используют внешние сервисы. В сессии сохраняются только услуга и дата.')+'</p>'))
# Search index and sitemap
search=[dict(title=x['title'], url='project/'+x['id'], description=x['description'], category=x['category'])
        for x in visible('projects') if x['section'] not in hidden]
if 'services' not in hidden:
 search.extend(dict(title=x['title'],url='services' if x['id']=='live-info' else 'service/'+x['id'],description=x['description'])
               for x in visible('services'))
if 'gallery' not in hidden:
 search.extend(dict(title=x['title'],url='gallery',description=x['description']) for x in visible('gallery'))
if 'equipment' not in hidden:
 search.extend(dict(title={'az':x['name'],'ru':x['name']},url='gear/'+x['id'],description=x['description'])
               for x in visible('equipment'))
(OUT/'data/search.json').write_text(json.dumps(search,ensure_ascii=False),encoding='utf-8')
(OUT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+h(u)+'</loc></url>' for u in urls)+'</urlset>',encoding='utf-8')
(OUT/'robots.txt').write_text(f'User-agent: *\nAllow: /\n'+('' if PREVIEW else f'Sitemap: {BASE}/sitemap.xml\n'),encoding='utf-8')
headers=(R/'templates/headers').read_text(encoding='utf-8')
headers=headers.replace('JSON_LD_HASHES',' '.join("'sha256-"+value+"'" for value in sorted(hashes)))
if S.get('analyticsId'):
 headers=headers.replace("script-src 'self'","script-src 'self' https://www.googletagmanager.com")
 headers=headers.replace("connect-src 'self'","connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com")
if PREVIEW:
 headers=headers.replace('  X-Content-Type-Options:', '  X-Robots-Tag: noindex\n  X-Content-Type-Options:',1)
(OUT/'_headers').write_text(headers,encoding='utf-8')
(OUT/'404.html').write_text(f'<!doctype html><html lang="az"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>404 | AHADALIFILMS</title><link rel="stylesheet" href="{PREFIX}css/style.css"></head><body><main class="wrap section"><h1>404</h1><p>Səhifə tapılmadı.</p><a class="btn btn-gold" href="{PREFIX}">Ana səhifə</a><a class="btn btn-outline" href="{PREFIX}ru/">Главная</a></main></body></html>',encoding='utf-8')
print(f'Generated {len(list(OUT.rglob("index.html")))-1} public pages, {len(D["projects"])} projects, {len(D["equipment"])} equipment records.')
