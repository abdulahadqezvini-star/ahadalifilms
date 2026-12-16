from html import escape
from urllib.parse import urlsplit, urlunsplit


def h(value):
    return escape(str(value), quote=True)


def tr(language, az, ru):
    return az if language == 'az' else ru


def backdrop(content, scene):
    return (f'<div class="scenic scenic-{scene}"><div class="scenic-art" aria-hidden="true"></div>'
            f'<div class="scenic-content">{content}</div></div>')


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
    title = translation(item['title'], locale)
    description = translation(item['description'], locale)
    sources = (f' srcset="{h(", ".join(f"{photo_url(url, width)} {width}w" for width in (360, 640, 960)))}" '
               'sizes="(max-width: 570px) calc(100vw - 40px), (max-width: 920px) 45vw, 330px"'
               if photo_url(url, 640) != url else '')
    loading = 'eager' if index == 0 else 'lazy'
    return (f'<a id="photo-{h(item["id"])}" class="gallery-photo service-card" href="{h(url)}" '
            f'data-detail="{h(description)}" data-name="{h(title)}">'
            f'<div class="gallery-poster"><img src="{h(photo_url(url, 640))}"{sources} '
            f'alt="" loading="{loading}" decoding="async"></div>'
            f'<strong>{h(title)}</strong><p>{h(description)}</p></a>')


def picture_dialog(locale):
    close = tr(locale, 'Bağla', 'Закрыть')
    return ('<dialog class="picture-dialog" aria-labelledby="picture-title">'
            f'<button type="button" aria-label="{close}">✕</button>'
            '<img alt=""><h2 id="picture-title"></h2><p></p></dialog>')


def review_form(locale, title):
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
