'use strict';

(() => {
  const base = document.documentElement.dataset.base || '/';
  const lang = ['ru', 'en'].includes(document.documentElement.lang) ? document.documentElement.lang : 'az';
  const locale = { az: 'az-AZ', ru: 'ru-RU', en: 'en-GB' }[lang];
  const tr = (az, ru) => (lang === 'ru' ? ru : lang === 'en' ? (window.AHAD_EN || {})[az] ?? az : az);
  const make = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  };

  const category = document.querySelector('#categoryFilter');
  category?.addEventListener('change', () => {
    document.querySelectorAll('[data-category]').forEach((card) => {
      card.hidden =
        !!category.value && card.dataset.category !== category.value;
    });
  });

  // Search links to FAQ entries should reveal the answer, not just the question.
  if (location.hash.startsWith('#faq-')) {
    const answer = document.getElementById(location.hash.slice(1));
    if (answer?.matches('details')) answer.open = true;
  }
  const search = document.querySelector('#siteSearch');
  if (search) {
    const output = document.querySelector('#searchResults');
    const normalize = (text) =>
      text.toLocaleLowerCase(locale).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/ə/g, 'e');
    const translate = (item) => item?.[lang] || item?.az || '';
    fetch(base + 'data/search.json', {cache: 'no-cache'})
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((items) => {
        const index = items.map((item) => ({
          title: translate(item.title) || translate(item.description) || translate(item.category),
          sections: translate(item.sections),
          names: Object.values(item.title || {}).map(normalize),
          description: item.url.startsWith('project/') ? translate(item.description) : '',
          url: item.url,
          fragment: item.fragment,
          text: normalize(
            [item.title, item.description, item.category, item.sections, item.keywords]
              .flatMap(field => Object.values(field || {}))
              .join(' '),
          ),
        }));
        function render() {
          const query = normalize(search.value.trim());
          const words = query.split(/\s+/);
          const rank = item => item.names.includes(query) ? 0 :
            item.names.some(name => name.startsWith(query)) ? 1 : 2;
          const matches = index
            .filter((item) => words.every((word) => item.text.includes(word)));
          if (query) matches.sort((a, b) => rank(a) - rank(b));
          if (!matches.length) {
            output.replaceChildren(
              make('p', tr('Nəticə tapılmadı.', 'Ничего не найдено.')),
            );
            return;
          }
          output.replaceChildren(
            ...matches.map((item) => {
              const link = make('a', item.title, 'search-item');
              link.href = base + (lang === 'az' ? '' : lang + '/') + (item.url ? item.url + '/' : '') + (item.fragment ? '#' + encodeURIComponent(item.fragment) : '');
              if (item.sections) link.append(make('small', item.sections, 'result-section'));
              if (item.description && item.description !== item.title) link.append(make('small', item.description));
              return link;
            }),
          );
        }
        search.addEventListener('input', render);
        render();
      })
      .catch(() => {
        output.textContent = tr('Axtarış yüklənmədi.', 'Поиск недоступен.');
      });
  }

  const calendar = document.querySelector('#availabilityCalendar');
  if (calendar) {
    const busy = new Set(JSON.parse(calendar.dataset.dates));
    const date = new Date();
    date.setDate(1);
    const header = make('div', undefined, 'calendar-header');
    const prev = make('button', '←');
    const next = make('button', '→');
    const label = make('strong');
    label.setAttribute('aria-live', 'polite');
    prev.setAttribute('aria-label', tr('Əvvəlki ay', 'Предыдущий месяц'));
    next.setAttribute('aria-label', tr('Növbəti ay', 'Следующий месяц'));
    header.append(prev, label, next);
    const grid = make('div', undefined, 'calendar-grid');
    calendar.append(header, grid);
    function draw() {
      label.textContent = date.toLocaleDateString(locale, {
        month: 'long',
        year: 'numeric',
      });
      const weekdays = tr('BE,ÇA,Ç,CA,C,Ş,B', 'Пн,Вт,Ср,Чт,Пт,Сб,Вс').split(
        ',',
      );
      grid.replaceChildren(...weekdays.map((name) => make('span', name)));
      for (let i = 0; i < (date.getDay() + 6) % 7; i++) {
        const blank = make('span', undefined, 'blank');
        blank.setAttribute('aria-hidden', 'true');
        grid.append(blank);
      }
      const year = date.getFullYear();
      const month = date.getMonth() + 1;
      const monthKey = year + '-' + String(month).padStart(2, '0');
      for (let day = 1; day <= new Date(year, month, 0).getDate(); day++) {
        const cell = make('span', day);
        if (busy.has(monthKey + '-' + String(day).padStart(2, '0'))) {
          cell.className = 'busy';
          cell.title = tr('Məşğul', 'Занято');
          cell.append(make('span', ' ' + cell.title, 'visually-hidden'));
        }
        grid.append(cell);
      }
    }
    prev.onclick = () => {
      date.setMonth(date.getMonth() - 1);
      draw();
    };
    next.onclick = () => {
      date.setMonth(date.getMonth() + 1);
      draw();
    };
    draw();
  }

  for (const slider of document.querySelectorAll('.compare-slider')) {
    slider.addEventListener('input', () => {
      slider
        .closest('.comparison')
        .querySelector('.compare-grid img:last-child').style.clipPath =
        `inset(0 0 0 ${slider.valueAsNumber}%)`;
    });
  }

  for (const button of document.querySelectorAll('.share-project')) {
    button.addEventListener('click', async () => {
      const url = document.querySelector('link[rel=canonical]').href;
      try {
        if (navigator.share) {
          await navigator.share({ title: document.title, url });
          return;
        }
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
      try {
        await navigator.clipboard.writeText(url);
        button.textContent = tr('Link kopyalandı', 'Ссылка скопирована');
      } catch {
        window.prompt(
          tr(
            'Paylaşmaq üçün linki kopyalayın',
            'Скопируйте ссылку для публикации',
          ),
          url,
        );
      }
    });
  }

  const analyticsId = document.documentElement.dataset.analytics;
  if (analyticsId) {
    const ask = make(
      'button',
      tr('Statistikaya razılıq ver', 'Разрешить статистику'),
      'btn',
    );
    document.querySelector('footer .footer')?.append(ask);
    ask.onclick = () => {
      ask.disabled = true;
      const script = make('script');
      script.async = true;
      script.src =
        'https://www.googletagmanager.com/gtag/js?id=' +
        encodeURIComponent(analyticsId);
      window.dataLayer ||= [];
      window.gtag = function () {
        window.dataLayer.push(arguments);
      };
      window.gtag('js', new Date());
      window.gtag('config', analyticsId, {
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      });
      script.onload = () => {
        document.addEventListener('ahadalifilms:conversion', (event) => {
          window.gtag('event', event.detail.name, {
            platform: event.detail.platform,
          });
        });
        ask.remove();
      };
      script.onerror = () => {
        window.dataLayer.length = 0;
        script.remove();
        ask.textContent = tr(
          'Statistika yüklənmədi. Yenidən cəhd et',
          'Статистика недоступна. Повторить',
        );
        ask.disabled = false;
      };
      document.head.append(script);
    };
  }
})();

