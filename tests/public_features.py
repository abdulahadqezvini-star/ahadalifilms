"""Build a temporary copy of data/content.json that uses every Studio Admin option and check
that the public site reflects each one. The real content file and dist/ are never touched.

Run: python tests/public_features.py
"""
import copy
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import quote

from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
YANDEX_SHORT = 'https://disk.yandex.ru/i/AbCdEf123456'
YANDEX_FOLDER_FILE = 'https://yadi.sk/d/XyZ987654321?path=%2Fclip.mp4'
YANDEX_PHOTO = 'https://disk.yandex.ru/i/PhOtO1234567'
pair = lambda az, ru=None: {'az': az, 'ru': ru if ru is not None else az}


def project(**fields):
    base = dict(published=True, featured=False, cover='', localVideo='', ratio='16:9',
                title=pair('Nümunə', 'Пример'), description=pair('Təsvir', 'Описание'), category=pair('Toy', 'Свадьба'))
    base.update(fields)
    return base


def sample_content():
    data = json.loads((ROOT / 'data/content.json').read_text(encoding='utf-8'))
    data = copy.deepcopy(data)
    first_youtube = next(p for p in data['projects'] if p['platform'] == 'youtube' and p['section'] == 'portfolio')
    first_youtube.update(textMode='none', hideInfo=True)
    data['projects'] += [
        project(id='yandex-short', platform='mp4', section='shorts', ratio='9:16', url=YANDEX_SHORT,
                title=pair('Yandex şaquli', 'Яндекс вертикальное')),
        project(id='yandex-auto', platform='mp4', section='portfolio', ratio='auto', url=YANDEX_FOLDER_FILE),
        project(id='dQw4w9WgXcQ', platform='youtube', section='love-story', url='https://youtu.be/dQw4w9WgXcQ',
                title=pair('Toy klipi', 'Свадебный клип')),
        project(id='love-photo', platform='image', section='love-story', url='https://example.com/a.jpg'),
        project(id='photo-post', platform='image', section='portfolio', ratio='4:5', url=YANDEX_PHOTO),
        project(id='aaaaaaaaaaa', platform='youtube', section='singer-clips', url='https://youtu.be/aaaaaaaaaaa',
                title=pair('', ''), description=pair('Yalnız təsvir', 'Только описание')),
        project(id='bbbbbbbbbbb', platform='youtube', section='shorts', ratio='9:16', url='https://youtube.com/shorts/bbbbbbbbbbb',
                textMode='manual'),
        project(id='DxYz123abcd', platform='instagram', section='shorts', ratio='9:16',
                url='https://www.instagram.com/reel/DxYz123abcd/', localVideo=YANDEX_SHORT),
        project(id='7000000000000000001', platform='tiktok', section='shorts', ratio='9:16',
                url='https://www.tiktok.com/@ahadalifilms/video/7000000000000000001'),
        # alsoIn: a short that is ALSO listed on the BTS page (its own section stays 'shorts').
        project(id='7000000000000000002', platform='tiktok', section='shorts', ratio='9:16', alsoIn=['bts'],
                url='https://www.tiktok.com/@ahadalifilms/video/7000000000000000002', title=pair('Kadr arxası', 'За кадром')),
        project(id='ratio-34', platform='youtube', section='portfolio', ratio='3:4', url='https://youtu.be/ccccccccccc'),
        project(id='yandex-auto-short', platform='mp4', section='shorts', ratio='auto', url=YANDEX_SHORT.replace('AbCdEf', 'AuToAu')),
    ]
    data['gallery'] = [
        dict(id='g1', published=True, title=pair('Gəlin', 'Невеста'), description=pair('Toy günü', 'День свадьбы'),
             image='assets/scenes/bts.webp', album='Toy', ratio='4:5', watermark=True),
        dict(id='g2', published=True, title=pair('', ''), description=pair('', ''),
             image=YANDEX_PHOTO, album='Nişan', ratio='3:2'),
        dict(id='g3', published=False, title=pair('Gizli'), description=pair(''), image='assets/scenes/music.webp'),
    ]
    data['reviews'] = [dict(id='r1', published=True, title=pair('Aysel'), description=pair('Çox gözəl iş!'), image='')]
    data['settings'].update(
        software={'version': 'V2', 'video': YANDEX_SHORT, 'videoTall': 'https://disk.yandex.com.tr/i/TallVideo_01', 'download': 'https://disk.yandex.com.tr/d/NewVersion_02', 'price': 45,
                  'laterPrice': 70, 'news': {'az': 'Yeni rejim'}},
        hiddenPages=[], accentColor='#ff8800', backgroundColor='#101112', entranceMotion='slide',
        phone='+994501112233', whatsapp='https://api.whatsapp.com/send?phone=994501112233',
        instagram='https://www.instagram.com/test.studio/', reviewOptions={'stars': False, 'avatar': True},
        backgrounds={'home': 'assets/scenes/studio.webp', 'gallery': 'assets/scenes/contact.webp',
                     'equipment': 'assets/scenes/booking.webp', 'wall-singer-clips': 'assets/scenes/reviews.webp',
                     'video': 'assets/scenes/shorts.webp'},
        copy={'menu': {'singer-clips': pair('Kliplər', 'Клипы!')},
              'titles': {'gallery': pair('Foto albomlar', 'Фотоальбомы'), 'love-story': pair('Sevgi hekayəsi', 'История любви')},
              'sections': {'faq': pair('Suallar', 'Вопросы'), 'contactTitle': pair('ZƏNG EDİN', 'ПОЗВОНИТЕ'),
                           'studioTitle': pair('Studiya rəfi', 'Полка студии')}},
    )
    return data


