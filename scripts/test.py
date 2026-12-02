from pathlib import Path
from bs4 import BeautifulSoup
from urllib.parse import urljoin, urlsplit, unquote
import base64
import hashlib
import json
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
source = json.loads((root / 'data/content.json').read_text(encoding='utf-8'))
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
            if parsed.scheme or parsed.netloc:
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
    if soup.select_one('link[rel=canonical]')['href'] != page_url:
        errors.append(f'{relative} wrong canonical')
    alternate_path = relative.removeprefix('ru/').removesuffix('index.html')
    alternates = {tag['hreflang']: tag['href'] for tag in soup.select('link[hreflang]')}
    if alternates != {'az': base + alternate_path, 'ru': base + 'ru/' + alternate_path, 'x-default': base + alternate_path}:
        errors.append(f'{relative} wrong hreflang')
    if preview and 'noindex' not in robots:
        errors.append(f'{relative} missing preview noindex')
    if 'noindex' not in robots:
        expected_urls.add(page_url)
    for script in soup.select('script[type="application/ld+json"]'):
        sha = base64.b64encode(hashlib.sha256(script.string.encode()).digest()).decode()
        if f"'sha256-{sha}'" not in headers:
            errors.append(f'{relative} missing CSP hash')
    if 'ahadaliyevv' in text:
        errors.append(f'{relative} old TikTok link')

if indexed_urls != expected_urls:
    errors.append('Sitemap differs from the indexable routes')

for language in ('', 'ru/'):
    for section in ('portfolio', 'music', 'shorts', 'bts'):
        html = (dist / language / section / 'index.html').read_text(encoding='utf-8')
        count = len(BeautifulSoup(html, 'html.parser').select('article.searchable'))
        expected = sum(item['section'] == section and item['published'] for item in source['projects'])
        if count != expected:
            errors.append(f'{language}{section} count {count} != {expected}')

print(f'Pages: {len(pages)}. Static errors: {len(errors)}.')
for error in errors[:40]:
    print(error)
assert not errors
