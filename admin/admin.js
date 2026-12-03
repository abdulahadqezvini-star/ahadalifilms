import {
  MAX_REQUEST_BYTES,
  MAX_IMAGE_BASE64,
  MAX_IMAGE_EDGE,
  assetReferences,
  httpsUrl,
  isImage,
  projectMediaId,
  validateContent,
  validateUploads,
} from '../js/studio-content.mjs';

const $ = (id) => document.getElementById(id);
const base = new URL('../', import.meta.url);
const api = new URL('.netlify/functions/studio', base);
const draftKey = 'ahadalifilms-v13-draft';
let data, revision, password;
let local = false;
let tab = 'projects';
let history = [];
let uploads = {};
let publishedPreviews = {};
let editing = null;
const tabs = {
  projects: 'Portfolio / media',
  featured: 'Seçilmiş layihələr',
  siteCopy: 'Bölmə adları və menyu',
  stats: 'Ziyarət statistikası',
  inbox: 'Göndərilən rəylər',
  equipment: 'Avadanlıqlar',
  gallery: 'Foto qalereya',
  services: 'Xidmətlər',
  tools: 'Proqramlar və AI',
  reviews: 'Müştəri rəyləri',
  comparisons: 'Before / After',
  calendar: 'Sifariş təqvimi',
  faq: 'FAQ',
  settings: 'Sayt / sosial linklər',
};
const schemas = {
  projects: [
    [
      'platform',
      'Platforma',
      'select',
      ['youtube', 'tiktok', 'instagram', 'mp4', 'image'],
    ],
    ['url', 'Video / şəkil linki', 'url'],
    ['section', 'Bölmə', 'select', ['portfolio', 'music', 'shorts', 'bts']],
    ['ratio', 'Format', 'select', ['16:9', '9:16', '1:1', '4:5']],
    ['title', 'Başlıq', 'pair'],
    ['description', 'Açıqlama', 'pair'],
    ['category', 'Kateqoriya (AI, toy, reklam və s.)', 'pair'],
    ['cover', 'Örtük şəkli', 'image'],
    ['localVideo', 'Lokal video yolu (mövcuddursa)', 'text'],
    ['published', 'Yayımla', 'checkbox'],
  ],
  equipment: [
    ['name', 'Model', 'text'],
    [
      'category',
      'Kateqoriya',
      'select',
      ['camera', 'lens', 'drone', 'light', 'audio', 'gimbal'],
    ],
    ['quantity', 'Say', 'number'],
    ['description', 'Məlumat', 'pair'],
    ['image', 'Şəkil', 'image'],
    ['imageSource', 'Şəklin mənbə linki', 'url'],
    ['imageCredit', 'Şəklin müəllifi və ya mənbə adı', 'text'],
    ['published', 'Yayımla', 'checkbox'],
  ],
  gallery: [
    ['image', 'Çəkiliş fotosu', 'image'],
    ['title', 'Foto adı', 'pair'],
    ['description', 'Açıqlama', 'pair'],
    ['published', 'Qalereyada göstər', 'checkbox'],
  ],
  services: [
    ['image', 'Xidmətin fon şəkli', 'image'],
    ['title', 'Başlıq', 'pair'],
    ['description', 'Məlumat', 'pair'],
    ['published', 'Yayımla', 'checkbox'],
  ],
  tools: [
    ['name', 'Proqram / alət', 'text'],
    ['category', 'Kateqoriya', 'select', ['software', 'ai']],
    ['description', 'Məlumat', 'pair'],
    ['image', 'Loqo / şəkil', 'image'],
    ['published', 'Yayımla', 'checkbox'],
  ],
  reviews: [
    ['title', 'Müştərinin adı', 'pair'],
    ['description', 'Real rəy', 'pair'],
    ['image', 'Şəkil (icazə ilə)', 'image'],
    ['published', 'Yayımla', 'checkbox'],
  ],
  comparisons: [
    ['title', 'Başlıq', 'pair'],
    ['before', 'Orijinal', 'image'],
    ['after', 'Montaj edilmiş', 'image'],
    ['published', 'Yayımla', 'checkbox'],
  ],
  faq: [
    ['title', 'Sual', 'pair'],
    ['description', 'Cavab', 'pair'],
    ['published', 'Yayımla', 'checkbox'],
  ],
  settings: [
    ['youtube', 'YouTube profil linki', 'url'],
    ['tiktok', 'TikTok profil linki', 'url'],
    ['heroTitle', 'Ana səhifə başlığı', 'pair'],
    ['heroText', 'Ana səhifə mətni', 'pair'],
    ['about', 'Haqqımda', 'pair'],
    ['portrait', 'Portret', 'image'],
    ['showreel', 'Hero video ID-si (YouTube)', 'text'],
    ['hiddenPages', 'Menyudan gizlədiləcək səhifələr (vergüllə)', 'csv'],
    ['analyticsId', 'GA4 ID (istəyə görə)', 'text'],
  ],
};

