# AHADALIFILMS V13 — Film & Live Production Studio

V12 RAR-dan hazırlanmış vahid mənbə layihəsi. Köhnə saytın videosu, yerli MP4-lər və istifadə olunan örtüklər saxlanılıb. Bu paket canlı sayta avtomatik yüklənməyib.

## GitHub üçün mənbə paketi

Arxivi açın. `.github/`, `assets/`, `scripts/`, `netlify.toml`, `package.json` və digər mənbə faylları repozitorinin kökündə olmalıdır. `dist/` generatorun çıxışıdır. Build üçün Node.js 22, Python 3.13, `npm ci` və `python -m pip install -r requirements.txt` istifadə edin.

Avadanlıq bölməsində toy və tədbir, reklam və məhsul, hava və hərəkət üzrə nümunə avadanlıq dəstləri var. Hər modelin foto mənbəyi detallarda və `GEAR_IMAGE_SOURCES.md` faylındadır. Foto, müəllif və mənbə sahələri Studio Admin-dən redaktə edilir. Manrope və DM Sans şriftləri OFL lisenziya faylları ilə birlikdə `assets/fonts/` qovluğundadır.

## 1. Sürətli baxış (Windows)

Mənbə ZIP-ni açın. Python 3.13 və Node.js 22 quraşdırılıbsa:

```powershell
python -m pip install -r requirements.txt
npm ci
python scripts/build.py
python -m http.server 8000 --directory dist
```

Brauzerdə `http://localhost:8000/` açın. Admin: `http://localhost:8000/admin/`. Lokal demo düyməsi ilə məlumat redaktəsi, şəkil yükləmə və backup sınana bilər. Lokal demo qaralamanı həmin brauzerin IndexedDB yaddaşında saxlayır. Əvvəlki V13 qaralamaları ilk yadda saxlamada köçürülür. `dist` hazır statik paket ayrıca verilirsə, birbaşa həmin qovluqda `python -m http.server 8000` işlətmək kifayətdir.

## 2. Netlify — real admin ilə (tövsiyə olunan üsul)

1. Köhnə GitHub repository və Netlify deploy-un ehtiyat nüsxəsini saxlayın. V13 mənbə fayllarını repository-yə əlavə edin (`dist/`, `.git/`, `.env` əlavə etməyin). Əvvəlcə test branch/site tövsiyə olunur.
2. Netlify layihəsini həmin repository-yə bağlayın. Build, runtime və funksiya parametrləri `netlify.toml` faylındadır. Node paketləri `package-lock.json` əsasında quraşdırılır. Build: `python -m pip install -r requirements.txt && python scripts/build.py`; publish: `dist`; functions: `netlify/functions`.
3. GitHub-da yalnız həmin repository üçün fine-grained personal access token yaradın, **Contents: Read and write** icazəsi verin. Branch qorunması avtomatik commit-ə imkan verməlidir. Tokeni heç vaxt frontend koduna, GitHub commit-ə, admin formuna və ya çat mesajına yazmayın.
4. Lokal terminalda 16–256 simvoldan ibarət güclü, unikal parol üçün hash yaradın. PowerShell 7:

```powershell
Read-Host -MaskInput "Studio parolu" | node scripts/password.mjs
```

   Node skripti təsadüfi salt və scrypt hash qaytarır. Hashı kopyalayın, parolu etibarlı parol menecerində saxlayın. Windows PowerShell 5-də `Read-Host -AsSecureString` və uyğun təhlükəsiz çevirmə istifadə edin və ya PowerShell 7-yə keçin. Parolu shell tarixçəsinə açıq yazmayın.
5. Netlify → Project configuration → Environment variables bölməsində aşağıdakı dəyişənləri Functions scope üçün, yalnız müvafiq deploy context-də yaradın:

