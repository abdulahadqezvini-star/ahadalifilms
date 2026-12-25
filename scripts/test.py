from pathlib import Path
from bs4 import BeautifulSoup
from urllib.parse import urljoin, urlsplit, unquote
import base64
import hashlib
import json
import xml.etree.ElementTree as ET
from site_features import normalize_content

root = Path(__file__).resolve().parents[1]
import os
dist = Path(os.getenv('BUILD_OUT') or root / 'dist')
source = normalize_content(json.loads(Path(os.getenv('CONTENT_JSON') or root / 'data/content.json').read_text(encoding='utf-8')))
headers = (dist / '_headers').read_text(encoding='utf-8')
home = BeautifulSoup((dist / 'index.html').read_text(encoding='utf-8'), 'html.parser')
base = home.select_one('link[rel=canonical]')['href']
parts = urlsplit(base)
prefix = parts.path
preview = 'X-Robots-Tag: noindex\n' in headers
errors = []
pages = list(dist.rglob('index.html'))
sitemap = ET.parse(dist / 'sitemap.xml')
indexed_urls = {node.text for node in sitemap.findall('.//{*}loc')}
expected_urls = set()

for file in pages:
    relative = file.relative_to(dist).as_posix()
    page_url = urljoin(base, relative.removesuffix('index.html'))
    text = file.read_text(encoding='utf-8')
    soup = BeautifulSoup(text, 'html.parser')
    ids = [element['id'] for element in soup.select('[id]')]
    if len(ids) != len(set(ids)):
        errors.append(f'{relative} duplicate ID')

    for element in soup.select('[href],[src],[data-local],[data-cover]'):
        for attribute in ('href', 'src', 'data-local', 'data-cover'):
            value = element.get(attribute, '')
            if not value:
                continue
            parsed = urlsplit(value)
            # Netlify functions (Yandex Disk proxy, automatic covers) exist only on the Netlify deploy.
            if parsed.scheme or parsed.netloc or parsed.path.startswith('/.netlify/functions/'):
                continue
            if value.startswith('#'):
                if value != '#' and value[1:] not in ids:
                    errors.append(f'{relative} missing {value}')
                continue
            path = urlsplit(urljoin(page_url, value)).path
            if not path.startswith(prefix):
                errors.append(f'{relative} wrong prefix {value}')
                continue
            target = dist / unquote(path.removeprefix(prefix))
            if path.endswith('/'):
                target /= 'index.html'
            if not target.is_file():
                errors.append(f'{relative} missing {value}')

    robots = soup.select_one('meta[name=robots]')['content']
    if relative == 'admin/index.html':
        if 'noindex' not in robots:
            errors.append('Admin page is indexable')
        continue
    if not soup.select_one('meta[name=description]')['content'] or len(soup.select('h1')) != 1:
        errors.append(f'{relative} missing page title or description')
    if soup.select_one('link[rel=canonical]')['href'] != page_url.lower():
        errors.append(f'{relative} wrong canonical')
    alternate_path = relative.removeprefix('ru/').removeprefix('en/').removesuffix('index.html')
    alternates = {tag['hreflang']: tag['href'] for tag in soup.select('link[hreflang]')}
    if alternates != {'az': base + alternate_path.lower(), 'ru': base + 'ru/' + alternate_path.lower(), 'en': base + 'en/' + alternate_path.lower(), 'x-default': base + alternate_path.lower()}:
        errors.append(f'{relative} wrong hreflang')
    page_language = 'ru' if relative.startswith('ru/') else 'en' if relative.startswith('en/') else 'az'
    if soup.html.get('lang') != page_language:
        errors.append(f'{relative} wrong html lang')
    switch = {a.get('data-lang'): a for a in soup.select('.language a[data-lang]')}
    if set(switch) != {'az', 'ru', 'en'} or [a['data-lang'] for a in soup.select('.language a.active')] != [page_language] \
            or any(urlsplit(switch[code]['href']).path != '/' + ('' if code == 'az' else code + '/') + alternate_path for code in switch):
        errors.append(f'{relative} language switch AZ | RU | EN wrong')
    if preview and 'noindex' not in robots:
        errors.append(f'{relative} missing preview noindex')
    if 'noindex' not in robots:
        expected_urls.add(page_url.lower())
    for script in soup.select('script[type="application/ld+json"]'):
        sha = base64.b64encode(hashlib.sha256(script.string.encode()).digest()).decode()
        if f"'sha256-{sha}'" not in headers:
            errors.append(f'{relative} missing CSP hash')
    if 'ahadaliyevv' in text.lower().replace('#ahadaliyevv', ''):
        errors.append(f'{relative} old TikTok link')

