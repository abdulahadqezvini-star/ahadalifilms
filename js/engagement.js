'use strict';

// Visit counting and public reviews for Studio Admin (stats + inbox).
// Contract: netlify/functions/engagement.mjs → ?kind=visit (POST {visitor, session})
// and ?kind=reviews (GET approved list, POST {name, text, website, stars?, service?, avatar?}).
(() => {
  const root = document.documentElement;
  const russian = root.lang === 'ru';
  const english = root.lang === 'en';
  const tr = (az, ru) => (russian ? ru : english ? (window.AHAD_EN || {})[az] ?? az : az);
  const line = (tag, copy) => {
    const element = document.createElement(tag);
    element.textContent = copy;
    return element;
  };

  // Share buttons on cards, in the player and in the photo viewer: Web Share API, else copy the link.
  async function share(url, title, control) {
    try {
      if (navigator.share) { await navigator.share({ title, url }); return; }
    } catch (error) { if (error.name === 'AbortError') return; }
    const label = control?.lastChild;
    try {
      await navigator.clipboard.writeText(url);
      if (label?.nodeType === 3) {
        const before = label.textContent;
        label.textContent = tr('Link kopyalandı', 'Ссылка скопирована');
        setTimeout(() => { label.textContent = before; }, 2200);
      }
    } catch {
      window.prompt(tr('Paylaşmaq üçün linki kopyalayın', 'Скопируйте ссылку для публикации'), url);
    }
  }
  window.ahadalifilmsShare = share;
  document.addEventListener('click', event => {
    const control = event.target.closest('[data-share-url]');
    if (!control) return;
    event.preventDefault();
    share(control.dataset.shareUrl, control.dataset.shareTitle || document.title, control);
  });

  const comments = document.querySelector('#comments[data-project-id]');
  if (root.dataset.studioNetlify !== 'true') {
    const commentForm = comments?.querySelector('form');
    if (commentForm) {
      commentForm.hidden = true;
      commentForm.querySelector('[name=projectId]')?.remove();
      commentForm.after(line('p', tr('Rəy yazmaq üçün saytın əsas ünvanını açın.', 'Чтобы оставить отзыв, откройте основной адрес сайта.')));
    }
    // Static copies (GitHub Pages, local preview) have no functions to receive reviews.
    const form = document.querySelector('#public-review');
    if (form) {
      form.hidden = true;
      document.querySelector('#write-review')?.append(line(
        'p', tr('Rəy göndərmək üçün saytın əsas ünvanını açın.', 'Чтобы оставить отзыв, откройте основной адрес сайта.'),
      ));
    }
    return;
  }

  const base = new URL(root.dataset.base || '/', location.origin);
  const endpoint = new URL('.netlify/functions/engagement', base);
  const dayFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Baku', day: '2-digit', month: '2-digit', year: 'numeric',
  });

  function request(kind, payload) {
    const url = new URL(endpoint);
    url.searchParams.set('kind', kind);
    if (kind === 'reviews') url.searchParams.set('reviews', '1');
    return fetch(url, payload ? {
      method: 'POST',
      referrerPolicy: 'same-origin',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
      keepalive: kind === 'visit',
    } : {});
  }

  // One random id per browser and day; one count per 30-minute session. Respects DNT/GPC.
  function countVisit() {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || !crypto.randomUUID) return;
    try {
      const now = Date.now();
      const date = dayFormat.format(new Date(now));
      const saved = JSON.parse(localStorage.getItem('ahadalifilms-visit') || 'null');
      const active = saved && saved.date === date && now - saved.last < 30 * 60_000;
      const visitor = saved?.date === date && saved.visitor ? saved.visitor : crypto.randomUUID();
      const session = active ? saved.session : crypto.randomUUID();
      localStorage.setItem('ahadalifilms-visit', JSON.stringify({ visitor, session, date, last: now }));
      const sent = 'ahadalifilms-counted-session';
      if (localStorage.getItem(sent) === session) return;
      request('visit', { visitor, session }).then(response => {
        if (response.ok) localStorage.setItem(sent, session);
      }).catch(() => {});
    } catch {
      // Browsers with storage disabled can still use the site.
    }
  }

  if (document.visibilityState === 'visible') countVisit();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') countVisit();
  });

  const reviews = document.querySelector('#public-reviews');
  let options = {};
  try { options = JSON.parse(reviews?.dataset.options || '{}') || {}; } catch {}
  const services = {
    wedding: tr('Toy çəkilişi', 'Свадебная съёмка'),
    clip: tr('Musiqi klipi', 'Музыкальный клип'),
    photo: tr('Foto çəkilişi', 'Фотосъёмка'),
    video: tr('Video çəkilişi', 'Видеосъёмка'),
    advert: tr('Reklam', 'Реклама'),
    other: tr('Digər', 'Другое'),
  };
  const form = document.querySelector('#public-review');
  if (form && reviews) {
    const anchor = form.elements.text.closest('label');
    if (options.stars !== false) {
      const field = document.createElement('fieldset');
      field.className = 'rating18';
      field.append(line('legend', tr('Qiymət (istəyə bağlı)', 'Оценка (необязательно)')));
      for (let n = 1; n <= 5; n++) {
        const label = document.createElement('label');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'stars';
        radio.value = n;
        radio.setAttribute('aria-label', n + tr(' / 5 ulduz', ' из 5 звёзд'));
        const star = line('span', '★');
        star.setAttribute('aria-hidden', 'true');
        label.append(radio, star);
        field.append(label);
      }
      const clear = line('button', tr('Sil', 'Сбросить'));
      clear.type = 'button';
      clear.setAttribute('aria-label', tr('Qiyməti sil', 'Сбросить оценку'));
      clear.onclick = () => { for (const input of field.querySelectorAll('input')) input.checked = false; };
      field.append(clear);
      anchor.before(field);
    }
    if (options.service !== false) {
      const label = line('label', tr('Xidmət növü (istəyə bağlı)', 'Услуга (необязательно)'));
      const input = document.createElement('select');
      input.name = 'service';
      input.add(new Option(tr('Seçin', 'Выберите'), ''));
      for (const [key, name] of Object.entries(services)) input.add(new Option(name, key));
      label.append(input);
      anchor.before(label);
    }
    if (options.avatar !== false) {
      const label = line('label', tr('Profil şəklinin keçidi (istəyə bağlı)', 'Ссылка на фото профиля (необязательно)'));
      const input = document.createElement('input');
      input.name = 'avatar';
      input.type = 'url';
      input.maxLength = 1200;
      input.pattern = 'https://.+';
      input.placeholder = 'https://…';
      const hint = line('small', tr('Yalnız açıq HTTPS şəkil keçidi əlavə edin. Təsdiqdən sonra şəkil və keçid açıq olacaq.',
        'Добавьте прямую HTTPS-ссылку на фото. После одобрения фото и ссылка станут общедоступными.'));
      hint.id = 'review-avatar-hint';
      input.setAttribute('aria-describedby', hint.id);
      label.append(input, hint);
      anchor.after(label);
    }
  }

  const formatter = new Intl.DateTimeFormat(russian ? 'ru-RU' : english ? 'en-GB' : 'az-AZ', { timeZone: 'Asia/Baku', dateStyle: 'medium' });
  function renderReview(review, options) {
        const article = document.createElement('article');
        const author = document.createElement('header');
        if (options.avatar !== false && review.avatar) {
          const img = document.createElement('img');
          img.alt = '';
          img.width = 46;
          img.height = 46;
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          img.onerror = () => img.remove();
          img.src = review.avatar;
          author.append(img);
        }
        const meta = document.createElement('div');
        const date = line('time', formatter.format(new Date(review.date)));
        date.dateTime = review.date;
        meta.append(line('strong', review.name), date);
        if (options.service !== false && services[review.service]) meta.append(line('small', services[review.service]));
        author.append(meta);
        article.append(author);
        if (options.stars !== false && review.stars) {
          const stars = line('div', '★'.repeat(review.stars) + '☆'.repeat(5 - review.stars));
          stars.className = 'stars18';
          stars.setAttribute('role', 'img');
          stars.setAttribute('aria-label', review.stars + ' / 5');
          article.append(stars);
        }
        article.append(line('p', review.text));
        if (options.reply !== false && review.reply) {
          const answer = document.createElement('div');
          answer.className = 'answer18';
          answer.append(line('strong', tr('Studiyanın cavabı', 'Ответ студии')), line('p', review.reply));
          article.append(answer);
        }
        return article;
  }

  if (reviews) {
    request('reviews').then(async response => {
      if (!response.ok) throw Error();
      const result = await response.json();
      for (const review of result.reviews || []) reviews.append(renderReview(review, options));
      // The static "new materials will be added" note is not needed once reviews are shown.
      if (reviews.children.length) reviews.parentElement.querySelector(':scope > .empty')?.remove();
    }).catch(() => {
      reviews.append(line('p', tr('Yeni rəylər hazırda yüklənmədi.', 'Новые отзывы сейчас недоступны.')));
    });
  }

  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const message = document.querySelector('#review-status');
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    message.textContent = tr('Rəy göndərilir…', 'Отправляем отзыв…');
    try {
      const response = await request('reviews', Object.fromEntries(new FormData(form)));
      if (!response.ok) {
        if (response.status === 400) throw Error(tr('Adı, rəy mətnini və varsa şəkil keçidini yoxlayın.', 'Проверьте имя, текст отзыва и ссылку на фото.'));
        if (response.status === 429) throw Error(tr('Bir dəqiqə sonra yenidən cəhd edin.', 'Повторите попытку через минуту.'));
        throw Error(tr('Rəy göndərilmədi. Bir az sonra yenidən cəhd edin.', 'Не удалось отправить отзыв. Повторите попытку позже.'));
      }
      form.reset();
      message.textContent = tr('Rəyiniz göndərildi. Təsdiqdən sonra saytda görünəcək.', 'Отзыв отправлен. Он появится на сайте после проверки.');
    } catch (error) {
      message.textContent = error.message || tr('Bağlantını yoxlayın və yenidən cəhd edin.', 'Проверьте подключение и повторите попытку.');
    } finally {
      button.disabled = false;
    }
  });

  // Comments for one project (/project/<id>/#comments). Same contract as the global reviews plus projectId.
  // Gallery photos share one section; the photo viewer changes data-project-id and calls this again.
  if (comments) {
    let projectOptions = {};
    try { projectOptions = JSON.parse(comments.dataset.options || '{}') || {}; } catch {}
    const list = comments.querySelector('.project-comment-list');
    const empty = comments.querySelector('.project-comments-empty');
    const emptyText = empty?.textContent || '';
    let ticket = 0;
    const loadComments = () => {
      const projectId = comments.dataset.projectId;
      const current = ++ticket;
      list.replaceChildren();
      if (empty) { empty.hidden = false; empty.textContent = emptyText; }
      if (!projectId) return;
      const url = new URL(endpoint);
      url.searchParams.set('kind', 'reviews');
      url.searchParams.set('reviews', '1');
      url.searchParams.set('project', projectId);
      const show = result => {
        const rows = (result.reviews || []).filter(row => row.projectId === undefined || row.projectId === projectId);
        for (const review of rows) list.append(renderReview(review, projectOptions));
        if (rows.length && empty) empty.hidden = true;
      };
      // A viewer re-opening the same page or photo within 10 minutes reuses the list: no request at all.
      const key = 'ahadalifilms-comments:' + projectId;
      try {
        const saved = JSON.parse(sessionStorage.getItem(key) || 'null');
        if (saved && Date.now() - saved.at < 10 * 60_000) { show(saved.result); return; }
      } catch {}
      fetch(url).then(async response => {
        if (!response.ok) throw Error();
        const result = await response.json();
        if (current !== ticket) return;
        try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), result })); } catch {}
        show(result);
      }).catch(() => {
        if (current === ticket && empty) empty.textContent = tr('Rəylər hazırda yüklənmədi.', 'Отзывы сейчас недоступны.');
      });
    };
    window.ahadalifilmsLoadComments = loadComments;
    // Load the list only when the visitor reaches the comments (or opens a photo), not on every page view.
    if ('IntersectionObserver' in window) {
      const watcher = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) { watcher.disconnect(); loadComments(); }
      }, { rootMargin: '150px' });
      watcher.observe(comments);
    } else {
      loadComments();
    }

    const commentForm = comments.querySelector('form');
    commentForm.querySelector('.rating-clear')?.addEventListener('click', () => {
      for (const input of commentForm.querySelectorAll('input[name=stars]')) input.checked = false;
    });
    const status = commentForm.querySelector('.project-comment-status');
    const messages = {
      name: tr('Adınızı yazın (2–80 simvol).', 'Укажите имя (2–80 символов).'),
      text: tr('Rəy 10–1200 simvol olmalıdır.', 'Отзыв должен содержать 10–1200 символов.'),
    };
    const check = field => {
      const value = field.value.trim();
      const ok = value.length >= Number(field.minLength) && value.length <= Number(field.maxLength);
      field.setAttribute('aria-invalid', String(!ok));
      field.setCustomValidity(ok ? '' : messages[field.name]);
      return ok;
    };
    for (const name of ['name', 'text']) {
      commentForm.elements[name].addEventListener('input', event => {
        if (event.target.hasAttribute('aria-invalid')) check(event.target);
      });
    }
    commentForm.addEventListener('submit', async event => {
      event.preventDefault();
      const fields = [commentForm.elements.name, commentForm.elements.text];
      const invalid = fields.filter(field => !check(field));
      if (invalid.length) {
        status.textContent = invalid.map(field => messages[field.name]).join(' ');
        invalid[0].focus();
        return;
      }
      const button = commentForm.querySelector('button[type=submit]');
      button.disabled = true;
      status.textContent = tr('Rəy göndərilir…', 'Отправляем отзыв…');
      const data = Object.fromEntries(new FormData(commentForm));
      data.projectId = comments.dataset.projectId;
      data.name = data.name.trim();
      data.text = data.text.trim();
      if (!data.stars) delete data.stars;
      try {
        const response = await request('reviews', data);
        if (!response.ok) {
          if (response.status === 429) throw Error(tr('Bir dəqiqə sonra yenidən cəhd edin.', 'Повторите попытку через минуту.'));
          if (response.status === 400) {
            // e.g. 'Layihə tapılmadı.' when the item is not published / deployed yet.
            const reason = await response.json().then(body => body.error, () => '');
            throw Error(reason || tr('Adı və rəy mətnini yoxlayın.', 'Проверьте имя и текст отзыва.'));
          }
          throw Error(tr('Rəy göndərilmədi. Bir az sonra yenidən cəhd edin.', 'Не удалось отправить отзыв. Повторите попытку позже.'));
        }
        commentForm.reset();
        fields.forEach(field => field.removeAttribute('aria-invalid'));
        status.textContent = tr('Təşəkkürlər! Rəyiniz göndərildi və yoxlanıldıqdan sonra burada görünəcək.',
          'Спасибо! Отзыв отправлен и появится здесь после проверки.');
      } catch (error) {
        status.textContent = error.message || tr('Bağlantını yoxlayın və yenidən cəhd edin.', 'Проверьте подключение и повторите попытку.');
      } finally {
        button.disabled = false;
      }
    });
  }
})();
