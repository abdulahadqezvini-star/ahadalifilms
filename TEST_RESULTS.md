# AHADALIFILMS V13 — yoxlama nəticələri

Yoxlama tarixi 1 dekabr 2026. Canlı sayta deploy aparılmayıb.

| Sahə | Nəticə |
|---|---|
| Orijinal material | `assets/` və `data/content.json` faylları yüklənmiş V13 arxivi ilə bayt səviyyəsində tutuşduruldu. 26 layihə, 25 avadanlıq qeydi (31 vahid və komplekt), portret, yerli MP4-lər və örtüklər saxlanılıb. |
| Chromium və mobil düzülüş | 144 ictimai AZ/RU ünvanı açıldı. Əsas səhifələr və admin 320, 390, 768, 1024, 1320 və 1440 piksel enlərində yoxlandı. 36 düzülüş yoxlamasında üfüqi daşma aşkarlanmadı. |
| İctimai funksiyalar | Dil seçimi, mobil menyu, kateqoriya və platforma filtrləri, axtarış, layihə və avadanlıq detalları, FAQ, paylaşım və təqvim yoxlandı. WhatsApp üçün hazırlanmış URL və mətn sınaqdan keçdi. Test mesajı göndərilmədi. Xəritə iframe-i və birbaşa Maps keçidi yoxlandı. |
| Yerli media | Hər iki orijinal Instagram MP4 Chromium-da oynadı və vaxt xəttində irəli keçdi. Üçüncü Instagram materialı üçün mövcud orijinal keçid yoxlandı. Sınaq məzmununda birbaşa MP4, şəkil baxışı və Before / After sürgüsü də işlədi. |
| YouTube və TikTok | Chrome-da 10 TikTok videosunun oynatması və foto karuseli təsdiqləndi. Qalan 3 TikTok videosunda və 10 YouTube videosunda faktiki oynatmanı təsdiqləmək mümkün olmadı. Pleyer ünvanları və orijinal paylaşıma keçidlər yoxlandı. |
| Studio Admin | Lokal demo və server girişinin sınaq axınları, AZ/RU sahələri, məzmun qrupları, sıralama, qaralama, tarix seçimi, silmə, şəkil seçimi və kəsmə, ləğv, backup, bərpa, geri alma və çıxış yoxlandı. Köhnə versiya ilə saxlama sorğusu `409` qaytardı. |
| API | Quraşdırılmamış server, giriş yoxlaması, uğursuz giriş limiti, eyni mənbə, JSON və həcm limitləri, təqvim və media validasiyası, WebP başlığı və ölçüləri, şəkil dekodlaşdırılması və GitHub commit axını yoxlandı. Sharp 0.35.6 ilə `npm audit --omit=dev` məlum zəiflik göstərmədi. GitHub yazma axını lokal simulyasiya ilə sınaqdan keçirildi. |
| Build və SEO | 145 HTML səhifəsində (admin daxil) statik keçidlər, AZ/RU canonical və hreflang, sitemap XML, draft filtri, noindex və CSP hash-ləri yoxlandı. Alt qovluqlu GitHub Pages build-i də keçdi. Ana səhifədə yerli Lighthouse SEO 100, əlçatanlıq 100, Best Practices 96. Xarici şəkil və şrift sorğuları audit konsolunda xəta qaytardı. |
| Netlify | Node.js 22 ilə offline production və Deploy Preview build-ləri və funksiya paketi hazırlandı. Sharp və trafik limiti paketdə yoxlandı. Netlify emulyatorunda HTTP başlıqları, admin və funksiyanın cavabı yoxlandı. Real Netlify hesabı, GitHub tokeni və production yayımlama sınağı bu yoxlamaya daxil olmayıb. |
| Sınaq məzmunu | Simulyasiya ilə saxlanılan məzmun yenidən build edildi. Yayımlanmış şəkillər göründü, qaralamaya aid şəkil və qeyd çıxışa düşmədi. Təqvim məşğul günü blokladı, GA4 skripti brauzerdə yalnız razılıqdan sonra istəndi. Xarici analitika sorğusu lokal cavabla əvəz olundu. |

## GitHub mənbə paketinin avadanlıq yeniləməsi

- Orijinal media faylları və portfolio məlumatları tutuşduruldu. Kataloqda 25 avadanlıq qeydi və 18 real model fotosu var.
- Chromium-da avadanlıq kataloqu AZ və RU dillərində 320, 390, 768 və 1440 piksel enlərində açıldı. Foto dekodlaşdırılması, kateqoriya keçidləri, model detalları, mənbə linkləri, lokal şriftlər və Studio Admin-də foto mənbəyi sahələri yoxlandı.
- GitHub Pages alt yolu, Netlify offline build-i və Studio API testləri keçdi. GitHub-a push və canlı deploy aparılmadı.
- Xarici video oynatma nəticələrinin məhdudiyyətləri yuxarıda qeyd olunub.