if indexed_urls != expected_urls:
    errors.append('Sitemap differs from the indexable routes')

hidden_pages = set(source['settings'].get('hiddenPages', []))
for language in ('', 'ru/', 'en/'):
    # 'Toy klipləri' (love-story) is no longer a public page.
    if (dist / language / 'love-story').exists():
        errors.append(f'{language}love-story page exists')
    for section in ('portfolio', 'music', 'shorts', 'bts', 'ai-videos', 'drone'):
        html = (dist / language / section / 'index.html').read_text(encoding='utf-8')
        count = len(BeautifulSoup(html, 'html.parser').select('article.searchable'))
        # Own section plus videos ALSO listed here (alsoIn); a hidden section lists only its own items.
        expected = sum(item['published'] and (item['section'] == section or (
                           section not in hidden_pages and item.get('platform') != 'image'
                           and section in (item.get('alsoIn') or [])))
                       for item in source['projects'])
        if count != expected:
            errors.append(f'{language}{section} count {count} != {expected}')

# Public hooks for Studio Admin features.
site_js = (dist / 'js/site.js').read_text(encoding='utf-8')
if "classList.toggle('clean-vertical',cleanVertical)" not in site_js or 'socialVertical' not in site_js:
    errors.append('Clean 9:16 / full-screen vertical player is missing in site.js')
if '/.netlify/functions/yandex?url=' not in site_js:
    errors.append('Yandex Disk links are not resolved by the player')
if "new URL('.netlify/functions/engagement', base)" not in (dist / 'js/engagement.js').read_text(encoding='utf-8'):
    errors.append('Engagement beacon/reviews client is missing')
labels = json.loads((dist / 'data/site-labels.json').read_text(encoding='utf-8'))
if set(labels) != {'menu', 'titles', 'sections'} or labels['menu']['music']['az'] != 'Musiqi klipləri':
    errors.append('site-labels.json defaults differ from the site labels')
for file in pages:
    if file.relative_to(dist).parts[0] == 'admin':
        continue
    soup = BeautifulSoup(file.read_text(encoding='utf-8'), 'html.parser')
    if not soup.select_one('link[href$="css/features.css"]') or not soup.select_one('script[src$="js/engagement.js"]'):
        errors.append(f'{file.relative_to(dist).as_posix()} missing feature CSS/JS')
    for card in soup.select('article[data-text-mode="none"]'):
        if card.select('h3, .tag'):
            errors.append(f'{file.relative_to(dist).as_posix()} shows hidden project text')
reviews_page = BeautifulSoup((dist / 'reviews/index.html').read_text(encoding='utf-8'), 'html.parser')
if not reviews_page.select_one('#public-reviews[data-options]') or not reviews_page.select_one('form#public-review'):
    errors.append('Reviews page is missing the public list or the review form')

# Sharing and comments: every card, every project page, the player and the photo viewer.
features_css = (dist / 'css/features.css').read_text(encoding='utf-8')
if 'button.btn-outline{background:transparent;color:var(--text)' not in features_css or 'button.btn-gold{' not in features_css:
    errors.append('button.btn styles (share-project contrast fix) are missing')
if 'function modalExtras' not in site_js or 'ahadalifilmsShare' not in (dist / 'js/engagement.js').read_text(encoding='utf-8'):
    errors.append('Player share/comments controls or the share helper are missing')
