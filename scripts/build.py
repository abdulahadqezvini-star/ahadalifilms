from pathlib import Path
from copy import copy
from bs4 import BeautifulSoup as B
from html import escape as E
import json,os,shutil,re,hashlib,base64
from urllib.parse import urlsplit, quote
from site_features import (normalize_content, public_project, text_mode_attr, is_disk, disk_proxy,
                           theme_style, motion, css_url, photo_card, gallery_dialog, review_form, page_wall,
                           COVER_FUNCTION, DEFAULT_COVER, project_comments, card_actions, style_inquiry,
                           clean_image_edits, image_edit_style, image_edit_height)
from selection import selection_title, selection_page, similar, focus_style, plan_terms, wedding
from i18n_en import en_text, MISSING as MISSING_EN
import software_page
R=Path(__file__).resolve().parents[1]
import datetime
def _last_change():
 # lastmod = date of the last real content/code change (git), not the build day.
 import subprocess
 try:
  out=subprocess.run(['git','log','-1','--format=%cs','--','data','templates','scripts','js'],cwd=R,capture_output=True,text=True,timeout=20).stdout.strip()
  if re.fullmatch(r'\d{4}-\d{2}-\d{2}',out):return out
 except Exception:pass
 return datetime.date.today().isoformat()
BUILD_DATE=_last_change()
# BUILD_OUT / CONTENT_JSON are only for tests that build sample content into a temporary folder.
OUT=Path(os.getenv('BUILD_OUT') or R/'dist')
CONTENT=Path(os.getenv('CONTENT_JSON') or R/'data/content.json')
D=normalize_content(json.loads(CONTENT.read_text(encoding='utf-8')))
S=D['settings']
# Studio Admin options. Every default equals the current site, so nothing changes unless edited.
backgrounds={key:value for key,value in (S.get('backgrounds') or {}).items() if value}
for wall in ('','wall-'):
 if backgrounds.get(wall+'video') and not backgrounds.get(wall+'portfolio'):backgrounds[wall+'portfolio']=backgrounds[wall+'video']
IMAGE_EDITS=clean_image_edits(S.get('imageEdits'))
def img_edit(img,slot):
 """Apply a Studio Admin image edit (position/zoom) to an <img> tag."""
 edit=IMAGE_EDITS.get(slot)
 if edit:img['data-img-edit']='';img['style']=image_edit_style(edit)
 return edit
DEFAULT_PHONE='+994513387100'
DEFAULT_WHATSAPP='https://wa.me/994513387100'
DEFAULT_INSTAGRAM='https://www.instagram.com/ahadalifilms/'
phone=S.get('phone') or DEFAULT_PHONE
display_phone=re.sub(r'^(\+994)(\d{2})(\d{3})(\d{2})(\d{2})$',r'\1 \2 \3 \4 \5',phone)
whatsapp=S.get('whatsapp') or DEFAULT_WHATSAPP
# Keep the prefilled booking message on the phone endpoint for the original business link.
booking_url=whatsapp if whatsapp!=DEFAULT_WHATSAPP else 'https://wa.me/'+phone.lstrip('+')
COVER_FN=(R/'netlify/functions/cover.mjs').is_file()
BASE=(os.getenv('SITE_URL') or os.getenv('URL') or 'https://ahadalifilms.netlify.app').rstrip('/')
parsed=urlsplit(BASE)
if (parsed.scheme not in ('http','https') or not parsed.hostname or parsed.username or parsed.password
    or parsed.query or parsed.fragment or not re.fullmatch(r'(?:/[A-Za-z0-9._~-]+)*',parsed.path)
    or any(part in ('.','..') for part in parsed.path.split('/'))):
 raise ValueError('SITE_URL: tam domen və ya GitHub Pages alt yolu tələb olunur.')
PREFIX=parsed.path+'/'
PREVIEW=os.getenv('SITE_NOINDEX')=='1' or os.getenv('CONTEXT') in ('deploy-preview','branch-deploy')
UPLOAD_PREFIX='assets/uploads/'
VIDEO_SECTIONS=('portfolio','music','shorts','bts','ai-videos','drone')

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
# Keep optional text in the private edit source, out of public pages and search.
untitled=set()
public['projects']=[public_project(x,untitled) for x in public['projects']]
# 'Toy klipləri' (love-story) is no longer a public page; legacy records stay private.
public['projects']=[x for x in public['projects'] if x['section'] in VIDEO_SECTIONS]
# Optional alsoIn: extra video sections that ALSO list the item (its own section stays primary).
for x in public['projects']:
 also=x.get('alsoIn') if isinstance(x.get('alsoIn'),list) else []
 also=[k for k in dict.fromkeys(also) if k in VIDEO_SECTIONS and k!=x['section']]
 if x.get('platform')=='image':also=[]
 if also or 'alsoIn' in x:x['alsoIn']=also
public['gallery']=[x for x in public.get('gallery',[]) if x.get('section','gallery')=='gallery']
if any(p['id']==S['showreel'] and not p['published'] for p in D['projects']):
 public['settings']={**S,'showreel':''}
public['settings']={k:v for k,v in public['settings'].items() if k not in ('adminNames','seo')}
# Gizlədilmiş proqram linkləri açıq content.json-a düşmür.
SOFTWARE=S.get('software') or {}
if 'software' in public['settings']:
 shown={} if SOFTWARE.get('hidden') else {k:v for k,v in SOFTWARE.items() if not (k in ('video','videoTall') and SOFTWARE.get('videoHidden')) and not (k in ('download','downloadLabel') and SOFTWARE.get('downloadHidden'))}
 public['settings']={**public['settings'],'software':shown}
# Ana səhifə videosu: keyfiyyət indeksləri açıq content.json-a düşmür (funksiya onları mənbədən oxuyur).
REEL=S.get('homeReel') or {}
if 'homeReel' in public['settings']:
 public['settings']={**public['settings'],'homeReel':{k:({x:y for x,y in v.items() if x!='adaptive'} if isinstance(v,dict) else v) for k,v in REEL.items()}}
(OUT/'data/content.json').write_text(json.dumps({**public, 'projects':[{k:v for k,v in p.items() if k!='adaptive'} for p in public['projects']]},ensure_ascii=False),encoding='utf-8')
(OUT/'.nojekyll').touch()

media = [S['portrait'], *backgrounds.values()]
media += [v['poster'] for v in REEL.values() if isinstance(v,dict) and v.get('poster')]
media += [p[field] for p in public['projects'] for field in ('cover','localVideo')]
media += [x.get('image','') for group in ('equipment','tools','reviews','services','gallery') for x in public[group]]
media += [x[field] for x in public['comparisons'] for field in ('before','after')]
used_assets={path for path in media if path.startswith('assets/')}
for name in used_assets:
 if not (OUT/name).is_file():raise FileNotFoundError(f'Media faylı tapılmadı: {name}')
for f in (OUT/UPLOAD_PREFIX).iterdir() if (OUT/UPLOAD_PREFIX).is_dir() else ():
 if f.is_file() and f.relative_to(OUT).as_posix() not in used_assets:f.unlink()

def h(s):return E(str(s),quote=True)
def path(s):
 # Public Yandex Disk links are streamed through the same-origin Netlify function.
 if is_disk(s):return disk_proxy(s)
 if s.startswith('/.netlify/functions/'):return s
 return s if s.startswith('https://') else PREFIX+s.removeprefix('../').lstrip('/')
LANGS=('az','ru','en')
def pick(l,pair):
 # (az, ru) pair -> text for the language; English comes from data/i18n_en.json keyed by the AZ text.
 return pair[0] if l=='az' else pair[1] if l=='ru' else en_text(pair[0],pair[1])
def t(obj,l):
 if not isinstance(obj,dict):return str(obj or '')
 if l=='en':return obj.get('en') or en_text(obj.get('az',''),obj.get('ru',''))
 return obj.get(l) or obj.get('az','')
labels={'home':('Ana səhifə','Главная'),'portfolio':('Portfolio','Портфолио'),'music':('Musiqi klipləri','Клипы'),'shorts':('Qısa videolar','Короткие видео'),'services':('Xidmətlər','Услуги'),'gallery':('Foto qalereya','Фотогалерея'),'equipment':('Avadanlıqlar','Оборудование'),'studio':('Post-production & AI','Постпродакшн и AI'),'bts':('Backstage / BTS','Backstage / BTS'),'ai-videos':('Süni intellekt videoları','Видео с ИИ'),'drone':('Dron çəkilişləri','Аэросъёмка'),'about':('Haqqımda','Обо мне'),'booking':('Sifariş','Заказать'),'contact':('Əlaqə','Контакты'),'reviews':('Rəylər','Отзывы'),'search':('Axtarış','Поиск'),'privacy':('Məxfilik','Конфиденциальность')}
catlabels={'camera':('Kameralar və BTS','Камеры и BTS'),'lens':('Obyektivlər','Объективы'),'drone':('Dronlar','Дроны'),'light':('İşıq sistemləri','Освещение'),'audio':('Səs sistemləri','Звук'),'gimbal':('Stabilizatorlar','Стабилизаторы'),'software':('Montaj proqramları','Программы монтажа'),'ai':('AI alətləri','AI-инструменты')}
gear_titles=('Çəkiliş avadanlıqları','Съёмочное оборудование')
template_text={l:{key:node.get_text(strip=True) for key in ('aboutTitle','bookingTitle','contactTitle')
                  for node in [B((R/'templates'/f'{l}.html').read_text(encoding='utf-8'),'html.parser').select_one(f'h2[data-i18n="{key}"]')] if node}
               for l in ('az','ru')}