const status = (text) => {
  $('status').textContent = text;
};
function checkpoint() {
  history.push({ data: structuredClone(data), uploads: { ...uploads } });
  if (history.length > 30) history.shift();
}
function usedUploads(content, images) {
  const used = assetReferences(content);
  return Object.fromEntries(
    Object.entries(images).filter(([path]) => used.has(path)),
  );
}
function title(record) {
  return record.title?.az || record.name || record.id || 'Yeni';
}
function imageUrl(path, pending = {}) {
  const images = [pending, uploads, publishedPreviews].find((group) =>
    Object.hasOwn(group, path),
  );
  const encoded = images?.[path];
  return encoded
    ? 'data:image/webp;base64,' + encoded
    : path && isImage(path)
      ? new URL(path, base).href
      : '';
}
function showImage(image, path, pending) {
  const src = imageUrl(path, pending);
  if (src) image.src = src;
  else image.removeAttribute('src');
}

async function call(method, body, query = {}) {
  const url = new URL(api);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const encoded = btoa(
    String.fromCharCode(...new TextEncoder().encode(password)),
  );
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Studio ' + encoded,
    },
    cache: 'no-store',
    ...(body ? { body } : {}),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw Error(
      'Server girişi açılmadı. Netlify-da GitHub-a bağlı TAM-LAYIHE versiyasını istifadə edin. Netlify Drop-da lokal önizləmə işləyir.',
    );
  }
  if (!response.ok) throw Error(result.error || 'Server xətası.');
  return result;
}

function setLoading(loading) {
  $('preview').disabled = loading;
  $('loginForm').querySelector('button').disabled = loading;
  $('password').disabled = loading;
}

function checkedDraft(draft) {
  validateContent(draft?.data);
  const images = draft.uploads ?? {};
  // Old drafts could contain unused images after a canceled edit.
  if (typeof images !== 'object' || images === null || Array.isArray(images))
    throw Error('Backup şəkil məlumatı düzgün deyil.');
  const referenced = usedUploads(draft.data, images);
  validateUploads(draft.data, referenced);
  return { data: { ...draft.data, gallery: draft.data.gallery ?? [] }, uploads: referenced };
}

function draftStorage(mode, value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(draftKey, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('drafts', mode);
      const store = transaction.objectStore('drafts');
      const operation =
        mode === 'readonly'
          ? store.get('current')
          : store.put(value, 'current');
      transaction.oncomplete = () => {
        db.close();
        resolve(operation.result);
      };
      transaction.onabort = () => {
        db.close();
        reject(transaction.error);
      };
    };
  });
}

function enter() {
  data.gallery ??= [];
  tab = 'projects';
  $('login').hidden = true;
  $('studio').hidden = false;
  $('logout').hidden = false;
  $('mode').textContent = local
    ? 'Lokal demo. Qaralama bu brauzerdə saxlanılır.'
    : 'Server rejimi. Yayımlama GitHub commit-i yaradır və Netlify build-ini işə salır.';
  $('save').textContent = local
    ? 'Bu brauzerdə saxla'
    : 'Yadda saxla və yayımla';
  render();
}
$('loginForm').onsubmit = async (event) => {
  event.preventDefault();
  password = $('password').value;
  setLoading(true);
  status('Giriş yoxlanılır…');
  try {
    const result = await call('GET');
    validateContent(result.data);
    data = result.data;
    revision = result.revision;
    local = false;
    enter();
    status('Giriş uğurludur.');
  } catch (error) {
    password = '';
    status(error.message);
  } finally {
    $('password').value = '';
    setLoading(false);
  }
};
$('preview').onclick = async () => {
  setLoading(true);
  try {
    const saved = await draftStorage('readonly').catch(() => undefined);
    let legacy;
    try {
      legacy = localStorage.getItem(draftKey);
    } catch {}
    if (saved || legacy) {
      ({ data, uploads } = checkedDraft(saved || JSON.parse(legacy)));
    } else {
      const response = await fetch(new URL('data/content.json', base));
      if (!response.ok)
        throw Error('Lokal məzmun yüklənmədi. Saytı HTTP server ilə açın.');
      data = await response.json();
      validateContent(data);
    }
    local = true;
    enter();
    status('Lokal demo açıldı.');
  } catch (error) {
    status(error.message);
  } finally {
    setLoading(false);
  }
};
$('logout').onclick = () => {
  if (!confirmDiscard()) return;
  password = '';
  revision = '';
  data = null;
  uploads = {};
  publishedPreviews = {};
  history = [];
  closeEditor();
  $('editor').replaceChildren();
  $('list').replaceChildren();
  $('tabs').replaceChildren();
  $('studio').hidden = true;
  $('login').hidden = false;
  $('logout').hidden = true;
  $('password').focus();
  status('Çıxış edildi.');
};