| Dəyişən | Dəyər |
|---|---|
| STUDIO_GITHUB_REPO | `OWNER/REPOSITORY` |
| STUDIO_GITHUB_BRANCH | `main` və ya seçdiyiniz branch |
| STUDIO_GITHUB_TOKEN | GitHub-dan yaratdığınız məxfi token |
| STUDIO_PASSWORD_HASH | Yuxarıdakı skriptin `salt:hash` nəticəsi |

6. Production domeni dəyişirsə, build environment-də `SITE_URL` dəyişənini təyin edin (məsələn `https://ahadalifilms.az`). Generator əvvəlcə `SITE_URL`, sonra Netlify-in `URL` dəyərini oxuyur. Hər ikisi boş olduqda ilkin Netlify ünvanı istifadə edilir. Deploy Preview və Branch Deploy səhifələri `noindex` ilə yaradılır.
7. `/admin/` səhifəsinə daxil olun. Daxil olduqdan sonra GitHub-dakı ən son məzmun oxunur. Dəyişiklikləri hazırlayın və **Yadda saxla və yayımla** seçin. Bir Git commit-i yaradılır, Netlify Git inteqrasiyası yeni build başlayır. Commit uğurlu olsa da, deploy-un tamamlandığını Netlify panelindən yoxlayın. Eyni anda başqa redaktor repository-ni dəyişərsə, 409 konflikt qaytarılır; backup edin və yenidən daxil olun.

Admin paneli server konfiqurasiyası olmadan yayımlaya bilməz; heç bir default parol və ya frontend token yoxdur. Lokal demo admin girişini əvəz etmir. Parol panel açıq olduqda yalnız JS yaddaşında saxlanır və serverə HTTPS ilə göndərilir. Server scrypt, eyni mənbə yoxlaması, sorğu ölçüsü və məzmun sxemi ilə işləyir. Uğursuz girişlər funksiya instansiyasında məhdudlaşdırılır. Netlify funksiya paketində IP və domen üzrə ayrıca trafik limiti var. GitHub branch-i force edilmədən yenilənir. Lokal və preview sınaqları üçün Functions dəyişənlərini test repository və ya test branch ilə ayrıca təyin edin.

## 3. Admin istifadəsi

Ətraflı təlimat: [docs/ADMIN_AZ.md](docs/ADMIN_AZ.md).

- **Videolar** — bütün bölmələr üçün vahid forma: YouTube, TikTok, Instagram, birbaşa MP4/WebM və açıq Yandex Disk fayl linki. Format: Orijinal (Yandex Disk və birbaşa video faylı üçün), 16:9, 9:16, 1:1, 3:4, 4:5. Mətn rejimi: özüm yazım / paylaşımdan götür / mətn göstərmə. Örtük linklə, Yandex ilə və ya cihazdan kəsilərək əlavə olunur.
- **+ Yandex qovluğundan əlavə et** — açıq qovluqdakı videoları toplu idxal edir (videolar Yandex-də qalır, təkrarlar ötürülür, limit 500).
- Sıralama ↑/↓ və ya nömrə ilə **Yerini dəyiş**; **Köçür** videonu başqa bölməyə keçirir, **Geri al** qaytarır. Axtarış və filtr var.
- Bölmələr: Portfolio (`/portfolio/`), Musiqi klipləri (`/music/`), Qısa videolar (`/shorts/`), Backstage / BTS (`/bts/`). “Toy klipləri” bölməsi yoxdur; köhnə nüsxələrdəki belə videolar açılanda Portfolio-ya keçirilir.
- Digər tablar: Foto çəkilişlərimiz (albomlar, su nişanı), Fon və örtük şəkilləri, Bölmə adları və menyu, Saytın dizaynı (rəng, animasiya), Ziyarət statistikası və Göndərilən rəylər (Netlify Blobs, yalnız server rejimi), Avadanlıqlar, Xidmətlər, Proqramlar və AI, Müştəri rəyləri, Before / After, Sifariş təqvimi, FAQ, Sayt / sosial linklər (telefon, WhatsApp, YouTube, TikTok, Instagram), Panel adları, ehtiyat nüsxə və lokal demo.
- “Seçilmiş layihələr” paneli yoxdur: ana səhifədəki həmin blok qəsdən çıxarılıb.
- Bütün məlumat `js/studio-content.mjs` sxemi ilə həm brauzerdə, həm serverdə (`netlify/functions/studio.mjs`) yoxlanılır. Server funksiyaları: `studio`, `video`, `yandex`, `cover`, `youtube-meta`, `engagement` (`netlify/lib/*`).
- Yüklənən şəkil WebP-yə çevrilir (20 MiB / 40 meqapiksel girişi, ən uzun tərəf 1280 px, sorğuda maksimum 4.5 MB və 12 şəkil). Cihazdan MP4 fayl başına 18 MiB-dir.
- Yayımdan əvvəl **Dəyişiklikləri hazırla**, sonra **Yadda saxla və yayımla**. Admin məlumatları açıq sayt üçündür; şəxsi müştəri məlumatı, parol və məxfi sənəd daxil etməyin.
- `hiddenPages` səhifəni menyu, axtarış və sitemap-dan çıxarır, müvafiq səhifələrə `noindex` əlavə edir. Qaralamalar statik build-ə daxil edilmir.

