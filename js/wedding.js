'use strict';

// Weddings can also be booked under photography, drone or live coverage.
// Keep the schedule opt-in for all services and out of saved drafts.
(() => {
  const form = document.querySelector('#bookingForm');
  const locationRow = form?.querySelector('#location')?.closest('.form-row');
  if (!locationRow) return;
  const copy = {
    az: {
      toggle: 'Toy çəkilişi planını əlavə et',
      title: 'Toy çəkilişi planı',
      hint: 'Yalnız lazım olan mərhələləri doldurun. Boş sətirlər WhatsApp mesajına əlavə olunmayacaq.',
      stages: ['Bəy evi', 'Gəlin evi', 'Park çəkilişi', 'Şadlıq sarayı'],
      time: 'Saat', address: 'Ünvan və ya xəritə linki'
    },
    ru: {
      toggle: 'Добавить план свадебной съёмки',
      title: 'План свадебной съёмки',
      hint: 'Заполните только нужные этапы. Пустые строки не попадут в сообщение WhatsApp.',
      stages: ['Дом жениха', 'Дом невесты', 'Съёмка в парке', 'Банкетный зал'],
      time: 'Время', address: 'Адрес или ссылка на карту'
    },
    en: {
      toggle: 'Add a wedding shoot schedule',
      title: 'Wedding shoot schedule',
      hint: 'Fill in just the stops you need. Blank rows are left out of the WhatsApp message.',
      stages: ["Groom’s home", "Bride’s home", 'Park shoot', 'Reception venue'],
      time: 'Time', address: 'Address or map link'
    }
  }[document.documentElement.lang.split('-')[0]] || null;
  if (!copy) return;

  const wrap = form.querySelector('#wedding-plan') || document.createElement('div');
  wrap.id = 'wedding-plan';
  wrap.className = 'wedding-plan';
  const label = document.createElement('label');
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.autocomplete = 'off';
  const panel = document.createElement('div');
  panel.id = 'wedding-stops';
  toggle.setAttribute('aria-controls', panel.id);
  label.append(toggle, copy.toggle);
  const hint = document.createElement('small');
  hint.textContent = copy.hint;
  panel.append(hint);
  wrap.append(label, panel);
  if (!wrap.isConnected) locationRow.after(wrap);

  const stops = copy.stages.map(stage => {
    const row = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = stage;
    const pair = document.createElement('div');
    row.append(legend, pair);
    panel.append(row);
    function field(type, caption) {
      const name = document.createElement('label');
      const input = document.createElement('input');
      input.type = type;
      input.autocomplete = 'off';
      name.append(caption, input);
      pair.append(name);
      return input;
    }
    const time = field('time', copy.time);
    const address = field('text', copy.address);
    address.maxLength = 320;
    return {stage, row, time, address};
  });

  function sync() {
    panel.hidden = !toggle.checked;
    stops.forEach(({row}) => { row.disabled = !toggle.checked; });
  }
  toggle.addEventListener('change', sync);
  window.addEventListener('pageshow', sync);
  form.addEventListener('reset', () => queueMicrotask(sync));
  sync();

  function openFromSearch() {
    if (window.location.hash !== '#' + wrap.id) return;
    toggle.checked = true;
    sync();
    requestAnimationFrame(() => {
      toggle.focus({preventScroll: true});
      wrap.scrollIntoView({block: 'start', behavior: 'instant'});
    });
  }
  window.addEventListener('hashchange', openFromSearch);
  openFromSearch();

  window.weddingPlanLines = () => {
    if (!toggle.checked) return [];
    const lines = [];
    for (const {stage, time, address} of stops) {
      const value = [time.value, address.value.trim()].filter(Boolean).join(' · ');
      if (value) lines.push(stage + ' — ' + value);
    }
    return lines.length ? ['', copy.title, ...lines] : [];
  };
})();
