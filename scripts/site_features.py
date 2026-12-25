"""Public-site rendering helpers for options that Studio Admin can set.

Everything here is pure (no file access) so tests can import it directly.
Ported from the reference site's site_sections.py / build.py and adapted to
this site's ids ('music' is this site's id for the reference 'singer-clips').
"""
from html import escape
import re
from urllib.parse import quote, unquote, urlsplit, urlunsplit, parse_qsl, urlencode
from i18n_en import en_text

# Ids used by the reference admin schema that have another name on this site.
ALIASES = {'singer-clips': 'music'}

DISK_LINK = re.compile(
    r'https://(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)/[id]/[A-Za-z0-9_-]{6,128}/?'
    r'(?:\?path=[^#&]+)?', re.I)
YANDEX_PROXY = '/.netlify/functions/yandex?url='
COVER_FUNCTION = '/.netlify/functions/cover'
DEFAULT_COVER = 'assets/video-preview.svg'
COLOR = re.compile(r'#[0-9a-fA-F]{6}')
MOTIONS = ('fade', 'slide', 'none')


def h(value):
    return escape(str(value), quote=True)


def tr(language, az, ru):
    return az if language == 'az' else ru if language == 'ru' else en_text(az, ru)


def alias(key):
    return ALIASES.get(key, key)


def is_disk(value):
    return isinstance(value, str) and bool(DISK_LINK.fullmatch(value))


def disk_proxy(value):
    """Same-origin Netlify function path that streams a public Yandex Disk file."""
    return YANDEX_PROXY + quote(value, safe='')


def normalize_content(data):
    """Map reference-admin ids onto this site's ids (in place) and return data."""
    settings = data.setdefault('settings', {})
    for item in data.get('projects', []):
        item['section'] = alias(item.get('section', ''))
    settings['hiddenPages'] = list(dict.fromkeys(alias(k) for k in settings.get('hiddenPages', [])))
    backgrounds = {}
    for key, value in (settings.get('backgrounds') or {}).items():
        wall = key.startswith('wall-')
        name = alias(key[5:] if wall else key)
        backgrounds[('wall-' if wall else '') + name] = value
    if backgrounds or 'backgrounds' in settings:
        settings['backgrounds'] = backgrounds
    copy = settings.get('copy')
    if isinstance(copy, dict):
        settings['copy'] = {scope: {alias(k): v for k, v in (group or {}).items()}
                            for scope, group in copy.items()}
    data.setdefault('gallery', [])
    return data


def wedding_video(item):
    """Love-story ('Toy klipləri') shows videos only, never photo posts."""
    url = urlsplit(item.get('url', ''))
    pathname = unquote(url.path)
    host = (url.hostname or '').lower()
    return (item.get('platform') in ('youtube', 'tiktok', 'instagram', 'mp4')
            and not re.search(r'\.(avif|bmp|gif|heic|heif|ico|jpe?g|jxl|png|svgz?|tiff?|webp)/?$', pathname, re.I)
            and not (host.endswith('tiktok.com') and '/photo/' in pathname.lower())
            and not (host.endswith('instagram.com') and pathname.lower().startswith('/p/')))


def public_project(item, untitled):
    """Keep optional text private: hidden text is blanked in public pages,
    public JSON and search. Untitled items get an accessible placeholder only."""
    if item.get('platform') == 'image':
        return item
    if item.get('hideInfo') or item.get('textMode') == 'none':
        blank = {'az': '', 'ru': ''}
        item = {**item, 'textMode': 'none', 'title': blank, 'description': blank, 'category': blank}
    title = item.get('title') or {}
    if (title.get('az') or '').strip():
        return item
    name = (title.get('ru') or '').strip()
    if name:
        return {**item, 'title': {'az': name, 'ru': name}}
    untitled.add(item['id'])
    return {**item, 'title': {'az': 'Video', 'ru': 'Видео', 'en': 'Video'}}


def text_mode_attr(item):
    return f' data-text-mode="{h(item["textMode"])}"' if item.get('textMode') else ''


