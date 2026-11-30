# V13 — test nəticələri

| Test | Nəticə |
|---|---|
| V12 RAR root faylları | Hamısı çıxarıldı |
| Orijinal portfolio sayı | 26 (6 portfolio, 3 klip, 14 TikTok, 3 Instagram) |
| Orijinal TikTok və Instagram aktiv qapaqları | SHA-256 üzrə eyni |
| İki Instagram lokal MP4 | V12-dən kopyalandı |
| İstifadəçinin göndərdiyi portret | SHA-256 üzrə eyni |
| AZ/RU build | 144 ictimai HTML səhifəsi + admin (145 index.html) |
| Statik keçidlər / ID / CSP hash | 145 səhifə, 0 aşkarlanmış xəta |
| JS sintaksis | node --check uğurlu |
| Admin server məntiqi | Mock GitHub: konfiqurasiya, yanlış parol, origin, GET, konflikt, invalid payload və commit — uğurlu |
| GitHub Pages path prefix | Nümunə prefix ilə smoke test uğurlu |
| Real brauzer render / klik testi | ERR_BLOCKED_BY_ADMINISTRATOR, tamamlanmadı |
| Mobil görünüş / Lighthouse | Ölçülmədi |
| Real TikTok / YouTube / Instagram video oynatma | Təsdiqlənmədi |
| Real GitHub commit / Netlify deploy / real admin girişi | Hesab girişləri olmadığına görə test edilmədi |

Bu test nəticələri production audit və təhlükəsizlik sertifikatı deyil. Mock nəticələri real xarici xidmət testləri kimi təqdim edilmir.
