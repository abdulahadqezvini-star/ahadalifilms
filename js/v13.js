'use strict';

(() => {
  const base = document.documentElement.dataset.base || '/';
  const lang = document.documentElement.lang === 'ru' ? 'ru' : 'az';
  const locale = lang === 'ru' ? 'ru-RU' : 'az-AZ';
  const tr = (az, ru) => (lang === 'ru' ? ru : az);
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

  const search = document.querySelector('#siteSearch');
  if (search) {
    const output = document.querySelector('#searchResults');
    const normalize = (text) =>
      text.normalize('NFC').toLocaleLowerCase(locale).replace(/[ıi]/g, 'i');
    const translate = (item) => item?.[lang] || item?.az || '';
    fetch(base + 'data/search.json')
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((items) => {
        const index = items.map((item) => ({
          title: translate(item.title),
          url: item.url,
          fragment: item.fragment,
          text: normalize(
            [item.title, item.description, item.category]
              .map(translate)
              .join(' '),
          ),
        }));
        function render() {
          const words = normalize(search.value.trim()).split(/\s+/);
          const matches = index
            .filter((item) => words.every((word) => item.text.includes(word)))
            .slice(0, 100);
          if (!matches.length) {
            output.replaceChildren(
              make('p', tr('Nəticə tapılmadı.', 'Ничего не найдено.')),
            );
            return;
          }
          output.replaceChildren(
            ...matches.map((item) => {
              const link = make('a', item.title, 'search-item');
              link.href = base + tr('', 'ru/') + item.url + '/' + (item.fragment ? '#' + encodeURIComponent(item.fragment) : '');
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
      const monthName = ['yanvar','fevral','mart','aprel','may','iyun','iyul','avqust','sentyabr','oktyabr','noyabr','dekabr'][date.getMonth()];
      label.textContent = lang === 'az' ? monthName + ' ' + date.getFullYear() :
        date.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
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
    const item = event.target.closest('.shelf-object,.gallery-photo');
    if (!item || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const source = item.querySelector('img');
    if (!source || pictureDialog.open) return;
    event.preventDefault();
    const name = item.querySelector('strong').textContent;
    const image = pictureDialog.querySelector('img');
    opener = item;
    image.src = item.classList.contains('gallery-photo') ? item.href :
      item.dataset.photo || source.currentSrc || source.src;
    image.alt = name;
    pictureDialog.querySelector('h2').textContent = name;
    pictureDialog.setAttribute('aria-label',name);
    pictureDialog.querySelector('p').textContent = item.dataset.detail;
    pictureDialog.showModal();
  });
  pictureDialog.querySelector('button').addEventListener('click', () => pictureDialog.close());
  pictureDialog.addEventListener('close', () => {
    pictureDialog.querySelector('img').removeAttribute('src');
    opener?.focus({ preventScroll: true });
  });
}