template_text['en']={}
# Editable labels (settings.copy). Defaults are exactly the labels the site shows today; Studio Admin
# reads them from data/site-labels.json, so it only offers names that the public site really uses.
copy_defaults={
 'menu':{**{key:labels[key] for key in ('home','portfolio','music','shorts','gallery','services','equipment','studio','bts','ai-videos','drone','about','booking','contact','reviews','search','privacy')},
         'portfolio':('Video çəkilişlərimiz','Наши видеосъёмки'),'gallery':('Foto çəkilişlərimiz','Наши фотосъёмки'),'booking':('Sifariş et','Заказать')},
 'titles':{**{key:labels[key] for key in ('portfolio','music','shorts','services','studio','bts','ai-videos','drone','about','booking','contact','reviews','search','privacy')},
           'portfolio':('Video çəkilişlərimiz','Наши видеосъёмки'),'home':('Videoqraf Ahad Aliyev','Видеограф Ахад Алиев'),'gallery':('Foto çəkilişlərimiz','Наши фотосъёмки'),'equipment':gear_titles},
 'sections':{**{key:(template_text['az'][key],template_text['ru'][key]) for key in template_text['az'] if key in template_text['ru']},
             'busyDates':('Məşğul tarixlər','Занятые даты'),'faq':('FAQ','Частые вопросы'),'comparison':('Before / After','Before / After'),
             'gearKits':('Çəkilişə görə avadanlıq','Оборудование по задачам'),'reviewForm':('Rəy yaz','Оставить отзыв'),
             'studioTitle':('Çəkiliş studiyası','Съёмочная студия'),
             'studioHint':('Rəfdəki avadanlığa toxunaraq yaxından bax.','Выберите технику на полке, чтобы рассмотреть её.'),
             **catlabels},
}
def override(scope,key,l):
 value=((S.get('copy') or {}).get(scope) or {}).get(key)
 return (value.get(l) or '').strip() if isinstance(value,dict) else ''
