"""AhadAliFilms Pro Edit təqdimat səhifəsi (AZ / RU / EN).
Video, yükləmə linki və görünüş Studio Admin → «Proqram» bölməsindən idarə olunur (settings.software).
Mətndə yalnız proqramın bu gün etdiyi işlər yazılır."""
import re
from html import escape
from urllib.parse import quote
from site_features import is_disk, disk_proxy

# Standart izah videosu (altyazı və afişa bu videoya aiddir). js/studio-content.mjs-dəki SOFTWARE_VIDEO ilə eyni olmalıdır.
DEFAULT_VIDEO = 'https://disk.yandex.com.tr/i/ihUDg0TIWNStdQ'
DEFAULT_VIDEO_TALL = 'https://disk.yandex.com.tr/i/sm_E5EgwbgGsBQ'
# Proqramın son quraşdırma faylı (Studio Admin-dəki link boş olanda).
DEFAULT_DOWNLOAD = 'https://disk.yandex.com.tr/d/-9IjzcBb1jW9TA'
# Studio Admin-dəki boş sahələr üçün. js/studio-content.mjs-dəki SOFTWARE_DEFAULTS ilə eyni olmalıdır.
DEFAULTS = {'version': 'V1.3', 'trialPrice': 10, 'price': 35, 'laterPrice': 55}
DEAL = {
    'az': dict(badge='İlk qoşulanlar üçün qiymət', later='Sonra', note='Bu qiymət ilk qoşulanlar üçündür, sonra qiymət artacaq.', news='Yeniliklər'),
    'ru': dict(badge='Цена для первых', later='Потом', note='Эта цена для первых покупателей, позже она вырастет.', news='Что нового'),
    'en': dict(badge='Early-bird price', later='Later', note='This price is for the first buyers; it will go up later.', news="What's new"),
}
# Studio Admin-də «Yeniliklər» boş olanda göstərilən mətn (hər sətir bir bənd).
DEFAULT_NEWS = {
    'az': 'PTS (canlı yayın) yazısı əlavə etmək olur: o, dron kliplərinin yerini yoxlamağa kömək edir.\nWindows 11-də AC-3 səsli AVCHD (.MTS) faylları və saatı səhv olan səsyazanlar üçün düzəlişlər.',
    'ru': 'Можно добавить запись ПТС (эфира): она помогает проверить место клипов дрона.\nИсправления для файлов AVCHD (.MTS) со звуком AC-3 в Windows 11 и для рекордеров с неверными часами.',
    'en': 'You can add the live mix (PTS) recording: it helps confirm where drone clips belong.\nFixes for AVCHD (.MTS) files with AC-3 audio on Windows 11 and for recorders with a wrong clock.',
}
# Hazır mətnlərdəki standart qiymətlər (10 = sınaq, 35 = tam versiya).
PRICE_IN_TEXT = re.compile(r'(?<![\d.,])(?:10|35)(?= (?:₼|AZN))')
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
    lead='Toydan qayıtdınız, kartlar dolu. Faylları atın, «Başla» basın: Pro Edit bütün kameraları səsə görə bir zaman xəttinə düzür və Premiere üçün hazır şəkildə təqdim edir. Səssiz dron kadrlarının yerini də tapır (bu funksiya sınaq mərhələsindədir).',
    ask='WhatsApp-da soruşun', watch='İzah videosu', download='Proqramı yüklə',
    meta='Windows 10 / 11, 64 bit · 5 günlük pulsuz test · Tam versiya 35 ₼ · Aktivasiya kodu ilə · AZ, TR, EN, RU',
    hello='Salam, AhadAliFilms Pro Edit proqramı ilə maraqlanıram.',
    real='Proqramın real ekranı, süni nümunə fayllarla.',
    alt_timeline='Pro Edit zaman xətti: üç yer kamerası, iki dron klipi və master səs; bir dron klipi yoxlama üçün narıncı rəngdədir',
    problem_h='Toydan sonra ən yorucu iş',
    problem='İki-üç yer kamerası, telefon, ayrıca səs yazıcısı və səssiz dron. Montaja başlamazdan əvvəl hamısını əl ilə düzmək saatlar aparır. Pro Edit bu ilkin düzülüşü sizin yerinizə hazırlayır, siz isə yoxlayıb montaja keçirsiniz.',
    video_h='Qısa izah videosu', video_note='', video_open='Videonu aç', video_disk='Videonu Yandex Disk-də aç',
    features_h='Proqram nə edir',
    features=(('Ağıllı idxal', 'Kamera kartlarını, telefonun orijinal MOV/MP4 fayllarını və master səs yazısını hissə-hissə atın. Proqram kamera modelini tanımağa çalışır və klipləri kanallara ayırır. Səs faylı səhvən kamera kanalına atılsa, master səsə yönləndirilir.'),
        ('Səsə görə sinxron', 'Yer kameraları master səs yazısı ilə ortaq səsə görə zaman xəttinə düzülür.'),
        ('Səssiz dron sinxronu', 'Dronda səs yoxdur, amma Pro Edit çəkiliş vaxtına, ortaq işıq və hərəkət anlarına baxıb dron kadrının yerini tapır və zaman xəttinə qoyur. Funksiya sınaq mərhələsindədir: əmin olmadığı klipi SYNC REVIEW kimi sizə göstərir.'),
        ('PTS (canlı yayın) yazısı', 'Zalın canlı yayın (reji) yazısı varsa, «PTS video əlavə et» ilə verin: proqram dron klipinin yerini onunla da yoxlayır və kifayət qədər təsdiqlənmiş dron klipi varsa və kadrlar ciddi yoxlamadan keçirsə, onu yaşıl edir. PTS yoxdursa, sinxron əvvəlki qayda ilə gedir.'),
        ('4K və telefon videoları', 'Müasir kameraların 4K çəkilişləri və telefonun orijinal videoları ilə işləyir. Sinxron səsə görə gedir. Öz sınağımızda PluralEyes 4K kliplərimizi sinxron edə bilmədi, Pro Edit edir.'),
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
        ('Videolar sizdə qalır.', 'Sinxronizasiya sizin kompüterinizdə gedir, video və səs faylları heç yerə göndərilmir və silinmir.'),
        ('Toy çəkilişindən doğulub.', 'Proqram real toy montajının ehtiyacları üçün hazırlanır.')),
    steps_h='Addım-addım',
    steps=(('Faylları əlavə edin', '«Ağıllı idxal»a kamera, telefon, dron və master səs fayllarını atın. Sony M01.XML və DJI SRT fayllarını videonun yanında saxlayın.'),
        ('«Başla» düyməsini basın', 'Fayllar kanallara yığılır və yer kameraları səsə görə sinxronlaşdırılır.'),
        ('Dron mərhələsi', 'Sürətli, Balanslı, Peşəkar və ya Dərin rejimi seçin. Dron mərhələsinin vaxt həddi rejimə görə 5, 10, 15 və ya 30 dəqiqədir.'),
        ('Yoxlayın', 'SYNC REVIEW kliplərində ortaq anı gözlə tutun, lazım olsa vaxtı əl ilə düzəldin.'),
        ('İxrac edin', 'Premiere XML, Premiere multicam, Resolve XML və ya CSV hesabatı. Premiere üçün ayrıca panel də var.')),
    srt=('Vacib qeyd: dronun SRT fayllarını silməyin.','Toy çəkilişindən sonra dronun SRT fayllarını videolarla bir yerdə, eyni qovluqda saxlayın. Proqram onlardakı çəkiliş vaxtından istifadə edir, bu da səssiz dron kadrlarını tapıb sinxron etməkdə nəticəni yaxşılaşdırır. SRT yazılması üçün çəkilişdən əvvəl dronda video subtitrlərini («Video Subtitles») açın.'),
    honest_h='Açıq deyirik',
    honest='Dron sinxronizasiyası proqramda işləyir, amma sınaq mərhələsindədir: bəzi klipləri tapmaya, səhv yerə qoya bilər. Montajdan əvvəl bütün dron kliplərinə baxın. Quraşdırma zamanı bunu yazılı razılaşmada qəbul edirsiniz, ödəniş yalnız bundan sonra edilir.',
    pay_h='Nəyə pul ödəyirsiniz', pay_lead='Təkcə səs sinxronu deyil. Toy montajına hazırlığın hamısı bir proqramda:', pay=(
        ('Xam faylları birbaşa atırsınız.', 'Əvvəlcə montaj proqramında layihə yığıb XML ixrac etmək lazım deyil.'),
        ('Ağıllı idxal.', 'Hamısını bir yerə atın, proqram kameraları özü ayırır.'),
        ('Qovluğu kameraya sürükləyin.', 'İstəsəniz, Kamera 1, Kamera 2 qovluqlarını birbaşa öz kanalına atın.'),
        ('«Kanalı dəyiş» və «Klipi yoxla».', 'Səhv kanala düşən klipi köçürün, şübhəli klipə proqramın içində baxın.'),
        ('Səs balansı.', 'Master səsin səviyyəsi tənzimlənmiş ayrıca nüsxəsi.'),
        ('Danışıq və musiqi xəritəsi.', 'Master yazıda harada danışılır, harada musiqi çalınır.'),
        ('Uzun çəkilişdə sürüşmə düzəlişi.', 'Düzəldilmiş yeni səs faylı, orijinal toxunulmaz qalır.'),
        ('Səssiz dron sinxronu.', 'Proqramda işləyir, sınaq mərhələsindədir.'),
        ('Premiere Pro və DaVinci Resolve.', 'Hazır sinxron material XML kimi çıxır, Premiere üçün ayrıca panel var.')),
    price_h='Paketlər', plans=(('5 günlük pulsuz test', '0 ₼', 'Proqramın bütün imkanlarından 5 gün tam istifadə edin. Ödəniş, kart və kod tələb olunmur.', '5 günlük pulsuz test'), ('Tam versiya', '35 ₼', 'Müddətsiz istifadə, bir kompüter üçün. Sonrakı yeniləmələr pulsuzdur.', 'tam versiya')), vip=('Vacib:', 'İndi tam versiyanı (35 ₼) alanlar sonrakı bütün yeniləmələri pulsuz alır. Yeni özəlliklər gəldikcə yeni alıcılar üçün qiymət artacaq, sizdən əlavə ödəniş istənilmir.'), bugs=('Xəta hesabatları.', 'Proqramda xəta baş verəndə avtomatik qeyd olunur və internet olanda kamera və dron modeli, video formatı və kompüterin əsas parametrləri ilə birlikdə bizə göndərilir ki, yeniləmələrdə düzəldək. Video və səs fayllarınız göndərilmir.'), buy='WhatsApp-da kod alın', want='Salam, AhadAliFilms Pro Edit üçün aktivasiya kodu almaq istəyirəm: ',
    act_h='Aktivasiya kodu necə alınır', acts=(('Yükləyin və quraşdırın', 'Dili seçin, razılaşmanı oxuyub qəbul edin.'), ('WhatsApp-da yazın', 'Paketi seçin. Ödənişdən sonra sizə kod göndərilir.'), ('Kodu daxil edin', 'Adınızı, telefonunuzu və kodu yazıb «Aktivləşdir» basın. İnternet lazımdır.')), act_note='Bir kod yalnız bir kompüterdə işləyir. Montaj üçün Adobe Premiere Pro və ya DaVinci Resolve lazımdır (proqrama daxil deyil).',
    cta_h='Maraqlanırsınız?', cta='Sualınızı yazın, proqramın indiki imkanlarını danışaq.', cta_btn='WhatsApp-da yazın'),
