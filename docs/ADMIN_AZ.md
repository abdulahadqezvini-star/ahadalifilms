# AHADALIFILMS · Studio Admin təlimatı

Panel saytın aşağısındakı **Studio Admin** keçidindən və ya `/admin/` ünvanından açılır. Canlı saytda admin parolu ilə daxil olun. Kompüterdə sınaq üçün **Yerli önizləməni aç** düyməsini seçin: bu rejimdə dəyişikliklər yalnız həmin brauzerdə saxlanılır və sayta keçmir.

Bütün dəyişikliklər iki addımla gedir: əvvəl **Dəyişiklikləri hazırla**, sonra yuxarıdakı **Yadda saxla və yayımla** (yerli rejimdə **Bu brauzerdə saxla**). Səhv addımı **Geri al** qaytarır. **Ehtiyat nüsxə** bütün məzmunu JSON faylı kimi endirir, **Nüsxəni aç** onu geri yükləyir.

## Bölmələr

| Paneldə | Saytda | Qeyd |
|---|---|---|
| Portfolio | `/portfolio/` | Toy, tədbir, reklam videoları |
| Musiqi klipləri | `/music/` | Yalnız video qəbul edir |
| Qısa videolar | `/shorts/` | TikTok, Instagram, şaquli videolar |
| Backstage / BTS | `/bts/` | Kadr arxası |

“Toy klipləri” və “Seçilmiş layihələr” bu saytda yoxdur. Köhnə ehtiyat nüsxə və ya qaralama açılanda: “Toy klipləri” bölməsindəki videolar **Portfolio** bölməsinə keçirilir, “Toy klipləri”nə aid əlavə göstərmə, gizlətmə, ad və fon seçimləri silinir; referans saytın “Müğənnilərlə klip layihələri” bölməsi **Musiqi klipləri** olur. Nüsxə xəta vermədən açılır, yoxlayıb yenidən yadda saxlayın.

## Tək video

1. **Videolar → + Video əlavə et**. Yuxarıdakı filtrdə bölmə seçilibsə, yeni video həmin bölmədə açılır.
2. Əsas sahəyə YouTube, TikTok, Instagram paylaşımını, açıq Yandex Disk fayl linkini və ya HTTPS ilə açılan birbaşa MP4/M4V/WebM ünvanını yapışdırın. Qısa link açılmasa, tam linkdən istifadə edin.
3. Bölməni və formatı seçin: **Orijinal**, 16:9, 9:16, 1:1, 3:4, 4:5. **Orijinal** videonu öz kadr nisbətində göstərir və yalnız Yandex Disk video linki və birbaşa MP4/WebM faylı üçün seçilə bilər (YouTube, TikTok, Instagram üçün nisbəti özünüz seçin). Yandex qovluğundan toplu əlavədə də eyni formatlar var.
4. Mətn rejimi:
   - **Özüm yazım** — AZ/RU başlıq və açıqlamanı özünüz yazırsınız (boş da qala bilər);
   - **Paylaşımdan götür** — platformanın açıq verdiyi mətn boş sahələrə yazılır, sonra redaktə edilə bilər;
   - **Mətn göstərmə** — saytın kartında əlavə yazı göstərilmir.
5. Örtük şəkli: link, Yandex Disk şəkli və ya cihazdan fayl (kəsmə nisbəti və mərkəzi seçilir). Boş saxlasanız YouTube örtüyü avtomatik götürülür; Instagram/TikTok üçün açıq şəkil axtarılır.
6. Instagram/TikTok kartında təmiz pleyer üçün orijinal MP4-ün Yandex Disk linkini **Təmiz 9:16 player** sahəsinə əlavə edə bilərsiniz. Saytla birlikdə gələn `assets/instagram/*.mp4` faylları da qəbul olunur.
7. Cihazdan MP4 yükləmə istəyə bağlıdır (fayl başına 18 MiB, Netlify Blobs-da saxlanılır).

## Yandex qovluğundan toplu əlavə

**Videolar → + Yandex qovluğundan əlavə et** → açıq qovluğun linki → **Videoları göstər**. Hamısını və ya bəzilərini, bölməni, formatı və başlıq üsulunu seçin. Videolar Yandex Disk-də qalır. Alt qovluqları ayrıca əlavə edin; artıq əlavə olunmuş linklər ötürülür. Ümumi hədd 500 videodur. Qovluq linki bütün qovluğu açır — şəxsi fayllar olan qovluqdan istifadə etməyin.

## Sıralama və köçürmə

- ↑ / ↓ videonu öz bölməsinin içində bir pillə dəyişir. Dəqiq yer üçün nömrə yazıb **Yerini dəyiş** basın.
- Videonun sətrində **Bölmə seçin…** siyahısından bölməni seçin, sonra:
  - **Köçür** — video köhnə bölmədən çıxır və **yalnız** yeni bölmədə görünür. Standart kateqoriya adı yeni bölməyə uyğunlaşır, öz yazdığınız kateqoriya saxlanılır.
  - **Burada da göstər** — video öz bölməsində **qalır** və seçdiyiniz bölmədə **də** görünür (məsələn, Qısa videolar → həm də Backstage / BTS). Bir neçə bölmə seçmək olar. Videonun səhifəsi, linki və şərhləri birdir.
  - Əlavə bölmələr sətrin altında **Həm də burada:** yazısı ilə nişan kimi görünür; nişandakı **×** videonu həmin bölmədən çıxarır (öz bölməsində qalır).
  - Video əlavə göstərildiyi bölməyə köçürülsə, təkrar yaranmır: həmin bölmə əlavə siyahıdan silinir.
  - Foto paylaşımları (şəkil, Instagram `/p/` və s.) başqa bölmədə göstərilə bilməz. Filtrdə bölmə seçəndə həm o bölmənin öz videoları, həm də orada əlavə göstərilənlər görünür. Sıra nömrəsi videonun öz bölməsinə aiddir.
  - Hər əməliyyat **Geri al** ilə qaytarılır və **Yadda saxla və yayımla** ilə sayta gedir.