function el(tag, text, cls) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (cls) element.className = cls;
  return element;
}
function btn(text, action, label) {
  const button = el('button', text);
  button.type = 'button';
  if (label) button.setAttribute('aria-label', label);
  button.onclick = action;
  return button;
}
function confirmDiscard() {
  return (
    !editing?.dirty ||
    confirm('Formadakı hazırlanmamış dəyişikliklər silinsin?')
  );
}
function closeEditor() {
  editing?.dispose.forEach((dispose) => dispose());
  editing = null;
  $('editor').hidden = true;
}

function render() {
  closeEditor();
  $('tabs').replaceChildren();
  for (const [key, name] of Object.entries(tabs)) {
    const button = btn(name, () => {
      if (tab === key || !confirmDiscard()) return;
      tab = key;
      render();
    });
    button.setAttribute('aria-pressed', String(key === tab));
    if (key === tab) button.className = 'active';
    $('tabs').append(button);
  }
  $('sectionTitle').textContent = tabs[tab];
  $('add').hidden = ['settings', 'featured', 'stats', 'inbox', 'siteCopy'].includes(tab);
  const list = $('list');
  list.replaceChildren();
  if (tab === 'siteCopy') {
    renderSiteCopy(list);
    return;
  }
  if (tab === 'featured') {
    renderFeatured(list);
    return;
  }
  if (tab === 'stats' || tab === 'inbox') {
    if (local) list.append(el('p', 'Bu bölmə Netlify server girişində işləyir.'));
    else if (tab === 'stats') renderStats(list);
    else renderInbox(list);
    return;
  }
  if (tab === 'settings') {
    edit(data.settings, null);
    return;
  }
  if (tab === 'calendar') {
    const input = el('input');
    input.type = 'date';
    input.setAttribute('aria-label', 'Məşğul tarix');
    const row = el('div', undefined, 'record');
    row.append(
      input,
      btn('Məşğul tarix əlavə et', () => {
        if (
          !input.value ||
          data.calendar.includes(input.value) ||
          !input.reportValidity()
        )
          return;
        checkpoint();
        data.calendar.push(input.value);
        data.calendar.sort();
        render();
      }),
    );
    list.append(row);
    for (const date of data.calendar) {
      const item = el('div', undefined, 'record');
      item.append(
        el('strong', date),
        btn(
          'Sil',
          () => {
            checkpoint();
            data.calendar = data.calendar.filter((value) => value !== date);
            render();
          },
          date + ' tarixini sil',
        ),
      );
      list.append(item);
    }
    return;
  }
  for (const [index, item] of data[tab].entries()) {
    const row = el('div', undefined, 'record');
    if (item.cover || item.image) {
      const image = el('img');
      showImage(image, item.cover || item.image);
      image.alt = '';
      image.loading = 'lazy';
      row.append(image);
    }
    const up = btn('↑', () => move(index, -1), title(item) + ' yuxarı');
    const down = btn('↓', () => move(index, 1), title(item) + ' aşağı');
    up.disabled = index === 0;
    down.disabled = index === data[tab].length - 1;
    row.append(
      el('strong', title(item)),
      el('small', item.published ? 'Aktiv' : 'Qaralama'),
      up,
      down,
      btn('Redaktə', () => {
        if (confirmDiscard()) edit(item, index);
      }),
      btn('Sil', () => {
        if (!confirmDiscard() || !confirm('Bu qeydi silmək istəyirsiniz?'))
          return;
        checkpoint();
        data[tab].splice(index, 1);
        uploads = usedUploads(data, uploads);
        render();
      }),
    );
    list.append(row);
  }
}