'ru': dict(
    kicker='Программное обеспечение',
    lead='Вернулись со свадьбы, карты заполнены. Добавьте файлы и нажмите «Начать»: Pro Edit выстроит все камеры по звуку на одной шкале и подготовит таймлайн для Premiere. Он находит место и немым кадрам с дрона (эта функция в стадии тестирования).',
    ask='Спросить в WhatsApp', watch='Видео о программе', download='Скачать программу',
    meta='Windows 10 / 11, 64 бит · Бесплатный тест 5 дней · Полная версия 35 ₼ · Нужен код активации · AZ, TR, EN, RU',
    hello='Здравствуйте, меня интересует программа AhadAliFilms Pro Edit.',
    real='Настоящий экран программы с искусственными примерами файлов.',
    alt_timeline='Шкала времени Pro Edit: три наземные камеры, два клипа с дрона и мастер-звук; один клип с дрона выделен оранжевым для проверки',
    problem_h='Самая утомительная работа после свадьбы',
    problem='Две-три наземные камеры, телефон, отдельный рекордер и дрон без звука. На ручную раскладку всего этого перед монтажом уходят часы. Pro Edit готовит эту раскладку за вас, вы проверяете и монтируете.',
    video_h='Короткое видео о программе', video_note='Озвучка и титры на азербайджанском языке.', video_open='Открыть видео', video_disk='Открыть видео на Яндекс Диске',
    features_h='Что делает программа',
    features=(('Умный импорт', 'Добавляйте карты камер, исходные MOV/MP4 с телефона и мастер-запись частями. Программа старается распознать модель камеры и распределяет клипы по каналам. Звуковой файл, случайно брошенный на канал камеры, переносится в мастер-звук.'),
        ('Синхронизация по звуку', 'Наземные камеры выстраиваются по общему звуку с мастер-записью.'),
        ('Синхронизация немого дрона', 'У дрона нет звука, но Pro Edit по времени съёмки и общим моментам света и движения находит место кадра и ставит его на шкалу. Функция в стадии тестирования: сомнительные клипы помечаются SYNC REVIEW.'),
        ('Запись ПТС (эфира)', 'Если есть запись прямого эфира из зала, добавьте её кнопкой «Добавить запись ПТС (эфира)»: программа проверяет место клипа дрона и по ней и делает клип зелёным, если подтверждённых клипов дрона достаточно и кадры прошли строгую проверку. Без ПТС синхронизация идёт как раньше.'),
        ('4K и видео с телефона', 'Работает с 4K современных камер и с оригинальными видео телефона. Синхронизация идёт по звуку. В нашей проверке PluralEyes не смог синхронизировать наши 4K-клипы, а Pro Edit это делает.'),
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
        ('Видео остаются у вас.', 'Синхронизация идёт на вашем компьютере, видео и звук никуда не отправляются и не удаляются.'),
        ('Родом из свадебной съёмки.', 'Программа создаётся под задачи реального свадебного монтажа.')),
    steps_h='Шаг за шагом',
    steps=(('Добавьте файлы', 'Перетащите в «Умный импорт» файлы камер, телефона, дрона и мастер-звук. Храните Sony M01.XML и DJI SRT рядом с видео.'),
        ('Нажмите «Начать»', 'Файлы распределяются по каналам, наземные камеры синхронизируются по звуку.'),
        ('Этап дрона', 'Выберите быстрый, сбалансированный, профессиональный или глубокий режим. Лимит этапа: 5, 10, 15 или 30 минут.'),
        ('Проверьте', 'В клипах SYNC REVIEW найдите общий момент и при необходимости поправьте время вручную.'),
        ('Экспортируйте', 'Premiere XML, Premiere multicam, Resolve XML или отчёт CSV. Для Premiere есть отдельная панель.')),
    srt=('Важно: не удаляйте SRT-файлы дрона.','После свадебной съёмки храните SRT-файлы дрона рядом с видео, в той же папке. Программа берёт из них время съёмки, и это помогает точнее находить и синхронизировать кадры без звука. Чтобы SRT записывались, перед съёмкой включите на дроне видеосубтитры («Video Subtitles»).'),
    honest_h='Говорим честно',
    honest='Синхронизация дрона в программе работает, но находится в стадии тестирования: часть клипов может не найтись или встать не на место. Перед монтажом просмотрите все клипы с дрона. При установке вы принимаете это в письменном соглашении, оплата только после этого.',
    pay_h='За что вы платите', pay_lead='Это не только синхронизация по звуку. Вся подготовка свадебного монтажа в одной программе:', pay=(
        ('Исходные файлы напрямую.', 'Не нужно сначала собирать проект в редакторе и выгружать XML.'),
        ('Умный импорт.', 'Добавьте всё сразу, программа сама распределит камеры.'),
        ('Папка сразу на камеру.', 'При желании перетащите папки Камера 1, Камера 2 прямо на свои каналы.'),
        ('«Сменить канал» и «Проверить клип».', 'Перенесите клип на нужный канал, посмотрите сомнительный прямо в программе.'),
        ('Баланс звука.', 'Отдельная копия мастер-звука с выровненным уровнем.'),
        ('Карта речи и музыки.', 'Где в мастер-записи говорят, а где играет музыка.'),
        ('Коррекция расхождения.', 'Новый исправленный звуковой файл для длинных съёмок, оригинал не меняется.'),
        ('Синхронизация немого дрона.', 'Работает в программе, в стадии тестирования.'),
        ('Premiere Pro и DaVinci Resolve.', 'Готовый синхронный материал в XML, для Premiere есть панель.')),
    price_h='Тарифы', plans=(('Бесплатный тест 5 дней', '0 ₼', 'Все возможности программы на 5 дней. Без оплаты, карты и кода.', 'бесплатный тест 5 дней'), ('Полная версия', '35 ₼', 'Без срока, на один компьютер. Будущие обновления бесплатны.', 'полная версия')), vip=('Важно:', 'Кто покупает полную версию (35 ₼) сейчас, получает все будущие обновления бесплатно. С появлением новых функций цена для новых покупателей вырастет, вам доплачивать не нужно.'), bugs=('Отчёты об ошибках.', 'Ошибки программы записываются автоматически и при наличии интернета отправляются нам вместе с моделью камеры и дрона, форматом видео и основными параметрами компьютера, чтобы мы исправили их в обновлениях. Ваши видео и звук не отправляются.'), buy='Получить код в WhatsApp', want='Здравствуйте, хочу получить код активации AhadAliFilms Pro Edit: ',
    act_h='Как получить код активации', acts=(('Скачайте и установите', 'Выберите язык, прочитайте и примите соглашение.'), ('Напишите в WhatsApp', 'Выберите тариф. После оплаты вам пришлют код.'), ('Введите код', 'Укажите имя, телефон и код, нажмите «Активировать». Нужен интернет.')), act_note='Один код работает только на одном компьютере. Для монтажа нужен Adobe Premiere Pro или DaVinci Resolve (не входит в программу).',
    cta_h='Интересно?', cta='Напишите вопрос, расскажем о нынешних возможностях программы.', cta_btn='Написать в WhatsApp'),