### Texniki qeyd: `alsoIn` sahəsi

`projects[].alsoIn` — istəyə bağlı massiv. Elementləri `portfolio`, `music`, `shorts`, `bts` bölmələridir; unikaldır, `section` dəyərini təkrarlamır; foto paylaşımında olmaz. Sahə yoxdursa, `[]` sayılır. Bölmə səhifəsi `section === key` **və ya** `alsoIn` daxilində `key` olan dərc edilmiş videoları `content.json` sırası ilə göstərir. Layihə səhifəsi (`/project/<id>/`), axtarış, sitemap və şərhlər yalnız bir dəfə, əsas `section` üzrə qalır. Gizli bölmə (`hiddenPages`) əlavə yer kimi seçilə bilər, amma orada görünməz.
- Axtarış sahəsi ad, mətn və link üzrə axtarır; filtr aktiv/qaralama, bölmə və “adı çatışmayan kliplər” göstərir.

## Digər bölmələr

- **Foto çəkilişlərimiz** — foto linkləri və ya Yandex qovluğu, albomlar, nisbət, su nişanı (AHADALIFILMS), sürükləyərək sıralama. “Cihazdan foto yüklə” ilə ən çox 12 şəkil.
- **Fon və örtük şəkilləri** — hər səhifənin tam fon şəkli və üst banner/kart şəkli. Boş saxlanılan yerdə saytın standart şəkli (`assets/scenes/…`) qalır.
- **Bölmə adları və menyu** — menyu, səhifə başlıqları, daxili bölmə adları (AZ/RU) və səhifəni menyudan/axtarışdan gizlətmə.
- **Saytın dizaynı** — vurğu rəngi (standart `#cda66d`), fon rəngi (`#090a0b`) və giriş animasiyası; oxunaqlıq xəbərdarlığı göstərilir.
- **Ziyarət statistikası** və **Göndərilən rəylər** — yalnız canlı server rejimində işləyir (Netlify Blobs). Rəyləri yayımlamaq, gizlətmək, cavab yazmaq olar.
- **Video və foto şərhləri** — ziyarətçilər hər videonun (layihənin) və qalereyadakı hər fotonun altında şərh yaza bilər. Şərhlər saytın ümumi rəyləri ilə eyni qutuya düşür və eyni qaydalarla yoxlanılır: əvvəl **Gözləyən**, sizin təsdiqinizdən sonra yalnız həmin video/fotonun altında görünür; ümumi “Rəylər” səhifəsinə düşmür. **Göndərilən rəylər** bölməsində **Rəy növü** filtri var: *Hamısı*, *Ümumi* (sayt rəyləri) və *Layihə üzrə (video / foto)*. Hər şərhin üstündə hədəf göstərilir — **Video: başlıq** (layihə səhifəsinə keçid) və ya **Foto: başlıq** (qalereyadakı fotoya keçid). Yayımla / Gizlət / Sil / Cavab yaz düymələri eyni işləyir. Tabdakı say və “Gözləyən” xülasəsi həm ümumi rəyləri, həm şərhləri sayır. Yalnız yayımlanmış video və fotoya (gizli bölmədə olmayan) şərh yazmaq olar.
- **Avadanlıqlar, Xidmətlər, Proqramlar və AI, Müştəri rəyləri, Before / After, Sifariş təqvimi, FAQ** — adi siyahı redaktoru.
- **Sayt / sosial linklər** — telefon (+994513387100), WhatsApp (https://wa.me/994513387100), YouTube, TikTok, Instagram (https://www.instagram.com/ahadalifilms/), ana səhifə mətni, Haqqımda, portret, GA4.
- **Panel adları** — yalnız paneldə görünən tab adları.

“Seçilmiş layihələr” paneli bu saytda yoxdur: ana səhifədəki həmin blok qəsdən çıxarılıb.

## Canlı panelin qurulması

Netlify-da Functions üçün `STUDIO_GITHUB_REPO`, `STUDIO_GITHUB_BRANCH`, `STUDIO_GITHUB_TOKEN`, `STUDIO_PASSWORD_HASH` dəyişənləri lazımdır (ətraflı: `README_AZ.md`, 2-ci bölmə). Parol hash-i:

```powershell
Read-Host -MaskInput "Studio parolu" | node scripts/password.mjs
```

Parolu və tokeni heç vaxt koda, HTML-ə və ya repozitoriyə yazmayın.

## Testlər

```sh
npm ci
python scripts/build.py
for f in tests/*.mjs scripts/test-*.mjs; do node "$f"; done
```

Testlər GitHub, Yandex, Instagram/TikTok və Netlify Blobs sorğularını nümunə cavablarla əvəz edir; real xidmətə müraciət etmir.