def copy_text(scope,key,l):return override(scope,key,l) or pick(l,copy_defaults[scope][key])
def title_of(l,key):return copy_text('titles',key,l)
section_descriptions={
 'drone':('AHADALIFILMS-in dronla çəkdiyi videolar.','Видео AHADALIFILMS, снятые с дрона.'),
 'ai-videos':('AHADALIFILMS-in süni intellektlə hazırladığı videolar.','Видео AHADALIFILMS, созданные с помощью искусственного интеллекта.'),
 'gallery':('AHADALIFILMS toy, nişan və xına foto qalereyası.','Фотографии свадеб, помолвок и вечеров хны от AHADALIFILMS.'),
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
# Header menu as on the live site: two dropdown groups, then single links. The logo links home.
NAV_GROUPS=((('Portfolio','Портфолио'),('portfolio','gallery','music','shorts','bts','ai-videos','drone')),
            (('Xidmətlər','Услуги'),('services','equipment','studio')))
NAV_LINKS=('about','contact')
ALL_WORK=('Bütün portfolioya bax','Смотреть всё портфолио')
ALL_SERVICES=('Bütün xidmətlər','Все услуги')
hidden=set(S.get('hiddenPages',[]))
import site_features as _sf
_sf.REVIEWS_ON = S.get('reviewsEnabled', True) is not False
if not _sf.REVIEWS_ON: hidden.add('reviews')
def loc(l,key='home'):return (('' if l=='az' else l+'/')+('' if key=='home' else key+'/'))
def link(l,key):return PREFIX+loc(l,key)
# Netlify böyük hərfli ünvanı kiçik hərfliyə 301 ilə yönləndirir: axtarış sistemlərinə birbaşa kiçik hərfli ünvan verilir.
def public_url(l,key):return BASE+'/'+loc(l,key).lower()
def tr(l,a,r):return a if l=='az' else r if l=='ru' else en_text(a,r)
def label(l,k):return copy_text('menu',k,l) if k in copy_defaults['menu'] else pick(l,labels[k])
def heading(l,title,desc='',h1_class='',mode=''):
 mode_attr=f' data-text-mode="{h(mode)}"' if mode else ''
 h1_attr=f' class="{h1_class}"' if h1_class else ''
 return f'<div class="wrap page-heading"{mode_attr}><a class="crumb" href="{link(l,"home")}">← {h(label(l,"home"))}</a><p class="eyebrow">AHADALIFILMS / STUDIO</p><h1{h1_attr}{mode_attr}>{h(title)}</h1><p>{h(desc)}</p></div>'
def project_cover(p):
 cover=(p.get('cover') or '').strip()
 if cover and cover!=DEFAULT_COVER:return path(cover)
 platform=p['platform']
 # Automatic covers for records added in Studio Admin without a picture.
 if platform=='youtube' and re.fullmatch(r'[\w-]{11}',p['id']):return f'https://i.ytimg.com/vi/{p["id"]}/maxresdefault.jpg'
 if platform in ('instagram','tiktok') and not p.get('localVideo') and COVER_FN:
  return f'{COVER_FUNCTION}?platform={platform}&id={quote(p["id"],safe="")}'
 if platform=='image' and p.get('url'):
  image=path(p['url'])
  return image+'&width=640' if is_disk(p['url']) else image
 return path(DEFAULT_COVER)
def projectcard(p,l,detail=True):
 title=h(t(p['title'],l)); tag=h(t(p.get('category',{}),l)); desc=h(t(p.get('description',{}),l)); ratio=p['ratio']; platform=p['platform']; short=p['section']=='shorts' or ratio=='9:16'; external=platform=='instagram' and not p.get('localVideo'); cover=project_cover(p); url=h(p['url']); c='short' if short else 'video'; w,ht=(1080,1920) if ratio=='9:16' else (1920,1080) if ratio=='16:9' else (1080,1080) if ratio=='1:1' else (1080,1350) if ratio=='4:5' else (1080,1440) if ratio=='3:4' else (1080,1920) if short else (1920,1080)
 cls='short-cover original-social-cover' if short else 'video-cover'; attrs=f'data-platform="{h(platform)}" data-id="{h(p["id"])}" data-title="{title}" data-url="{url}" data-ratio="{ratio}" data-cover="{h(cover)}" data-local="{h(path(p["localVideo"])) if p.get("localVideo") else ""}"'; caption=tr(l,'Orijinalda izlə ↗','Смотреть оригинал ↗') if external else tr(l,'Saytda izlə','Смотреть на сайте'); img=f'<img class="{"tiktok-original-poster" if platform=="tiktok" else "instagram-local-poster" if platform=="instagram" else ""}" src="{h(cover)}" alt="{title}" width="{w}" height="{ht}" loading="lazy" decoding="async">'; overlay=f'<span class="play-icon" aria-hidden="true">{"↗" if external else "▣" if platform=="image" else "▶"}</span>'
 if p.get('adaptive'):attrs+=f' data-adaptive-hd="{h(p["adaptive"]["hd"]["url"])}"'
 if focus_style(p):img=img.replace('<img ',f'<img {focus_style(p)} ',1)
 if short:overlay+=f'<span class="platform-stamp">{h(platform.upper())}</span><span class="short-cover-label">{caption}</span>'
 control=f'<a class="{cls} ratio-{ratio.replace(":","-")}" href="{url}" target="_blank" rel="noopener noreferrer">{img}{overlay}</a>' if external else f'<button type="button" class="{cls} media-play ratio-{ratio.replace(":","-")}" {attrs} aria-label="{caption}: {title}">{img}{overlay}</button>'
 if short or platform=='tiktok':control=f'<div class="social-cover-host {cls} ratio-{ratio.replace(":","-")}">{control}</div>'
 detail_link=f'<a href="{link(l,"project/"+p["id"])}">{tr(l,"Layihəyə bax","Смотреть проект")}</a>' if detail else ''
 original=tr(l,'Yandex Diskdə aç','Открыть на Яндекс Диске') if is_disk(p['url']) else tr(l,"Orijinal paylaşım","Оригинал публикации")
 # textMode "none" / hideInfo hide all card text; untitled records keep the description only.
 info='' if p.get('textMode')=='none' else f'<span class="tag">{tag}</span>'+('' if p['id'] in untitled else f'<h3>{title}</h3>')+f'<p>{desc}</p>'
 project_key='project/'+p['id']
 canonical=BASE+'/'+loc(l,project_key)
 inquiry=style_inquiry(l,p,booking_url,canonical)
 actions=card_actions(l,canonical,link(l,project_key)+'#comments',t(p['title'],l)) if detail else ''
 return f'<article class="{c}-card searchable" data-short-platform="{platform}" data-category="{tag}"{text_mode_attr(p)}>{control}<div class="card-content">{info}<div class="card-footer"><a href="{url}" target="_blank" rel="noopener noreferrer">{original}</a>{detail_link}</div>{actions}{inquiry}</div></article>'

def grid(items,l,short=False):return '<div class="'+('short-grid' if short else 'work-grid')+'">'+''.join(projectcard(p,l) for p in items)+'</div>'
def visible(k):return public[k]
def cards(items,l,typ):
 result=''
 for i,x in enumerate(items):
  name=t(x.get('title',x.get('name','')),l); desc=t(x.get('description',{}),l); img=x.get('image',''); n=x.get('quantity')
  attrs=f' id="tool-{h(x["id"])}" data-tool-kind="{h(x["category"])}"' if typ=='tools' else ''
  result+=f'<article class="service-card searchable"{attrs}><span class="service-number">{i+1:02}</span>'+ (f'<img class="gear-photo" src="{h(path(img))}" alt="{h(name)}" loading="lazy">' if img else '')+f'<h3>{h(name)}</h3>'+ (f'<span class="tag">{n} {tr(l,"ədəd / komplekt","шт. / комплект")}</span>' if n else '')+f'<p>{h(desc)}</p>'+ (f'<a class="text-link" href="{link(l,"gear/"+x["id"])}">{tr(l,"Ətraflı","Подробнее")} ↗</a>' if typ=='equipment' else '')+'</article>'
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

def gear_thumb(image):
 # Smaller WebP copies (assets/gear-thumbs) for lists; the detail page keeps the original photo.
 if image and image.startswith('assets/equipment/'):
  thumb='assets/gear-thumbs/'+image.rsplit('/',1)[1].rsplit('.',1)[0]+'.webp'
  if (R/thumb).is_file():return thumb
 return image

def gear_photo(item, lang, eager=False):
 image = item.get('image') if eager else gear_thumb(item.get('image'))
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
 return t(item['description'], lang) or pick(lang,GEAR_ROLES[item['category']])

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
SECTION_ART['ai-videos']='assets/ai-videos.webp'
SECTION_ART['drone']='assets/drone.webp'
SECTION_ART.update(equipment='assets/equipment/studio-room.webp', about=S['portrait'], gallery='assets/scenes/photo-service.webp')
# Studio Admin page backgrounds replace the scene picture of that page.
SECTION_ART.update({key:value for key,value in backgrounds.items() if not key.startswith('wall-')})

def visual_link(lang, key):
 art = SECTION_ART.get(key)
 edit = IMAGE_EDITS.get('card-'+key)
 picture = f'<img src="{h(path(art))}" loading="lazy" alt=""'+(f' data-img-edit style="{image_edit_style(edit)}"' if edit else '')+'>' if art else ''
 frame = image_edit_height(edit) if art else ''
 frame = f' style="{frame}"' if frame else ''
 return (f'<a class="section-link scene-link{" has-img-h" if frame else ""}"{frame} href="{link(lang,key)}">{picture}'
         f'<h3>{h(label(lang,key))}</h3><span aria-hidden="true">↗</span></a>')

def picture_dialog(lang):
 return (f'<dialog aria-labelledby="picture-title" class="picture-dialog"><button aria-label="{tr(lang,"Bağla","Закрыть")}" type="button">✕</button>'
         '<img alt=""><h2 id="picture-title"></h2><p></p></dialog>')

def gear_room(lang, indexed):
 shelves=[]
 for category in GEAR_CATEGORIES:
  models=[item for item in indexed.values() if item['category']==category]
  if not models:continue
  objects=''.join(f'<a class="shelf-object" data-detail="{h(gear_description(item,lang))}" data-name="{h(item["name"])}"'
                  +(f' data-photo="{h(path(item["image"]))}"' if item.get('image') else '')+f' href="{link(lang,"gear/"+item["id"])}">'
                  +gear_photo(item,lang)+f'<strong>{h(item["name"])}</strong></a>' for item in models)
  shelves.append(f'<section class="shelf shelf-group"><h2>{h(copy_text("sections",category,lang))}</h2><div class="shelf-grid">{objects}</div></section>')
 return (f'<section class="shelf-room"><header class="shelf-title"><h1>{h(copy_text("sections","studioTitle",lang))}</h1>'
         f'<p>{h(copy_text("sections","studioHint",lang))}</p></header>'
         +''.join(shelves)+'</section>'+picture_dialog(lang))

def gear_catalog(lang, items):
 indexed = {item['id']: item for item in items}
 kits = []
 for title, description, ids in GEAR_KITS:
  models = [indexed[key] for key in ids if key in indexed]
  if not models:
   continue
  visual = next((model for model in models if model.get('image')), models[0])
  links = ''.join(f'<a href="{link(lang, "gear/"+model["id"])}">{h(model["name"])}</a>' for model in models)
  kits.append(f'<article class="gear-kit">{gear_photo(visual, lang)}<div class="gear-kit-copy">'
              f'<h3>{pick(lang,title)}</h3><p>{pick(lang,description)}</p>'
              f'<div class="gear-kit-models">{links}</div>{gear_credit(visual, lang)}</div></article>')
 groups = {category: [item for item in items if item['category'] == category] for category in GEAR_CATEGORIES}
 nav_links = []
 sections = []
 for category, models in groups.items():
  if not models:
   continue
  title = h(copy_text('sections',category,lang))
  count = sum(model['quantity'] for model in models)
  nav_links.append(f'<a href="#gear-{category}">{title} <span>{count}</span></a>')
  sections.append(f'<section id="gear-{category}" class="gear-category" aria-labelledby="gear-title-{category}">'
                  f'<h2 id="gear-title-{category}">{title}</h2>'
                  f'<div class="gear-grid-list">{"".join(gear_card(model, lang) for model in models)}</div></section>')
 kit_section = (f'<section class="gear-kits"><h2>{h(copy_text("sections","gearKits",lang))}</h2>'
                f'<div class="gear-grid-list">{"".join(kits)}</div></section>') if kits else ''
 catalog = (f'<nav class="gear-jumps" aria-label="{tr(lang, "Avadanlıq kateqoriyaları", "Категории оборудования")}">'
            f'{"".join(nav_links)}</nav>{"".join(sections)}') if sections else empty(lang)
 return f'<div class="wrap gear-catalog">{gear_room(lang,indexed)}{kit_section}{catalog}</div>'

def gear_detail(item, lang):
 category = item['category']
 href = link(lang, 'equipment') + '#gear-' + category
 return (f'<section class="section"><div class="wrap gear-detail">{gear_photo(item, lang, eager=True)}'
         f'<div><p class="eyebrow">{h(copy_text("sections",category,lang))}</p>'
         f'<p class="gear-detail-role">{h(gear_description(item, lang))}</p>'
         f'<p class="gear-quantity">{item["quantity"]} {tr(lang, "ədəd / komplekt", "шт. / комплект")}</p>'
         f'{gear_credit(item, lang)}'
         f'<a class="text-link" href="{href}">← {h(label(lang, "equipment"))}</a></div></div></section>')

templates={l:B((R/'templates'/f'{l}.html').read_text(encoding='utf-8'),'html.parser') for l in LANGS}
def original(l,sel):
 return copy(templates[l].select_one(sel))
# Project page "order in this style" link: the matching service for the project's section/category.
def project_service(x):
 ids={y['id'] for y in visible('services')}
 category=t(x.get('category',{}),'az').casefold()
 pick={'music':'service-3','shorts':'service-5'}.get(x['section'])
 if not pick and x['section']=='portfolio':
  pick='service-4' if 'dron' in category else 'service-1' if 'toy' in category else 'service-2' if 'reklam' in category else None
 return pick if pick in ids else None
SERVICE_NOTES={'service-1':(('Toy günü iki kamera sabit planda mərasimi izləyir, üçüncü kamera gimbalda hərəkətli kadrları çəkir. Çıxışların səsini ayrıca yazırıq. İstəyə görə YouTube yayımı və zaldakı ekrana görüntü ötürülməsi əvvəlcədən planlaşdırılır.',
                             'На свадьбе две камеры снимают церемонию с постоянных точек, а третья на стабилизаторе снимает в движении. Звук выступлений записываем отдельно. Трансляцию на YouTube и вывод изображения на экран в зале обсуждаем заранее.'),
                            '_UyseScmQWY',('Boradigah toy filminə bax','Посмотреть свадебный фильм из Борадигяха'))}
# Search texts for project, service and local pages. Cards and Studio Admin content stay untouched.
SEO_TEXTS=json.loads((R/'data/seo_texts.json').read_text(encoding='utf-8'))
# A project text applies only while its card title is still the one it was written for:
# a new title typed in Studio Admin always wins.
_titles={x['id']:((x.get('title') or {}).get('az') or '').strip() for x in D['projects']}
SEO_TEXTS['projects']={k:v for k,v in SEO_TEXTS['projects'].items() if _titles.get(k)==v['forTitle']}
def seo_works(ids,l):
 found={x['id']:x for x in visible('projects')}
 items=[found[i] for i in ids if i in found]
 title={'az':'Çəkdiyimiz işlər','ru':'Наши работы','en':'Our work'}[l]
 return f'<h2>{title}</h2>'+grid(items,l) if items else ''
def seo_faq(faq,l):
 if not faq:return ''
 title={'az':'Tez-tez verilən suallar','ru':'Частые вопросы','en':'Frequently asked questions'}[l]
 return f'<h2>{title}</h2>'+''.join(f'<details><summary>{h(q[l])}</summary><p>{h(a[l])}</p></details>' for q,a in faq)
LOCAL={
 'masalli':{'nav':{'az':'Masallı videoqraf','ru':'Видеограф в Масаллы','en':'Videographer in Masalli'},
  'title':{'az':'Masallı videoqraf — toy, nişan və xına çəkilişi','ru':'Видеограф в Масаллы — свадьба, помолвка, хна | Ахад Алиев','en':'Videographer in Masalli — wedding, engagement, henna'},
  'h1':{'az':'Masallıda videoqraf','ru':'Видеограф в Масаллы','en':'Videographer in Masalli'},
  'desc':{'az':'Masallıda toy, nişan, xına, ad günü və reklam çəkilişi. Videoqraf və montajçı Əhəd Əliyev, 2022-ci ildən.','ru':'Свадьба, помолвка, хна, день рождения и рекламная съёмка в Масаллы. Видеограф и монтажёр Ахад Алиев, с 2022 года.','en':'Wedding, engagement, henna, birthday and commercial filming in Masalli. Videographer and editor Ahad Aliyev, since 2022.'},
  'h2':{'az':'Masallıda çəkdiyim işlər','ru':'Что я снимаю в Масаллы','en':'What I film in Masalli'},
  'text':[{'az':'Mən Əhəd Əliyevəm, Masallıda anadan olmuşam və 2022-ci ildən videoqraf və montajçı kimi çalışıram. Masallıda toy, nişan, xına gecəsi və ad günü çəkilişləri edirəm.','ru':'Я Ахад Алиев, родился в Масаллы и с 2022 года работаю видеографом и монтажёром. В Масаллы снимаю свадьбы, помолвки, вечера хны и дни рождения.','en':'I am Ahad Aliyev, born in Masalli, and I have worked as a videographer and editor since 2022. In Masalli I film weddings, engagements, henna nights and birthdays.'},
        {'az':'Çəkilişdən sonra montaj, rəng işləməsi və səs də eyni yerdə hazırlanır. Lazım olsa dron kadrları əlavə edilir. Musiqi klipi və reklam çəkilişləri üçün də müraciət edə bilərsiniz.','ru':'После съёмки монтаж, цветокоррекция и звук делаются там же. При необходимости добавляются кадры с дрона. Также можно заказать съёмку клипа и рекламы.','en':'After filming, editing, colour grading and sound are done in the same place. Drone shots can be added on request. You can also order music video and commercial filming.'}]},
 'lenkeran':{'nav':{'az':'Lənkəran videoqraf','ru':'Видеограф в Ленкорани','en':'Videographer in Lankaran'},
  'title':{'az':'Lənkəran videoqraf — toy və nişan çəkilişi','ru':'Видеограф в Ленкорани — свадьба и помолвка','en':'Videographer in Lankaran — wedding and engagement'},
  'h1':{'az':'Lənkəranda videoqraf','ru':'Видеограф в Ленкорани','en':'Videographer in Lankaran'},
  'desc':{'az':'Lənkəranda toy, nişan, xına və reklam çəkilişi. Masallıdan Lənkərana və ətraf rayonlara gəlirəm. Əhəd Əliyev.','ru':'Свадьба, помолвка, хна и рекламная съёмка в Ленкорани. Из Масаллы выезжаю в Ленкорань и соседние районы. Ахад Алиев.','en':'Wedding, engagement, henna and commercial filming in Lankaran. I travel from Masalli to Lankaran and nearby districts. Ahad Aliyev.'},
  'h2':{'az':'Lənkəranda çəkiliş növləri','ru':'Виды съёмки в Ленкорани','en':'Filming types in Lankaran'},
  'text':[{'az':'Mən Masallıda yaşayıram və Lənkəran, Astara, Cəlilabad, Yardımlı, Lerik rayonlarına çəkilişə gedirəm. Lənkəranda toy, nişan, xına və ad günü mərasimlərini çəkirəm.','ru':'Я живу в Масаллы и выезжаю на съёмки в Ленкорань, Астару, Джалилабад, Ярдымлы и Лерик. В Ленкорани снимаю свадьбы, помолвки, хну и дни рождения.','en':'I live in Masalli and travel for filming to Lankaran, Astara, Jalilabad, Yardimli and Lerik. In Lankaran I film weddings, engagements, henna nights and birthdays.'},
        {'az':'Tarix, məkan və istədiyiniz çəkiliş növünü yazın, mən sizə cavab verim. Montaj və rəng işləməsi daxildir, dron kadrları istəyə görədir.','ru':'Напишите дату, место и нужный вид съёмки, и я отвечу. Монтаж и цветокоррекция входят, кадры с дрона по желанию.','en':'Send the date, venue and type of filming you need and I will reply. Editing and colour grading are included, drone shots are optional.'}]}}
def local_note(l):
 a=link(l,'local/masalli');b=link(l,'local/lenkeran')
 text={'az':f'Masallıda yaşayıram və <a class="text-link" href="{a}">Masallı</a>, <a class="text-link" href="{b}">Lənkəran</a> və Astarada toy, nişan, xına və klip çəkilişi edirəm.',
       'ru':f'Живу в Масаллы и снимаю свадьбы, помолвки, хну и клипы в <a class="text-link" href="{a}">Масаллы</a>, <a class="text-link" href="{b}">Ленкорани</a> и Астаре.',
       'en':f'I live in Masalli and film weddings, engagements, henna nights and music videos in <a class="text-link" href="{a}">Masalli</a>, <a class="text-link" href="{b}">Lankaran</a> and Astara.'}[l]
 studio=SEO_TEXTS['studioPage']
 more={'az':'Komandamız və texnikamız haqqında','ru':'О нашей команде и технике','en':'About our crew and equipment'}[l]
 return f'<p class="local-note">{text} {more}: <a class="text-link" href="{link(l,"video-studiya")}">{h(studio["nav"][l])}</a>.</p>'
def service_note(service_id,l):
 if service_id not in SERVICE_NOTES:return ''
 text,project_id,more=SERVICE_NOTES[service_id]
 note=f'<p>{h(pick(l,text))}</p>'
 if any(x['id']==project_id for x in visible('projects')):
  note+=f'<p><a class="text-link" href="{link(l,"project/"+project_id)}">{h(pick(l,more))}</a></p>'
 return note
def nav_group_of(key,parent=None):
 if key=='work':return 0
 route=parent or key
 for index,(_,keys) in enumerate(NAV_GROUPS):
  if route in keys:return index
 return None
def nav_html(l,key,parent=None):
 current=nav_group_of(key,parent);out=''
 for index,(name,keys) in enumerate(NAV_GROUPS):
  items=''
  for k in keys:
   if k in hidden:continue
   text=pick(l,ALL_SERVICES) if k=='services' else label(l,k)
   items+=f'<a href="{link(l,k)}"'+(' aria-current="page"' if key==k else '')+f'>{h(text)}</a>'
  if not items:continue
  if index==0:
   active=' aria-current="page"' if key=='work' else ''
   items=f'<a href="{link(l,"work")}"{active}>{h(pick(l,ALL_WORK))}</a>'+items
  if name[0]=='Xidmətlər' and not SOFTWARE.get('hidden'):items+=f'<a href="{link(l,"software")}">{h(software_page.SERVICE[l][0])}</a>'
  summary=' class="current-group"' if current==index else ''
  out+=f'<details class="nav-group"><summary{summary}>{h(pick(l,name))}</summary><div class="nav-dropdown">{items}</div></details>'
 for k in NAV_LINKS:
  if k in hidden:continue
  out+=f'<a href="{link(l,k)}"'+(' aria-current="page"' if key==k else '')+f'>{h(label(l,k))}</a>'
 # «Proqram» səhifəsi Studio Admin-dən gizlədilə bilər.
 if not SOFTWARE.get('hidden'):out+=f'<a href="{link(l,"software")}"'+(' aria-current="page"' if key=='software' else '')+f'>{software_page.NAV[l]}</a>'
 out+=f'<a class="mobile-search" href="{link(l,"search")}"'+(' aria-current="page"' if key=='search' else '')+f'>{h(label(l,"search"))}</a>'
 return out
def header_actions(l,key):
 booking=(f'<a class="header-booking" href="{link(l,"booking")}"'+(' aria-current="page"' if key=='booking' else '')
          +f'>{h(label(l,"booking"))}</a>') if 'booking' not in hidden else ''
 return (booking+f'<a aria-label="{h(label(l,"search"))}" class="header-search" href="{link(l,"search")}"'
         +(' aria-current="page"' if key=='search' else '')+'><span aria-hidden="true"></span></a>')
def scenic(name,content):
 """Section artwork that stays behind the page content while it scrolls (refresh.css)."""
 picture=backgrounds.get(name)
 style=f' style="--scene:{h(css_url(path(picture)))}"' if picture and not is_disk(picture) else ''
 return (f'<div class="scenic scenic-{name}"{style}><div aria-hidden="true" class="scenic-art"></div>'
         f'<div class="scenic-content">{content}</div></div>')
def youtube_embed(x,l):
 # Real player on the project page (Google can see the video). The cover button below is hidden then.
 if x['platform']!='youtube' or not re.fullmatch(r'[\w-]{11}',x['id']):return ''
 title=h(t(x['title'],l))
 return (f'<style>.project-embed{{position:relative;aspect-ratio:16/9;margin:0 0 1rem;border-radius:12px;overflow:hidden;background:#000}}'
         f'.project-embed iframe{{position:absolute;inset:0;width:100%;height:100%;border:0}}'
         f'.project-embed+.video-card .video-cover{{display:none}}</style>'
         f'<div class="project-embed"><iframe src="https://www.youtube-nocookie.com/embed/{x["id"]}" title="{title}" loading="lazy" '
         f'allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>')
def render(l,key,main,title=None,desc=None,image=None,parent=None,index=True):
 soup=copy(shells[l])
 soup.html['data-base']=PREFIX
 soup.body['data-page']=key
 soup.main.clear();soup.main.append(B(main,'html.parser')); soup.main['id']='main';skip=soup.select_one('.skip')
 if key in copy_defaults['titles'] and override('titles',key,l):title=title_of(l,key)
 for name in ('aboutTitle','bookingTitle','contactTitle'):
  node=soup.main.select_one(f'h2[data-i18n="{name}"]')
  if node and override('sections',name,l):node.string=copy_text('sections',name,l)
 if key=='booking' and booking_url!=DEFAULT_WHATSAPP:soup.select_one('#bookingForm')['action']=booking_url
 art_key='portfolio' if key in ('work','selection') else key
 if key=='booking':soup.head.append(B(f'<link rel="stylesheet" href="{PREFIX}css/wedding.css"><script defer src="{PREFIX}js/wedding.js"></script>','html.parser'))
 if key=='selection':soup.head.append(B(f'<script defer src="{PREFIX}js/selection.js"></script>','html.parser'))
 if key=='selection' or key.startswith('project/'):soup.head.append(B(f'<link rel="stylesheet" href="{PREFIX}css/selection.css">','html.parser'))
 art=SECTION_ART.get(art_key) or (SECTION_ART.get(parent) if parent=='services' else None)
 page_head=soup.select_one('.page-heading')
 if page_head and art:
  page_head['class'].append('scene-heading')
  head_img=soup.new_tag('img',src=path(art),alt='')
  head_edit=img_edit(head_img,'aboutHero' if key=='about' else 'head-'+(art_key if art_key in SECTION_ART else parent or key))
  if head_edit and image_edit_height(head_edit):page_head['class'].append('has-img-h');page_head['style']=image_edit_height(head_edit)
  page_head.insert(0,head_img)
  eyebrow=page_head.select_one('.eyebrow')
  if eyebrow:eyebrow.decompose()
 skip['href']='#main'
 skip.string=tr(l,'Məzmuna keç','Перейти к содержанию')
 brand=soup.select_one('.brand')
 brand['href']=link(l,'home')
 del brand['aria-label']
 brand.select_one('.brand-emblem')['aria-hidden']='true'
 emblem=brand.select_one('.brand-emblem'); emblem.clear(); emblem.append(B(f'<img src="{PREFIX}assets/ahad-avatar.webp" alt="" width="39" height="39" decoding="async">','html.parser'))
 img_edit(emblem.img,'headerEmblem')
 brand.small.string='VIDEOGRAPHY & EDITING'
 n=soup.select_one('#mainNav')
 n.clear()
 n.append(B(nav_html(l,key,parent),'html.parser'))
 actions=soup.select_one('.header-actions')
 actions.insert(0,B(header_actions(l,key),'html.parser'))
 for a in soup.select('[data-lang]'):
  a['href']=link(a['data-lang'],key)
  a['hreflang']=a['data-lang']
  a['lang']=a['data-lang']
  a['aria-label']={'az':'AZ — Azərbaycanca','ru':'RU — По-русски','en':'EN — English'}[a['data-lang']]
  if a['data-lang']==l:a['class']=['active'];a['aria-current']='page'
  else:
   a.attrs.pop('aria-current',None);a.attrs.pop('class',None)
 for a in soup.select('a[href]'):
  u=a['href']; k=u.lstrip('#');
  if u==DEFAULT_WHATSAPP and S.get('whatsapp'):a['href']=whatsapp
  if u.startswith('tel:') and S.get('phone'):
   a['href']='tel:'+phone
   if a.strong:a.strong.string=display_phone
  if u==DEFAULT_INSTAGRAM and S.get('instagram'):
   a['href']=S['instagram']
   handle=urlsplit(S['instagram']).path.strip('/').split('/')[-1]
   if a.strong:a.strong.string=('@'+handle.lstrip('@') if handle else 'Instagram')+' ↗'
  if u=='https://www.youtube.com/channel/UCJ3XVbEwehOk-S_25l2FIIw':a['href']=S['youtube']
  if u=='https://www.tiktok.com/@ahadaliyevv':
   a['href']=S['tiktok']
   if a.strong:a.strong.string=urlsplit(S['tiktok']).path.strip('/').split('/')[0]+' ↗'
  if u.startswith('#') and k in labels and k!='home':a['href']=link(l,k)
  elif u=='#top' and 'brand' in a.get('class',[]):a['href']=link(l,'home')
 for elem in soup.select('[src],[href]'):
  for attr in ('src','href'):
   u=elem.get(attr,''); clean=u.removeprefix('../');
   if clean.startswith(('assets/','css/','js/')):elem[attr]=path(clean).replace('?v=12','?v=13').replace('js/site.js?v=13','js/site.js?v=20')
 for img in soup.select('img.about-portrait'):img['src']=path(S['portrait'] or 'assets/ehad-aliyev-portrait.webp');img['width']='1025';img['height']='1534';img['alt']=tr(l,'Əhəd Əliyev — videograf','Ахад Алиев — видеограф');img_edit(img,'aboutCard')
 for img in soup.select('img.hero-portrait'):img_edit(img,'homeHero')
 for img in soup.select('.hero img.hero-portrait'):img['alt']={'az':'Ahad Aliyev (Əhəd Əliyev) — videoqraf portreti','ru':'Ахад Алиев (Ahad Aliyev) — портрет видеографа','en':'Ahad Aliyev — videographer portrait'}[l]
 if l in ('ru','en'):
  for img in soup.select('.footer-brand img'):img['alt']='Официальный логотип AHADALIFILMS' if l=='ru' else 'AHADALIFILMS official logo'
  for img in soup.select('.about-story-video img'):img['alt']='История видеографа — видео с AI' if l=='ru' else 'A videographer\'s story — AI-made video'
 foot=soup.select_one('footer .footer');foot.append(B((f'<a href="{link(l,"reviews")}#write-review">{h(copy_text("sections","reviewForm",l))}</a>' if 'reviews' not in hidden else '')+f'<a href="{link(l,"privacy")}">{h(label(l,"privacy"))}</a>','html.parser'))
 # Search title/description of a section. A title typed in Studio Admin always wins.
 section=SEO_TEXTS['sections'].get(key)
 if section and not override('titles',key,l):title,desc=section['title'][l],section['description'][l]
 title=(title or (title_of(l,key) if key in copy_defaults['titles'] else label(l,key) if key in labels else key))+' | AHADALIFILMS'
 desc=desc or (pick(l,section_descriptions[key]) if key in section_descriptions else title)
 canon=public_url(l,key)
 indexable=index and not PREVIEW and key not in ('search','reviews') and not key.startswith('gear/') and (parent or key) not in hidden
 if key=='drone':image='assets/drone.webp'
 if backgrounds.get(key) and not is_disk(backgrounds[key]):image=backgrounds[key]
 og_image=image if image and image.startswith('https://') else BASE+'/'+(image or 'assets/ahadalifilms-original-logo.webp').lstrip('/')
 soup.title.string=title
 if not indexable:soup.select_one('meta[name=robots]')['content']='noindex, follow'
 for field,value in {'description':desc,'og:title':title,'og:description':desc,'og:url':canon,'og:image':og_image,
   'og:locale:alternate':{'az':'ru_RU','ru':'az_AZ','en':'ru_RU'}[l],'twitter:title':title,'twitter:description':desc,'twitter:image':og_image}.items():
  attr='property' if field.startswith('og:') else 'name'
  tag=soup.find('meta',attrs={attr:field})
  if not tag:
   tag=soup.new_tag('meta',attrs={attr:field})
   soup.head.append(tag)
  tag['content']=value
 soup.select_one('link[rel=canonical]')['href']=canon
 if key=='software':
  soup.head.append(B(f'<link rel="stylesheet" href="{PREFIX}css/proedit.css">','html.parser'))
  soup.head.append(B(f'<script defer src="{PREFIX}js/proedit.js"></script>','html.parser'))
 for a in soup.select('link[hreflang]'):a['href']=public_url(a['hreflang'] if a['hreflang'] in ('ru','en') else 'az',key)
 locale_meta=soup.find('meta',attrs={'property':'og:locale'})
 if locale_meta:locale_meta['content']={'az':'az_AZ','ru':'ru_RU','en':'en_US'}[l]
 alt_meta=soup.find('meta',attrs={'property':'og:locale:alternate'})
 others=[x for x in ('az_AZ','ru_RU','en_US') if x!={'az':'az_AZ','ru':'ru_RU','en':'en_US'}[l]]
 if alt_meta:
  alt_meta['content']=others[0]
  for extra in others[1:]:alt_meta.insert_after(soup.new_tag('meta',attrs={'property':'og:locale:alternate','content':extra}))
 for js in soup.select('script[type="application/ld+json"]'):
  obj=json.loads(js.string);obj['url']=BASE+'/';obj['image']=BASE+'/assets/ahadalifilms-original-logo.webp';obj['sameAs']=[S['youtube'],S['tiktok']]+[u for u in obj.get('sameAs',[]) if 'youtube' not in u and 'tiktok' not in u and not ('instagram' in u and S.get('instagram'))]+([S['instagram']] if S.get('instagram') else [])
  if S.get('phone'):obj['telephone']=phone
  if l=='en':obj['inLanguage']='en'
  js.string=json.dumps(obj,ensure_ascii=False).replace('<','\\u003c');hashes.add(base64.b64encode(hashlib.sha256(js.string.encode()).digest()).decode())
 soup.head.append(B(f'<link rel="stylesheet" href="{PREFIX}css/v13.css"><link rel="stylesheet" href="{PREFIX}css/refresh.css"><link rel="stylesheet" href="{PREFIX}css/hero-portrait.css?v=1"><link rel="stylesheet" href="{PREFIX}css/features.css"><link rel="stylesheet" href="{PREFIX}css/tema-f.css?v=1">{(f'<link rel="stylesheet" href="{PREFIX}css/image-edits.css?v=1">' if IMAGE_EDITS else '')}{(f'<script defer src="{PREFIX}js/i18n-en.js"></script>' if l=='en' else '')}<script defer src="{PREFIX}js/v13.js"></script><script defer src="{PREFIX}js/refresh.js"></script><script defer src="{PREFIX}js/engagement.js"></script><script defer src="{PREFIX}js/tema-f.js?v=2"></script>','html.parser'))
 # Studio Admin theme: accent/background colours and entrance motion.
 if THEME:soup.html['style']=THEME
 if MOTION:soup.html['data-motion']=MOTION
 cover_rules=''
 if key=='home' and backgrounds.get('home'):
  picture=css_url(path(backgrounds['home']))
  cover_rules=(f'.hero{{background-image:linear-gradient(90deg,#09090bf5 5%,#141316ba 57%,#17111890),{picture}}}'
               f'.hero:before{{background-image:linear-gradient(90deg,#090a0bee 4%,#090a0bc9 49%,#090a0b5e 100%),{picture}}}')
 if key=='equipment' and backgrounds.get('equipment'):
  cover_rules=f'.shelf-room{{background:linear-gradient(#0c0a0c77,#0e0b0de3),{css_url(path(backgrounds["equipment"]))} center/cover no-repeat,#241e1b}}'
 if cover_rules:
  style=soup.new_tag('style');style.string=cover_rules;soup.head.append(style)
 route=art_key
 if key.startswith('gear/'):route='equipment'
 elif key.startswith('service/'):route='services'
 elif key.startswith('project/'):route=parent or key
 if backgrounds.get('wall-'+route):soup.main.insert_after(B(page_wall(path(backgrounds['wall-'+route])),'html.parser'))
 if NETLIFY:soup.html['data-studio-netlify']='true'
 if S.get('analyticsId') and re.fullmatch(r'G-[A-Z0-9]+',S['analyticsId']):soup.html['data-analytics']=S['analyticsId']
 if indexable and (S.get('seo') or {}).get('enabled') and (key in ('home','about') or key.startswith('project/')):
  from seo import enhance
  project = next((item for item in visible('projects') if 'project/'+item['id']==key), None) if key.startswith('project/') else None
  enhance(soup,S,l,key,BASE,canon,project,hashes,title.removesuffix(' | AHADALIFILMS'),desc)
  if key=='home':
   from seo import _write
   root=BASE.rstrip('/')+'/'
   sa=[u for u in (S.get('seo') or {}).get('profiles',[]) if u.startswith('https://')]
   role={'az':'Videoqraf və montajçı','ru':'Видеограф и монтажёр','en':'Videographer and editor'}[l]
   _write(soup,{'@context':'https://schema.org','@type':'Person','@id':root+'#name-variants','name':'Əhəd Əliyev','alternateName':['Ahad Aliyev','Ehed Eliyev','Ахад Алиев','Эхад Алиев','AHADALIFILMS'],'url':root,'jobTitle':role,'address':{'@type':'PostalAddress','addressLocality':'Masallı','addressCountry':'AZ'},'sameAs':sa},hashes)
   _write(soup,{'@context':'https://schema.org','@type':'WebSite','@id':root+'#website','url':root,'name':'AHADALIFILMS — Əhəd Əliyev','alternateName':['Ahad Aliyev','Ehed Eliyev','Ahadalifilms'],'inLanguage':['az','ru','en']},hashes)
 if key.startswith('local/') and indexable:
  from seo import _write
  root=BASE.rstrip('/')+'/'
  city={'masalli':'Masallı','lenkeran':'Lənkəran'}[key.split('/',1)[1]]
  _write(soup,{'@context':'https://schema.org','@type':'Service','name':soup.title.string,'serviceType':'Videography','areaServed':{'@type':'City','name':city,'containedInPlace':{'@type':'Country','name':'Azerbaijan'}},'provider':{'@type':'Person','@id':root+'#name-variants','name':'Əhəd Əliyev','alternateName':'Ahad Aliyev','url':root,'telephone':'+994513387100'},'url':canon,'inLanguage':l},hashes)
 out=OUT/loc(l,key);out.mkdir(parents=True,exist_ok=True);(out/'index.html').write_text(str(soup),encoding='utf-8')
 if indexable:urls.append((l,key,canon))
THEME=theme_style(S)
MOTION=motion(S)
NETLIFY=bool((parsed.hostname or '').endswith('.netlify.app') or os.getenv('NETLIFY')=='true' or os.getenv('STUDIO_LOCAL_PREVIEW')=='1')
shells={l:copy(template) for l,template in templates.items()}
for shell in shells.values():
 shell.main.clear()
 for external in shell.select('link[href^="https://fonts.googleapis.com"],link[href^="https://fonts.gstatic.com"]'):
  external.decompose()
 # Three-way language switch (AZ | RU | EN) and hreflang alternates, whatever the source template has.
 group=shell.select_one('.language')
 for code in LANGS:
  if not group.select_one(f'[data-lang="{code}"]'):group.append(shell.new_tag('a',attrs={'data-lang':code,'href':'#'}))
  group.select_one(f'[data-lang="{code}"]').string=code.upper()
 for code in ('az','ru','en'):
  if not shell.select_one(f'link[hreflang="{code}"]'):
   shell.select_one('link[hreflang="x-default"]').insert_before(shell.new_tag('link',rel='alternate',hreflang=code,href='#'))
 modal_link=shell.select_one('#modalExternal')
 if modal_link and modal_link.get('href')=='#':del modal_link['href']
 local_fonts=shell.new_tag('link',rel='stylesheet',href=PREFIX+'css/fonts.css')
 shell.select_one('link[href*="css/style.css"]').insert_before(local_fonts)
def home_reel(l):
 sides={k:REEL.get(k) for k in ('wide','tall') if REEL.get(k)}
 if REEL.get('hidden') or not sides:return ''
 attrs=''
 for k,v in sides.items():
  poster=v.get('poster') or f'assets/showreel-{k}.webp'
  attrs+=f' data-{k}="{h(v.get("hd") or v.get("uhd"))}" data-{k}-poster="{h(path(poster))}"'
  if v.get('adaptive'):attrs+=f' data-{k}-adaptive'
 title={'az':'Tanışlıq videomuz','ru':'Наше видео-знакомство','en':'Our showreel'}[l]
 play={'az':'Videonu izlə','ru':'Смотреть видео','en':'Play video'}[l]
 quality={'az':'Video keyfiyyəti','ru':'Качество видео','en':'Video quality'}[l]
 auto={'az':'Avtomatik','ru':'Авто','en':'Auto'}[l]
 error={'az':'Video açılmadı. Bir az sonra yenidən yoxlayın.','ru':'Видео не открылось. Попробуйте ещё раз чуть позже.','en':'The video did not load. Please try again shortly.'}[l]
 wide=h(path((sides.get('wide') or {}).get('poster') or 'assets/showreel-wide.webp'))
 tall=h(path((sides.get('tall') or {}).get('poster') or 'assets/showreel-tall.webp'))
 return (f'<section class="home-reel" aria-labelledby="home-reel-title"><div class="wrap"><h2 id="home-reel-title">{h(title)}</h2>'
  f'<div class="home-reel-frame"{attrs} data-hls="{PREFIX}js/hls/hls.light.min.js">'
  f'<picture><source media="(max-width: 760px) and (orientation: portrait)" srcset="{tall}"><img src="{wide}" alt="" loading="lazy" decoding="async"></picture>'
  f'<button type="button" class="home-reel-play" aria-label="{h(play)}">▶</button></div>'
  f'<div class="home-reel-tools"><label hidden>{h(quality)} <select><option value="auto">{h(auto)}</option><option value="hd">1080p</option><option value="uhd">4K</option></select></label>'
  f'<p class="home-reel-error" role="status" data-text="{h(error)}"></p></div></div></section>'
  f'<link rel="stylesheet" href="{PREFIX}css/home-reel.css?v=1"><script defer src="{PREFIX}js/home-reel.js?v=1"></script>')
for l in LANGS:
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
 portfolio_keys=[k for k in ('portfolio','music','shorts','gallery','bts','ai-videos','drone') if k not in hidden]
 portfolio_cta=hero.select_one('.hero-actions a[href="#portfolio"]')
 if portfolio_cta:
  if portfolio_keys:
   portfolio_cta['href']=link(l,'work')
   portfolio_cta.string=pick(l,ALL_WORK)
   portfolio_cta.attrs.pop('data-i18n',None)
  else:portfolio_cta.decompose()
 if portfolio_keys:
  work_title=pick(l,NAV_GROUPS[0][0])
  eligible=[x for x in p if x['section'] in portfolio_keys and x['platform']!='image']
  render(l,'selection',heading(l,selection_title[l])+wrap(selection_page(l,eligible,projectcard,label,t)),title=selection_title[l],index=False)
  work_cards=''.join(visual_link(l,k) for k in portfolio_keys)
  if eligible:work_cards+=f'<a class="text-link" href="{link(l,"selection")}">{h(selection_title[l])} ↗</a>'
  render(l,'work',heading(l,work_title)+wrap('<div class="services-grid">'+work_cards+'</div>'),title=work_title,desc=' · '.join(label(l,k) for k in portfolio_keys))
 quick=''.join(visual_link(l,k) for k in [*portfolio_keys,'equipment','studio','services','about','booking','contact'] if k not in hidden)
 render(l,'home',str(hero)+home_reel(l)+wrap('<h2 class="visually-hidden">'+{'az':'Ahad Aliyevin işləri və xidmətləri','ru':'Работы и услуги Ахада Алиева','en':'Work and services by Ahad Aliyev'}[l]+'</h2><div class="services-grid" id="portfolio-sections" tabindex="-1">'+quick+'</div>'+local_note(l)),title=title_of(l,'home'))
 for k in VIDEO_SECTIONS:
  # Own-section items plus videos that are ALSO listed here (alsoIn), in content order, once each.
  items=[x for x in p if x['section']==k or (k not in hidden and k in (x.get('alsoIn') or []))]; filters=''
  if k=='shorts':filters=f'<div class="filters" id="shortFilters">'+''.join(f'<button class="filter {"active" if i==0 else ""}" aria-pressed="{str(i==0).lower()}" data-filter="{a}">{b}</button>' for i,(a,b) in enumerate([('all',tr(l,'Hamısı','Все')),('tiktok','TikTok'),('instagram','Instagram')]))+'</div><p id="filterStatus" aria-live="polite"></p>'
  if k=='portfolio':filters=f'<label>{tr(l,"Kateqoriya","Категория")} <select id="categoryFilter"><option value="">{tr(l,"Hamısı","Все")}</option>'+''.join(f'<option>{h(c)}</option>' for c in sorted({t(x['category'],l) for x in items} - {''}))+'</select></label>'
  listing=wrap(filters+(grid(items,l,k=='shorts') if items else empty(l)))
  # An empty section page stays reachable but is not indexed (as on the live site).
  render(l,k,heading(l,title_of(l,k))+(scenic(k,listing) if k not in ('bts','ai-videos','drone') else listing),index=bool(items))
 for x in p:
  back=x['section']
  service=project_service(x)
  order=link(l,'booking')+(f'?service={quote(service,safe="")}' if service else '')
  place=(SEO_TEXTS['projects'].get(x['id']) or {}).get('place')
  place_link=f'<a class="text-link" href="{link(l,"local/"+place)}">{h(LOCAL[place]["nav"][l])}</a>' if place else ''
  actions=(f'<div class="project-actions">'+(f'<a class="btn btn-gold" href="{order}">{tr(l,"Bu üslubda çəkiliş sifariş et","Заказать съёмку в этом стиле")}</a>' if 'booking' not in hidden else '')
           +f'<button class="btn btn-outline share-project">{tr(l,"Layihəni paylaş","Поделиться")}</button>'
           +f'<a class="text-link" href="{link(l,back)}">{h(label(l,back))}</a>{place_link}</div>')
  related=similar(l,x,eligible if portfolio_keys else [],link,t,project_cover,untitled,SEO_TEXTS['projects'])
  # textMode "none" / hideInfo: the owner hid this text on purpose, so no search text either.
  hide_text=x.get('textMode')=='none' or x.get('hideInfo')
  extra=None if hide_text else SEO_TEXTS['projects'].get(x['id'])
  page_title=extra['title'][l] if extra else t(x['title'],l)
  page_desc=extra['description'][l] if extra else t(x['description'],l)
  render(l,'project/'+x['id'],heading(l,page_title,page_desc,'visually-hidden' if x['id'] in untitled and not extra else '',x.get('textMode',''))+wrap(youtube_embed(x,l)+projectcard(x,l,False)+actions+related+project_comments(x['id'],l,S.get('reviewOptions') or {})),page_title,page_desc,x['cover'],parent=x['section'])
 gear_title=pick(l,gear_titles)
 gear_intro=tr(l,'Kamera və obyektivlərdən işıq və səsə qədər çəkilişdə istifadə etdiyim avadanlıqlar.',
               'Мой комплект для съёмок: камеры, объективы, свет, звук и стабилизация.')
 render(l,'equipment',scenic('equipment',gear_catalog(l,visible('equipment'))),gear_title,gear_intro)
 content=''
 for category in ('software','ai'):
  items=[x for x in visible('tools') if x['category']==category]
  content+=wrap(f'<h2>{h(copy_text("sections",category,l))}</h2>'+cards(items,l,'tools'))
 if visible('comparisons'):
  content+=wrap(f'<h2>{h(copy_text("sections","comparison",l))}</h2>'+''.join(f'<article class="comparison"><h3>{h(t(x["title"],l))}</h3><div class="compare-grid"><img src="{h(path(x["before"]))}" alt="Before"><img src="{h(path(x["after"]))}" alt="After"></div><label>Before / After <input type="range" min="0" max="100" value="50" class="compare-slider"></label></article>' for x in visible('comparisons')))
 render(l,'studio',heading(l,title_of(l,'studio'))+scenic('studio',content))
 for x in visible('equipment'):
  render(l,'gear/'+x['id'],heading(l,x['name'])+gear_detail(x,l),x['name'],gear_description(x,l),x.get('image'),parent='equipment')
 def service_art(x):
  return x.get('image') or 'assets/scenes/services.webp'
 service_cards=[]
 for x in visible('services'):
  order=link(l,'booking')+'?service='+quote(x['id'],safe='')
  service_link=order if x['id']=='live-info' else link(l,'service/'+x['id'])
  gallery_link=f'<a href="{link(l,"gallery")}">{h(label(l,"gallery"))}</a>' if x['id']=='photo' and 'gallery' not in hidden else ''
  service_cards.append(f'<article id="service-{h(x["id"])}" class="service-card service-scene"><img alt="" decoding="async" loading="lazy" src="{h(path(service_art(x)))}"><div><h3><a href="{service_link}">{h(t(x["title"],l))}</a></h3><p>{h(t(x["description"],l))}</p>{gallery_link}</div></article>')
  if x['id']=='live-info':continue
  more_text=SEO_TEXTS['services'].get(x['id']) or {}
  paragraphs=''.join(f'<p>{h(y[l])}</p>' for y in more_text.get('p',[]))
  places=''.join(f'<a class="btn btn-outline" href="{link(l,"local/"+k)}">{h(LOCAL[k]["nav"][l])}</a> ' for k in LOCAL) if x['id'] in ('service-1','service-4') else ''
  buttons=f'<div class="project-actions"><a class="btn btn-gold" href="{order}">{h(label(l,"booking"))}</a> {places}</div>' if places else f'<a class="btn btn-gold" href="{order}">{h(label(l,"booking"))}</a>'
  render(l,'service/'+x['id'],heading(l,t(x['title'],l),t(x['description'],l))+scenic('services',wrap(service_note(x['id'],l)+paragraphs+buttons+gallery_link+seo_works(more_text.get('works',[]),l)+seo_faq(more_text.get('faq'),l))),more_text['title'][l] if more_text else t(x['title'],l),more_text['desc'][l] if more_text else t(x['description'],l),image=service_art(x),parent='services')
 # Pro Edit: «Xidmətlər»də ayrıca kart və bir neçə hazır sual («Proqram» səhifəsi gizlidirsə, heç biri yoxdur).
 software_faq=''
 if not SOFTWARE.get('hidden'):
  name,about_app=software_page.SERVICE[l]
  service_cards.append(f'<article id="service-software" class="service-card service-scene"><img alt="" decoding="async" loading="lazy" src="{h(path(software_page.SERVICE_COVER))}"><div><h3><a href="{link(l,"software")}">{h(name)}</a></h3><p>{h(about_app)}</p></div></article>')
  software_faq=''.join(f'<details id="faq-proedit-{i}"><summary>{h(q)}</summary><p>{h(a)}</p></details>' for i,(q,a) in enumerate(software_page.faq(l,SOFTWARE),1))
 # Local landing pages (Masallı, Lənkəran): factual text only, no invented venues, prices or claims.
 local_links=''.join(f'<a class="btn btn-outline" href="{link(l,"local/"+k)}">{h(LOCAL[k]["nav"][l])}</a>' for k in LOCAL)
 for k,c in LOCAL.items():
  other=[x for x in LOCAL if x!=k][0]
  svc=''.join(f'<li><a href="{link(l,"service/"+x["id"])}">{h(t(x["title"],l))}</a></li>' for x in visible('services') if x['id']!='live-info')
  body=''.join(f'<p>{h(x[l])}</p>' for x in c['text'])
  contact={'az':'Əlaqə: WhatsApp və ya zəng 051 338 71 00.','ru':'Связь: WhatsApp или звонок 051 338 71 00.','en':'Contact: WhatsApp or call 051 338 71 00.'}[l]
  local=SEO_TEXTS['local'][k]
  body+=''.join(f'<p>{h(x[l])}</p>' for x in local['intro'])
  main=heading(l,local['h1'][l],local['desc'][l])+wrap(body+seo_works(local['works'],l)+f'<h2>{h(c["h2"][l])}</h2><ul class="local-list">{svc}</ul><p>{h(contact)}</p><p class="project-actions"><a class="btn btn-gold" href="{link(l,"booking")}">{h(label(l,"booking"))}</a> <a class="btn btn-outline" href="{link(l,"portfolio")}">{h(label(l,"portfolio"))}</a> <a class="btn btn-outline" href="{link(l,"local/"+other)}">{h(LOCAL[other]["nav"][l])}</a> <a class="btn btn-outline" href="{link(l,"video-studiya")}">{h(SEO_TEXTS["studioPage"]["nav"][l])}</a></p>'+seo_faq(local['faq'],l))
  render(l,'local/'+k,main,local['title'][l],local['desc'][l],image='assets/scenes/services.webp',parent='services')
 # Studio / crew page: only checkable facts (equipment list, YouTube counters with their date).
 sp=SEO_TEXTS['studioPage']
 facts=[x[l] for x in sp['facts']]+([] if SOFTWARE.get('hidden') else [sp['software'][l]])
 studio_links=''.join(f'<a class="btn btn-outline" href="{link(l,k)}">{h(name)}</a> ' for k,name in [*((k,label(l,k)) for k in ('equipment',) if k not in hidden),*(('local/'+k,LOCAL[k]['nav'][l]) for k in LOCAL)])
 render(l,'video-studiya',heading(l,sp['h1'][l],sp['desc'][l])+wrap(''.join(f'<p>{h(x[l])}</p>' for x in sp['p'])+f'<h2>{h(sp["factsTitle"][l])}</h2><ul class="local-list">'+''.join(f'<li>{h(x)}</li>' for x in facts)+f'</ul><div class="project-actions"><a class="btn btn-gold" href="{link(l,"booking")}">{h(label(l,"booking"))}</a> {studio_links}</div>'+seo_works(sp['works'],l)+seo_faq(sp['faq'],l)),sp['title'][l],sp['desc'][l],image='assets/scenes/services.webp',parent='services')
 more=''.join(f'<a class="btn btn-outline" href="{link(l,k)}">{h(label(l,k))}</a>' for k in ('equipment','studio') if k not in hidden)
 render(l,'services',heading(l,title_of(l,'services'))+scenic('services',wrap('<div class="services-grid">'+''.join(service_cards)+'</div>'+(f'<div class="project-actions">{more}</div>' if more else '')+f'<h2>{h(copy_text("sections","faq",l))}</h2>'+''.join(f'<details id="faq-{h(x["id"])}"><summary>{h(t(x["title"],l))}</summary><p>{h(t(x["description"],l))}</p></details>' for x in visible('faq'))+software_faq)))
 photos=visible('gallery')
 photo_grid='<div class="photo-grid">'+''.join(photo_card(x,l,path,t,i) for i,x in enumerate(photos))+'</div>'+gallery_dialog(l,S.get('reviewOptions') or {}) if photos else empty(l)
 if not SOFTWARE.get('hidden'):render(l,'software',software_page.body(l,PREFIX,SOFTWARE,phone),software_page.TITLE,software_page.DESC[l])
 render(l,'gallery',heading(l,title_of(l,'gallery'))+scenic('gallery',wrap(photo_grid)),image=photos[0]['image'] if photos and not is_disk(photos[0]['image']) else None)
 about=original(l,'#about');about.select_one('[data-i18n=aboutOne]').string=t(S['about'],l)
 review_link=wrap(f'<a class="text-link" href="{link(l,"reviews")}#write-review">{h(copy_text("sections","reviewForm",l))}</a>') if 'reviews' not in hidden else ''
 render(l,'about',heading(l,title_of(l,'about'))+str(about)+wrap(local_note(l))+review_link)
 booking=original(l,'#booking')
 booking.select_one('#location').find_parent(class_='form-row').insert_after(B('<div id="wedding-plan"></div>','html.parser'))
 # Booking options are the services from Studio Admin (value = service id, used by ?service=).
 select=booking.select_one('#service')
 for option in select.select('option[value]'):
  if option['value'] not in ('','other'):option.decompose()
 other=select.select_one('option[value=other]')
 for x in visible('services'):
  option=B(f'<option value="{h(x["id"])}">{h(t(x["title"],l))}</option>','html.parser').option
  (other.insert_before(option) if other else select.append(option))
 if other:del other['data-i18n']
 render(l,'booking',heading(l,title_of(l,'booking'))+str(booking)+wrap(f'<h2>{h(copy_text("sections","busyDates",l))}</h2><p>{tr(l,"Tarix yalnız əlaqədən sonra təsdiqlənir.","Дата подтверждается после связи.")}</p><div id="availabilityCalendar" data-dates="{h(json.dumps(D["calendar"]))}"></div>'))
 render(l,'contact',heading(l,title_of(l,'contact'))+str(original(l,'#contact'))+str(original(l,'#map')))
 # Approved visitor reviews load from the engagement function; the form sends new ones for moderation.
 public_reviews=f'<div class="public-reviews" id="public-reviews" data-options="{h(json.dumps(S.get("reviewOptions") or {}))}" aria-live="polite"></div>'
 if 'reviews' not in hidden: render(l,'reviews',heading(l,title_of(l,'reviews'))+wrap((cards(visible('reviews'),l,'reviews') if visible('reviews') else '')+public_reviews+review_form(l,copy_text('sections','reviewForm',l))))
 render(l,'search',heading(l,title_of(l,'search'))+wrap(f'<input id="siteSearch" type="search" placeholder="{tr(l,"Video, avadanlıq, xidmət...","Видео, оборудование, услуги...")}" aria-label="{h(label(l,"search"))}"><div id="searchResults" aria-live="polite"></div>'))
 privacy_visits=tr(l,'Sayt gündəlik ziyarəti və girişləri hesablamaq üçün brauzerdə təsadüfi identifikator saxlayır. Admin yalnız toplu rəqəmləri görür. Adınız, rəyiniz və seçdiyiniz əlavə məlumatlar təsdiqdən sonra saytda görünə bilər. Xarici şəkillər mənbə saytından açılır.',
                  'Для подсчёта посещений сайт сохраняет в браузере случайный идентификатор. В панели видны только общие числа. Имя, отзыв и выбранные дополнительные данные могут быть показаны на сайте после проверки. Внешние фото загружаются с исходных сайтов.')
 render(l,'privacy',heading(l,title_of(l,'privacy'))+wrap('<p>'+tr(l,'Sifariş forması WhatsApp-a keçid hazırlayır; mesaj yalnız göndərildikdən sonra çatır. Video və xəritə xidmətləri xarici platformalardır. Forma sessiyada yalnız xidmət və tarixi saxlayır.','Форма создаёт ссылку WhatsApp; сообщение доставляется только после отправки. Видео и карты используют внешние сервисы. В сессии сохраняются только услуга и дата.')+'</p><p>'+privacy_visits+'</p>'))
# Search index and sitemap
search=[]
def search_page(k):
 return dict(title={l:label(l,k) for l in LANGS},url=k,description={l:title_of(l,k) for l in LANGS})
if portfolio_keys:
 search.append(dict(title={l:pick(l,ALL_WORK) for l in LANGS},url='work',keywords=['Portfolio']))
 search.extend(search_page(k) for k in portfolio_keys)
 if eligible:search.append(dict(title=selection_title,url='selection',keywords=['portfolio linki','подборка','selected work','playlist']))
for x in visible('projects'):
 if x['section'] in hidden or x.get('textMode')=='none' or x.get('hideInfo'):continue
 places=[k for k in [x['section'],*(x.get('alsoIn') or [])] if k in portfolio_keys]
 search.append(dict(title=x['description'] if x['id'] in untitled and x['description'].get('az') else x['title'],url='project/'+x['id'],description=x['description'],category=x['category'],
                    sections={l:' · '.join(label(l,k) for k in places) for l in LANGS},
                    keywords=['Yandex Disk' if is_disk(x['url']) else x['platform'],x['ratio'],*(['toy','wedding','свадьба'] if wedding(x) else [])]))
if 'booking' not in hidden:search.append(dict(title=plan_terms,url='booking',fragment='wedding-plan',keywords=['bəy evi','gəlin evi','park','şadlıq sarayı','toy planı','свадьба','wedding']))
# Build search from published content and the actual localized labels.
search.append(dict(title={l:label(l,'home') for l in LANGS},url='',
                   description={l:' '.join([t(S['heroTitle'],l),t(S['heroText'],l),templates[l].select_one('.hero-detail').get_text(' ',strip=True)]) for l in LANGS},
                   keywords=['AHADALIFILMS','VIDEOGRAPHY & EDITING']))
search.extend(search_page(k) for k in ('services','equipment','studio','about','booking','contact','reviews','privacy') if k not in hidden)
if 'services' not in hidden:
 search.extend(dict(title=x['title'],url='services',fragment='faq-'+x['id'],description=x['description'],keywords=['FAQ']) for x in visible('faq'))
 search.extend(dict(title=x['title'],url='services' if x['id']=='live-info' else 'service/'+x['id'],fragment='service-live-info' if x['id']=='live-info' else '',description=x['description'])
               for x in visible('services'))
if not SOFTWARE.get('hidden'):
 app_words=['Pro Edit','proqram','program','software','программа','sinxron','синхронизация','premiere','davinci','dron','drone']
 search.append(dict(title={l:software_page.SERVICE[l][0]+' · '+software_page.TITLE for l in LANGS},url='software',
                    description={l:software_page.SERVICE[l][1] for l in LANGS},keywords=app_words))
 if 'services' not in hidden:
  faqs={l:software_page.faq(l,SOFTWARE) for l in LANGS}
  search.extend(dict(title={l:faqs[l][i][0] for l in LANGS},url='services',fragment=f'faq-proedit-{i+1}',
                     description={l:faqs[l][i][1] for l in LANGS},keywords=['FAQ','Pro Edit']) for i in range(len(faqs['az'])))
if 'gallery' not in hidden:
 for index,x in enumerate(visible('gallery'),1):
  photo_title={l:t(x['title'],l).strip() or t(x['description'],l).strip() or tr(l,'Foto ','Фото ')+str(index) for l in LANGS}
  search.append(dict(title=photo_title,url='gallery',fragment=x['id'],description=x['description'],keywords=[x.get('album') or '']))
if 'equipment' not in hidden:
 search.extend(dict(title={'az':x['name'],'ru':x['name']},url='gear/'+x['id'],description=x['description'])
               for x in visible('equipment'))
if 'studio' not in hidden:
 search.extend(dict(title=dict.fromkeys(LANGS,x['name']),url='studio',fragment='tool-'+x['id'],description=x['description'],sections={l:copy_text('sections',x['category'],l) for l in LANGS}) for x in visible('tools'))
# English entries: admin-written "en" wins, otherwise the dictionary translation (same text the EN pages show).
for entry in search:
 for field in ('title','description','category'):
  if isinstance(entry.get(field),dict):entry[field]={**entry[field],'en':t(entry[field],'en')}
(OUT/'data/search.json').write_text(json.dumps(search,ensure_ascii=False),encoding='utf-8')
(OUT/'data/site-labels.json').write_text(json.dumps({scope:{key:dict(zip(('az','ru','en'),(*pair,pick('en',pair)))) for key,pair in group.items()} for scope,group in copy_defaults.items()},ensure_ascii=False),encoding='utf-8')
def sitemap_entry(l,key,canon):
 langs={x for x,k,_ in urls if k==key}
 alt=''.join(f'<xhtml:link rel="alternate" hreflang="{x}" href="{h(public_url(x,key))}"/>' for x in LANGS if x in langs)
 if 'az' in langs:alt+=f'<xhtml:link rel="alternate" hreflang="x-default" href="{h(public_url("az",key))}"/>'
 return f'<url><loc>{h(canon)}</loc><lastmod>{BUILD_DATE}</lastmod>{alt if len(langs)>1 else ""}</url>'
(OUT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'+''.join(sitemap_entry(*x) for x in urls)+'</urlset>',encoding='utf-8')
(OUT/'robots.txt').write_text(f'User-agent: *\nAllow: /\n'+('' if PREVIEW else f'Sitemap: {BASE}/sitemap.xml\n'),encoding='utf-8')
# Search Console ownership file(s): everything in static/ is copied to the site root unchanged.
for _f in (R/'static').glob('*') if (R/'static').is_dir() else []:
    if _f.is_file(): (OUT/_f.name).write_bytes(_f.read_bytes())
headers=(R/'templates/headers').read_text(encoding='utf-8')
headers=headers.replace('JSON_LD_HASHES',' '.join("'sha256-"+value+"'" for value in sorted(hashes)))
if S.get('analyticsId'):
 headers=headers.replace("script-src 'self'","script-src 'self' https://www.googletagmanager.com")
 headers=headers.replace("connect-src 'self'","connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com")
booking_host=urlsplit(booking_url).hostname
if booking_host and booking_host!='wa.me':headers=headers.replace('form-action https://wa.me','form-action https://wa.me https://'+booking_host)
if PREVIEW:
 headers=headers.replace('  X-Content-Type-Options:', '  X-Robots-Tag: noindex\n  X-Content-Type-Options:',1)
(OUT/'_headers').write_text(headers,encoding='utf-8')
(OUT/'404.html').write_text(f'<!doctype html><html lang="az"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>404 | AHADALIFILMS</title><link rel="stylesheet" href="{PREFIX}css/style.css"></head><body><main class="wrap section"><h1>404</h1><p>Səhifə tapılmadı.</p><a class="btn btn-gold" href="{PREFIX}">Ana səhifə</a><a class="btn btn-outline" href="{PREFIX}ru/">Главная</a><a class="btn btn-outline" href="{PREFIX}en/">Home (EN)</a></main></body></html>',encoding='utf-8')
if MISSING_EN:
 print('EN translation missing for',len(MISSING_EN),'strings:',file=__import__('sys').stderr)
 for text in sorted(MISSING_EN):print('  EN?',repr(text),file=__import__('sys').stderr)
 if os.getenv('EN_STRICT')=='1':raise SystemExit(1)
print(f'Generated {len(list(OUT.rglob("index.html")))-1} public pages, {len(D["projects"])} projects, {len(D["equipment"])} equipment records.')