def theme_style(settings):
    """CSS custom properties for the admin accent/background colours."""
    accent = settings.get('accentColor') or ''
    background = settings.get('backgroundColor') or ''
    rules = []
    if COLOR.fullmatch(accent):
        rules += [f'--gold:{accent}', f'--gold-light:color-mix(in srgb, {accent} 68%, white)']
    if COLOR.fullmatch(background):
        rules.append(f'--bg:{background}')
    return ';'.join(rules)


def motion(settings):
    value = settings.get('entranceMotion')
    return value if value in MOTIONS else ''


def css_url(url):
    return 'url("' + quote(url, safe="/:?#[]@!$&()*+,;=%~") + '")'


def photo_url(url, width):
    parts = urlsplit(url)
    if parts.hostname == 'res.cloudinary.com' and '/image/upload/' in parts.path:
        original, tail = parts.path.split('/image/upload/', 1)
        if tail.startswith('v') and tail.split('/')[0][1:].isdigit():
            new_path = original + f'/image/upload/f_auto,q_auto,c_limit,w_{width}/' + tail
            return urlunsplit(parts._replace(path=new_path))
    return url


def photo_card(item, locale, path, translation, index):
    url = path(item['image'])
    title = translation(item['title'], locale).strip()
    description = translation(item['description'], locale).strip()
    label = title or description or tr(locale, 'Foto ', 'Фото ') + str(index + 1)
    album = (item.get('album') or '').strip()
    ratio = item.get('ratio') or 'auto'
    preview = photo_url(url, 640)
    sources = ''
    if url.startswith(YANDEX_PROXY):
        preview = url + '&width=640'
    elif preview != url:
        sources = (f' srcset="{h(", ".join(f"{photo_url(url, width)} {width}w" for width in (360, 640, 960)))}" '
                   'sizes="(max-width: 570px) 95vw, (max-width: 920px) 45vw, 380px"')
    loading = 'eager' if index == 0 else 'lazy'
    caption = (f'<strong>{h(title)}</strong>' if title else '') + (f'<p>{h(description)}</p>' if description else '')
    badge = '<span class="stamp18" aria-hidden="true">AHADALIFILMS</span>' if item.get('watermark') else ''
    error = tr(locale, 'Foto açılmadı', 'Фото недоступно')
    return (f'<a id="{h(item["id"])}" class="gallery-photo service-card" href="{h(url)}" aria-label="{h(label)}" '
            f'data-album="{h(album)}" data-detail="{h(description)}" data-name="{h(title)}">'
            f'<div class="gallery-poster" data-ratio="{h(ratio)}"><img src="{h(preview)}"{sources} '
            f'alt="{h(title)}" referrerpolicy="no-referrer" loading="{loading}" decoding="async">'
            f'{badge}<span class="photo-error18" hidden>{error}</span></div>{caption}</a>')


REVIEWS_ON = True  # build.py sets this from settings.reviewsEnabled


def gallery_dialog(locale, options=None):
    """Photo viewer dialog with a comments panel that follows the photo being viewed."""
    close = tr(locale, 'Bağla', 'Закрыть')
    panel = '' if not REVIEWS_ON else (f'<details class="photo-comments-panel"><summary>{tr(locale, "Rəylər və rəy yaz", "Отзывы и новый отзыв")}</summary>'
             + project_comments('', locale, options) + '</details>')
    return ('<dialog class="picture-dialog" aria-labelledby="picture-title">'
            f'<button type="button" aria-label="{close}">✕</button>'
            '<img alt=""><h2 id="picture-title"></h2><p></p>' + panel + '</dialog>')


