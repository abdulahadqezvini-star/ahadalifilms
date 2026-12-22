"""AhadAliFilms Pro Edit təqdimat səhifəsi (AZ / RU / EN).
Video, yükləmə linki və görünüş Studio Admin → «Proqram» bölməsindən idarə olunur (settings.software).
Mətndə yalnız proqramın bu gün etdiyi işlər yazılır."""
from html import escape
from urllib.parse import quote
from site_features import is_disk, disk_proxy

# Standart izah videosu (altyazı və afişa bu videoya aiddir). js/studio-content.mjs-dəki SOFTWARE_VIDEO ilə eyni olmalıdır.
DEFAULT_VIDEO = 'https://disk.yandex.ru/i/83hyZDQtqzwSyg'
NAV = {'az': 'Proqram', 'ru': 'Программа', 'en': 'App'}
TITLE = 'AhadAliFilms Pro Edit'
DESC = {
    'az': 'Toy videoqrafları üçün çoxkameralı sinxronizasiya proqramı: yer kameraları, master səs və dron klipləri bir zaman xəttində, Premiere-yə ixrac.',
    'ru': 'Программа синхронизации нескольких камер для свадебных видеографов: наземные камеры, мастер-звук и клипы с дрона на одной шкале, экспорт в Premiere.',
    'en': 'Multicam sync app for wedding videographers: ground cameras, master audio and drone clips on one timeline, with export to Premiere.',
}