'en': dict(
    kicker='Software',
    lead='Back from a wedding with full cards. Drop the files in and press Start: Pro Edit lines up every camera by sound on one timeline, ready for Premiere. It also finds the place of silent drone shots (this feature is in testing).',
    ask='Ask on WhatsApp', watch='Watch the video', download='Download the app',
    meta='Windows 10 / 11, 64-bit · Free 5-day test · Full version 35 AZN · Activation code required · AZ, TR, EN, RU',
    hello='Hello, I am interested in AhadAliFilms Pro Edit.',
    real='A real screen of the app, filled with artificial sample files.',
    alt_timeline='Pro Edit timeline: three ground cameras, two drone clips and master audio; one drone clip is orange for review',
    problem_h='The most tiring job after a wedding',
    problem='Two or three ground cameras, a phone, a separate audio recorder and a silent drone. Lining it all up by hand takes hours before you can edit. Pro Edit prepares that first layout, you check it and start editing.',
    video_h='Short explainer video', video_note='Voice-over and captions are in Azerbaijani.', video_open='Open the video', video_disk='Open the video on Yandex Disk',
    features_h='What the app does',
    features=(('Smart import', 'Add camera cards, original phone MOV/MP4 files and the master recording in batches. The app tries to recognise the camera model and sorts clips into channels. An audio file dropped on a camera channel by mistake is moved to master audio.'),
        ('Audio sync', 'Ground cameras are placed using the sound they share with the master recording.'),
        ('Silent drone sync', 'The drone records no sound, yet Pro Edit uses recording time and shared light and motion moments to find the shot and place it on the timeline. The feature is in testing: clips it is not sure about are marked SYNC REVIEW.'),
        ('Live mix (PTS) recording', 'If the venue has a live switched recording, add it with “Add live mix recording”: the app also checks the drone clip against it and can turn it green when enough other drone clips are confirmed and the frames pass a strict check. Without it, sync works as before.'),
        ('4K and phone video', 'Works with 4K from modern cameras and original phone videos. Sync is done by sound. In our own test PluralEyes could not sync our 4K clips; Pro Edit does.'),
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
        ('Your videos stay with you.', 'Sync runs on your computer; video and audio files are not uploaded or deleted.'),
        ('Born on wedding shoots.', 'The app is built around the needs of real wedding editing.')),
    steps_h='Step by step',
    steps=(('Add your files', 'Drop camera, phone, drone and master audio files into Smart import. Keep Sony M01.XML and DJI SRT files next to the video.'),
        ('Press Start', 'Files are sorted into channels and ground cameras are synced by sound.'),
        ('Drone stage', 'Choose Fast, Balanced, Professional or Deep. The drone stage limit is 5, 10, 15 or 30 minutes.'),
        ('Check', 'In SYNC REVIEW clips find a shared moment and set the time by hand if needed.'),
        ('Export', 'Premiere XML, Premiere multicam, Resolve XML or a CSV report. There is also a Premiere panel.')),
    srt=('Important: keep the drone SRT files.','After a wedding shoot, keep the drone SRT files next to the videos, in the same folder. The app uses the recording time in them, which improves finding and syncing silent drone shots. To record SRT files, turn on Video Subtitles on the drone before filming.'),
    honest_h='To be clear',
    honest='Drone synchronisation works in the app but is in testing: some clips may not be found or may land in the wrong place. Watch every drone clip before editing. You accept this in a written agreement during setup, and pay only after that.',
    pay_h='What you pay for', pay_lead='Not just audio sync. All the preparation for a wedding edit in one app:', pay=(
        ('Raw files go straight in.', 'No need to build a project in your editor and export XML first.'),
        ('Smart import.', 'Drop everything at once and the app sorts the cameras.'),
        ('Drag a folder onto a camera.', 'If you like, drop your Camera 1 and Camera 2 folders straight onto their channels.'),
        ('“Change channel” and “Review clip”.', 'Move a clip to the right channel, check a doubtful one inside the app.'),
        ('Audio level.', 'A separate copy of the master audio with a balanced level.'),
        ('Speech and music map.', 'See where the master recording has talking and where it has music.'),
        ('Drift correction.', 'A corrected new audio file for long recordings; the original is untouched.'),
        ('Silent drone sync.', 'Works in the app, still in testing.'),
        ('Premiere Pro and DaVinci Resolve.', 'Synced material comes out as XML, with a panel for Premiere.')),
    price_h='Plans', plans=(('Free 5-day test', '0 AZN', 'Every feature of the app for 5 days. No payment, card or code.', 'free 5-day test'), ('Full version', '35 AZN', 'No time limit, for one computer. Later updates are free.', 'full version')), vip=('Important:', 'Buy the full version (35 AZN) now and you get all later updates free. As new features arrive, the price for new buyers will go up; you pay nothing extra.'), bugs=('Error reports.', 'Errors are recorded automatically and, when you are online, sent to us with basic computer, camera and drone model and video format details so we can fix them in updates. Your video and audio files are not sent.'), buy='Get a code on WhatsApp', want='Hello, I want an activation code for AhadAliFilms Pro Edit: ',
    act_h='How to get an activation code', acts=(('Download and install', 'Choose your language, read and accept the agreement.'), ('Write on WhatsApp', 'Pick a plan. You get your code after payment.'), ('Enter the code', 'Type your name, phone and the code, then press Activate. Internet is required.')), act_note='One code works on one computer only. Editing requires Adobe Premiere Pro or DaVinci Resolve (not included).',
    cta_h='Interested?', cta='Send your question and we will tell you what the app can do today.', cta_btn='Write on WhatsApp'),
}


