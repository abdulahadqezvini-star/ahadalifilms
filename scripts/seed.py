from bs4 import BeautifulSoup as B
from pathlib import Path
import json,re
root=Path(__file__).resolve().parents[1]
s={l:B((root/'templates'/f'{l}.html').read_text(encoding='utf-8'),'html.parser') for l in ['az','ru']}
def norm(u):return u.removeprefix('../').replace('@ahadaliyevv','@ahadalifilms').replace('https://www.youtube.com/channel/UCJ3XVbEwehOk-S_25l2FIIw','https://youtube.com/@ahadalifilms')
def pair(a,b):return {'az':a,'ru':b}
items=[]
for section in ['portfolio','music','shorts']:
 for i,a in enumerate(s['az'].select(f'#{section} article')):
  b=s['ru'].select(f'#{section} article')[i]; btn=a.select_one('.media-play'); id=btn['data-id']; platform=btn['data-platform']; url=norm(a.select_one('.card-footer a')['href']); img=norm(btn.img['src']);
  items.append(dict(id=id,platform=platform,section=section,ratio='9:16' if section=='shorts' else '16:9',url=url,cover=img,localVideo=f'assets/instagram/{id}-v12.mp4' if (root/f'assets/instagram/{id}-v12.mp4').exists() else '',title=pair(a.h3.get_text(strip=True),b.h3.get_text(strip=True)),description=pair(a.p.get_text(strip=True) if a.p else '',b.p.get_text(strip=True) if b.p else ''),category=pair(a.select_one('.tag').get_text(strip=True),b.select_one('.tag').get_text(strip=True)),featured=section=='portfolio' and i<3,published=True))
gear=[]
def g(cat, name, qty, az='',ru=''):
 gear.append(dict(id=f'gear-{len(gear)+1}',category=cat,name=name,quantity=qty,description=pair(az,ru),image='',published=True))
g('camera','Sony A7S III',3);g('camera','Sony A7 III',1);g('camera','DJI Osmo Pocket 4P',1,'Model adı dəqiqləşdiriləcək.','Название модели уточняется.');g('camera','Canon EOS RP',1,'18–105 mm obyektiv ilə (model dəqiqləşdiriləcək).','С объективом 18–105 мм (модель уточняется).');g('camera','iPhone 16 Pro',1,'Backstage / BTS','Backstage / BTS')
g('drone','DJI Air 3S',1);g('drone','DJI Air 2S',1)
for n,q in [('Sony FE 24–70mm F2.8 GM II',2),('Sony Carl Zeiss 16–35mm F4',1),('Viltrox 85mm F1.4 Sony',1),('Viltrox 14mm F4 Sony',1),('Meike 85mm F1.8 Sony',1),('18–105mm (Canon RP kit)',1)]:g('lens',n,q)
for n,q,a,r in [('Plokama 600S Kit A',1,'300W, softbox ilə tam komplekt','300 Вт, комплект с софтбоксом'),('Plokama 600S Kit B',1,'300W, softbox ilə tam komplekt','300 Вт, комплект с софтбоксом'),('Ulanzi 40W Pro',1,'Grid softbox','Софтбокс с сотами'),('80W LED',1,'Alüminium rəngli, model dəqiqləşdiriləcək','Алюминиевый корпус, модель уточняется'),('60W LED',1,'Model dəqiqləşdiriləcək','Модель уточняется'),('Ulanzi VL119',1,'',''),('Ulanzi VL49 RGB',1,'',''),('Godox LS500R',2,'Model adı dəqiqləşdiriləcək','Название модели уточняется')]:g('light',n,q,a,r)
g('audio','DJI Mic 2',1);g('audio','Tascam DR-05XP',2);g('gimbal','DJI Ronin RS5',1);g('gimbal','DJI Ronin RS4 Pro',2)
services=[]
for i,a in enumerate(s['az'].select('#services article')):
 b=s['ru'].select('#services article')[i];services.append(dict(id=f'service-{i+1}',title=pair(a.h3.text,b.h3.text),description=pair(a.p.text,b.p.text),published=True))
services.extend([dict(id='live-info',title=pair('Canlı yayım və böyük ekran','Прямые трансляции и большие экраны'),description=pair('Toy və tədbirlərin YouTube-da real vaxtda canlı yayımlanması, video ötürücülər vasitəsilə zalın böyük ekranlarına canlı görüntü verilməsi. Yayım imkanları tədbirin məkanına və internet bağlantısına görə planlaşdırılır.','Прямые трансляции свадеб и мероприятий на YouTube и передача изображения на большие экраны зала. Возможности трансляции планируются с учётом площадки и интернет-соединения.'),published=True),dict(id='photo',title=pair('Foto çəkilişi','Фотосъёмка'),description=pair('Tədbir və layihələr üçün foto çəkilişi.','Фотосъёмка мероприятий и проектов.'),published=True)])
tools=[]
for name,cat,a,r in [('Adobe Premiere Pro','software','Video montaj','Видеомонтаж'),('Adobe After Effects','software','Vizual effektlər və animasiya','Визуальные эффекты и анимация'),('Adobe Lightroom','software','Foto və rəng işlənməsi','Обработка фотографий и цвета'),('ChatGPT','ai','Kreativ ideyalar və ssenari','Идеи и сценарии'),('Gemini','ai','Kreativ konsepsiyalar','Творческие концепции'),('Runway','ai','AI video və vizual effektlər','AI-видео и эффекты'),('Seedance 2.5','ai','Generativ video (versiya dəqiqləşdiriləcək)','Генеративное видео (версия уточняется)'),('Veo 3.1','ai','Generativ video','Генеративное видео'),('ElevenLabs','ai','Səsləndirmə və audio','Озвучивание и аудио')]:tools.append(dict(id=f'tool-{len(tools)+1}',name=name,category=cat,description=pair(a,r),image='',published=True))
settings=dict(youtube='https://youtube.com/@ahadalifilms',tiktok='https://www.tiktok.com/@ahadalifilms',heroTitle=pair('HƏR KADRDA BİR HEKAYƏ.','В КАЖДОМ КАДРЕ — ИСТОРИЯ.'),heroText=pair('Toy, reklam, musiqi klipləri, dron və yaradıcı post-production. İdeyadan hazır filmə qədər.','Свадьбы, реклама, клипы, аэросъёмка и творческий постпродакшн. От идеи до готового фильма.'),portrait='assets/ehad-aliyev-portrait.webp',showreel='_UyseScmQWY',hiddenPages=[],analyticsId='',about=pair(s['az'].select_one('[data-i18n=aboutOne]').text,s['ru'].select_one('[data-i18n=aboutOne]').text))
data=dict(settings=settings,projects=items,equipment=gear,services=services,tools=tools,reviews=[],comparisons=[],calendar=[],faq=[dict(id='faq-1',title=pair('Sifariş necə edilir?','Как заказать съёмку?'),description=pair('Sifariş formasını doldurun və WhatsApp-da mesajı göndərin. Tarix ayrıca təsdiqlənir.','Заполните форму и отправьте сообщение в WhatsApp. Дата подтверждается отдельно.'),published=True)])
(root/'data/content.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
