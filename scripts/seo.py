"""Optional, offline metadata enrichment. Never replace rendered page content."""
import base64
from datetime import date
import hashlib
import json
import re
from urllib.parse import urljoin, urlsplit, parse_qs


def _text(value):
    return ' '.join(value.split()) if isinstance(value, str) else ''


def _url(value, root=''):
    value = _text(value)
    if not value or value.startswith('//') or re.search(r'[\s\\<>"\x00-\x1f]', value):
        return ''
    try:
        url = urljoin(root, value) if root else value
        p = urlsplit(url)
        if p.query and (p.hostname not in ('youtube.com', 'www.youtube.com', 'm.youtube.com')
                        or p.path != '/watch' or not re.fullmatch(r'v=[A-Za-z0-9_-]{11}', p.query)):
            return ''
        if p.fragment or '@' in p.netloc:
            return ''
        if p.scheme == 'https' and p.hostname and not p.username and not p.password and p.port in (None, 443):
            return url
    except ValueError:
        pass
    return ''


def _write(soup, obj, hashes, node=None):
    payload = json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    if node is None:
        node = soup.new_tag('script', type='application/ld+json')
        soup.head.append(node)
    node.string = payload
    hashes.add(base64.b64encode(hashlib.sha256(payload.encode()).digest()).decode())


def _meta(soup, field, value):
    if not value:
        return
    attr = 'property' if field.startswith('og:') else 'name'
    node = soup.head.find('meta', attrs={attr: field})
    if node is None:
        node = soup.new_tag('meta', attrs={attr: field})
        soup.head.append(node)
    node['content'] = value


def _video(soup, seo, key, root, canon, project, hashes, title='', desc=''):
    if seo.get('videoEnabled') is not True or not isinstance(project, dict):
        return
    pid = _text(project.get('id'))
    dates = seo.get('videoDates')
    if not pid or key != 'project/' + pid or project.get('published') is False or not isinstance(dates, dict):
        return
    if project.get('textMode') == 'none' or project.get('hideInfo'):
        return
    when = _text(dates.get(pid))
    try:
        uploaded = date.fromisoformat(when)
    except ValueError:
        return
    if uploaded.isoformat() != when or uploaded > date.today():
        return
    thumb = _url(project.get('cover'), root)
    url = _url(project.get('url'))
    if not url or not thumb or not re.search(r'\.(jpe?g|png|webp|avif|gif)$', urlsplit(thumb).path, re.I):
        return
    card = soup.find('button', attrs={'data-id': pid})
    heading = soup.find('h1')
    if heading and ('visually-hidden' in heading.get('class', []) or heading.has_attr('hidden')):
        return
    name = _text(card.get('data-title')) if card else ''
    if not name and heading:
        name = _text(heading.get_text(' ', strip=True))
    if not name:
        return
    # The page's own heading names the video; its visible intro is the description.
    obj = {'@context': 'https://schema.org', '@type': 'VideoObject', '@id': canon + '#video',
           'name': _text(title) or name, 'description': _text(desc) or _text(title) or name, 'url': canon, 'thumbnailUrl': thumb,
           # Google wants a full datetime with a timezone; only the day is known, so midnight in Baku.
           'uploadDate': when + 'T00:00:00+04:00'}
    target = urlsplit(url)
    if project.get('platform') == 'youtube' and re.fullmatch(r'[A-Za-z0-9_-]{11}', pid):
        short = target.hostname == 'youtu.be' and target.path.rstrip('/') == '/' + pid
        full = target.hostname in ('youtube.com', 'www.youtube.com', 'm.youtube.com') and (
            (target.path == '/watch' and parse_qs(target.query).get('v') == [pid]) or
            target.path.rstrip('/') in ('/shorts/' + pid, '/embed/' + pid, '/live/' + pid))
        if not (short or full):
            return
        obj['embedUrl'] = 'https://www.youtube.com/embed/' + pid
    elif re.search(r'\.(mp4|m4v|webm)$', target.path, re.I):
        obj['contentUrl'] = url
    else:
        return
    _write(soup, obj, hashes)