const pictureDialog = document.querySelector('.picture-dialog');
if (pictureDialog && typeof pictureDialog.showModal === 'function') {
  let opener;
  document.addEventListener('click', event => {
    // Gallery photos use the full-screen viewer below; this dialog serves the equipment shelf.
    const item = event.target.closest('.shelf-object');
    if (!item || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const source = item.querySelector('img');
    if (!source || pictureDialog.open) return;
    event.preventDefault();
    opener = item;
    const name = item.querySelector('strong').textContent;
    const image = pictureDialog.querySelector('img');
    image.src = source.currentSrc || source.src;
    image.alt = name;
    pictureDialog.querySelector('h2').textContent = name;
    pictureDialog.setAttribute('aria-label',name);
    pictureDialog.querySelector('p').textContent = item.dataset.detail;
    pictureDialog.showModal();
  });
  pictureDialog.querySelector('button').addEventListener('click', () => pictureDialog.close());
  pictureDialog.addEventListener('close', () => {
    if (pictureDialog.classList.contains('viewer18')) return;
    pictureDialog.querySelector('img').removeAttribute('src');
    opener?.focus({ preventScroll: true });
  });
}

// Photo gallery: album filter, masonry order, full-screen viewer with zoom/swipe and optional watermark.
(() => {
  const grid = document.querySelector('.photo-grid');
  const dialog = document.querySelector('.picture-dialog');
  if (!grid || !dialog) return;
  const lang = document.documentElement.lang === 'ru';
  const english = document.documentElement.lang === 'en';
  const tr = (az, ru) => lang ? ru : english ? (window.AHAD_EN || {})[az] ?? az : az;
  const all = Array.from(grid.querySelectorAll('.gallery-photo'));
  const albums = Array.from(new Set(all.map(photo => photo.dataset.album).filter(Boolean)));
  let visible = all;
  const button = (text, name, action) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.setAttribute('aria-label', name);
    b.onclick = action;
    return b;
  };
  if (albums.length) {
    const bar = document.createElement('div');
    bar.className = 'albums18';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', tr('Albomlar','Альбомы'));
    for (const album of [null, ...albums]) {
      const name = album ?? tr('Hamısı','Все');
      const count = album ? all.filter(p => p.dataset.album === album).length : all.length;
      const control = button(name, name + ' · ' + count, () => {
        for (const b of bar.children) b.setAttribute('aria-pressed', String(b === control));
        visible = all.filter(p => {
          p.hidden = !!album && p.dataset.album !== album;
          return !p.hidden;
        });
      });
      const badge = document.createElement('span');
      badge.textContent = count;
      control.append(badge);
      control.setAttribute('aria-pressed', String(album === null));
      bar.append(control);
    }
    grid.before(bar);
  }
  // A short row unit keeps the visual order aligned with the admin list.
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(entries => {
      for (const {target, contentRect} of entries) {
        if (contentRect.height > 0) target.style.gridRowEnd = 'span ' + (Math.ceil(contentRect.height / 4) + 5);
      }
    });
    grid.classList.add('masonry18');
    all.forEach(p => observer.observe(p));
  }
  for (const p of all) {
    const thumb = p.querySelector('img');
    const fail = () => {
      thumb.hidden = true;
      p.querySelector('.photo-error18').hidden = false;
      p.classList.add('broken18');
    };
    thumb.addEventListener('error', fail, {once:true});
    if (thumb.complete && !thumb.naturalWidth) fail();
  }
  if (typeof dialog.showModal !== 'function') return;
  const image = dialog.querySelector('img');
  image.referrerPolicy = 'no-referrer';
  const title = dialog.querySelector('h2');
  const description = dialog.querySelector('p');
  const close = dialog.querySelector('button');
  const node = cls => Object.assign(document.createElement('div'), {className: cls});
  const tools = node('photo-tools18'), stage = node('photo-stage18'), caption = node('caption18');
  const counter = node('counter18'), failure = node('failed18');
  const stamp = Object.assign(document.createElement('span'), {className:'stamp18',textContent:'AHADALIFILMS'});
  const retry = button(tr('Yenidən aç','Повторить'),tr('Yenidən aç','Повторить'),()=>show(current));
  failure.append(tr('Foto yüklənmədi','Не удалось загрузить фото'), retry);
  failure.hidden = true;
  counter.setAttribute('aria-live','polite');
  let current = 0, scale = 1, x = 0, y = 0;
  const points = new Map();
  const clamp = (n,limit) => Math.max(-limit,Math.min(n,limit));
  const paint = () => {
    const fit = Math.min(stage.clientWidth / (image.naturalWidth || 1),stage.clientHeight / (image.naturalHeight || 1));
    x = clamp(x, Math.max(0,(image.naturalWidth * fit * scale - stage.clientWidth)/2));
    y = clamp(y, Math.max(0,(image.naturalHeight * fit * scale - stage.clientHeight)/2));
    image.style.transform = 'translate('+x+'px,'+y+'px) scale('+scale+')';
    if (!stamp.hidden && image.naturalWidth) {
      const insetX = (stage.clientWidth - image.naturalWidth * fit) / 2;
      const insetY = (stage.clientHeight - image.naturalHeight * fit) / 2;
      stamp.style.right = Math.max(0,insetX) + 12 + 'px';
      stamp.style.bottom = Math.max(0,insetY) + 12 + 'px';
      stamp.style.maxWidth = Math.max(60,image.naturalWidth * fit - 24) + 'px';
    }
    minus.disabled = scale <= 1;
    plus.disabled = scale >= 5;
    stage.classList.toggle('zoomed18',scale>1);
  };
  const zoom = value => {scale = Math.min(5,Math.max(1,value)); paint();};
  const prev = button('←',tr('Əvvəlki foto','Предыдущее фото'),()=>show(current-1));
  const next = button('→',tr('Növbəti foto','Следующее фото'),()=>show(current+1));
  const minus = button('−',tr('Kiçilt','Уменьшить'),()=>zoom(scale-0.5));
  const plus = button('+',tr('Böyüt','Увеличить'),()=>zoom(scale+0.5));
  // Share the open photo (/gallery/#<gallery item id>) and keep its comments panel in step.
  const shareName = tr('Paylaş', 'Поделиться');
  const share = button('⤴', shareName, () => {
    const photo = visible[current];
    const url = new URL(document.querySelector('link[rel=canonical]')?.href || location.href);
    url.hash = photo.id;
    if (window.ahadalifilmsShare) window.ahadalifilmsShare(url.href, photo.getAttribute('aria-label'), null);
    else window.prompt(tr('Paylaşmaq üçün linki kopyalayın', 'Скопируйте ссылку для публикации'), url.href);
  });
  share.classList.add('photo-share18');
  const panel = dialog.querySelector('.photo-comments-panel');
  const commentSection = panel?.querySelector('[data-project-id]');
  tools.append(prev,counter,next,minus,plus,share,close);
  stage.append(image,stamp,failure);
  caption.append(title,description);
  dialog.classList.add('viewer18');
  dialog.removeAttribute('aria-labelledby');
  dialog.append(tools,stage,caption);
  if (panel) dialog.append(panel);
  if (window.ResizeObserver) new ResizeObserver(() => {
    if (dialog.open && !image.hidden) paint();
  }).observe(stage);
  image.onload = () => { stage.removeAttribute('aria-busy'); paint(); };
  image.onerror = () => {
    if (!dialog.open || !image.hasAttribute('src')) return;
    stage.removeAttribute('aria-busy');
    image.hidden = stamp.hidden = plus.disabled = minus.disabled = true;
    failure.hidden = false;
  };
  function show(i) {
    current = (i + visible.length) % visible.length;
    const photo = visible[current];
    const name = photo.getAttribute('aria-label');
    title.textContent = photo.dataset.name;
    description.textContent = photo.dataset.detail;
    caption.hidden = !title.textContent && !description.textContent;
    caption.scrollTop = 0;
    dialog.setAttribute('aria-label', name);
    counter.textContent = (current+1)+' / '+visible.length;
    next.disabled = prev.disabled = visible.length === 1;
    failure.hidden = true;
    image.hidden = false;
    stamp.hidden = !photo.querySelector('.stamp18');
    stage.setAttribute('aria-busy','true');
    image.alt = name;
    image.src = photo.href;
    if (commentSection && commentSection.dataset.projectId !== photo.id) {
      commentSection.dataset.projectId = photo.id;
      const status = commentSection.querySelector('[role=status]');
      if (status) status.textContent = '';
      window.ahadalifilmsLoadComments?.();
    }
    points.clear();
    x = y = 0;
    zoom(1);
    if (!dialog.open) {dialog.showModal(); close.focus();}
    if (image.complete && image.naturalWidth) image.onload();
  }
  grid.addEventListener('click', e => {
    const p = e.target.closest('.gallery-photo');
    if (!p || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    show(visible.indexOf(p));
  });
  dialog.addEventListener('close',()=>{ points.clear(); visible[current]?.focus({preventScroll:true}); });
  dialog.addEventListener('keydown', e=>{
    if (e.target.closest('input,textarea,select,summary,.photo-comments-panel')) return;
    if (e.key === 'ArrowLeft') prev.click();
    if (e.key === 'ArrowRight') next.click();
    if (e.key === '+' || e.key === '=') plus.click();
    if (e.key === '-') minus.click();
  });
  stage.addEventListener('dblclick',()=>{ if (!image.hidden) zoom(scale>1 ? 1 : 2); });
  const distance = () => {
    const [a,b] = points.values();
    return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY));
  };
  let start, pinch;
  stage.addEventListener('pointerdown',e=>{
    if (e.target.closest('button') || e.button !== 0 || points.size >= 2) return;
    stage.setPointerCapture(e.pointerId);
    points.set(e.pointerId,e);
    if (points.size === 1) start = scale===1 ? e : null;
    else { start=null; pinch=scale/distance(); }
  });
  stage.addEventListener('pointermove',e=>{
    const old=points.get(e.pointerId);
    if (!old || image.hidden) return;
    points.set(e.pointerId,e);
    if (points.size===2) zoom(pinch * distance());
    else if (scale>1) {x+=e.clientX-old.clientX; y+=e.clientY-old.clientY; paint();}
  });
  stage.addEventListener('pointercancel',e=>{points.delete(e.pointerId);start=null;});
  stage.addEventListener('pointerup',e=>{
    if (!points.delete(e.pointerId) || !start || scale>1) return;
    const dx=e.clientX-start.clientX, dy=e.clientY-start.clientY;
    start=null;
    if (Math.abs(dx)>46 && Math.abs(dx)>1.4*Math.abs(dy)) (dx<0 ? next : prev).click();
  });
  // A shared or admin link such as /gallery/#<gallery item id> opens that photo.
  let linked = null;
  try { linked = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch {}
  if (linked && all.includes(linked)) show(visible.indexOf(linked));
})();