function move(index, direction) {
  const next = index + direction;
  if (next < 0 || next >= data[tab].length || !confirmDiscard()) return;
  checkpoint();
  [data[tab][index], data[tab][next]] = [data[tab][next], data[tab][index]];
  render();
}
$('add').onclick = () => {
  if (tab === 'calendar') {
    $('list').querySelector('input').focus();
    return;
  }
  if (!confirmDiscard()) return;
  const item = { id: crypto.randomUUID() };
  if (tab === 'projects') item.featured = false;
  for (const [key, , type, options] of schemas[tab]) {
    if (type === 'pair') item[key] = { az: '', ru: '' };
    else if (type === 'checkbox') item[key] = key === 'published';
    else if (type === 'select') item[key] = options[0];
    else if (type === 'number') item[key] = 1;
    else item[key] = '';
  }
  edit(item, -1);
};

function labelInput(text, input) {
  const label = el('label', text);
  label.append(input);
  return label;
}
function optionList(input, values) {
  for (const value of values) {
    const option = el('option', value === 'auto' ? 'Orijinal nisbət' : value);
    option.value = value;
    input.append(option);
  }
}
function field(form, label, type, value, onInput, options) {
  const input = el(
    type === 'select' ? 'select' : type === 'textarea' ? 'textarea' : 'input',
  );
  if (type === 'select') optionList(input, options);
  else if (type !== 'textarea') input.type = type;
  if (type === 'checkbox') input.checked = !!value;
  else input.value = value ?? '';
  if (type === 'number') {
    input.min = 1;
    input.max = 1000;
    input.required = true;
  }
  input.oninput = () =>
    onInput(
      type === 'checkbox'
        ? input.checked
        : type === 'number'
          ? input.valueAsNumber
          : input.value,
    );
  form.append(labelInput(label, input));
}

function cropImage(bitmap, ratio, x, y) {
  const [rw, rh] =
    ratio === 'auto'
      ? [bitmap.width, bitmap.height]
      : ratio.split(':').map(Number);
  const aspect = rw / rh;
  const width = Math.min(bitmap.width, bitmap.height * aspect);
  const height = Math.min(bitmap.height, bitmap.width / aspect);
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(width, height));
  const canvas = el('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas
    .getContext('2d')
    .drawImage(
      bitmap,
      ((bitmap.width - width) * x) / 100,
      ((bitmap.height - height) * y) / 100,
      width,
      height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  for (const quality of [0.85, 0.75, 0.65, 0.55, 0.45, 0.35]) {
    const encoded = canvas.toDataURL('image/webp', quality);
    if (!encoded.startsWith('data:image/webp;base64,'))
      throw Error('Bu brauzer WebP ixracını dəstəkləmir.');
    const base64 = encoded.split(',')[1];
    if (base64.length <= MAX_IMAGE_BASE64) return base64;
  }
  throw Error('Şəkil çox böyükdür. Daha kiçik şəkil seçin.');
}

function imageField(form, editor, key, label) {
  const wrapper = el('div', undefined, 'wide');
  const input = el('input');
  const preview = el('img', undefined, 'preview-image');
  preview.alt = label + ' · önizləmə';
  input.value = editor.target[key] || '';
  showImage(preview, input.value);
  input.oninput = () => {
    editor.target[key] = input.value.trim();
    showImage(preview, editor.target[key], editor.pending);
  };
  const file = el('input');
  file.type = 'file';
  file.accept = 'image/jpeg,image/png,image/webp';
  const crop = el('select');
  optionList(crop, ['auto', '16:9', '9:16', '1:1', '4:5']);
  crop.value = editor.target.ratio || 'auto';
  const axes = [el('input'), el('input')];
  for (const axis of axes) {
    axis.type = 'range';
    axis.min = 0;
    axis.max = 100;
    axis.value = 50;
  }
  let bitmap;
  let path;
  let generation = 0;
  editor.dispose.push(() => bitmap?.close());

  function updateCrop() {
    if (!bitmap) return;
    const encoded = cropImage(
      bitmap,
      crop.value,
      ...axes.map((axis) => axis.valueAsNumber),
    );
    path ||= 'assets/uploads/' + crypto.randomUUID() + '.webp';
    editor.pending[path] = encoded;
    editor.target[key] = path;
    input.value = path;
    editor.dirty = true;
    showImage(preview, path, editor.pending);
  }
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    const current = ++generation;
    editor.loading++;
    editor.apply.disabled = true;
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type))
        throw Error('JPG, PNG və ya WebP şəkli seçin.');
      if (selected.size > 20 * 1024 * 1024)
        throw Error('Şəkil maksimum 20 MB ola bilər.');
      const next = await createImageBitmap(selected);
      if (editing !== editor || generation !== current) {
        next.close();
        return;
      }
      if (next.width * next.height > 40_000_000) {
        next.close();
        throw Error('Şəkil maksimum 40 meqapiksel ola bilər.');
      }
      bitmap?.close();
      bitmap = next;
      updateCrop();
      status('Şəkil hazırdır.');
    } catch (error) {
      if (editing === editor && generation === current)
        status(error.message || 'Şəkil açıla bilmədi.');
    } finally {
      editor.loading--;
      editor.apply.disabled = editor.loading > 0;
    }
  };
  for (const control of [crop, ...axes]) {
    control.onchange = () => {
      try {
        updateCrop();
      } catch (error) {
        status(error.message);
      }
    };
  }
  wrapper.append(
    labelInput(label + ' (HTTPS link və ya lokal şəkil yolu)', input),
    labelInput('Şəkil faylı · ' + label, file),
    labelInput('Kəsmə formatı', crop),
    labelInput('Üfüqi mərkəz', axes[0]),
    labelInput('Şaquli mərkəz', axes[1]),
    preview,
  );
  form.append(wrapper);
}