TEXT = {
'az': dict(
    kicker='Proqram təminatı',
    lead='Toy çəkilişinin bütün kameralarını, master səsi və dron kliplərini bir zaman xəttinə yığan Windows proqramı. Siz yoxlayırsınız və montaja keçirsiniz.',
    ask='WhatsApp-da soruşun', watch='İzah videosu', download='Proqramı yüklə',
    meta='Windows 10 / 11, 64 bit · Yerli sinxronizasiya internetsiz işləyir · AZ, TR, EN, RU',
    hello='Salam, AhadAliFilms Pro Edit proqramı ilə maraqlanıram.',
    real='Proqramın real ekranı, süni nümunə fayllarla.',
    alt_timeline='Pro Edit zaman xətti: üç yer kamerası, iki dron klipi və master səs; bir dron klipi yoxlama üçün narıncı rəngdədir',
    problem_h='Toydan sonra ən yorucu iş',
    problem='İki-üç yer kamerası, ayrıca səs yazıcısı və səssiz dron. Hər faylın saatı fərqli ola bilər, dronun isə səsi yoxdur. Montaja başlamazdan əvvəl hamısını əl ilə düzmək lazım gəlir. Pro Edit ilkin düzülüşü özü hazırlayır.',
    video_h='Qısa izah videosu', video_note='', video_open='Videonu aç', video_disk='Videonu Yandex Disk-də aç',
    features_h='Proqram nə edir',
    features=(('Ağıllı idxal', 'Kamera kartlarını, telefonun orijinal MOV/MP4 fayllarını və master səs yazısını hissə-hissə atın. Proqram kamera modelini tanımağa çalışır və klipləri kanallara ayırır.'),
        ('Səsə görə sinxron', 'Yer kameraları master səs yazısı ilə ortaq səsə görə zaman xəttinə düzülür.'),
        ('Dron klipləri', 'Dronda səs yoxdur: proqram DJI SRT vaxt məlumatından, ortaq işıq və hərəkət anlarından istifadə edir. Əmin olmadığı klipləri SYNC REVIEW kimi ayırır.'),
        ('Correct Drift', 'Uzun çəkilişdə yaranan saat sürüşməsi üçün düzəldilmiş yeni WAV faylı yaradır. Orijinal yazı yerində qalır.'),
        ('Master Level', 'Master səsin səviyyəsi tənzimlənmiş ayrıca nüsxəsini hazırlayır.'),
        ('Danışıq və musiqi xəritəsi', 'Master yazıda danışıq və musiqi hissələrini göstərir, CSV kimi də ixrac olunur.'),
        ('Boşluq doldurma', 'Dəqiq yeri tapılmayan klipləri təxmini sıra ilə göstərir: ORANGE təxmin, AMBER zəif uyğunluq deməkdir.'),
        ('Layihəni itirməmək', '.aafproject faylı, avtomatik nüsxələr, fasilə və son sinxronizasiya mərhələsindən bərpa.')),
    screens_h='Proqramın içindən',
    screens=(('ekran-idxal', 921, 1584, 'Ağıllı idxal', 'Faylları və qovluqları bura atırsınız, hamısı hazır olanda «Başla».'),
        ('ekran-kartlar', 766, 1280, 'Kartlar', 'Hər kamera öz sırasında, klipin vaxtı və vəziyyəti yanında.')),
    screens_note='Real ekranlar. Fayllar, vaxtlar və faizlər nümunə üçündür, müştəri çəkilişi deyil.',
    benefits_h='Videoqrafa faydası',
    benefits=(('Daha az əl işi.', 'Zaman xəttini sıfırdan düzmək əvəzinə hazır düzülüşü yoxlayırsınız.'),
        ('Şübhəli yer görünür.', 'Proqram əmin olmadığı klipi ayrıca işarələyir.'),
        ('Öz montaj proqramınız.', 'Nəticə Premiere və ya Resolve üçün XML kimi çıxır.'),
        ('Fayllar sizdə qalır.', 'Sinxronizasiya kompüterinizdə gedir, hesab tələb olunmur, mənbə faylları silinmir.'),
        ('Toy çəkilişindən doğulub.', 'Proqram real toy montajının ehtiyacları üçün hazırlanır.')),
    steps_h='Addım-addım',
    steps=(('Faylları əlavə edin', '«Ağıllı idxal»a kamera, telefon, dron və master səs fayllarını atın. Sony M01.XML və DJI SRT fayllarını videonun yanında saxlayın.'),
        ('«Başla» düyməsini basın', 'Fayllar kanallara yığılır və yer kameraları səsə görə sinxronlaşdırılır.'),
        ('Dron mərhələsi', 'Sürətli, Balanslı, Peşəkar və ya Dərin rejimi seçin. Dron mərhələsinin vaxt həddi rejimə görə 5, 10, 15 və ya 30 dəqiqədir.'),
        ('Yoxlayın', 'SYNC REVIEW kliplərində ortaq anı gözlə tutun, lazım olsa vaxtı əl ilə düzəldin.'),
        ('İxrac edin', 'Premiere XML, Premiere multicam, Resolve XML və ya CSV hesabatı. Premiere üçün ayrıca panel də var.')),
    honest_h='Açıq deyirik',
    honest='Proqram hələ təkmilləşdirilir. Dron kliplərinin sinxronu hər zaman dəqiq alınmır: bəzi kliplər yoxlama tələb edir, bəziləri yanlış yerə düşə bilər. Montaja başlamazdan əvvəl bütün dron kliplərinə baxın. Dəyişən kadr sürətli telefon videosunda klipin sonunu da yoxlayın.',
    cta_h='Maraqlanırsınız?', cta='Sualınızı yazın, proqramın indiki imkanlarını danışaq.', cta_btn='WhatsApp-da yazın'),
'ru': dict(
    kicker='Программное обеспечение',
    lead='Программа для Windows, которая собирает все камеры свадебной съёмки, мастер-звук и клипы с дрона на одной временной шкале. Вы проверяете и переходите к монтажу.',
    ask='Спросить в WhatsApp', watch='Видео о программе', download='Скачать программу',
    meta='Windows 10 / 11, 64 бит · Локальная синхронизация работает без интернета · AZ, TR, EN, RU',
    hello='Здравствуйте, меня интересует программа AhadAliFilms Pro Edit.',
    real='Настоящий экран программы с искусственными примерами файлов.',
    alt_timeline='Шкала времени Pro Edit: три наземные камеры, два клипа с дрона и мастер-звук; один клип с дрона выделен оранжевым для проверки',
    problem_h='Самая утомительная работа после свадьбы',
    problem='Две-три наземные камеры, отдельный рекордер и дрон без звука. Часы на каждом устройстве могут отличаться, а у дрона нет звука. Перед монтажом всё приходится раскладывать вручную. Pro Edit сам готовит первичную раскладку.',
    video_h='Короткое видео о программе', video_note='Озвучка и титры на азербайджанском языке.', video_open='Открыть видео', video_disk='Открыть видео на Яндекс Диске',
    features_h='Что делает программа',
    features=(('Умный импорт', 'Добавляйте карты камер, исходные MOV/MP4 с телефона и мастер-запись частями. Программа старается распознать модель камеры и распределяет клипы по каналам.'),
        ('Синхронизация по звуку', 'Наземные камеры выстраиваются по общему звуку с мастер-записью.'),
        ('Клипы с дрона', 'У дрона нет звука: программа использует время из DJI SRT и общие моменты света и движения. Сомнительные клипы отмечаются как SYNC REVIEW.'),
        ('Correct Drift', 'Создаёт новый исправленный WAV при расхождении часов на длинной съёмке. Оригинал остаётся.'),
        ('Master Level', 'Готовит отдельную копию мастер-звука с выровненным уровнем.'),
        ('Карта речи и музыки', 'Показывает участки речи и музыки в мастер-записи, экспортируется в CSV.'),
        ('Заполнение промежутков', 'Клипы без точного места расставляет по примерному порядку: ORANGE означает предположение, AMBER слабое совпадение.'),
        ('Проект не теряется', 'Файл .aafproject, автокопии, пауза и восстановление с последнего этапа.')),
    screens_h='Программа изнутри',
    screens=(('ekran-idxal', 921, 1584, 'Умный импорт', 'Перетащите файлы и папки, когда всё готово, нажмите «Начать».'),
        ('ekran-kartlar', 766, 1280, 'Карточки', 'Каждая камера в своей строке, рядом время и состояние клипа.')),
    screens_note='Настоящие экраны. Файлы, время и проценты приведены для примера, это не съёмка клиента.',
    benefits_h='Польза для видеографа',
    benefits=(('Меньше ручной работы.', 'Вы проверяете готовую раскладку вместо того, чтобы собирать её с нуля.'),
        ('Сомнительные места видны.', 'Клип, в котором программа не уверена, отмечается отдельно.'),
        ('Ваш монтажный редактор.', 'Результат выгружается в XML для Premiere или Resolve.'),
        ('Файлы остаются у вас.', 'Синхронизация идёт на вашем компьютере, учётная запись не нужна, исходники не удаляются.'),
        ('Родом из свадебной съёмки.', 'Программа создаётся под задачи реального свадебного монтажа.')),
    steps_h='Шаг за шагом',
    steps=(('Добавьте файлы', 'Перетащите в «Умный импорт» файлы камер, телефона, дрона и мастер-звук. Храните Sony M01.XML и DJI SRT рядом с видео.'),
        ('Нажмите «Начать»', 'Файлы распределяются по каналам, наземные камеры синхронизируются по звуку.'),
        ('Этап дрона', 'Выберите быстрый, сбалансированный, профессиональный или глубокий режим. Лимит этапа: 5, 10, 15 или 30 минут.'),
        ('Проверьте', 'В клипах SYNC REVIEW найдите общий момент и при необходимости поправьте время вручную.'),
        ('Экспортируйте', 'Premiere XML, Premiere multicam, Resolve XML или отчёт CSV. Для Premiere есть отдельная панель.')),
    honest_h='Говорим честно',
    honest='Программа ещё дорабатывается. Клипы с дрона не всегда синхронизируются точно: часть требует проверки, часть может встать не на место. Перед монтажом просмотрите все клипы с дрона. В телефонном видео с переменной частотой кадров проверьте и конец клипа.',
    cta_h='Интересно?', cta='Напишите вопрос, расскажем о нынешних возможностях программы.', cta_btn='Написать в WhatsApp'),
'en': dict(
    kicker='Software',
    lead='A Windows app that brings every camera from a wedding shoot, the master audio and the drone clips onto one timeline. You check it and start editing.',
    ask='Ask on WhatsApp', watch='Watch the video', download='Download the app',
    meta='Windows 10 / 11, 64-bit · Local sync works offline · AZ, TR, EN, RU',
    hello='Hello, I am interested in AhadAliFilms Pro Edit.',
    real='A real screen of the app, filled with artificial sample files.',
    alt_timeline='Pro Edit timeline: three ground cameras, two drone clips and master audio; one drone clip is orange for review',
    problem_h='The most tiring job after a wedding',
    problem='Two or three ground cameras, a separate audio recorder and a silent drone. Each device clock may differ, and the drone has no sound. Everything has to be lined up by hand before editing. Pro Edit prepares the first layout for you.',
    video_h='Short explainer video', video_note='Voice-over and captions are in Azerbaijani.', video_open='Open the video', video_disk='Open the video on Yandex Disk',
    features_h='What the app does',
    features=(('Smart import', 'Add camera cards, original phone MOV/MP4 files and the master recording in batches. The app tries to recognise the camera model and sorts clips into channels.'),
        ('Audio sync', 'Ground cameras are placed using the sound they share with the master recording.'),
        ('Drone clips', 'Drones record no sound: the app uses DJI SRT time data and shared light and motion events. Clips it is not sure about are marked SYNC REVIEW.'),
        ('Correct Drift', 'Writes a new corrected WAV for clock drift on long recordings. The original stays.'),
        ('Master Level', 'Makes a separate copy of the master audio with an adjusted level.'),
        ('Speech and music map', 'Shows speech and music sections of the master recording, with CSV export.'),
        ('Gap fill', 'Places clips without an exact position in an estimated order: ORANGE is an estimate, AMBER a weak match.'),
        ('Your project is kept', '.aafproject file, automatic copies, pause and recovery from the last sync stage.')),
    screens_h='Inside the app',
    screens=(('ekran-idxal', 921, 1584, 'Smart import', 'Drop files and folders in, then press Start when everything is ready.'),
        ('ekran-kartlar', 766, 1280, 'Cards', 'Each camera on its own row, with clip time and status.')),
    screens_note='Real screens. Files, times and percentages are samples, not client footage.',
    benefits_h='Why it helps a videographer',
    benefits=(('Less manual work.', 'You check a ready layout instead of building the timeline from scratch.'),
        ('Doubtful spots are visible.', 'A clip the app is not sure about is marked separately.'),
        ('Keep your editor.', 'The result comes out as XML for Premiere or Resolve.'),
        ('Files stay with you.', 'Sync runs on your computer, no account is needed, source files are not deleted.'),
        ('Born on wedding shoots.', 'The app is built around the needs of real wedding editing.')),
    steps_h='Step by step',
    steps=(('Add your files', 'Drop camera, phone, drone and master audio files into Smart import. Keep Sony M01.XML and DJI SRT files next to the video.'),
        ('Press Start', 'Files are sorted into channels and ground cameras are synced by sound.'),
        ('Drone stage', 'Choose Fast, Balanced, Professional or Deep. The drone stage limit is 5, 10, 15 or 30 minutes.'),
        ('Check', 'In SYNC REVIEW clips find a shared moment and set the time by hand if needed.'),
        ('Export', 'Premiere XML, Premiere multicam, Resolve XML or a CSV report. There is also a Premiere panel.')),
    honest_h='To be clear',
    honest='The app is still being improved. Drone clips are not always synced exactly: some need review and some may land in the wrong place. Watch every drone clip before editing. For variable frame rate phone video, check the end of the clip too.',
    cta_h='Interested?', cta='Send your question and we will tell you what the app can do today.', cta_btn='Write on WhatsApp'),
}


