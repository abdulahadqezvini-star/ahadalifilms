"""Localized portfolio links use published project IDs, never draft data."""
from html import escape as h
import re

selection_title = dict(az='Fərdi portfolio', ru='Персональная подборка', en='Custom portfolio')
plan_terms = dict(az='Toy çəkilişi planı', ru='План свадебной съёмки', en='Wedding shoot planner')
related = dict(az='Oxşar işlər', ru='Похожие работы', en='Similar work')


def focus_style(item):
    pos = item.get('coverFocus')
    if isinstance(pos, list) and len(pos) == 2 and all(type(n) is int and 0 <= n <= 100 for n in pos):
        return f'style="object-position:{pos[0]}% {pos[1]}% !important"'
    return ''


def wedding(x):
    return bool(re.search(r'\b(?:toy\w*|wedding\w*|свад\w*|gəlin|bəy)\b',
        ' '.join(x[k].get('az', '') for k in ('category', 'title', 'description')).lower()))


def similar(l, x, projects, link, text, cover, untitled, names={}):
    if x not in projects:
        return ''
    def sections(item):
        return {item['section'], *item.get('alsoIn', [])}

    theme = wedding(x)
    category = x['category'].get('az')
    def score(y):
        return (theme == wedding(y), bool(category and category == y['category'].get('az')),
                len(sections(x) & sections(y)), x['ratio'] == y['ratio'], y.get('featured', False))

    pool = [y for y in projects if y['id'] != x['id'] and y['url'] != x['url']
            and sections(x) & sections(y)]
    cards = []
    for item in sorted(pool, key=score, reverse=True)[:3]:
        name = text(item['title'], l)
        if item['id'] in untitled:
            name = text(item['description'], l) or name
        if item['id'] in names and item.get('textMode') != 'none' and not item.get('hideInfo'):
            name = names[item['id']]['title'][l]
        url = link(l, 'project/' + item['id'])
        cards.append(f'<a href="{h(url)}"><img src="{h(cover(item))}" alt="" loading="lazy" {focus_style(item)}><span>{h(name)}</span></a>')
    if not cards:
        return ''
    return f'<section class="similar" id="similar"><h2>{related[l]}</h2><div>{"".join(cards)}</div></section>'


def selection_page(l, projects, card, label, text):
    hint, copy, clear, preview, find, empty, copied, failed = {
        'az':('Yayımlanmış videoları istədiyiniz ardıcıllıqla seçin. Linki olan hər kəs seçimi görə bilər.', 'Linki kopyala', 'Təmizlə', 'Önizləmə', 'Video və ya bölmə axtar', 'Video tapılmadı.', 'Link kopyalandı.', 'Linki aşağıdakı xanadan kopyalayın.'),
        'ru':('Выберите опубликованные видео в нужном порядке. Подборка доступна всем, у кого есть ссылка.', 'Копировать ссылку', 'Очистить', 'Предпросмотр', 'Поиск видео или раздела', 'Видео не найдено.', 'Ссылка скопирована.', 'Скопируйте ссылку из поля ниже.'),
        'en':('Choose published videos in viewing order. Anyone with the link can view this selection.', 'Copy link', 'Clear', 'Preview', 'Search videos or sections', 'No videos found.', 'Link copied.', 'Copy the link from the field below.')
    }[l]
    items = []
    for n, x in enumerate(projects, 1):
        tags = ' · '.join(label(l, k) for k in [x['section'], *x.get('alsoIn', [])])
        title = text(x['title'], l)
        items.append(f'<div class="pick" data-key="{h(x["id"])}"><label><input type="checkbox" aria-label="{n}. {h(tags)} · {h(title)}"><b></b>{h(tags)}</label>{card(x,l)}</div>')
    return f"""<div id="collection" hidden>
      <div id="pick-tools"><p>{hint}</p><input type="search" aria-label="{find}" placeholder="{find}">
      <div class="pick-bar"><button class="btn btn-gold" id="pick-copy" data-ok="{copied}" data-fail="{failed}">{copy} <span></span></button>
      <a class="btn btn-outline" target="_blank" rel="noopener">{preview} ↗</a><button id="pick-clear" class="text-link">{clear}</button>
      <output role="status"></output><input hidden readonly aria-label="{copy}"></div></div>
      <p id="pick-empty" hidden>{empty}</p><div class="pick-list">{''.join(items)}</div></div>"""
