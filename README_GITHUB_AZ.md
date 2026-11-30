# GitHub-a yükləmə (GitHub Desktop + GitHub Pages)

Bu paket GitHub Pages üçün hazırdır. Fayllar push olunanda sayt **avtomatik** build olunur və yayımlanır.

## 1. Repozitoriya yarat
1. GitHub Desktop → **File → New repository**. Ad: məsələn `ahadalifilms`. Local path seç → **Create repository**.
2. ZIP-i aç və **içindəki bütün faylları** repozitoriya qovluğuna köçür (`.github`, `assets`, `css`, `data`, `js`, `scripts`, `templates` və s.). `.github` gizli qovluqdur: Windows-da *View → Hidden items* seçin ki, onu da köçürəsiniz. O, repozitoriyanın **kökündə** olmalıdır.
3. GitHub Desktop-da **Commit to main** → **Publish repository**. Pages pulsuz planda **Public** repozitoriya tələb edir.

## 2. Pages-i aç (bir dəfə)
GitHub-da repozitoriya → **Settings → Pages → Source: GitHub Actions**.

## 3. Yayım
**Actions** bölməsində "GitHub Pages" işləyir (1–3 dəqiqə). Sonra sayt belə açılır:
`https://İSTİFADƏÇİ_ADI.github.io/ahadalifilms/`

Hər dəyişiklikdən sonra GitHub Desktop-da **Commit → Push** edin, sayt yenilənir.

## 4. Öz domen (istəyə bağlı)
Settings → Pages → Custom domain. Sonra `data/content.json` içində `settings.siteUrl` dəyərini domeninizə (`https://ahadalifilms.az`) çevirin.

## Məhdudiyyətlər
- GitHub Pages-də **Studio Admin işləmir**; bu rejimdə admin qovluğu və footer linki sayta qoyulmur. Məzmunu `data/content.json` faylını redaktə edib push etməklə dəyişin (layihə adları üçün `TITLES_TO_FILL.md`).
- Pages `_headers` faylını oxumur, ona görə CSP və digər təhlükəsizlik başlıqları tətbiq olunmur. Admin və tam qorunma üçün README_AZ.md-dəki Netlify üsulunu istifadə edin.
- TikTok adı `data/content.json` → `settings.tiktok` dəyərindən gəlir. Hesab adı `@ahadaliyevv`-dirsə, orada düzəldin.
- Build uğursuz olsa: Actions → uğursuz işə klik → qırmızı addımın mətnini göndərin.