def build(data, out):
    content = Path(out).parent / 'content.json'
    content.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    env = {**os.environ, 'SITE_URL': 'https://ahadalifilms.netlify.app', 'CONTENT_JSON': str(content),
           'BUILD_OUT': str(out), 'PYTHONIOENCODING': 'utf-8'}
    subprocess.run([sys.executable, str(ROOT / 'scripts/build.py')], check=True, env=env, cwd=ROOT,
                   stdout=subprocess.DEVNULL)


def page(out, route):
    return BeautifulSoup((out / route / 'index.html').read_text(encoding='utf-8'), 'html.parser')


def main():
    before = (ROOT / 'data/content.json').read_bytes()
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / 'dist'
        build(sample_content(), out)
        proxy = '/.netlify/functions/yandex?url='

        # Admin «Proqram»: new version, links, price and news reach the page.
        app = page(out, 'software')
        assert app.select_one('.pe-version').get_text() == 'V2'
        assert 'NewVersion_02' in app.select_one('.pe-download')['href']
        assert quote(YANDEX_SHORT, safe='') in app.select_one('.pe-video video')['src']
        assert 'TallVideo_01' in app.select_one('.pe-video video')['data-tall']
        assert 'Yeni rejim' in app.get_text() and '45 ₼' in app.get_text() and '70 ₼' in app.get_text()

        services = page(out, 'services')
        card = services.select_one('#service-software')
        assert card and card.h3.a['href'].rstrip('/').endswith('software') and 'ekran-zaman-xetti' in card.img['src']
        assert '45 ₼' in services.select_one('#faq-proedit-2').get_text()

        assert any('Proqram təminatı' in a.get_text() for a in page(out, '').select('#mainNav .nav-dropdown a'))

        # Theme, motion and the visitor-count / review hooks.
        home = page(out, '')
        assert '--gold:#ff8800' in home.html['style'] and '--bg:#101112' in home.html['style']
        assert home.html['data-motion'] == 'slide' and home.html['data-studio-netlify'] == 'true'
        assert 'studio.webp' in home.head.style.string and '.hero' in home.head.style.string
        assert home.select_one('script[src$="js/engagement.js"]') and home.select_one('link[href$="css/features.css"]')

        # Copy overrides and the music alias in the grouped header menu (live-site layout).
        nav = [a.get_text() for a in home.select('#mainNav a')]
        assert 'Kliplər' in nav and 'Toy klipləri' not in nav and 'Ana səhifə' not in nav, nav
        assert [s.get_text() for s in home.select('#mainNav details.nav-group > summary')] == ['Portfolio', 'Xidmətlər']
        assert home.select_one('#mainNav .nav-dropdown a[href="/bts/"]') and home.select_one('.header-actions a.header-booking[href="/booking/"]')
        assert page(out, 'ru/').select_one('#mainNav a[href="/ru/music/"]').get_text() == 'Клипы!'
        assert page(out, 'music').select_one('#mainNav summary.current-group').get_text() == 'Portfolio'
        assert page(out, 'music').select_one('#mainNav a[aria-current="page"]')['href'] == '/music/'
        # 'Toy klipləri' (love-story) is gone: no page, no menu/home link, no search entry, no project pages.
        assert not home.select_one('a.scene-link[href="/love-story/"]')
        assert not (out / 'love-story').exists() and not (out / 'ru/love-story').exists()
        assert not (out / 'project/dQw4w9WgXcQ').exists()
        search = json.loads((out / 'data/search.json').read_text(encoding='utf-8'))
        assert not any('love-story' in x['url'] or x['url'] == 'project/dQw4w9WgXcQ' for x in search)
        # No featured-projects block anywhere.
        assert not home.select('.scenic-featured') and 'Seçilmiş layihələr' not in str(home)

        # alsoIn: listed on its own page and on every extra page once; one project page, one search entry.
        for language in ('', 'ru/'):
            for route in ('shorts', 'bts'):
                found = page(out, language + route).select('button[data-id="7000000000000000002"]')
                assert len(found) == 1, (language, route, len(found))
        bts_card = page(out, 'bts').select_one('button[data-id="7000000000000000002"]').find_parent('article')
        assert bts_card.select_one('.tag').get_text() == 'Toy' and bts_card.select_one('.card-actions .card-share')
        assert bts_card.select_one('a[href="/project/7000000000000000002/"]')
        assert len([x for x in search if x['url'] == 'project/7000000000000000002']) == 1
        assert len(list(out.glob('**/project/7000000000000000002/index.html'))) == 3  # AZ + RU + EN
        assert 'ru/project/7000000000000000002' not in str([x['url'] for x in search])
        sitemap = (out / 'sitemap.xml').read_text(encoding='utf-8')
        assert sitemap.count('netlify.app/project/7000000000000000002/<') == 1 and sitemap.count('/ru/project/7000000000000000002/<') == 1
        # The project page belongs to its primary section (back link, related projects).
        assert page(out, 'project/7000000000000000002').select_one('.project-actions a.text-link')['href'] == '/shorts/'

        # 3:4 cards and Original (auto) ratio for Yandex Disk videos.
        three = page(out, 'portfolio').select_one('button[data-id="ratio-34"]')
        assert 'ratio-3-4' in three['class'] and three.img['width'] == '1080' and three.img['height'] == '1440'
        yauto = page(out, 'shorts').select_one('button[data-id="yandex-auto-short"]')
        assert 'ratio-auto' in yauto['class'] and yauto['data-ratio'] == 'auto' and yauto['data-platform'] == 'mp4'
        v13 = (out / 'css/v13.css').read_text(encoding='utf-8')
        assert '.ratio-3-4{aspect-ratio:3/4' in v13 and '.ratio-auto{aspect-ratio:var(--card-aspect,16/9)' in v13
        site_js = (out / 'js/site.js').read_text(encoding='utf-8')
        assert "['auto','16:9','9:16','4:5','3:4','1:1'].includes(ratio)" in site_js
        assert 'function probeAutoRatio' in site_js and "button.dataset.aspect||'16/9'" in site_js
        assert page(out, 'gallery').h1.get_text() == 'Foto albomlar'
        assert page(out, 'services').find('h2', string='Suallar')
        assert page(out, 'contact').select_one('h2[data-i18n=contactTitle]').get_text() == 'ZƏNG EDİN'
        assert page(out, 'equipment').select_one('.shelf-room h1').get_text() == 'Studiya rəfi'
        labels = json.loads((out / 'data/site-labels.json').read_text(encoding='utf-8'))
        assert labels['menu']['music'] == {'az': 'Musiqi klipləri', 'ru': 'Клипы', 'en': 'Music videos'}
        assert labels['sections']['faq'] == {'az': 'FAQ', 'ru': 'Частые вопросы', 'en': 'FAQ'}

        # Backgrounds: page scene picture, equipment room, wall backdrop, 'video' -> portfolio.
        assert page(out, 'gallery').select_one('.page-heading img')['src'] == '/assets/scenes/contact.webp'
        assert page(out, 'portfolio').select_one('.page-heading img')['src'] == '/assets/scenes/shorts.webp'
        assert 'booking.webp' in page(out, 'equipment').head.style.string
        assert page(out, 'music').select_one('.page-wall img')['src'] == '/assets/scenes/reviews.webp'
        assert page(out, 'project/aaaaaaaaaaa').select_one('.page-wall img')

        # Direct media: Yandex 9:16 MP4, 'auto' ratio, clean social video, image item, automatic covers.
        shorts = page(out, 'shorts')
        button = shorts.select_one('button.media-play[data-id="yandex-short"]')
        assert button['data-platform'] == 'mp4' and button['data-ratio'] == '9:16' and button['data-url'] == YANDEX_SHORT
        card = button.find_parent('article')
        assert card.select_one('.card-footer a').get_text().startswith('Yandex Diskdə aç')
        auto = page(out, 'portfolio').select_one('button[data-id="yandex-auto"]')
        assert 'ratio-auto' in auto['class'] and auto['data-ratio'] == 'auto'
        clean = shorts.select_one('button[data-id="DxYz123abcd"]')
        assert clean['data-local'] == proxy + quote(YANDEX_SHORT, safe=''), clean['data-local']
        image = page(out, 'portfolio').select_one('button[data-id="photo-post"]')
        assert image['data-platform'] == 'image' and image.img['src'].startswith(proxy) and image.img['src'].endswith('&width=640')
        tiktok = shorts.select_one('button[data-id="7000000000000000001"] img')
        if (ROOT / 'netlify/functions/cover.mjs').is_file():
            assert tiktok['src'] == '/.netlify/functions/cover?platform=tiktok&id=7000000000000000001'
        assert shorts.select_one('button[data-id="bbbbbbbbbbb"] img')['src'] == 'https://i.ytimg.com/vi/bbbbbbbbbbb/maxresdefault.jpg'

        # Text modes: hidden text stays private, untitled items get only accessible placeholders.
        hidden = page(out, 'portfolio').select_one('article[data-text-mode="none"]')
        assert hidden and not hidden.select('h3, .tag, .card-content > p'), hidden
        public = json.loads((out / 'data/content.json').read_text(encoding='utf-8'))
        quiet = next(p for p in public['projects'] if p.get('textMode') == 'none')
        assert quiet['description'] == {'az': '', 'ru': ''} and quiet['title'] == {'az': 'Video', 'ru': 'Видео', 'en': 'Video'}
        assert not any(x['url'] == 'project/' + quiet['id'] for x in search)
        untitled = page(out, 'music').select_one('button[data-id="aaaaaaaaaaa"]').find_parent('article')
        assert not untitled.h3 and untitled.select_one('.card-content > p').get_text() == 'Yalnız təsvir'
        assert page(out, 'project/aaaaaaaaaaa').h1['class'] == ['visually-hidden']
        assert page(out, 'shorts').select_one('article[data-text-mode="manual"] h3')

        # Gallery: albums, ratios, watermark, Yandex photo preview, unpublished photo hidden, picture dialog.
        gallery = page(out, 'gallery')
        photos = gallery.select('a.gallery-photo')
        assert [a['id'] for a in photos] == ['g1', 'g2']
        assert photos[0]['data-album'] == 'Toy' and photos[0].select_one('.gallery-poster')['data-ratio'] == '4:5'
        assert photos[0].select_one('.stamp18') and not photos[1].select_one('.stamp18')
        assert photos[1]['href'].startswith(proxy) and photos[1].img['src'].endswith('&width=640')
        assert photos[1]['aria-label'] == 'Foto 2'
        assert gallery.select_one('dialog.picture-dialog[aria-labelledby="picture-title"]')
        assert any(x.get('fragment') == 'g1' for x in search)

        # Reviews: static list, public list hook with options, review form.
        reviews = page(out, 'reviews')
        assert reviews.select_one('.service-card h3').get_text() == 'Aysel'
        assert json.loads(reviews.select_one('#public-reviews')['data-options']) == {'stars': False, 'avatar': True}
        form = reviews.select_one('#public-review')
        assert form.select_one('input[name=name][required]') and form.select_one('textarea[name=text]')
        assert form.select_one('.review-trap input[name=website][tabindex="-1"]')
        assert 'identifikator' in page(out, 'privacy').get_text()

        # Share + comments: every card (also hidden-text and untitled ones), project pages, photo viewer.
        hidden_actions = hidden.select_one('.card-actions')
        assert hidden_actions.select_one('button.card-share')['data-share-url'] == 'https://ahadalifilms.netlify.app/project/' + quiet['id'] + '/'
        assert hidden_actions.select_one('a.card-comments')['href'] == '/project/' + quiet['id'] + '/#comments'
        assert untitled.select_one('.card-actions .card-share')
        ru_card = page(out, 'ru/shorts').select_one('button[data-id="yandex-short"]').find_parent('article')
        assert ru_card.select_one('.card-share').get_text().endswith('Поделиться')
        assert ru_card.select_one('.card-comments')['href'] == '/ru/project/yandex-short/#comments'
        for route, heading_text in (('project/yandex-short', 'Rəylər'), ('ru/project/yandex-short', 'Отзывы')):
            section = page(out, route).select_one('section#comments')
            assert section['data-project-id'] == 'yandex-short' and section.h2.get_text() == heading_text
            assert section.select_one('form input[name=projectId][value="yandex-short"]')
            assert not section.select_one('.rating18'), 'reviewOptions.stars=false hides the stars'
        assert gallery.select_one('dialog.picture-dialog details.photo-comments-panel section#comments[data-project-id=""]')
        starred = sample_content()
        starred['settings']['reviewOptions'] = {}

        # Contact settings: phone, WhatsApp, Instagram, booking form, JSON-LD, CSP.
        contact = page(out, 'contact')
        assert contact.select_one('a[href="tel:+994501112233"] strong').get_text() == '+994 50 111 22 33'
        assert contact.select_one('.contact-grid a.btn-gold')['href'] == 'https://api.whatsapp.com/send?phone=994501112233'
        assert contact.select_one('a[href="https://www.instagram.com/test.studio/"] strong').get_text() == '@test.studio ↗'
        assert page(out, 'booking').select_one('#bookingForm')['action'] == 'https://api.whatsapp.com/send?phone=994501112233'
        ld = json.loads(home.select_one('script[type="application/ld+json"]').string)
        assert ld['telephone'] == '+994501112233' and 'https://www.instagram.com/test.studio/' in ld['sameAs']
        assert 'form-action https://wa.me https://api.whatsapp.com' in (out / '_headers').read_text(encoding='utf-8')

        # The general static checks (links, canonical, hreflang, sitemap, CSP hashes, counts) pass too.
        env = {**os.environ, 'BUILD_OUT': str(out), 'CONTENT_JSON': str(Path(tmp) / 'content.json'), 'PYTHONIOENCODING': 'utf-8'}
        subprocess.run([sys.executable, str(ROOT / 'scripts/test.py')], check=True, env=env, cwd=ROOT)

        build(starred, out)
        assert len(page(out, 'project/yandex-short').select('#comments .rating18 input[name=stars]')) == 5

        # Hidden pages leave the menu; a hidden section page lists no alsoIn items.
        hidden_data = sample_content()
        hidden_data['settings']['hiddenPages'] = ['love-story', 'singer-clips', 'bts']
        build(hidden_data, out)
        assert not (out / 'love-story').exists() and not (out / 'ru/love-story').exists()
        nav = [a['href'] for a in page(out, '').select('#mainNav a')]
        assert '/love-story/' not in nav and '/music/' not in nav and '/bts/' not in nav
        assert 'noindex' in page(out, 'music').select_one('meta[name=robots]')['content']
        assert not page(out, 'bts').select('button[data-id="7000000000000000002"]')
        assert page(out, 'shorts').select('button[data-id="7000000000000000002"]')
    assert (ROOT / 'data/content.json').read_bytes() == before, 'real content file must not change'
    print('PASS public features: theme, motion, copy, grouped menu, backgrounds, no love-story/featured, alsoIn, 3:4 + auto ratio, direct media, text modes, gallery, reviews, share + comments, contact settings')


if __name__ == '__main__':
    main()
