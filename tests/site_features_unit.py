"""Unit checks for scripts/site_features.py. Run: python tests/site_features_unit.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from site_features import (disk_proxy, is_disk, motion, normalize_content, photo_card, public_project,  # noqa: E402
                           theme_style, wedding_video)


def main():
    assert is_disk('https://disk.yandex.ru/i/AbCdEf123456')
    assert is_disk('https://yadi.sk/d/AbCdEf123456?path=%2Fa.mp4')
    assert not is_disk('https://disk.yandex.ru/client/disk') and not is_disk('https://example.com/i/AbCdEf123456')
    assert disk_proxy('https://yadi.sk/i/AbCdEf123456') == '/.netlify/functions/yandex?url=https%3A%2F%2Fyadi.sk%2Fi%2FAbCdEf123456'

    data = normalize_content({'settings': {'hiddenPages': ['singer-clips', 'music', 'love-story'],
                                           'backgrounds': {'wall-singer-clips': 'a', 'singer-clips': 'b'},
                                           'copy': {'menu': {'singer-clips': {'az': 'X', 'ru': 'Y'}}}},
                              'projects': [{'section': 'singer-clips'}]})
    assert data['projects'][0]['section'] == 'music'
    assert data['settings']['hiddenPages'] == ['music', 'love-story']
    assert data['settings']['backgrounds'] == {'wall-music': 'a', 'music': 'b'}
    assert data['settings']['copy']['menu'] == {'music': {'az': 'X', 'ru': 'Y'}}
    assert data['gallery'] == []

    untitled = set()
    text = {'az': 'Ad', 'ru': 'Имя'}
    item = {'id': 'x', 'platform': 'youtube', 'title': text, 'description': text, 'category': text, 'hideInfo': True}
    hidden = public_project(item, untitled)
    assert hidden['textMode'] == 'none' and hidden['description'] == {'az': '', 'ru': ''} and 'x' in untitled
    assert public_project({**item, 'hideInfo': False, 'title': {'az': '', 'ru': 'Имя'}}, set())['title'] == {'az': 'Имя', 'ru': 'Имя'}
    assert public_project({**item, 'platform': 'image'}, set()) is not None

    assert wedding_video({'platform': 'youtube', 'url': 'https://youtu.be/abc'})
    assert not wedding_video({'platform': 'image', 'url': 'https://example.com/a'})
    assert not wedding_video({'platform': 'instagram', 'url': 'https://www.instagram.com/p/abc/'})
    assert not wedding_video({'platform': 'tiktok', 'url': 'https://www.tiktok.com/@a/photo/123'})

    assert theme_style({'accentColor': '#ABCDEF', 'backgroundColor': 'red'}).startswith('--gold:#ABCDEF;')
    assert '--bg' not in theme_style({'backgroundColor': 'red;x:1'}) and theme_style({}) == ''
    assert motion({'entranceMotion': 'slide'}) == 'slide' and motion({'entranceMotion': 'spin'}) == '' and motion({}) == ''

    card = photo_card({'id': 'p1', 'image': 'https://x.test/a.jpg', 'title': {'az': '<b>', 'ru': ''},
                       'description': {'az': '', 'ru': ''}, 'watermark': True}, 'az', lambda s: s,
                      lambda o, l: o.get(l) or o.get('az', ''), 0)
    assert '&lt;b&gt;' in card and '<b>' not in card and 'stamp18' in card and 'loading="eager"' in card
    print('PASS site_features unit checks')


if __name__ == '__main__':
    main()