# The free 5-day test: its own download, set in Studio Admin (a zip or an exe on Yandex Disk or elsewhere).
DEFAULT_TEST = 'https://disk.yandex.com.tr/d/KVPNVOVOX2e4WA'
TEST = {
    'az': ('5 günlük pulsuz testi yüklə', '5 günlük test müddətində proqramın bütün imkanlarından tam istifadə edə bilərsiniz. Yoxlayın və necə işlədiyini özünüz görün. Ödəniş, kart və kod tələb olunmur.'),
    'ru': ('Скачать бесплатный тест на 5 дней', 'В течение 5 дней теста доступны все возможности программы. Попробуйте и убедитесь сами. Оплата, карта и код не нужны.'),
    'en': ('Download the free 5-day test', 'During the 5-day test you can use every feature of the app. Try it and see for yourself. No payment, card or code is needed.'),
}


def h(value):
    return escape(str(value), quote=True)


# «Xidmətlər» kartı, FAQ və sayt axtarışı üçün qısa mətnlər.
SERVICE = {
    'az': ('Proqram təminatı', 'AhadAliFilms Pro Edit: toy çəkilişində kameraları, master səsi və dronu bir zaman xəttinə düzən proqram.'),
    'ru': ('Программное обеспечение', 'AhadAliFilms Pro Edit: программа, которая выстраивает камеры, мастер-звук и дрон свадебной съёмки на одной шкале.'),
    'en': ('Software', 'AhadAliFilms Pro Edit: an app that lines up wedding cameras, master audio and drone on one timeline.'),
}
SERVICE_COVER = 'assets/proedit/ekran-zaman-xetti.webp'
FAQ = {
    'az': (('AhadAliFilms Pro Edit nədir?', 'Toy videoqrafları üçün çoxkameralı sinxronizasiya proqramıdır: kameraları və master səsi bir zaman xəttinə düzür və Premiere Pro və ya DaVinci Resolve üçün XML verir.'),
           ('Proqramı necə almaq olar, qiyməti nə qədərdir?', '5 günlük test pulsuzdur, tam versiya {price} ₼. «Proqram» səhifəsindən yükləyin. Tam versiyanın aktivasiya kodu WhatsApp-dan alınır.'),
           ('Proqram dron kadrlarını sinxron edir?', 'Bəli, amma dron sinxronu sınaq mərhələsindədir. Dronun SRT fayllarını videolarla bir qovluqda saxlayın, silməyin.')),
    'ru': (('Что такое AhadAliFilms Pro Edit?', 'Программа многокамерной синхронизации для свадебных видеографов: выстраивает камеры и мастер-звук на одной шкале и выгружает XML для Premiere Pro или DaVinci Resolve.'),
           ('Как получить программу и сколько она стоит?', 'Тест на 5 дней бесплатный, полная версия {price} ₼. Скачайте на странице «Программа». Код активации полной версии присылают в WhatsApp.'),
           ('Синхронизирует ли программа кадры с дрона?', 'Да, но эта функция в стадии тестирования. Храните SRT-файлы дрона рядом с видео и не удаляйте их.')),
    'en': (('What is AhadAliFilms Pro Edit?', 'A multicam sync app for wedding videographers: it lines up cameras and master audio on one timeline and exports XML for Premiere Pro or DaVinci Resolve.'),
           ('How do I get the app and what does it cost?', 'The 5-day test is free, the full version is {price} AZN. Download it from the App page. The activation code for the full version comes on WhatsApp.'),
           ('Does the app sync drone footage?', 'Yes, but drone sync is still in testing. Keep the drone SRT files next to the videos and do not delete them.')),
}


