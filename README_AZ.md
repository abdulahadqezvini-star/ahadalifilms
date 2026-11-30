# AHADALIFILMS V13 — Film & Live Production Studio

V12 RAR-dan hazırlanmış vahid mənbə layihəsi. Köhnə saytın videosu, yerli MP4-lər və istifadə olunan örtüklər saxlanılıb. Bu paket canlı sayta avtomatik yüklənməyib.

## 1. Sürətli baxış (Windows)

Mənbə ZIP-ni açın. Python 3.13 və Node.js 22 quraşdırılıbsa:

```powershell
python -m pip install -r requirements.txt
python scripts/build.py
python -m http.server 8000 --directory dist
```

Brauzerdə `http://localhost:8000/` açın. Admin: `http://localhost:8000/admin/`. Lokal demo düyməsi ilə məlumat redaktəsi, şəkil yükləmə və backup sınana bilər. Lokal demo canlı saytı dəyişmir; məlumatlar brauzerdə saxlanılır. `dist` hazır statik paket ayrıca verilirsə, birbaşa həmin qovluqda `python -m http.server 8000` işlətmək kifayətdir.

## 2. Netlify — real admin ilə (tövsiyə olunan üsul)

1. Köhnə GitHub repository və Netlify deploy-un ehtiyat nüsxəsini saxlayın. V13 mənbə fayllarını repository-yə əlavə edin (`dist/`, `.git/`, `.env` əlavə etməyin). Əvvəlcə test branch/site tövsiyə olunur.
2. Netlify layihəsini həmin repository-yə bağlayın. Build command və publish directory `netlify.toml` faylında hazırdır. Build: `python -m pip install -r requirements.txt && python scripts/build.py`; publish: `dist`; functions: `netlify/functions`.
3. GitHub-da yalnız həmin repository üçün fine-grained personal access token yaradın, **Contents: Read and write** icazəsi verin. Branch qorunması avtomatik commit-ə imkan verməlidir. Tokeni heç vaxt frontend koduna, GitHub commit-ə, admin formuna və ya çat mesajına yazmayın.
4. Lokal terminalda güclü, unikal ən az 16 simvolluq parol üçün hash yaradın. PowerShell 7:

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

6. Production domeni dəyişirsə, build environment-də `SITE_URL` dəyişənini təyin edin (məsələn `https://ahadalifilms.az`). Mövcud Netlify ünvanı default-dur. Sonra yeni build/deploy başladın.
7. `/admin/` səhifəsinə daxil olun. Daxil olduqdan sonra GitHub-dakı ən son məzmun oxunur. Dəyişiklikləri hazırlayın və **Yadda saxla və yayımla** seçin. Bir Git commit-i yaradılır, Netlify Git inteqrasiyası yeni build başlayır. Commit uğurlu olsa da, deploy-un tamamlandığını Netlify panelindən yoxlayın. Eyni anda başqa redaktor repository-ni dəyişərsə, 409 konflikt qaytarılır; backup edin və yenidən daxil olun.

Admin paneli server konfiqurasiyası olmadan yayımlaya bilməz; heç bir default parol və ya frontend token yoxdur. Lokal demo admin girişini əvəz etmir. Parol yalnız sessiya ərzində JS yaddaşında saxlanır. Serverdə scrypt, same-origin yoxlaması, payload validasiyası, force edilməyən commit, sadə per-instance uğursuz giriş limiti var. Production istifadəsindən əvvəl ayrıca təhlükəsizlik sınağı, Netlify səviyyəsində rate limiting / access protection və güclü parol tövsiyə olunur; per-instance limit paylanmış hücumlara qarşı tam qoruma deyil. GitHub tokenini periodik dəyişin.

## 2a. V14 qeydləri

- **Sayt ünvanı:** öz domeniniz və ya başqa ünvan üçün `SITE_URL` (Netlify env) və ya `data/content.json` → `settings.siteUrl` təyin edin. Əks halda canonical, sitemap və paylaşım önizləmələri `ahadalifilms.netlify.app` ünvanına baxır.
- **TikTok / YouTube adı:** `settings.tiktok` və `settings.youtube` bütün saytın mənbəyidir. Hesab adı `@ahadaliyevv`-dirsə, `settings.tiktok` dəyərini `https://www.tiktok.com/@ahadaliyevv` edin və yenidən build edin.
- **GitHub Pages** `_headers` faylını dəstəkləmir (CSP və təhlükəsizlik başlıqları tətbiq olunmur) və admin işləmir. Tam funksiya üçün Netlify istifadə edin.

## 3. Admin istifadəsi