def h(value):
    return escape(str(value), quote=True)


def body(l, prefix, cfg, phone):
    """cfg = settings.software (Studio Admin); phone = saytın əlaqə nömrəsi."""
    T = TEXT[l]
    a = prefix + 'assets/proedit/'
    wa = 'https://wa.me/' + phone.lstrip('+') + '?text=' + quote(T['hello'])

    # Video: admin linki boşdursa, standart Yandex Disk izah videosu.
    video, button_video = '', ''
    if not cfg.get('videoHidden'):
        link = (cfg.get('video') or '').strip() or DEFAULT_VIDEO
        own = link == DEFAULT_VIDEO
        src = disk_proxy(link) if is_disk(link) else link
        extra = (f' poster="{a}proedit-poster.jpg"' if own else '') + (' data-disk' if is_disk(link) else '')
        note = f'<p class="pe-note">{T["video_note"]}</p>' if own and T['video_note'] else ''
        # Pleyer açılmasa da ziyarətçi videoya Disk-dən baxa bilsin.
        direct = (f'<p class="pe-note"><a class="text-link" href="{h(link)}" target="_blank" rel="noopener">{T["video_disk"]}</a></p>'
                  if is_disk(link) else '')
        video = (f'<section class="pe-video" id="video"><h2>{T["video_h"]}</h2>'
                 f'<video controls preload="metadata" playsinline{extra} src="{h(src)}">'
                 f'<a href="{h(src)}">{T["video_open"]}</a></video>{direct}{note}</section>')
        button_video = f'<a class="btn btn-outline" href="#video">{T["watch"]}</a>'

    download = (cfg.get('download') or '').strip()
    button_download = ''
    if download and not cfg.get('downloadHidden'):
        labels = cfg.get('downloadLabel') or {}
        text = (labels.get(l) or '').strip() or T['download']
        button_download = f'<a class="btn btn-gold pe-download" href="{h(download)}" target="_blank" rel="noopener">{h(text)}</a>'
    ask_style = 'btn-outline' if button_download else 'btn-gold'

    features = ''.join(f'<li><h3>{x}</h3><p>{y}</p></li>' for x, y in T['features'])
    screens = ''.join(
        f'<figure><a href="{a}{f}.webp"><img loading="lazy" src="{a}{f}.webp" width="{w}" height="{hh}" alt="{h(x)}"></a>'
        f'<figcaption><strong>{x}.</strong> {y}</figcaption></figure>' for f, hh, w, x, y in T['screens'])
    benefits = ''.join(f'<li><strong>{x}</strong> {y}</li>' for x, y in T['benefits'])
    steps = ''.join(f'<li><span>{i}</span><div><h3>{x}</h3><p>{y}</p></div></li>' for i, (x, y) in enumerate(T['steps'], 1))
    return f'''<div class="pe">
<section class="wrap pe-hero">
<div class="pe-hero-text">
<p class="pe-kicker">{T['kicker']}</p>
<h1>AhadAliFilms Pro Edit</h1>
<p class="pe-lead">{T['lead']}</p>
<p class="pe-actions">{button_download}<a class="btn {ask_style}" href="{wa}">{T['ask']}</a>{button_video}</p>
<p class="pe-meta">{T['meta']}</p>
</div>
<figure class="pe-shot"><a href="{a}ekran-zaman-xetti.webp"><img src="{a}ekran-zaman-xetti.webp" width="1584" height="921" alt="{h(T['alt_timeline'])}"></a><figcaption>{T['real']}</figcaption></figure>
</section>
<div class="wrap">
<section class="pe-problem"><h2>{T['problem_h']}</h2><p>{T['problem']}</p></section>
{video}
<section><h2>{T['features_h']}</h2><ul class="pe-features">{features}</ul></section>
<section><h2>{T['screens_h']}</h2><div class="pe-screens">{screens}</div><p class="pe-note">{T['screens_note']}</p></section>
<section><h2>{T['benefits_h']}</h2><ul class="pe-benefits">{benefits}</ul></section>
<section><h2>{T['steps_h']}</h2><ol class="pe-steps">{steps}</ol></section>
<section class="pe-honest"><h2>{T['honest_h']}</h2><p>{T['honest']}</p></section>
<section class="pe-cta"><h2>{T['cta_h']}</h2><p>{T['cta']}</p><p><a class="btn btn-gold" href="{wa}">{T['cta_btn']}</a></p></section>
</div></div>'''