def enhance(soup, settings, lang, key, base, canon, project, hashes, title='', desc=''):
    seo = settings.get('seo') if isinstance(settings, dict) else None
    if not isinstance(seo, dict) or seo.get('enabled') is not True or not soup.head:
        return
    root = _url(base.rstrip('/') + '/')
    if not root or not _url(canon):
        return
    if key.startswith('project/'):
        return _video(soup, seo, key, root, canon, project, hashes, title, desc)
    if key not in ('home', 'about'):
        return
    locale = seo.get(lang)
    locale = locale if isinstance(locale, dict) else {}
    title = _text(locale.get(key + 'Title'))
    desc = _text(locale.get(key + 'Description'))
    if title and soup.head.title:
        soup.head.title.string = title
    for field in ('og:title', 'twitter:title'):
        _meta(soup, field, title)
    for field in ('description', 'og:description', 'twitter:description'):
        _meta(soup, field, desc)
    urls = seo.get('profiles')
    profiles = list(dict.fromkeys(filter(None, map(_url, urls)))) if isinstance(urls, list) else []
    if key == 'home':
        for node in soup.head.select('script[type="application/ld+json"]'):
            try:
                obj = json.loads(node.string or '')
            except ValueError:
                continue
            if not isinstance(obj, dict) or obj.get('@type') != 'ProfessionalService':
                continue
            obj['@id'] = root + '#organization'
            if _text(seo.get('brand')):
                obj['name'] = _text(seo['brand'])
            if profiles:
                obj['sameAs'] = list(dict.fromkeys(obj.get('sameAs', []) + profiles))
            if _text(seo.get('name')) and 'about' not in settings.get('hiddenPages', []):
                obj['founder'] = {'@type':'Person', '@id':root+'#person', 'name':_text(seo['name'])}
            if desc:
                obj['description'] = desc
            _write(soup, obj, hashes, node)
            break
        return
    name = _text(seo.get('name'))
    if not name:
        return
    person = {'@type': 'Person', '@id': root + '#person', 'name': name, 'url': canon}
    portrait = _url(seo.get('portrait') or settings.get('portrait'), root)
    if portrait:
        person['image'] = portrait
        for field in ('og:image', 'twitter:image'):
            _meta(soup, field, portrait)
    if profiles:
        person['sameAs'] = profiles
    # Editorial notes and private dates are not claims for search engines.
    visible = _text(soup.main.get_text(' ', strip=True)) if soup.main else ''
    for field, prop in (('bio', 'description'), ('roles', 'jobTitle')):
        value = _text(locale.get(field))
        if value and value.casefold() in visible.casefold():
            person[prop] = value
    # Only describe credits that are also present in the page text.
    for field, prop in (('achievements','award'), ('projects',None)):
        lines = [_text(v) for v in (locale.get(field) or '').splitlines() if _text(v)]
        matches = [v for v in lines if v.casefold() in visible.casefold()]
        if matches:
            if field == 'achievements':
                person[prop] = matches
            else:
                _write(soup,{'@context':'https://schema.org','@graph':[{'@type':'CreativeWork','name':title,'contributor':{'@id':person['@id']}} for title in matches]},hashes)
    if _text(seo.get('birthDate')) and _text(seo['birthDate']) in visible:
        person['birthDate'] = _text(seo['birthDate'])
    year = _text(seo.get('startYear'))
    if year and year in visible and person.get('jobTitle'):
        person['hasOccupation'] = {'@type':'Occupation','name':person['jobTitle']}
    brand = _text(seo.get('brand'))
    if brand:
        org = {'@type':'Organization','@id':root+'#organization','name':brand,'founder':{'@id':person['@id']}}
        if _text(seo.get('brandYear')) and _text(seo['brandYear']) in visible:
            org['foundingDate'] = _text(seo['brandYear'])
        _write(soup,{'@context':'https://schema.org',**org},hashes)
    _write(soup, {'@context': 'https://schema.org', '@type': 'ProfilePage', '@id': canon + '#profile',
                  'url': canon, 'inLanguage': lang, 'mainEntity': person}, hashes)
