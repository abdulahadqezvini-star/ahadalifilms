(() => {
  const section = document.querySelector('#collection');
  if (!section) return;
  const list = section.querySelector('.pick-list');
  const tools = section.querySelector('#pick-tools');
  const empty = section.querySelector('#pick-empty');
  const rows = new Map([...list.children].map(row => [row.dataset.key, row]));
  const selected = new Set();
  const copy = tools.querySelector('#pick-copy');
  const preview = tools.querySelector('a');
  const status = tools.querySelector('output');
  const fallback = tools.querySelector('[readonly]');
  const find = tools.querySelector('[type=search]');
  const norm = s => s.toLocaleLowerCase('az').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ı','i').replaceAll('ə','e');
  function update() {
    copy.disabled = !selected.size;
    copy.querySelector('span').textContent = '(' + selected.size + ')';
    preview.hidden = !selected.size;
    preview.href = location.pathname + '#v=' + [...selected].map(encodeURIComponent).join(',');
    status.textContent = '';
    fallback.hidden = true;
    let n = 0;
    for (const key of selected) rows.get(key).querySelector('b').textContent = ++n + '. ';
  }
  function filter() {
    const words = norm(find.value.trim()).split(/\s+/);
    let count = 0;
    for (const row of rows.values()) {
      const text = row.dataset.terms || norm(row.textContent);
      row.hidden = !words.every(word => text.includes(word));
      if (!row.hidden) count++;
    }
    empty.hidden = count > 0;
  }
  function load() {
    const viewing = location.hash.startsWith('#v=');
    tools.hidden = viewing;
    section.classList.toggle('viewing', viewing);
    document.querySelectorAll('a[data-lang]').forEach(a => a.hash = viewing ? location.hash : '');
    if (viewing) {
      const ordered = new Set();
      for (const key of location.hash.slice(3).split(',')) {
        try {
          const row = rows.get(decodeURIComponent(key));
          if (row) {row.hidden = false;ordered.add(row);}
        } catch { /* Ignore malformed IDs. */ }
      }
      list.replaceChildren(...ordered);
      empty.hidden = ordered.size > 0;
    } else {
      list.replaceChildren(...rows.values());
      filter();
      update();
    }
    section.hidden = false;
  }
  list.addEventListener('change', event => {
    if (!event.target.matches('.pick > label > input')) return;
    const row = event.target.closest('.pick');
    if (event.target.checked) selected.add(row.dataset.key);
    else {
      selected.delete(row.dataset.key);
      row.querySelector('b').textContent = '';
    }
    update();
  });
  tools.querySelector('#pick-clear').onclick = () => {
    for (const row of rows.values()) {
      row.querySelector('input').checked = false;
      row.querySelector('b').textContent = '';
    }
    selected.clear();
    update();
  };
  copy.onclick = async () => {
    const url = preview.href;
    try {
      await navigator.clipboard.writeText(url);
      if (preview.href === url) status.textContent = copy.dataset.ok;
    } catch {
      if (preview.href !== url) return;
      status.textContent = copy.dataset.fail;
      fallback.hidden = false;
      fallback.value = url;
      fallback.select();
    }
  };
  find.oninput = filter;
  // Use the same multilingual index as the main search. Keep local filtering offline.
  const base = document.documentElement.dataset.base;
  fetch(base + 'data/search.json', {cache:'no-cache'})
    .then(response => response.ok ? response.json() : [])
    .then(items => {
      for (const item of items) {
        if (!item.url.startsWith('project/')) continue;
        const row = rows.get(item.url.slice(8));
        if (row) row.dataset.terms = norm([item.title,item.description,item.category,item.sections,item.keywords]
          .flatMap(field => Object.values(field || {})).join(' '));
      }
      if (!tools.hidden) filter();
    }).catch(() => {});
  window.addEventListener('hashchange', load);
  load();
})();