function prepareProject(item, previous) {
  if (!httpsUrl(item.url)) throw Error('Tam HTTPS linki tələb olunur.');
  const social = ['youtube', 'tiktok', 'instagram'].includes(item.platform);
  if (social) {
    const id = projectMediaId(item.platform, item.url);
    if (!id)
      throw Error('Seçilmiş platformaya uyğun tam paylaşım linki daxil edin.');
    if (
      previous &&
      id !== previous.id &&
      item.localVideo === previous.localVideo
    )
      item.localVideo = '';
    item.id = id;
    if (
      item.platform === 'youtube' &&
      (!item.cover ||
        item.cover ===
          'https://i.ytimg.com/vi/' + previous?.id + '/maxresdefault.jpg')
    ) {
      item.cover = 'https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg';
    }
  }
  if (!item.cover)
    item.cover =
      item.platform === 'image' ? item.url : 'assets/video-preview.svg';
  if (!item.title.az.trim()) throw Error('Azərbaycan dilində başlıq yazın.');
}

function edit(record, index) {
  closeEditor();
  const form = $('editor');
  const apply = el('button', 'Dəyişiklikləri hazırla', 'gold');
  apply.type = 'submit';
  const editor = {
    target: structuredClone(record),
    pending: {},
    dirty: false,
    dispose: [],
    apply,
    loading: 0,
  };
  editing = editor;
  const target = editor.target;
  form.replaceChildren(
    el(
      'h2',
      index === -1
        ? 'Yeni qeyd'
        : 'Redaktə: ' + (tab === 'settings' ? 'Parametrlər' : title(record)),
    ),
  );
  form.hidden = false;
  form.oninput = () => {
    editor.dirty = true;
  };
  for (const [key, label, type, options] of schemas[tab]) {
    if (type === 'pair') {
      for (const lang of ['az', 'ru']) {
        field(
          form,
          label + ' · ' + lang.toUpperCase(),
          'textarea',
          target[key][lang],
          (value) => {
            target[key][lang] = value;
          },
        );
      }
    } else if (type === 'image') {
      imageField(form, editor, key, label);
    } else {
      const value = Array.isArray(target[key])
        ? target[key].join(', ')
        : target[key];
      field(
        form,
        label,
        type === 'csv' ? 'text' : type,
        value,
        (input) => {
          target[key] =
            type === 'csv'
              ? [
                  ...new Set(
                    input
                      .split(',')
                      .map((value) => value.trim())
                      .filter(Boolean),
                  ),
                ]
              : ['url', 'localVideo', 'showreel', 'analyticsId'].includes(
                    key,
                  ) || type === 'url'
                ? input.trim()
                : input;
        },
        options,
      );
    }
  }
  const actions = el('div', undefined, 'editor-actions');
  actions.append(apply, btn('Ləğv et', render));
  form.append(actions);
  form.onsubmit = (event) => {
    event.preventDefault();
    if (editor.loading) return;
    try {
      if (tab === 'projects') {
        prepareProject(target, index >= 0 ? record : null);
        if (
          data.projects.some((item, i) => i !== index && item.id === target.id)
        )
          throw Error('Bu video artıq mövcuddur.');
      }
      if (
        tab === 'equipment' &&
        target.image !== record.image &&
        (target.imageSource || '') === (record.imageSource || '') &&
        (target.imageCredit || '') === (record.imageCredit || '')
      ) {
        target.imageSource = '';
        target.imageCredit = '';
      }
      const next = { ...data };
      if (tab === 'settings') next.settings = target;
      else {
        next[tab] = [...data[tab]];
        if (index === -1) next[tab].push(target);
        else next[tab][index] = target;
      }
      validateContent(next);
      const images = usedUploads(next, { ...uploads, ...editor.pending });
      validateUploads(next, images);
      checkpoint();
      data = next;
      uploads = images;
      render();
      status(
        local
          ? 'Dəyişiklik hazırdır. Bu brauzerdə yadda saxlayın.'
          : 'Dəyişiklik hazırdır. Yayımlamaq üçün yuxarıdakı düyməyə basın.',
      );
    } catch (error) {
      status(error.message);
    }
  };
  if (tab !== 'settings') form.scrollIntoView({ block: 'start' });
}