def review_form(locale, title):
    if not REVIEWS_ON:
        return ''
    return (
        '<section class="review-section" id="write-review"><h2>' + h(title)
        + '</h2><form id="public-review" method="post">'
        + '<label>' + tr(locale, 'Adınız', 'Ваше имя')
        + '<input name="name" autocomplete="given-name" required minlength="2" maxlength="80"></label>'
        + '<label>' + tr(locale, 'Rəyiniz', 'Ваш отзыв')
        + '<textarea name="text" required minlength="10" maxlength="1200" rows="5"></textarea></label>'
        + '<label class="review-trap" aria-hidden="true">Website'
        + '<input name="website" tabindex="-1" autocomplete="off"></label>'
        + '<p>' + tr(locale, 'Təsdiqlənən rəy adınızla birlikdə saytda görünür.',
                      'После проверки отзыв появится на сайте вместе с вашим именем.')
        + '</p><button class="btn btn-gold" type="submit">' + tr(locale, 'Rəyi göndər', 'Отправить отзыв')
        + '</button><p id="review-status" role="status"></p></form>'
        + '<noscript><p>' + tr(locale, 'Rəy göndərmək üçün JavaScript aktiv olmalıdır.',
                                'Чтобы оставить отзыв, включите JavaScript.') + '</p></noscript></section>'
    )


def page_wall(url):
    """Optional full-page decorative backdrop chosen in Studio Admin (wall-<page>)."""
    return f'<div class="page-wall" aria-hidden="true"><img alt="" decoding="async" fetchpriority="low" src="{h(url)}"></div>'


def project_comments(project_id, locale, options=None):
    """Per-project comment list + form. Approved comments load from the engagement function."""
    if not REVIEWS_ON:
        return ''
    options = options or {}
    pid = h(project_id)
    stars = ''
    if options.get('stars') is not False:
        radios = ''.join(
            f'<label><input type="radio" name="stars" value="{n}" aria-label="{n}{tr(locale, " / 5 ulduz", " из 5 звёзд")}">'
            '<span aria-hidden="true">★</span></label>' for n in range(1, 6))
        stars = (f'<fieldset class="rating18"><legend>{tr(locale, "Qiymət (istəyə bağlı)", "Оценка (необязательно)")}</legend>'
                 f'{radios}<button type="button" class="rating-clear">{tr(locale, "Qiyməti sil", "Сбросить оценку")}</button></fieldset>')
    return (
        f'<section class="project-comments" id="comments" data-project-id="{pid}" '
        f'data-options="{h(__import__("json").dumps(options))}" aria-labelledby="project-comments-title">'
        f'<h2 id="project-comments-title">{tr(locale, "Rəylər", "Отзывы")}</h2>'
        '<div class="project-comment-list" aria-live="polite"></div>'
        f'<p class="project-comments-empty">{tr(locale, "Bu layihə üçün hələ təsdiqlənmiş rəy yoxdur.", "Для этого проекта пока нет одобренных отзывов.")}</p>'
        '<form class="project-comment-form" method="post" novalidate aria-labelledby="project-comment-form-title">'
        f'<h3 id="project-comment-form-title">{tr(locale, "Rəy yaz", "Оставить отзыв")}</h3>'
        f'<label>{tr(locale, "Adınız", "Ваше имя")}<input name="name" autocomplete="given-name" required minlength="2" maxlength="80"></label>'
        f'<label>{tr(locale, "Rəyiniz", "Ваш отзыв")}<textarea name="text" required minlength="10" maxlength="1200" rows="4"></textarea></label>'
        f'{stars}'
        '<label class="review-trap" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>'
        f'<input type="hidden" name="projectId" value="{pid}">'
        f'<p class="project-comment-note">{tr(locale, "Rəyiniz yoxlanıldıqdan sonra bu səhifədə görünəcək.", "Отзыв появится на этой странице после проверки.")}</p>'
        f'<button class="btn btn-gold" type="submit">{tr(locale, "Rəyi göndər", "Отправить отзыв")}</button>'
        '<p class="project-comment-status" role="status" aria-live="polite"></p></form>'
        f'<noscript><p>{tr(locale, "Rəy yazmaq üçün JavaScript aktiv olmalıdır.", "Чтобы оставить отзыв, включите JavaScript.")}</p></noscript>'
        '</section>')


