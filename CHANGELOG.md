# V13
- V12-dən vahid məlumat strukturu: `data/content.json`, statik AZ/RU generatoru.
- Ayrı portfolio, klip, qısa video, avadanlıq, studio, BTS, xidmət, əlaqə, sifariş, rəylər, axtarış və fərdi layihə səhifələri.
- Yeni TikTok və YouTube @ahadalifilms, köhnə video ID-ləri və örtüklər dəyişmədən.
- Orijinal göndərilən portret, 25 avadanlıq qeydi (31 vahid / komplekt), Adobe və AI alətləri.
- Serverli Studio Admin, şəkil kəsmə / WebP, backup, sıralama, qaralama və GitHub commit yayımlaması.
- Lokal demo, WhatsApp forması, məşğul tarix təqvimi, FAQ, paylaşım, axtarış və Before/After.
- Build output təmizlənməsi, CSP hash generatoru, sitemap, canonical, hreflang, Netlify / GitHub Pages konfiqurasiyası.
- Canlı yayım yalnız xidmət mətnindədir.

# V14 (düzəlişlər)
- TikTok adı artıq `settings.tiktok`-dan götürülür (build.py-də sərt `@ahadalifilms` əvəzləməsi yoxdur). Hesab adı fərqlidirsə, yalnız `settings.tiktok` dəyişin.
- Sayt ünvanı: `SITE_URL` mühit dəyişəni və ya `settings.siteUrl` (canonical, og:url, sitemap, hreflang üçün).
- Hər səhifəyə fərqli meta təsvir (AZ/RU); paylaşım şəkli 1200×630 JPG (`assets/og-image.jpg`).
- Zəif qara TikTok örtüyü (7640648271714635029) brend örtüklə əvəz olundu; real kadr gələndə admin ilə dəyişin.
- Hero oynat düyməsi kartın küncünə keçdi (YouTube örtüyündəki yazını örtmür).
- Qısa Instagram MP4 7.6 MB → 3.8 MB (eyni ölçü və müddət).
- Rəylər və BTS boş olduğu üçün menyudan gizlədildi və noindex edildi (`hiddenPages`).
- JSON-LD-dən təsdiqlənməmiş poçt kodu çıxarıldı.
- `TITLES_TO_FILL.md`: dəqiqləşdirilməli layihə adları.