$('undo').onclick = () => {
  if (!history.length) {
    status('Geri alınacaq dəyişiklik yoxdur.');
    return;
  }
  if (!confirmDiscard()) return;
  ({ data, uploads } = history.pop());
  render();
  status('Son dəyişiklik geri alındı.');
};

$('save').onclick = async () => {
  if (editing?.dirty || editing?.loading) {
    status('Açıq redaktəni əvvəlcə hazırlayın və ya ləğv edin.');
    return;
  }
  if (
    !local &&
    !confirm(
      'Dəyişikliklər GitHub-a yazılacaq və Netlify avtomatik build başlayacaq. Davam edilsin?',
    )
  )
    return;
  $('studio').inert = true;
  $('save').disabled = true;
  $('logout').disabled = true;
  try {
    if (local) {
      await draftStorage('readwrite', { data, uploads });
      try {
        localStorage.removeItem(draftKey);
      } catch {}
      status('Qaralama bu brauzerdə saxlanıldı.');
      return;
    }
    const body = JSON.stringify({ data, uploads, revision });
    if (new TextEncoder().encode(body).byteLength > MAX_REQUEST_BYTES)
      throw Error('Paket çox böyükdür. Daha az şəkillə saxlayın.');
    const result = await call('POST', body);
    revision = result.revision;
    if (Object.keys(uploads).length) publishedPreviews = { ...uploads };
    uploads = {};
    history = [];
    render();
    status(
      'GitHub commit yaradıldı: ' +
        revision +
        '\nNetlify panelində build statusunu yoxlayın.',
    );
  } catch (error) {
    status(
      local
        ? 'Qaralama brauzerdə saxlanmadı. Backup JSON çıxarın.'
        : error.message,
    );
  } finally {
    $('studio').inert = false;
    $('save').disabled = false;
    $('logout').disabled = false;
  }
};

$('export').onclick = () => {
  const link = el('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ data, uploads }, null, 2)], {
      type: 'application/json',
    }),
  );
  link.download = 'ahadalifilms-backup.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

$('importButton').onclick = () => $('import').click();

$('import').onchange = async () => {
  const input = $('import');
  const file = input.files[0];
  input.value = '';
  if (!file || !confirmDiscard()) return;
  $('studio').inert = true;
  $('logout').disabled = true;
  try {
    if (file.size > 16_000_000) throw Error('Backup faylı çox böyükdür.');
    const draft = checkedDraft(JSON.parse(await file.text()));
    checkpoint();
    ({ data, uploads } = draft);
    render();
    status('Backup hazırlandı. Dəyişiklikləri yadda saxlayın.');
  } catch {
    status('Backup açılmadı. AHADALIFILMS Studio JSON faylını seçin.');
  } finally {
    $('studio').inert = false;
    $('logout').disabled = false;
  }
};