def style_inquiry(locale, project, endpoint, canonical):
    """Open an editable WhatsApp draft for a film, never a photo or a media URL."""
    source = urlsplit(project.get('url', '')).path.lower()
    if project.get('platform') == 'image' or '/photo/' in source:
        return ''
    if project.get('platform') == 'instagram' and '/p/' in source and not project.get('localVideo'):
        return ''
    target = urlsplit(endpoint)
    if target.scheme != 'https' or target.hostname not in ('wa.me', 'api.whatsapp.com', 'www.whatsapp.com'):
        return ''
    label = tr(locale, 'Bu üslubda çəkiliş istəyirəm', 'Хочу съёмку в этом стиле')
    greeting = {'az': 'Salam!', 'ru': 'Здравствуйте!', 'en': 'Hello!'}[locale]
    query = [(k, v) for k, v in parse_qsl(target.query, keep_blank_values=True) if k.lower() != 'text']
    query.append(('text', f'{greeting} {label}.\n{canonical}'))
    href = target._replace(query=urlencode(query, quote_via=quote), fragment='').geturl()
    return (f'<a class="style-inquiry" href="{h(href)}" target="_blank" rel="noopener noreferrer" '
            f'aria-label="{h(label)} · WhatsApp" title="WhatsApp">'
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
            'stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">'
            '<path d="M21 11.5a9 9 0 0 1-13 8L3 21l1.5-5a9 9 0 1 1 16.5-4.5Z"/>'
            '<path d="M8 8c0 4 4 8 8 8l1-2-3-1-1 1-3-3 1-1-1-3Z"/></svg>'
            f'<span>{h(label)}</span></a>')


def card_actions(locale, share_url, comments_url, title):
    """Share + comments controls shown under every project card on list pages."""
    share = tr(locale, 'Paylaş', 'Поделиться')
    comments = tr(locale, 'Rəy yaz', 'Отзывы')
    link = (f'<a class="card-comments" href="{h(comments_url)}" aria-label="{comments}: {h(title)}">'
            f'<span aria-hidden="true">✎</span>{comments}</a>') if REVIEWS_ON else ''
    return (f'<div class="card-actions"><button type="button" class="card-share" data-share-url="{h(share_url)}" '
            f'data-share-title="{h(title)}" aria-label="{share}: {h(title)}"><span aria-hidden="true">⤴</span>{share}</button>'
            + link + '</div>')


# --- Studio Admin "Şəkil redaktoru": settings.imageEdits -> inline CSS variables -----------------
# Slot names mirror imageSlots in js/studio-content.mjs (tests/image_edits.mjs checks they match).
_IMG_PAGES = ('portfolio', 'music', 'shorts', 'bts', 'ai-videos', 'drone', 'gallery', 'equipment', 'services', 'studio',
              'booking', 'contact', 'reviews')
IMAGE_SLOTS = {'headerEmblem': False, 'homeHero': False, 'aboutCard': False, 'aboutHero': True}
IMAGE_SLOTS.update({'head-' + k: True for k in _IMG_PAGES})
IMAGE_SLOTS.update({'card-' + k: True for k in _IMG_PAGES + ('about',)})


def _num(value, low, high):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return round(min(high, max(low, float(value))), 1)


def clean_image_edits(value):
    """Keep only known slots with numeric values clamped to the allowed ranges."""
    out = {}
    if not isinstance(value, dict):
        return out
    for slot, edit in value.items():
        if slot not in IMAGE_SLOTS or not isinstance(edit, dict):
            continue
        x, y, zoom = _num(edit.get('x'), 0, 100), _num(edit.get('y'), 0, 100), _num(edit.get('zoom'), 1, 3)
        if x is None or y is None or zoom is None:
            continue
        item = {'x': x, 'y': y, 'zoom': zoom}
        h = _num(edit.get('h'), 70, 160) if IMAGE_SLOTS[slot] else None
        if h is not None:
            item['h'] = h
        out[slot] = item
    return out


def _fmt(number):
    return ('%g' % number)


def image_edit_style(edit):
    """Inline custom properties for the <img> (position and zoom)."""
    return f"--img-x:{_fmt(edit['x'])}%;--img-y:{_fmt(edit['y'])}%;--img-zoom:{_fmt(edit['zoom'])}"


def image_edit_height(edit):
    """Custom property for the frame (scene heading / card) when its height was changed."""
    return f"--img-h:{_fmt(edit['h'])}" if edit and 'h' in edit else ''