for language in ('', 'ru/', 'en/'):
    share_text, comments_text = {'': ('Paylaş', 'Rəy yaz'), 'ru/': ('Поделиться', 'Отзывы'), 'en/': ('Share', 'Reviews')}[language]
    for section in ('portfolio', 'music', 'shorts', 'bts', 'ai-videos', 'drone'):
        file = dist / language / section / 'index.html'
        if not file.exists():
            continue
        soup = BeautifulSoup(file.read_text(encoding='utf-8'), 'html.parser')
        for card in soup.select('article.searchable'):
            share = card.select_one('.card-actions button.card-share[data-share-url]')
            comments = card.select_one('.card-actions a.card-comments')
            if not share or not comments or share_text not in share.get_text() or comments_text not in comments.get_text():
                errors.append(f'{language}{section}: card without share/comments controls')
                break
            if not share['data-share-url'].startswith(base.rstrip('/') + '/' + language + 'project/') or not comments['href'].endswith('/#comments'):
                errors.append(f'{language}{section}: wrong share/comments link {share["data-share-url"]}')
                break
    for file in (dist / language / 'project').glob('*/index.html'):
        soup = BeautifulSoup(file.read_text(encoding='utf-8'), 'html.parser')
        section = soup.select_one('section#comments.project-comments[data-project-id]')
        heading = section and section.select_one('h2')
        form = section and section.select_one('form.project-comment-form')
        if not section or heading.get_text() != {'': 'Rəylər', 'ru/': 'Отзывы', 'en/': 'Reviews'}[language] or not form \
                or section['data-project-id'] != file.parent.name or not form.select_one('input[name=website]') \
                or not form.select_one('[role=status][aria-live=polite]'):
            errors.append(f'{file.relative_to(dist).as_posix()}: project comment section missing or incomplete')
    gallery_file = dist / language / 'gallery/index.html'
    gallery_soup = BeautifulSoup(gallery_file.read_text(encoding='utf-8'), 'html.parser')
    if gallery_soup.select_one('a.gallery-photo') and not gallery_soup.select_one('dialog.picture-dialog .photo-comments-panel #comments[data-project-id]'):
        errors.append(f'{language}gallery: photo comments panel missing')

# Live-site header: grouped dropdown menu, booking button + search icon, no flat list, no "home" link.
for file in pages:
    relative = file.relative_to(dist).as_posix()
    if relative.startswith('admin/'):
        continue
    soup = BeautifulSoup(file.read_text(encoding='utf-8'), 'html.parser')
    nav = soup.select_one('#mainNav')
    home_link = prefix + ('ru/' if relative.startswith('ru/') else 'en/' if relative.startswith('en/') else '')
    groups = nav.select('details.nav-group')
    if len(groups) != 2 or any(not group.select_one('summary') or not group.select('.nav-dropdown a') for group in groups):
        errors.append(f'{relative}: header dropdown groups missing')
    hrefs = [a['href'] for a in nav.select('a')]
    if home_link in hrefs or any(a.get_text(strip=True) in ('Ana səhifə', 'Главная', 'Home', 'Rəylər', 'Отзывы', 'Reviews') for a in nav.select('a')):
        errors.append(f'{relative}: header menu has a home/reviews link')
    if not nav.select_one('a.mobile-search') or not soup.select_one('.header-actions a.header-booking') \
            or not soup.select_one('.header-actions a.header-search[aria-label]'):
        errors.append(f'{relative}: header booking/search actions missing')
    if soup.select_one('.brand')['href'] != home_link or soup.select_one('.brand small').get_text() != 'VIDEOGRAPHY & EDITING':
        errors.append(f'{relative}: logo link or tagline wrong')
    if not soup.select_one('link[href$="css/refresh.css"]') or not soup.select_one('script[src$="js/refresh.js"]'):
        errors.append(f'{relative}: refresh.css/js missing')
    if soup.select('.scenic-featured') or 'Seçilmiş layihələr' in str(soup) or 'Избранные проекты' in str(soup):
        errors.append(f'{relative}: removed featured-projects block is back')
    # Each scenic page artwork must exist.
    for scene in soup.select('.scenic'):
        name = next(c for c in scene['class'] if c.startswith('scenic-') and c != 'scenic-art')
        if not (dist / 'assets/backgrounds' / (name.removeprefix('scenic-') + '.webp')).is_file():
            errors.append(f'{relative}: background for {name} missing')
for name in ('refresh.css', 'v13.css', 'style.css', 'features.css', 'hero-portrait.css'):
    if 'Manrope' in (dist / 'css' / name).read_text(encoding='utf-8'):
        errors.append(f'css/{name} still uses Manrope')
if 'scenic-featured' in (dist / 'css/refresh.css').read_text(encoding='utf-8'):
    errors.append('refresh.css still styles the removed featured block')