def faq(lang, cfg):
    trial, price = (cfg.get(k, DEFAULTS[k]) for k in ('trialPrice', 'price'))
    return [(q, a.format(trial=trial, price=price)) for q, a in FAQ[lang]]


def body(l, prefix, cfg, phone):
    """cfg = settings.software (Studio Admin); phone = saytın əlaqə nömrəsi."""
    value = {k: cfg.get(k) if cfg.get(k) not in (None, '') else v for k, v in DEFAULTS.items()}
    # Qiymətlər mətnin içində də keçir: yalnız hazır mətnlərdə dəyişilir, admin yazdıqlarına (yeniliklər, düymə) toxunulmur.
    def priced(text):
        if isinstance(text, tuple):
            return tuple(priced(x) for x in text)
        if not isinstance(text, str):
            return text
        return PRICE_IN_TEXT.sub(lambda m: str(value['trialPrice' if m[0] == '10' else 'price']), text)
    T = {k: priced(v) for k, v in TEXT[l].items()}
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
        # Telefon üçün ayrıca 9:16 video: js/proedit.js ekran dar olanda onu qoyur.
        tall = (cfg.get('videoTall') or '').strip() or (DEFAULT_VIDEO_TALL if own else '')
        if tall == DEFAULT_VIDEO_TALL:
            extra += f' data-tall-poster="{a}proedit-poster-9x16.jpg"'
        if tall:
            extra += f' data-tall="{h(disk_proxy(tall) if is_disk(tall) else tall)}"' + (f' data-tall-link="{h(tall)}"' if is_disk(tall) else '')
        direct = (f'<p class="pe-note pe-on-disk"><a class="text-link" href="{h(link)}" target="_blank" rel="noopener">{T["video_disk"]}</a></p>'
                  if is_disk(link) else '')
        video = (f'<section class="pe-video" id="video"><h2>{T["video_h"]}</h2>'
                 f'<video controls preload="metadata" playsinline{extra} src="{h(src)}">'
                 f'<a href="{h(src)}">{T["video_open"]}</a></video>{direct}{note}</section>')
        button_video = f'<a class="btn btn-outline" href="#video">{T["watch"]}</a>'

    download = (cfg.get('download') or '').strip() or DEFAULT_DOWNLOAD
    if is_disk(download):
        download = disk_proxy(download)  # düymə faylı birbaşa Yandex-dən endirir
    button_download = ''
    if download and not cfg.get('downloadHidden'):
        labels = cfg.get('downloadLabel') or {}
        text = (labels.get(l) or '').strip() or T['download']
        button_download = f'<a class="btn btn-gold pe-download" href="{h(download)}" target="_blank" rel="noopener">{h(text)}</a>'
    test = (cfg.get('testDownload') or '').strip() or DEFAULT_TEST
    test_text, test_note = TEST[l]
    wish = f'https://wa.me/{phone.lstrip("+")}?text={quote(test_text)}'
    test_link = disk_proxy(test) if test and is_disk(test) else test or wish
    button_test = f'<a class="btn btn-gold pe-test" href="{h(test_link)}" target="_blank" rel="noopener">{test_text}</a>'
    button_download = button_test + button_download
    ask_style = 'btn-outline' if button_download else 'btn-gold'

    features = ''.join(f'<li><h3>{x}</h3><p>{y}</p></li>' for x, y in T['features'])
    screens = ''.join(
        f'<figure><a href="{a}{f}.webp"><img loading="lazy" src="{a}{f}.webp" width="{w}" height="{hh}" alt="{h(x)}"></a>'
        f'<figcaption><strong>{x}.</strong> {y}</figcaption></figure>' for f, hh, w, x, y in T['screens'])
    benefits = ''.join(f'<li><strong>{x}</strong> {y}</li>' for x, y in T['benefits'])
    steps = ''.join(f'<li><span>{i}</span><div><h3>{x}</h3><p>{y}</p></div></li>' for i, (x, y) in enumerate(T['steps'], 1))
    pay = ''.join(f'<li><strong>{x}</strong> {y}</li>' for x, y in T['pay'])
    deal = DEAL[l]
    coin = 'AZN' if l == 'en' else '₼'
    old, now = value['laterPrice'], value['price']
    def offer(index):
        # İkinci paket tam versiyadır: sonrakı qiymət böyükdürsə, endirim kimi göstərilir.
        if index != 1 or old <= now:
            return ''
        return (f'<p class="pe-deal">{deal["badge"]}</p>'
                f'<p class="pe-later">{deal["later"]}: {old} {coin}</p>')
    plans = ''.join(
        f'<li{" class=pe-best" if offer(i) else ""}><h3>{x}</h3>{offer(i)}<p class="pe-price">{price}</p><p>{y}</p>' + (f'<p>{deal["note"]}</p>' if offer(i) else '') + f'<p><a class="btn btn-gold" href="{h(test_link) if i == 0 else "https://wa.me/" + phone.lstrip("+") + "?text=" + quote(T["want"] + what)}">{test_text if i == 0 else T["buy"]}</a></p></li>'
        for i, (x, price, y, what) in enumerate(T['plans']))
    news = ''.join(f'<li>{h(line.strip())}</li>' for line in str((cfg.get('news') or {}).get(l) or DEFAULT_NEWS[l]).splitlines() if line.strip())
    news = f'<section><h2>{deal["news"]} · {h(value["version"])}</h2><ul class="pe-benefits">{news}</ul></section>' if news else ''
    acts = ''.join(f'<li><span>{i}</span><div><h3>{x}</h3><p>{y}</p></div></li>' for i, (x, y) in enumerate(T['acts'], 1))
    return f'''<div class="pe">
<section class="wrap pe-hero">
<div class="pe-hero-text">
<p class="pe-kicker">{T['kicker']}</p>
<h1>AhadAliFilms Pro Edit <span class="pe-version">{h(value['version'])}</span></h1>
<p class="pe-lead">{T['lead']}</p>
<p class="pe-actions">{button_download}<a class="btn {ask_style}" href="{wa}">{T['ask']}</a>{button_video}</p>
<p class="pe-testnote">{test_note}</p>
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
<section><h2>{T['pay_h']}</h2><p>{T['pay_lead']}</p><ul class="pe-benefits">{pay}</ul></section>
{news}<section id="paketler"><h2>{T['price_h']}</h2><ul class="pe-plans">{plans}</ul><p class="pe-vip"><strong>{T['vip'][0]}</strong> {T['vip'][1]}</p></section>
<section><h2>{T['act_h']}</h2><ol class="pe-steps">{acts}</ol><p class="pe-note">{T['act_note']}</p></section>
<section><h2>{T['bugs'][0]}</h2><p>{T['bugs'][1]}</p></section>
<p class="pe-vip"><strong>{T['srt'][0]}</strong> {T['srt'][1]}</p>
<section class="pe-honest"><h2>{T['honest_h']}</h2><p>{T['honest']}</p></section>
<section class="pe-cta"><h2>{T['cta_h']}</h2><p>{T['cta']}</p><p><a class="btn btn-gold" href="{wa}">{T['cta_btn']}</a></p></section>
</div></div>'''