## 4. Sadə Netlify Drag & Drop

Statik variant üçün build-dən sonra `dist/` qovluğu istifadə olunur. Bu variantda admin lokal demo rejimində açılır. Server rejimi üçün 2-ci bölmədəki repository və Functions inteqrasiyası lazımdır.

## 5. GitHub Pages (alternativ)

`.github/workflows/pages.yml` əl ilə işə salınan GitHub Pages build nümunəsidir. Settings → Pages → Source → GitHub Actions seçin. GitHub Pages-də Netlify Functions və Netlify `_headers` dəstəklənmir, admin yalnız lokal demo olur. GitHub Pages prefix-ləri build-də nəzərə alınır.

## 6. Testlər

- `python scripts/test.py` ilə lokal HTML keçidlərini, ID-ləri, AZ/RU tərcümə istinadlarını, sitemap və CSP hash-lərini yoxlayın.
- `npm ci`, sonra build və `for f in tests/*.mjs scripts/test-*.mjs; do node "$f"; done` ilə admin, sxem və server funksiyalarının testlərini işə salın. Testlər GitHub, Yandex, sosial platforma və Netlify Blobs sorğularını lokal cavablarla əvəz edir.
- `netlify build --offline` ilə yerli build və funksiya paketini yaradın. Bu komanda deploy başlatmır.
- Chromium, Lighthouse, xarici pleyerlər və Netlify üzrə sınaq nəticələri `TEST_RESULTS.md` faylındadır.
- GA4 boş olduqda analitika söndürülür. ID qurulduqda skript ziyarətçi razılığından sonra yüklənir.
- Canlı yayım saytın xidmət siyahısında təsvir edilir. Avadanlıq adları, portret və media V13 mənbəyindən götürülüb.

`scripts/seed.py` ilkin V12 migrasiyasını təkrar yaradır və `data/content.json` faylını əvəz edir.


## Son vizual versiyanın mənbəyə inteqrasiyası

Yeni hazır sayt paketindəki CSS, JS, məlumat və media mənbə layihəsinə uyğunlaşdırılıb. `scripts/build.py` foto qalereyanı, rəf görünüşünü və xidmət fonlarını hər build zamanı yenidən yaradır. Admin panelində Foto qalereya və xidmət fonu redaktə edilir. Foto qalereya ilkin olaraq boşdur.

GitHub-a yalnız bu mənbə qovluğunun içindəkiləri göndərin. `.git/`, `dist/`, `.env`, `MENIM-ADMIN-GIRISIM.txt` və token/parol saxlayan faylları göndərməyin. Mövcud Netlify `netlify-admin` branch-i və Production Functions dəyişənləri saxlanıla bilər.
