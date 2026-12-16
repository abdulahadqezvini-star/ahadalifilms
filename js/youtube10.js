const pending = new Map();
const ttl = 86400000;
const placeholderDescriptions = new Set([
  'Klip layihəsi AHADALIFILMS-in video işləri portfolioda təqdim olunur. Orijinal başlıq və mövcud video açıqlaması yüklənəndə burada göstərilir; tam məlumat üçün YouTube keçidini açın.',
  'Клип-проект представлен в портфолио видеоработ AHADALIFILMS. Оригинальное название и доступное описание видео будут показаны здесь; полная информация доступна по ссылке YouTube.',
]);
const empty = (key, text = '') => !text.trim() || (key === 'title'
  ? /^YouTube klipi \d+$/i.test(text.trim()) : placeholderDescriptions.has(text.trim()));
const fields = [['title', 'az'], ['title', 'ru'], ['description', 'az'], ['description', 'ru']];
const missing = item => fields.some(([key, lang]) => empty(key, item[key][lang]));

function valid(data, id) {
  return data?.id === id && typeof data.title === 'string' && data.title.trim() &&
    data.title.length <= 500 && typeof data.description === 'string' && data.description.length <= 8000;
}

async function lookup(id, timeout = 5200) {
  if (!/^[\w-]{11}$/.test(id)) return null;
  if (pending.has(id)) return pending.get(id);
  const key = 'ahadalifilms:youtube:v10:' + id;
  let cached;
  try {
    const result = JSON.parse(localStorage.getItem(key));
    if (valid(result, id)) {
      cached = result;
      if (Date.now() - result.time < ttl) return cached;
    }
  } catch {}
  const request = (async () => {
    try {
      const response = await fetch('/.netlify/functions/youtube-meta?id=' + id, {
        credentials: 'omit', signal: AbortSignal.timeout(timeout),
      });
      if (!response.ok) return cached;
      const data = await response.json();
      if (!valid(data, id)) return cached;
      if (!data.description && cached?.description) data.description = cached.description;
      try { localStorage.setItem(key, JSON.stringify({ ...data, time: Date.now() })); } catch {}
      return data;
    } catch { return cached; }
  })();
  pending.set(id, request);
  try { return await request; } finally { pending.delete(id); }
}

function merge(item, result) {
  for (const [key, lang] of fields) {
    if (result?.[key] && empty(key, item[key][lang])) item[key][lang] = result[key];
  }
}

// Bound the time spent waiting during a save, including on static preview servers.
export async function fillYouTube(projects) {
  const queue = projects.filter(item => item.platform === 'youtube' && !item.textMode && !item.hideInfo && missing(item));
  const deadline = Date.now() + 5500;
  async function worker() {
    while (queue.length && Date.now() < deadline) {
      const item = queue.shift();
      const result = await lookup(item.id, Math.max(1, deadline - Date.now()));
      merge(item, result);
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, queue.length) }, worker));
}

export function lookupYouTubeText(id) {
  return lookup(id);
}

export async function hydrateCards() {
  const cards = [...document.querySelectorAll('article[data-video-id]')];
  const detail = location.pathname.match(/\/project\/([\w-]{11})\/?(?:index\.html)?$/)?.[1];
  if (detail) {
    const heading = document.querySelector('.page-heading');
    if (heading) cards.push(heading);
  }
  async function worker() {
    while (cards.length) {
      const card = cards.shift();
      if (card.hasAttribute('data-text-mode')) continue;
      const id = card.dataset.videoId || detail;
      const heading = card.querySelector('h3,h1');
      const copy = card.querySelector('.card-content > p, h1 + p');
      const titleMissing = heading && empty('title', heading.textContent);
      const copyMissing = copy && empty('description', copy.textContent);
      if (!titleMissing && !copyMissing) continue;
      const result = await lookup(id);
      if (!result || !card.isConnected) continue;
      if (copyMissing && result.description) copy.textContent = result.description;
      if (!titleMissing) continue;
      heading.textContent = result.title;
      if (heading.tagName === 'H1') document.title = result.title + ' | AHADALIFILMS';
      const trigger = card.querySelector('.media-play');
      if (trigger) {
        trigger.dataset.title = result.title;
        const caption = document.documentElement.lang === 'ru' ? 'Смотреть на сайте' : 'Saytda izlə';
        trigger.setAttribute('aria-label', caption + ': ' + result.title);
      }
      const image = card.querySelector('img');
      if (image) image.alt = result.title;
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, cards.length) }, worker));
}