function renderFeatured(list) {
  const projects = data.projects.filter(project => project.published);
  const ids = data.settings.featuredIds ?? projects.filter(project => project.featured).slice(0, 3).map(project => project.id);
  list.append(el('p', 'Layihələri seç və sırasını təyin et. Yuxarıdakı əsas video ayrıca idarə olunur.'));
  const form = el('form');
  form.className = 'featured-editor';
  const selectors = Array.from({ length: 3 }, (_, index) => {
    const row = el('label', (index + 1) + '-ci layihə');
    const select = el('select');
    row.append(select);
    select.add(new Option('Boş', ''));
    for (const project of projects) select.add(new Option(title(project), project.id));
    select.value = ids[index] || '';
    const cover = el('img');
    cover.alt = '';
    const update = () => {
      const project = projects.find(item => item.id === select.value);
      cover.hidden = !project?.cover;
      showImage(cover, project?.cover || '');
    };
    select.onchange = update;
    update();
    form.append(row, cover);
    return select;
  });
  const submit = el('button', 'Seçimi hazırla');
  submit.type = 'submit';
  form.append(submit);
  form.onsubmit = event => {
    event.preventDefault();
    const picked = selectors.map(select => select.value).filter(Boolean);
    if (new Set(picked).size !== picked.length) {
      status('Eyni layihəni bir dəfə seç.');
      return;
    }
    checkpoint();
    data.settings.featuredIds = picked;
    data.projects.forEach(project => { project.featured = picked.includes(project.id); });
    status('Sıra hazırlandı. Yayımlamaq üçün yuxarıdakı düyməni bas.');
    render();
  };
  list.append(form);
}

async function renderStats(list) {
  const panel = el('div');
  panel.append(el('p', 'Statistika yüklənir…'));
  list.append(panel);
  try {
    const { days } = await call('GET', undefined, { dashboard: 'stats' });
    const today = days.at(-1);
    const summary = el('p', 'Bu gün · ' + today.visitors + ' ziyarətçi · ' + today.sessions + ' giriş', 'visit-today');
    const table = el('table', undefined, 'visit-table');
    const caption = el('caption', 'Son 7 gün · Bakı vaxtı');
    const header = el('tr');
    for (const label of ['Tarix', 'Ziyarətçi', 'Giriş']) {
      const cell = el('th', label);
      cell.scope = 'col';
      header.append(cell);
    }
    const head = el('thead');
    const body = el('tbody');
    head.append(header);
    const max = Math.max(1, ...days.map(day => day.sessions));
    for (const { date, visitors, sessions } of days) {
      const row = el('tr');
      const day = el('th', date);
      day.scope = 'row';
      const count = el('td', String(sessions));
      const bar = el('meter');
      bar.max = max;
      bar.value = sessions;
      bar.setAttribute('aria-hidden', 'true');
      count.append(bar);
      row.append(day, el('td', String(visitors)), count);
      body.append(row);
    }
    table.append(caption, head, body);
    panel.replaceChildren(summary, table, el('p', 'Say aktivləşdiyi tarixdən başlayır. Ziyarətçilər brauzer üzrə təxmini hesablanır.'));
  } catch (error) {
    panel.replaceChildren(el('p', error.message));
  }
}

function renderInbox(list) {
  const states = { pending: 'Gözləyən', published: 'Yayımlanan', hidden: 'Gizlədilən' };
  const field = el('label', 'Rəy statusu');
  const select = el('select');
  for (const [key, label] of Object.entries(states)) select.add(new Option(label, key));
  field.append(select);
  const panel = el('div');
  panel.setAttribute('aria-live', 'polite');
  list.append(field, panel);
  let request = 0;
  async function load() {
    const sequence = ++request;
    const state = select.value;
    panel.replaceChildren(el('p', 'Rəylər yüklənir…'));
    try {
      const { reviews } = await call('GET', undefined, { dashboard: 'reviews', state });
      if (sequence !== request) return;
      panel.replaceChildren();
      if (!reviews.length) panel.append(el('p', 'Bu statusda rəy yoxdur.'));
      for (const review of reviews) {
        const record = el('article', undefined, 'record review-record');
        const actions = el('div');
        for (const [next, label] of Object.entries({ published: 'Yayımla', hidden: 'Gizlət', delete: 'Sil' })) {
          if (next === state) continue;
          actions.append(btn(label, async () => {
            if (next === 'delete' && !confirm('Bu rəy birdəfəlik silinsin?')) return;
            record.inert = true;
            try {
              await call('POST', JSON.stringify({ id: review.id, from: state, to: next }), { dashboard: 'reviews' });
              status(next === 'delete' ? 'Rəy silindi.' : 'Rəyin statusu dəyişdi.');
              await load();
            } catch (error) {
              status(error.message);
              record.inert = false;
            }
          }));
        }
        const date = new Intl.DateTimeFormat('az-AZ', { timeZone: 'Asia/Baku', dateStyle: 'medium' });
        record.append(el('strong', review.name), el('small', date.format(new Date(review.date))), el('p', review.text), actions);
        panel.append(record);
      }
    } catch (error) {
      if (sequence === request) panel.replaceChildren(el('p', error.message));
    }
  }
  select.onchange = load;
  load();
}