# English pages: no Azerbaijani/Russian text left except proper names (content titles written the same in every language).
import re
foreign = re.compile('[əıöüğçşƏİÖÜĞÇŞа-яА-ЯёЁ]')
def untranslated(value):
    # Social hashtags and venue names are preserved in translated captions.
    return foreign.search(re.sub(r'(?<!\w)#\w+', '', value.replace('Xəzər Palace', '')))
NAME_OK = ('Çoknə Bəbe', 'Şamxal', 'Qəzvini', 'Azərbaycanca', 'По-русски')
# (Skipped for tests that build their own sample content: new admin text without an EN value falls back to AZ by design.)
for file in ([] if os.getenv('CONTENT_JSON') else dist.glob('en/**/index.html')):
    soup = BeautifulSoup(file.read_text(encoding='utf-8'), 'html.parser')
    for node in soup.find_all(string=True):
        if node.parent.name not in ('script', 'style') and untranslated(node) and not any(x in node for x in NAME_OK):
            errors.append(f'{file.relative_to(dist).as_posix()}: untranslated text {node.strip()[:50]!r}')
            break
    for tag in soup.find_all(True):
        for attribute, value in tag.attrs.items():
            value = ' '.join(value) if isinstance(value, list) else value
            if attribute not in ('src', 'href', 'data-cover', 'data-url', 'data-local') and untranslated(value) \
                    and not any(x in value for x in NAME_OK):
                errors.append(f'{file.relative_to(dist).as_posix()}: untranslated {attribute} {value[:50]!r}')
                break
english_home = BeautifulSoup((dist / 'en/index.html').read_text(encoding='utf-8'), 'html.parser')
seo_settings = source['settings'].get('seo', {})
english_title = ((' '.join(seo_settings.get('en', {}).get('homeTitle','').split()) if seo_settings.get('enabled') and not preview else '') or 'Videographer Ahad Aliyev | AHADALIFILMS')
if english_home.title.string != english_title or 'Professional filming since 2022 · Azerbaijan' not in english_home.get_text():
    errors.append('English home title / hero eyebrow wrong')
if any('/en/' not in u for u in indexed_urls if '/en/' in u) or not any(u.endswith('/en/portfolio/') for u in indexed_urls):
    errors.append('Sitemap has no English URLs')
search_items = json.loads((dist / 'data/search.json').read_text(encoding='utf-8'))
if sum(entry['url'] == 'drone' for entry in search_items) != int('drone' not in hidden_pages):
    errors.append('Drone search visibility differs from hidden pages settings')
project_urls = [entry['url'] for entry in search_items if entry['url'].startswith('project/')]
public_video_sections = {'portfolio','music','shorts','bts','ai-videos','drone'} - hidden_pages
expected_projects = ['project/'+x['id'] for x in source['projects'] if x['published'] and x['section'] in public_video_sections
                     and not x.get('hideInfo') and x.get('textMode') != 'none']
if project_urls != expected_projects:
    errors.append('Search results do not match the visible projects in portfolio order')
for language in ('', 'ru/', 'en/'):
    target_ids = {}
    for item in search_items:
        path = dist / language / item['url'] / 'index.html'
        if not path.is_file():
            errors.append(f'Missing search destination {path}')
        elif item.get('fragment'):
            if path not in target_ids:
                target_ids[path] = {tag['id'] for tag in BeautifulSoup(path.read_bytes(), 'html.parser').select('[id]')}
            if item['fragment'] not in target_ids[path]:
                errors.append(f'Missing search target {path}#{item["fragment"]}')
if not all((item['title'] or {}).get('en') is not None for item in search_items):
    errors.append('search.json items without English title')
if not (dist / 'js/i18n-en.js').is_file() or not english_home.select_one('script[src$="js/i18n-en.js"]'):
    errors.append('English runtime strings (js/i18n-en.js) are missing')
if (dist / 'en').is_dir() and sorted(p.relative_to(dist / 'en').as_posix() for p in (dist / 'en').rglob('index.html')) != sorted(p.relative_to(dist / 'ru').as_posix() for p in (dist / 'ru').rglob('index.html')):
    errors.append('EN and RU page sets differ')
print(f'Pages: {len(pages)}. Static errors: {len(errors)}.')
for error in errors[:40]:
    print(error)
assert not errors