- Portfolio / media → Əlavə et → platforma seç → tam HTTPS video və ya şəkil linki → format 16:9 / 9:16 / 1:1 / 4:5 → AZ/RU başlıq, açıqlama, kateqoriya → öz örtüyünü linklə və ya fayl seçərək əlavə et.
- Yüklənən JPG, PNG, WebP şəkli WebP-yə çevrilir, kəsmə nisbəti və mərkəz seçilə bilir. Bir yüklənən şəkil maksimum 20 MB giriş, çıxış təxminən 487 KB-a qədər; server sorğusu maksimum 4.5 MB. Çoxlu şəkli kiçik qruplarla yayımlayın.
- Yeni TikTok və Instagram üçün qısa yönləndirmə linki deyil, tam paylaşım linki tələb olunur. YouTube video ID linkdən çıxarılır. Instagram üçün lokal video yoxdursa orijinal link göstərilir. MP4 birbaşa HTTPS media URL tələb edir; bu panel MP4 faylını serverə yükləmir.
- Mövcud video ID-ləri, cover faylları və Instagram MP4-lər data/content.json-da saxlanılır. İki yerli Instagram videosu orijinal şəkildə saxlanıb. Üçüncüsü orijinal platformaya keçid verir.
- Qaralama, aktiv/gizli, sıralama, silmə, ana səhifədə seçilmə, AZ/RU, avadanlıq, proqramlar, rəylər, FAQ, Before/After, məşğul tarixlər, sosial ünvanlar, ana səhifə mətni və portret idarə olunur.
- Yayımdan əvvəl **Dəyişiklikləri hazırla**, sonra **Yadda saxla və yayımla**. Redaktə formundakı dəyişiklik öz-özünə yayımlanmır. Backup JSON və Geri al lokal iş tarixçəsi üçündür; GitHub commit tarixçəsi server versiyaları üçündür. Backup JSON bütün repozitorinin media ehtiyat nüsxəsi deyil: mövcud media fayllarını GitHub repository backup-ı saxlayır.
- Rəylər, BTS, Before/After boşdur: real material əlavə edin; uydurma məzmun yaradılmayıb. Avadanlıq şəkilləri real fotolar təqdim olunanda admin vasitəsilə əlavə oluna bilər. Admin məlumatları açıq sayta göndərmək üçündür; şəxsi müştəri məlumatı, parol və məxfi sənəd daxil etməyin.
- `hiddenPages` menyudan gizlədir və həmin səhifəyə noindex verir; bu, şəxsi giriş qorunması deyil. Qaralama layihələr public JSON və HTML-dən çıxarılır.

## 4. Sadə Netlify Drag & Drop

Yalnız statik `NETLIFY_READY` ZIP-ni açıb içindəki faylları Netlify manual deploy-a yükləmək olar. Bu variantda **real admin backend işləmir**. Admin lokal demo kimi açılır. Real admin üçün 2-ci bölmədəki repository + functions inteqrasiyası lazımdır.

## 5. GitHub Pages (alternativ)

`.github/workflows/pages.yml` əl ilə işə salınan GitHub Pages build nümunəsidir. Settings → Pages → Source → GitHub Actions seçin. GitHub Pages-də Netlify Functions və Netlify `_headers` dəstəklənmir, admin yalnız lokal demo olur. GitHub Pages prefix-ləri build-də nəzərə alınır.

## 6. Test və məhdudiyyətlər

- `python scripts/test.py`: lokal keçidlər, ID, CSP hash, AZ/RU orijinal paylaşım sayları.
- `node scripts/test-studio.mjs`: server məntiqi mock GitHub ilə.
- `node --check js/site.js`, `node --check js/v13.js`, `node --check admin/admin.js`, `node --check netlify/functions/studio.mjs`: sintaksis.
- Brauzer test mühiti `ERR_BLOCKED_BY_ADMINISTRATOR` ilə lokal naviqasiyanı blokladı. Mobil render, real video oynatma, Lighthouse, real GitHub token və Netlify deploy yoxlanılmayıb. Production-a keçməzdən əvvəl test site-də bu testləri edin.
- GA4 optional ID və razılıq düyməsi var; real ID verilməyib, analitika deaktivdir. Google Search Console və şəxsi domen istifadəçinin hesabında qurulmalıdır. Avadanlıq modellərinin yazılışı istifadəçi məlumatı əsasında saxlanıb; şübhəli modellər dəqiqləşdirilməlidir. Hero YouTube qapağı xarici platformadan gəlir, lokal fallback var; ayrıca showreel videosu təqdim olunmayıb.
- Canlı yayım yalnız xidmət haqqında məlumatdır; ayrıca LIVE TV, yayım pleyeri və QR sistemi yoxdur. VIP müştəri kabineti, şəxsi media hostinqi və ödəniş sistemi bu versiyaya daxil deyil. Şəxsi müştəri media sistemi ayrıca backend və giriş qorunması tələb edir.

Orijinal RAR dəyişdirilməyib. `scripts/seed.py` yalnız ilkin V12 migrasiyasını təkrar yaratmaq üçündür; admin dəyişikliklərindən sonra bu skripti təkrar işlətməyin.
