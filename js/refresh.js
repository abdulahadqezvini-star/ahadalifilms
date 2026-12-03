'use strict';

(() => {
  const root = document.documentElement;
  const russian = root.lang === 'ru';
  const tr = (az, ru) => russian ? ru : az;
  const navigation = document.querySelector('#mainNav');
  const groups = [...(navigation?.querySelectorAll('.nav-group') || [])];

  for (const group of groups) {
    group.addEventListener('toggle', () => {
      if (group.open) groups.filter(other => other !== group).forEach(other => { other.open = false; });
    });
  }
  document.addEventListener('pointerdown', event => {
    if (!navigation?.contains(event.target)) groups.forEach(group => { group.open = false; });
  });
  navigation?.addEventListener('keydown', event => {
    const open = groups.find(group => group.open && group.contains(event.target));
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      open.open = false;
      open.querySelector('summary').focus();
    }
  });

  const service = new URLSearchParams(location.search).get('service');
  const select = document.querySelector('#bookingForm #service');
  if (select && [...select.options].some(option => option.value === service)) select.value = service;

  if (root.dataset.studioNetlify !== 'true') {
    const form = document.querySelector('#public-review');
    if (form) {
      form.hidden = true;
      document.querySelector('#write-review').append(line(
        'p', tr('Rəy göndərmək üçün əsas Netlify saytını aç.', 'Чтобы оставить отзыв, откройте основной сайт на Netlify.'),
      ));
    }
    return;
  }
  const base = new URL(root.dataset.base || '/', location.origin);
  const endpoint = new URL('.netlify/functions/engagement', base);
  const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Baku', day: '2-digit', month: '2-digit', year: 'numeric',
  });

  function line(tag, copy) {
    const element = document.createElement(tag);
    element.textContent = copy;
    return element;
  }

  function request(kind, payload) {
    const url = new URL(endpoint);
    url.searchParams.set('kind', kind);
    return fetch(url, payload ? {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Content-Type': 'application/json' },
      keepalive: kind === 'visit',
    } : {});
  }

  function countVisit() {
    if (navigator.globalPrivacyControl || navigator.doNotTrack === '1' || !crypto.randomUUID) return;
    try {
      const now = Date.now();
      const date = dateFormatter.format(new Date(now));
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
  if (reviews) {
    request('reviews').then(async response => {
      if (!response.ok) throw Error();
      const result = await response.json();
      const formatter = new Intl.DateTimeFormat(russian ? 'ru-RU' : 'az-AZ', { timeZone: 'Asia/Baku', dateStyle: 'medium' });
      for (const review of result.reviews) {
        const article = document.createElement('article');
        const date = line('time', formatter.format(new Date(review.date)));
        date.dateTime = review.date;
        article.append(line('strong', review.name), line('p', review.text), date);
        reviews.append(article);
      }
    }).catch(() => {
      reviews.append(line('p', tr('Yeni rəylər hazırda yüklənmədi.', 'Новые отзывы сейчас недоступны.')));
    });
  }

  const form = document.querySelector('#public-review');
  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const message = document.querySelector('#review-status');
    const button = form.querySelector('button');
    button.disabled = true;
    message.textContent = tr('Rəy göndərilir…', 'Отправляем отзыв…');
    try {
      const response = await request('reviews', Object.fromEntries(new FormData(form)));
      if (!response.ok) {
        if (response.status === 429) throw Error(tr('Bir dəqiqə sonra yenidən cəhd et.', 'Повторите попытку через минуту.'));
        throw Error(tr('Rəy göndərilmədi. Bir az sonra yenidən cəhd et.', 'Не удалось отправить отзыв. Повторите попытку позже.'));
      }
      form.reset();
      message.textContent = tr('Rəyin göndərildi. Təsdiqdən sonra saytda görünəcək.', 'Отзыв отправлен. Он появится на сайте после проверки.');
    } catch (error) {
      message.textContent = error.message || tr('Bağlantını yoxla və yenidən cəhd et.', 'Проверьте подключение и повторите попытку.');
    } finally {
      button.disabled = false;
    }
  });
})();