let siteLabelDefaults;

async function renderSiteCopy(list) {
  const container = el('div');
  container.append(el('p', 'Bölmə adları yüklənir…'));
  list.append(container);
  try {
    if (!siteLabelDefaults) {
      const response = await fetch(new URL('data/site-labels.json', base));
      if (!response.ok) throw Error('Bölmə adları yüklənmədi. Səhifəni yenilə.');
      siteLabelDefaults = await response.json();
    }
    if (tab !== 'siteCopy' || !container.isConnected) return;
    const current = data.settings.copy ?? {};
    const form = el('form', undefined, 'site-copy-editor');
    const scopedNames = {
      menu: 'Menyudakı adlar',
      titles: 'Səhifə başlıqları',
      sections: 'Səhifə daxilindəki bölmələr',
    };
    const hideable = ['portfolio', 'music', 'shorts', 'bts', 'services', 'gallery',
      'equipment', 'studio', 'about', 'booking', 'contact', 'reviews', 'search'];
    const visibility = new Map();
    const inputs = [];

    for (const [scope, groups] of Object.entries(siteLabelDefaults)) {
      const panel = el('details');
      panel.open = scope === 'menu';
      panel.append(el('summary', scopedNames[scope]));
      for (const [key, defaults] of Object.entries(groups)) {
        const row = el('fieldset');
        row.append(el('legend', key === 'home' ? 'Ana səhifənin brauzer başlığı' : defaults.az));
        const labels = {};
        for (const language of ['az', 'ru']) {
          const input = el('input');
          input.type = 'text';
          input.maxLength = 72;
          input.placeholder = defaults[language];
          input.value = current[scope]?.[key]?.[language] ?? '';
          input.lang = language;
          row.append(labelInput(language.toUpperCase(), input));
          labels[language] = input;
        }
        if (scope === 'titles' && hideable.includes(key)) {
          const checkbox = el('input');
          checkbox.type = 'checkbox';
          checkbox.checked = data.settings.hiddenPages.includes(key);
          row.append(labelInput('Menyudan və axtarış siyahısından gizlət', checkbox));
          visibility.set(key, checkbox);
        }
        inputs.push({ scope, key, labels });
        panel.append(row);
      }
      form.append(panel);
    }
    const apply = el('button', 'Dəyişiklikləri hazırla');
    apply.type = 'submit';
    form.append(apply, btn('Ləğv et', render));
    container.replaceChildren(el('p', 'AZ və RU adlarını ayrı redaktə et. Boş saxlanan sahədə standart ad göstərilir. Ana səhifənin böyük başlığı «Sayt / sosial linklər» bölməsindədir.'), form);
    const editor = { dirty: false, dispose: [], loading: 0 };
    editing = editor;
    form.oninput = () => { editor.dirty = true; };
    form.onsubmit = event => {
      event.preventDefault();
      const copy = {};
      for (const { scope, key, labels } of inputs) {
        const az = labels.az.value.trim();
        const ru = labels.ru.value.trim();
        if (az || ru) (copy[scope] ??= {})[key] = { az, ru };
      }
      const hiddenPages = [...visibility].filter(([, control]) => control.checked).map(([key]) => key);
      const next = { ...data, settings: { ...data.settings, copy, hiddenPages } };
      try {
        validateContent(next);
        checkpoint();
        data = next;
        render();
        status('Bölmə adları hazırdır. Dərc etmək üçün «Yadda saxla və yayımla» düyməsini bas.');
      } catch (error) {
        status(error.message);
      }
    };
  } catch (error) {
    container.replaceChildren(el('p', error.message));
  }
}
