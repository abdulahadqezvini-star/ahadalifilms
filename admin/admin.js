import { setupAdaptiveFields } from './adaptive-fields.js';
import { mountOps } from './media-ops.js';
import { setupVideoTools, setupFocus } from './video-tools.js';
import {inspectDraft,showPreflight} from './preflight.mjs';
import {openVideoFolder} from './video-folder.js';
import {setupCover18} from './cover18.js';
import {photoSrc,isPhotoLink} from '../js/photo18.mjs';
import {renderGallery} from './gallery18.js';
import {reviewBadge18,renderInbox18} from './reviews18.js';
import {renderImageEditor} from './images26.js';
import { setupMedia } from './media11.js';
import {
  MAX_REQUEST_BYTES,
  MAX_IMAGE_BASE64,
  MAX_IMAGE_EDGE,
  assetReferences,
  cleanImageEdits,
  entranceMotions,
  httpsUrl,
  isDiskVideo,
  isImage,
  isPhotoSource,
  projectMediaId,
  SOFTWARE_VIDEO, SOFTWARE_VIDEO_TALL,
  SOFTWARE_DEFAULTS,
  validateContent,
  validateUploads,
  validSoftware,
  videoOnlySections,
} from '../js/studio-content.mjs';
import { fillYouTube } from '../js/youtube10.js';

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
  projects: 'Videolar',
  gallery: 'Foto çəkilişlərimiz',
  backgrounds: 'Fon və örtük şəkilləri',
  images: 'Şəkil redaktoru',
  adminNames: 'Panel adları',
  siteCopy: 'Bölmə adları və menyu',
  design: 'Saytın dizaynı',
  stats: 'Ziyarət statistikası',
  inbox: 'Göndərilən rəylər',
  equipment: 'Avadanlıqlar',
  services: 'Xidmətlər',
  tools: 'Proqramlar və AI',
  reviews: 'Müştəri rəyləri',
  comparisons: 'Before / After',
  calendar: 'Sifariş təqvimi',
  faq: 'FAQ',
  settings: 'Sayt / sosial linklər',
  software: 'Proqram',
  homeReel: 'Ana səhifə videosu',
};
const musicLabel = {az:'Musiqi klipləri',ru:'Клипы'};
// AHADALIFILMS contact defaults (settings tab and old drafts/backups).
const brandDefaults = {
  phone: '+994513387100',
  whatsapp: 'https://wa.me/994513387100',
  instagram: 'https://www.instagram.com/ahadalifilms/',
};
// Sections that no longer exist here. Old drafts/backups are converted on load:
// the reference 'singer-clips' section is our 'music'; 'love-story' (Toy klipləri)
// was removed, its videos go to 'portfolio' and extra placements there are dropped.
const legacySections = { 'singer-clips': 'music', 'love-story': 'portfolio' };
const droppedPages = new Set(['love-story']);
function normalizeLegacy(content) {
  if (!content || typeof content !== 'object' || !content.settings) return content;
  const settings = { ...brandDefaults, ...content.settings };
  delete settings.featuredIds;
  if (settings.imageEdits !== undefined) {
    settings.imageEdits = cleanImageEdits(settings.imageEdits);
    if (!Object.keys(settings.imageEdits).length) delete settings.imageEdits;
  }
  if (settings.adminNames) {
    settings.adminNames = { ...settings.adminNames };
    delete settings.adminNames.featured;
  }
  const page = key => droppedPages.has(key) ? null : key === 'singer-clips' ? 'music' : key;
  if (Array.isArray(settings.hiddenPages))
    settings.hiddenPages = [...new Set(settings.hiddenPages.map(page).filter(Boolean))];
  if (settings.copy && typeof settings.copy === 'object') {
    settings.copy = { ...settings.copy };
    for (const [group, labels] of Object.entries(settings.copy)) {
      if (!labels || typeof labels !== 'object') continue;
      const next = { ...labels };
      if (Object.hasOwn(next, 'singer-clips')) next.music ??= next['singer-clips'];
      delete next['singer-clips'];
      for (const key of droppedPages) delete next[key];
      settings.copy[group] = next;
    }
  }
  if (settings.backgrounds && typeof settings.backgrounds === 'object') {
    const backgrounds = {};
    for (const [key, value] of Object.entries(settings.backgrounds)) {
      const wall = key.startsWith('wall-'), mapped = page(wall ? key.slice(5) : key);
      if (mapped) backgrounds[(wall ? 'wall-' : '') + mapped] ??= value;
    }
    settings.backgrounds = backgrounds;
  }
  const project = item => {
    if (!item || typeof item !== 'object') return item;
    const next = { ...item };
    if (Object.hasOwn(legacySections, next.section)) next.section = legacySections[next.section];
    if (Array.isArray(next.alsoIn)) {
      const extra = [...new Set(next.alsoIn.map(page).filter(key => key && key !== next.section))];
      if (extra.length) next.alsoIn = extra; else delete next.alsoIn;
    }
    return next;
  };
  return {
    ...content,
    settings,
    projects: Array.isArray(content.projects) ? content.projects.map(project) : content.projects,
  };
}
const schemas = {
  projects: [
    [
      'platform',
      'Platforma',
      'select',
      ['youtube', 'tiktok', 'instagram', 'mp4', 'image'],
    ],
    ['url', 'Video / şəkil linki', 'url'],
    ['section', 'Bölmə', 'select', ['portfolio', 'music', 'shorts', 'bts', 'ai-videos', 'drone']],
    // 'auto' (Orijinal) is only valid for direct MP4 / Yandex Disk files; media11 hides it otherwise.
    ['ratio', 'Format', 'select', ['auto', '16:9', '9:16', '1:1', '3:4', '4:5']],
    ['title', 'Başlıq', 'pair'],
    ['description', 'Açıqlama', 'pair'],
    ['category', 'Kateqoriya (AI, toy, reklam və s.)', 'pair'],
    ['cover', 'Örtük şəkli', 'image'],
    ['localVideo', 'Təmiz 9:16 player üçün Yandex Disk MP4 linki (istəyə bağlı)', 'text'],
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
    ['wfolio', 'Açıq Wfolio portfolionuzun linki (istəyə görə)', 'url'],
    ['phone', 'Əlaqə nömrəsi (+994...)', 'tel'],
    ['whatsapp', 'WhatsApp linki (wa.me)', 'url'],
    ['youtube', 'YouTube profil linki', 'url'],
    ['tiktok', 'TikTok profil linki', 'url'],
    ['instagram', 'Instagram profil linki', 'url'],
    ['heroTitle', 'Ana səhifə başlığı', 'pair'],
    ['heroText', 'Ana səhifə mətni', 'pair'],
    ['about', 'Haqqımda', 'pair'],
    ['portrait', 'Haqqımda portreti', 'image'],
    ['showreel', 'Arxivdəki giriş videosu · YouTube ID (hazırkı dizaynda gizlidir)', 'text'],


    ['analyticsId', 'GA4 ID (istəyə görə)', 'text'],
  ],
};

let statusTimer;
const status = (text) => {
  clearTimeout(statusTimer);
  $('status').textContent = text;
  if(['Giriş uğurludur.','Lokal demo açıldı.'].includes(text))
    statusTimer=setTimeout(()=>{$('status').textContent=''},2400);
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
  if (record.platform && record.platform !== 'image' && !record.title?.az?.trim())
    return record.title?.ru?.trim() || 'Video · ' + record.id.slice(0, 8);
  return record.title?.az || record.name || record.id || 'Yeni';
}
function imageUrl(path, pending = {}) {
  const images = [pending, uploads, publishedPreviews].find((group) =>
    Object.hasOwn(group, path),
  );
  const encoded = images?.[path];
  return encoded
    ? 'data:image/webp;base64,' + encoded
    : isPhotoLink(path) ? photoSrc(path,640) : path && isImage(path)
      ? imageSource11(path)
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
      'Server cavab vermədi. Bir az sonra yenidən cəhd edin.',
    );
  }
  if (!response.ok) throw Error(result.error || 'Server xətası.');
  return result;
}

function setLoading(loading) {
  $('preview').disabled = loading;
  $('loginForm').querySelector('button').disabled = loading;
  $('password').disabled = loading;
  $('email').disabled = loading;
}

function checkedDraft(draft) {
  draft = { ...draft, data: normalizeLegacy(draft?.data) };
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
    : 'Server rejimi. Yayımlama GitHub commit-i yaradır və Cloudflare build-ini işə salır.';
  $('save').textContent = local
    ? 'Bu brauzerdə saxla'
    : 'Yadda saxla və yayımla';
  render();
}
$('loginForm').onsubmit = async (event) => {
  event.preventDefault();
  // The server checks the address and the password together.
  password = $('email').value.trim().toLowerCase() + '\n' + $('password').value;
  setLoading(true);
  status('Giriş yoxlanılır…');
  try {
    const result = await call('GET');
    result.data = normalizeLegacy(result.data);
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
      data = normalizeLegacy(await response.json());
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
  for (const key of [...Object.keys(tabs), 'seo']) {
    const button = btn(panelName(key), () => {
      if (tab === key) {
        $('sectionTitle').scrollIntoView({block:'start'});
        return;
      }
      if (!confirmDiscard()) return;
      tab = key;
      render();
      if (matchMedia('(max-width: 900px)').matches) $('sectionTitle').scrollIntoView({block:'start'});
    });
    button.setAttribute('aria-pressed', String(key === tab));
    if (key === tab) button.className = 'active';
    if(key!=='projects' && key!=='gallery')button.classList.add('other-tab');
    $('tabs').append(button);
    if(key==='inbox')reviewBadge18(button,{local,call,settings:data.settings});
  }
  const menu=$('tabs');
  menu.classList.remove('show-tabs');
  const more=btn('Digər bölmələr ▾',()=>{
    const expanded=menu.classList.toggle('show-tabs');
    more.setAttribute('aria-expanded',String(expanded));
    more.textContent=expanded?'Bölmələri yığ ▴':'Digər bölmələr ▾';
  });
  more.className='more-tabs';
  more.setAttribute('aria-expanded','false');
  menu.insertBefore(more,menu.children[2]);
  $('sectionTitle').textContent = panelName(tab);
  $('addFolder').hidden = tab!=='projects';
  document.querySelector('.pick-admin').hidden = tab!=='projects';
  mountOps($('addFolder'), {
    active:tab==='projects', data, local, confirmDiscard, imageUrl, transfer:transfer15,
    sections:Object.fromEntries(Object.keys(destinations15).map(id=>[id,sectionName(id)])),
    commit(projects) {
      const next={...data,projects};
      validateContent(next);
      checkpoint();
      data=next;
      render();
      status('Toplu düzəlişlər hazırdır. Hələ yayımlanmayıb.');
    }
  });
  $('add').textContent = tab==='projects' ? '+ Video əlavə et' : '+ Əlavə et';
  $('add').classList.toggle('video-add',tab==='projects');
  $('add').hidden = ['gallery','settings', 'stats', 'inbox', 'siteCopy', 'design','adminNames','backgrounds','images','seo','software','homeReel'].includes(tab);
  const list = $('list');
  list.replaceChildren();
  if (tab === 'seo') {
    // Load this editor only when requested. Leave existing tab schemas unchanged.
    const mount = el('div');
    list.append(mount);
    const session = {dirty:false, loading:true, dispose:[]};
    editing = session;
    const active = () => editing === session && mount.isConnected && tab === 'seo';
    const changed = () => { if (active()) session.dirty = true; };
    mount.addEventListener('input',changed);
    mount.addEventListener('change',changed);
    mount.textContent = 'SEO bölməsi açılır…';
    import('./seo.js').then(({renderSeo}) => {
      if (!active()) return;
      mount.replaceChildren();
      renderSeo(mount, {data:structuredClone(data), status, apply(seo) {
        if (!active()) return;
        const next = {...data, settings:{...data.settings,seo}};
        try { validateContent(next); }
        catch (error) { status(error.message); return false; }
        checkpoint();
        data = next;
        render();
        status('SEO dəyişiklikləri hazırdır. Hələ yayımlanmayıb.');
        return true;
      }});
      session.loading = false;
    }).catch(() => {
      if (!active()) return;
      session.loading = false;
      mount.textContent = 'SEO bölməsi açılmadı. Başqa bölməyə keçib yenidən yoxlayın.';
    });
    return;
  }
  if(tab==='inbox')return renderInbox18(list,{local,call,status,settings:data.settings,projects:data.projects,gallery:data.gallery,siteBase:base,commit:options=>{
    const next={...data,settings:{...data.settings,reviewOptions:options}};
    validateContent(next);checkpoint();data=next;render();
  }});
  if(tab==='gallery'){
    const files=el('details',undefined,'file-options18');
    files.append(el('summary','Cihazdan foto yüklə'));
    files.append(el('p','Yalnız burada seçdiyiniz fayllar yayımlananda saytda saxlanılır. Linklə əlavə etdiyiniz fotolar mənbədən açılır.'));
    files.append(btn('Tək foto seç və redaktə et',()=>{$('add').onclick()}));
    batchPhotos11(files);
    const container=el('div');
    list.append(el('p','Yandex Disk qovluğunun açıq linkini daxil edin. Önizləmədə fotoları seçin və albomun adını yazın. Alt qovluqları ayrı linklərlə əlavə edin. Fotolar Yandex Disk-də qalır.','gallery-guide'),files,container);
    return renderGallery(container,{getData:()=>data,call,status,local,
      resolvePhoto:value=>isPhotoLink(value)?photoSrc(value,640):imageUrl(value),
      editPhoto:index=>{if(confirmDiscard())edit(data.gallery[index],index)},
      commit:gallery=>{
        const next={...data,gallery};
        validateContent(next);checkpoint();uploads=usedUploads(next,uploads);data=next;render();
      }});
  }
  if(tab==='adminNames') return editNames11(list);
  if(tab==='backgrounds') return covers11(list);
  if(tab==='images') return renderImageEditor(list,{getData:()=>data,imageUrl,current:imageEditState,status,
    setEditing:value=>{editing=value},
    onCommit:(imageEdits,publish)=>{
      const settings={...data.settings};
      if(Object.keys(imageEdits).length)settings.imageEdits=imageEdits;else delete settings.imageEdits;
      const next={...data,settings};
      try{validateContent(next);checkpoint();data=next;render();status('Şəkil yerləşdirməsi hazırdır. Yuxarıdakı saxlama düyməsi ilə yayımlayın.');if(publish)$('save').onclick()}
      catch(error){status(error.message)}
    }});
  if (tab === 'homeReel') {
    renderHomeReel(list);
    return;
  }
  if (tab === 'software') {
    renderSoftware(list);
    return;
  }
  if (tab === 'design') {
    renderDesign(list);
    return;
  }
  if (tab === 'siteCopy') {
    renderSiteCopy(list);
    return;
  }
  if (tab === 'stats') {
    if (local) list.append(el('p', 'Bu bölmə Netlify server girişində işləyir.'));
    else renderStats(list);
    return;
  }
  if (tab === 'settings') {
    edit({...brandDefaults,...data.settings}, null);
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
  const refreshRows=tools11(list);
  for (const [index, item] of data[tab].entries()) {
    const row = el('div', undefined, 'record');
    if (item.cover || item.image) {
      const image = el('img');
      image.addEventListener('error',()=>{image.src=imageSource11('assets/video-preview.svg')},{once:true});
      showImage(image, item.cover || item.image);
      if (item.coverFocus) image.style.objectPosition = item.coverFocus.join('% ') + '%';
      image.alt = '';
      image.loading = 'lazy';
      row.append(image);
    }
    const up = btn('↑', () => move(index, -1), title(item) + ' yuxarı');
    const down = btn('↓', () => move(index, 1), title(item) + ' aşağı');
    up.disabled = moveTarget(index,-1)<0;
    down.disabled = moveTarget(index,1)<0;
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
    if(tab==='projects'){
      const peers=data.projects.filter(p=>p.section===item.section);
      const position=peers.indexOf(item)+1;
      row.querySelector('small').textContent+=' · '+sectionName(item.section)+' · '+position+' / '+peers.length+
        (item.alsoIn?.length?' · həm də: '+item.alsoIn.map(sectionName).join(', '):'');
      const order=el('div',undefined,'video-order');
      const number=el('input');
      number.type='number';number.min=1;number.max=peers.length;number.value=position;
      number.setAttribute('aria-label',title(item)+' · sıra nömrəsi');
      const place=btn('Yerini dəyiş',()=>{
        if(!number.value || !number.reportValidity())return;
        reorderProject(index,Number(number.value)-1);
      });
      number.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();place.click()}};
      order.append(number,place);
      row.append(order);
      up.classList.add('rank-up');down.classList.add('rank-down');
      row.classList.add('video-record');
      transferControls15(row,item,index);
    }
    row.dataset.row = index;
    list.append(row);
  }
  refreshRows();
}

const destinations15={
  portfolio:{az:'Portfolio',ru:'Портфолио',en:'Portfolio'},
  music:{...musicLabel,en:'Music videos'},
  shorts:{az:'Qısa videolar',ru:'Короткие видео',en:'Short videos'},
  bts:{az:'Backstage / BTS',ru:'Backstage / BTS',en:'Backstage / BTS'},
  'ai-videos':{az:'Süni intellekt videoları',ru:'Видео с ИИ',en:'AI videos'},
  drone:{az:'Dron çəkilişləri',ru:'Аэросъёмка',en:'Drone Videography'}
};
// Section names inside the panel; a section without a public page is marked.
function sectionName(key){
  const name=data?.settings?.copy?.menu?.[key]?.az || destinations15[key]?.az || key;
  return data?.settings?.hiddenPages?.includes(key)?name+' (səhifə gizlidir)':name;
}
function destinationAllowed15(item,key){
  if(!Object.hasOwn(destinations15,key))return false;
  return !isPhotoSource(item.platform,item.url);
}
// Extra placements without the primary section; empty list → field removed.
function cleanAlsoIn15(item){
  const extra=[...new Set(item.alsoIn||[])].filter(key=>key!==item.section && Object.hasOwn(destinations15,key));
  const next={...item};
  if(extra.length && !isPhotoSource(item.platform,item.url))next.alsoIn=extra; else delete next.alsoIn;
  return next;
}
function transfer15(previous,item){
  if(!previous||previous.section===item.section)return cleanAlsoIn15(item);
  item=cleanAlsoIn15(item);
  if(!destinationAllowed15(item,item.section))throw Error('Bu bölməyə yalnız video əlavə etmək olar.');
  const old=destinations15[previous.section];
  const defaults=previous.section==='music'?{az:'Musiqi klipi',ru:'Музыкальный клип',en:'Music video'}:old;
  const category={...item.category};
  const same=(a,b,locale)=>String(a).toLocaleUpperCase(locale)===String(b).toLocaleUpperCase(locale);
  for(const l of ['az','ru','en']){
    if(!Object.hasOwn(category,l))continue;
    if(category[l]===previous.category[l] && [old[l],defaults[l],''].some(v=>same(v,category[l],l)))
      category[l]=destinations15[item.section][l];
  }
  return {...item,category};
}
function transferControls15(row,item,index){
  if(isPhotoSource(item.platform,item.url))return;
  const select=el('select');
  select.setAttribute('aria-label',title(item)+' üçün bölmə (köçür və ya burada da göstər)');
  select.add(new Option('Bölmə seçin…',''));
  for(const [key,label] of Object.entries(destinations15)){
    if(key!==item.section && destinationAllowed15(item,key))select.add(new Option(sectionName(key),key));
  }
  const after=local?'Bu brauzerdə yadda saxlayın.':'“Yadda saxla və yayımla” düyməsinə basın.';
  // One undoable step: replace this project, validate, keep search/filter.
  function apply15(changed,message){
    if(!confirmDiscard())return;
    try{
      const next={...data,projects:[...data.projects]};
      next.projects[index]=changed;
      validateContent(next);
      const query=$('find11').value,filter=$('filter11').value;
      checkpoint();
      data=next;
      render();
      $('find11').value=query;
      $('filter11').value=filter;
      $('filter11').onchange();
      status(message+' '+after);
    }catch(error){status(error.message)}
  }
  const extra=item.alsoIn||[];
  // Köçür: the video leaves its section and appears only in the target.
  const button=btn('Köçür',()=>{
    if(!select.value)return;
    const moved=transfer15(item,{...item,section:select.value});
    apply15(moved,'“'+title(item)+'” → '+destinations15[moved.section].az+'.');
  },title(item)+' videosunu köçür');
  // Burada da göstər: the video stays where it is and is also listed there.
  const also=btn('Burada da göstər',()=>{
    if(!select.value||extra.includes(select.value))return;
    apply15(cleanAlsoIn15({...item,alsoIn:[...extra,select.value]}),
      '“'+title(item)+'” həm də '+destinations15[select.value].az+' bölməsində göstəriləcək.');
  },title(item)+' videosunu seçilən bölmədə də göstər');
  button.disabled=also.disabled=true;
  select.onchange=()=>{button.disabled=!select.value;also.disabled=!select.value||extra.includes(select.value)};
  const group=el('div',undefined,'transfer15');
  group.append(select,button,also);
  if(extra.length){
    const chips=el('div',undefined,'also-in15');
    chips.append(el('small','Həm də burada:'));
    for(const key of extra){
      const chip=el('span',sectionName(key),'chip15');
      chip.append(btn('×',()=>apply15(cleanAlsoIn15({...item,alsoIn:extra.filter(k=>k!==key)}),
        '“'+title(item)+'” artıq '+destinations15[key].az+' bölməsində göstərilməyəcək.'),
        sectionName(key)+' bölməsindən çıxar'));
      chips.append(chip);
    }
    group.append(chips);
  }
  row.insertBefore(group,row.querySelector('button'));
}

function moveTarget(index, direction) {
  for(let i=index+direction; i>=0 && i<data[tab].length; i+=direction){
    if(tab!=='projects'||data.projects[i].section===data.projects[index].section)return i;
  }
  return -1;
}
function reorderProject(index,position){
  const item=data.projects[index];
  const slots=[];
  data.projects.forEach((p,i)=>{if(p.section===item.section)slots.push(i)});
  if(!Number.isInteger(position)||position<0||position>=slots.length||slots[position]===index||!confirmDiscard())return;
  const arranged=slots.map(i=>data.projects[i]);
  arranged.splice(slots.indexOf(index),1);
  arranged.splice(position,0,item);
  const query=$('find11').value, filter=$('filter11').value;
  checkpoint();
  slots.forEach((i,n)=>{data.projects[i]=arranged[n]});
  render();
  $('find11').value=query;
  $('filter11').value=filter;
  $('filter11').onchange();
  $('list').querySelector('[data-row="'+slots[position]+'"]')?.scrollIntoView({block:'nearest'});
  status(destinations15[item.section].az+' · Yeni sıra '+(position+1)+'. '+(local?'Bu brauzerdə saxlayın.':'Yadda saxla və yayımla düyməsinə basın.'));
}
function move(index, direction) {
  const next = moveTarget(index,direction);
  if(tab==='projects'){
    if(next>=0)reorderProject(index,data.projects.slice(0,next).filter(p=>p.section===data.projects[index].section).length);
    return;
  }
  if (next < 0 || next >= data[tab].length || !confirmDiscard()) return;
  checkpoint();
  [data[tab][index], data[tab][next]] = [data[tab][next], data[tab][index]];
  render();
}
$('addFolder').onclick=()=>{
  if(tab!=='projects'||!confirmDiscard())return;
  closeEditor();
  const selected=$('filter11')?.value;
  openVideoFolder({
    section:Object.hasOwn(destinations15,selected)?selected:'portfolio',
    destinations:Object.fromEntries(Object.entries(destinations15).map(([key,label])=>[key,{...label,az:sectionName(key)}])),
    local, call, projects:data.projects, status,
    commit(videos){
      if(!videos.length)throw Error('Ən azı bir video seçin.');
      const next={...data,projects:data.projects.concat(videos)};
      validateContent(next);
      checkpoint();data=next;render();
      $('filter11').value=videos[0].section;
      $('filter11').onchange();
      status(videos.length+' video əlavə olundu. '+(local?'Bu brauzerdə saxlayın.':'Yadda saxla və yayımla düyməsinə basın.'));
    }
  });
};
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
  if (tab === 'projects') {
    const selected = $('filter11')?.value;
    if (Object.hasOwn(destinations15, selected)) item.section = selected;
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
    const option = el('option', value === 'auto' ? 'Orijinal' : value);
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
  input.placeholder='https://…  ·  Yandex Disk linki də qəbul edilir';
  const preview = el('img', undefined, 'preview-image');
  preview.alt = label + ' · önizləmə';
  input.value = editor.target[key] || '';
  showImage(preview, input.value);
  input.oninput = () => {
    // Typing a link supersedes both the current crop and any pending decode.
    releaseSelection();
    editor.target[key] = input.value.trim();
    input.setCustomValidity('');
    try {
      showImage(preview, editor.target[key], editor.pending);
    } catch (error) {
      preview.removeAttribute('src');
      input.setCustomValidity(error.message || 'Şəkil linkini yoxlayın.');
      return;
    }
    if(/^(https:\/\/)(disk\.|yadi\.)/i.test(editor.target[key]))status('Yalnız bir şəkil üçün açıq Yandex Disk linki istifadə edin. Önizləmə canlı server tələb edir.');
  };
  const file = el('input');
  file.type = 'file';
  file.accept = 'image/jpeg,image/png,image/webp';
  const crop = el('select');
  optionList(crop, ['auto', '16:9', '9:16', '1:1', '3:4', '4:5']);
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
  let decoding = false;
  function finishDecode() {
    if (!decoding) return;
    decoding = false;
    editor.apply.disabled = --editor.loading > 0;
  }
  function releaseSelection() {
    ++generation;
    finishDecode();
    bitmap?.close();
    bitmap = null;
  }
  editor.dispose.push(releaseSelection);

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
    input.setCustomValidity('');
    input.value = path;
    editor.dirty = true;
    showImage(preview, path, editor.pending);
  }
  async function selectImage(selected, fromVideo = false) {
    if (!selected) return;
    // Retain the File reference, but let the picker fire change for the same file.
    file.value = '';
    const videoUrl = editor.target.url;
    finishDecode();
    const current = ++generation;
    decoding = true;
    editor.loading++;
    editor.apply.disabled = true;
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type))
        throw Error('JPG, PNG və ya WebP şəkli seçin.');
      if (selected.size > 20 * 1024 * 1024)
        throw Error('Şəkil maksimum 20 MB ola bilər.');
      const next = await createImageBitmap(selected);
      if (editing !== editor || generation !== current || (fromVideo && editor.target.url !== videoUrl)) {
        next.close();
        return false;
      }
      if (next.width * next.height > 40_000_000) {
        next.close();
        throw Error('Şəkil maksimum 40 meqapiksel ola bilər.');
      }
      bitmap?.close();
      bitmap = next;
      if (fromVideo) {
        crop.value = 'auto';
        for (const axis of axes) axis.value = 50;
      }
      updateCrop();
      status('Şəkil hazırdır.');
      return true;
    } catch (error) {
      if (editing === editor && generation === current)
        status(error.message || 'Şəkil açıla bilmədi.');
      return false;
    } finally {
      if (current === generation) finishDecode();
    }
  }
  file.onchange = () => selectImage(file.files[0]);
  if (key === 'cover') editor.pickCover = blob => selectImage(blob, true);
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
  if (tab === 'projects' && key === 'cover') setupFocus(editor, preview);
}

function prepareProject(item, previous, keepCover) {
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
        !keepCover && ['maxresdefault','hqdefault'].some(size => item.cover ===
          'https://i.ytimg.com/vi/' + previous?.id + '/' + size + '.jpg'))
    ) {
      item.cover = 'https://i.ytimg.com/vi/' + id + '/maxresdefault.jpg';
    }
  }
  if (!item.cover && !(previous && item.platform==='instagram' && previous.id===item.id && previous.cover===''))
    item.cover =
      item.platform === 'image' ? item.url : 'assets/video-preview.svg';
  if (isPhotoSource(item.platform, item.url)) delete item.alsoIn;
  if (item.platform === 'image') {
    delete item.hideInfo;
    delete item.textMode;
    if (!item.title.az.trim()) throw Error('Azərbaycan dilində başlıq yazın.');
  }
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
        ? (tab === 'projects' ? 'Yeni video' : 'Yeni qeyd')
        : 'Redaktə: ' + (tab === 'settings' ? 'Parametrlər' : title(record)),
    ),
  );
  form.hidden = false;
  if(tab==='settings')form.append(el('p','Yalnız ictimai portfolio linki əlavə edin. Wfolio linki Portfolio və Foto qalereya səhifələrində görünəcək. Müştəriyə məxsus gizli qalereya linkini daxil etməyin.','wide'));
  form.oninput = () => {
    editor.dirty = true;
  };
  for (const [key, label, type, options] of schemas[tab]) {
    if (type === 'pair') {
      for (const lang of ['az', 'ru', 'en']) {
        field(
          form,
          label + ' · ' + lang.toUpperCase() + (lang === 'en' ? ' (boş qalsa sayt öz ingiliscəsini göstərir)' : ''),
          'textarea',
          target[key][lang] ?? '',
          (value) => {
            if (lang === 'en' && !value.trim()) delete target[key].en;
            else target[key][lang] = value;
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
  if(tab==='projects'){
    const oldField=[...form.querySelectorAll('input[type=text]')].find(i=>i.parentElement.textContent.includes('Lokal video yolu'));
    if(oldField&&!oldField.value)oldField.parentElement.hidden=true;
  }
  if (tab === 'projects') {
    setupMedia(form,editor,local,call,status);
    setupCover18(form,editor,local,call);
    const [platform,section,ratio]=form.querySelectorAll('select');
    for (const option of section.options) option.textContent = sectionName(option.value);
    const upload = form.querySelector('.project-media-upload');
    const linkField = form.querySelector('input[type=url]').parentElement;
    platform.parentElement.before(linkField);
    linkField.classList.add('wide');
    if (upload) {
      const fromDevice=el('details',undefined,'file-options18');
      fromDevice.append(el('summary','Cihazdan MP4 yüklə · istəyə bağlı'), upload.children[0], upload.children[1]);
      upload.prepend(fromDevice);
      form.querySelector('.video-text-mode').after(upload);
    }
    const imageOption=platform.querySelector('option[value=image]');
    const link=form.querySelector('input[type=url]');
    const updateVideoSection=()=>{
      const videoOnly=videoOnlySections.includes(section.value);
      imageOption.hidden=imageOption.disabled=videoOnly;
      if(videoOnly && platform.value==='image'){
        platform.value='mp4';
        platform.dispatchEvent(new Event('input',{bubbles:true}));
        return;
      }
      link.setCustomValidity(videoOnly && isPhotoSource(platform.value,link.value.trim())
        ? 'Bu bölməyə yalnız video əlavə etmək olar.' : '');
    };
    section.addEventListener('input',()=>platform.dispatchEvent(new Event('input',{bubbles:true})));
    platform.addEventListener('input',updateVideoSection);
    link.addEventListener('input',updateVideoSection);
    updateVideoSection();
    setupVideoTools(form,editor,index >= 0 ? record : null);
    setupAdaptiveFields(link,editor);
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (editor.loading) return;
    try {
      if (tab === 'projects') {
        const pending = editor.preparePair();
        if (pending) {
          await pending;
          if (editing !== editor || editor.loading) return;
        }
        if(videoOnlySections.includes(target.section) && !destinationAllowed15(target,target.section))throw Error('Bu bölməyə yalnız video əlavə etmək olar.');
        prepareProject(target, index >= 0 ? record : null, editor.keepCover);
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
      if(tab==='settings')target.phone=target.phone.replace(/[ ()-]/g,'');
      if (tab === 'settings') next.settings = target;
      else {
        next[tab] = [...data[tab]];
        if (index === -1) next[tab].push(target);
        else next[tab][index] = tab==='projects'?transfer15(record,target):target;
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
  if (tab === 'projects') form.querySelector('input[type=url]').focus({preventScroll:true});
}

$('undo').onclick = () => {
  if (!history.length) {
    status('Geri alınacaq dəyişiklik yoxdur.');
    return;
  }
  if (!confirmDiscard()) return;
  const filter = $('filter11')?.value, query = $('find11')?.value;
  ({ data, uploads } = history.pop());
  render();
  if (filter && $('filter11')) {
    $('filter11').value=filter;
    $('find11').value=query||'';
    $('filter11').onchange();
  }
  status('Son dəyişiklik geri alındı.');
};

$('preflight').onclick = () => {
  const report = inspectDraft(data, uploads, revision, editing?.dirty || editing?.loading);
  showPreflight($('preflightReport'), report);
};

$('save').onclick = async () => {
  if (editing?.dirty || editing?.loading) {
    status('Açıq redaktəni əvvəlcə hazırlayın və ya ləğv edin.');
    return;
  }
  if (
    !local &&
    !confirm(
      'Dəyişikliklər GitHub-a yazılacaq və Cloudflare avtomatik build başlayacaq. Davam edilsin?',
    )
  )
    return;
  $('studio').inert = true;
  $('save').disabled = true;
  $('logout').disabled = true;
  try {
    if (!local && data.projects.some(p=>new URL(p.url).hostname==='local-video.invalid')) throw Error('Yerli sınaq videosunu canlı paneldə yenidən yükləyin.');
    if(!local) await fillYouTube(data.projects);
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
        '\nCloudflare panelində build statusunu yoxlayın.',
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
  if(data.projects.some(p=>p.url.startsWith('https://local-video.invalid/')))status('Ehtiyat nüsxə video fayllarını saxlamır. Orijinalları ayrıca saxlayın.');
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
    if(!local) await fillYouTube(draft.data.projects);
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

let siteLabelDefaults;
const pagePairs = {
  home:['Ana səhifə','Главная'],portfolio:['Portfolio','Портфолио'],music:['Musiqi klipləri','Клипы'],
  shorts:['Qısa videolar','Короткие видео'],gallery:['Foto qalereya','Фотогалерея'],services:['Xidmətlər','Услуги'],
  equipment:['Avadanlıqlar','Оборудование'],studio:['Post-production & AI','Постпродакшн и AI'],
  bts:['Backstage / BTS','Backstage / BTS'],about:['Haqqımda','Обо мне'],booking:['Sifariş','Заказать'],
  contact:['Əlaqə','Контакты'],reviews:['Rəylər','Отзывы'],search:['Axtarış','Поиск'],privacy:['Məxfilik','Конфиденциальность'],
};
const fallbackSiteLabels = {
  menu: Object.fromEntries(Object.entries(pagePairs).map(([key,[az,ru]])=>[key,{az,ru}])),
  titles: Object.fromEntries(Object.entries(pagePairs).map(([key,[az,ru]])=>[key,{az,ru}])),
};

async function renderSiteCopy(list) {
  const container = el('div');
  container.append(el('p', 'Bölmə adları yüklənir…'));
  list.append(container);
  try {
    if (!siteLabelDefaults) {
      const response = await fetch(new URL('data/site-labels.json', base)).catch(() => null);
      // The generator writes data/site-labels.json; without it the panel uses
      // the site's built-in names so this tab still works.
      siteLabelDefaults = response?.ok ? await response.json() : structuredClone(fallbackSiteLabels);
      for (const scope of ['menu','titles']) {
        siteLabelDefaults[scope] ??= {};
        siteLabelDefaults[scope].music ??= musicLabel;
        siteLabelDefaults[scope]['ai-videos'] ??= destinations15['ai-videos'];
        siteLabelDefaults[scope].drone ??= destinations15.drone;
        for (const key of droppedPages) delete siteLabelDefaults[scope][key];
      }
    }
    if (tab !== 'siteCopy' || !container.isConnected) return;
    const current = data.settings.copy ?? {};
    const form = el('form', undefined, 'site-copy-editor');
    const scopedNames = {
      menu: 'Menyudakı adlar',
      titles: 'Səhifə başlıqları',
      sections: 'Səhifə daxilindəki bölmələr',
    };
    const hideable = ['portfolio', 'music', 'shorts', 'bts', 'ai-videos', 'drone', 'services', 'gallery',
      'equipment', 'studio', 'about', 'booking', 'contact', 'reviews', 'search'];
    const visibility = new Map();
    const inputs = [];

    for (const [scope, groups] of Object.entries(siteLabelDefaults)) {
      const panel = el('details');
      panel.open = scope === 'menu';
      panel.append(el('summary', scopedNames[scope]));
      for (const [key, defaults] of Object.entries(groups)) {
        if(['mapTitle','selected','allProjects'].includes(key))continue;
        const row = el('fieldset');
        const labels11={heroClips:'Girişdə klip düyməsi',heroBook:'Girişdə tarix düyməsi',headerWhatsapp:'Yuxarı WhatsApp düyməsi',brandName:'Loqoda ad',brandSuffix:'Loqoda ikinci sətir',footerBrand:'Aşağı loqo',home:'Ana səhifənin brauzer başlığı',heroEyebrow:'Girişdə peşə adı',studioTitle:'Avadanlıq başlığı',studioHint:'Kataloq başlığının yanındakı yazı'};
        row.append(el('legend', labels11[key] || defaults.az));
        const labels = {};
        for (const language of ['az', 'ru', 'en']) {
          const input = el('input');
          input.type = 'text';
          input.maxLength = key==='studioHint'?200:72;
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
    container.replaceChildren(el('p', 'AZ, RU və EN adlarını ayrı redaktə et. Boş saxlanan sahədə standart ad göstərilir. Ana səhifənin böyük başlığı «Sayt / sosial linklər» bölməsindədir.'), form);
    const editor = { dirty: false, dispose: [], loading: 0 };
    editing = editor;
    form.oninput = () => { editor.dirty = true; };
    form.onsubmit = event => {
      event.preventDefault();
      const copy = {};
      for (const { scope, key, labels } of inputs) {
        const az = labels.az.value.trim();
        const ru = labels.ru.value.trim();
        const en = labels.en?.value.trim() || '';
        if (az || ru || en) (copy[scope] ??= {})[key] = en ? { az, ru, en } : { az, ru };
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

// «Proqram» səhifəsi: video, yükləmə düyməsi və görünüş (settings.software).
function renderSoftware(list) {
  const current = data.settings.software ?? {};
  const form = el('form', undefined, 'site-copy-editor');
  const editor = { dirty: false, dispose: [], loading: 0 };
  editing = editor;
  const add = (text, type, value) => {
    const input = el('input');
    input.type = type;
    if (type === 'checkbox') input.checked = value;
    else input.value = value;
    form.append(labelInput(text, input));
    return input;
  };
  const page = add('«Proqram» səhifəsi saytda görünsün', 'checkbox', !current.hidden);
  const video = add('Kompüter videosu, 16:9 (Yandex Disk və ya birbaşa MP4). Boş saxlasanız, standart izah videosu qayıdır; videonu gizlətmək üçün «Video görünsün» işarəsini götürün', 'url', current.video || SOFTWARE_VIDEO);
  softwareCheck(form, video, true);
  const videoTall = add('Telefon videosu, 9:16 (Yandex Disk-də tək faylın linki və ya birbaşa MP4). Videonu dəyişəndə hər iki xananı yeniləyin; kompüter videosunu dəyişib buranı boş saxlasanız, telefonda da o göstərilir', 'url', current.videoTall || (current.video && current.video !== SOFTWARE_VIDEO ? '' : SOFTWARE_VIDEO_TALL));
  softwareCheck(form, videoTall, true);
  const showVideo = add('Video görünsün', 'checkbox', !current.videoHidden);
  const testDownload = add('5 günlük pulsuz test linki (zip və ya exe faylının linki). Boş saxlasanız, standart test faylı qalır', 'url', current.testDownload || SOFTWARE_DEFAULTS.testDownload);
  const download = add('Yükləmə linki (Yandex Disk-də tək faylın, məsələn Setup.exe və ya .zip faylının linki; qovluq linki işləmir). Yeni versiya çıxanda buranı dəyişin', 'url', current.download || SOFTWARE_DEFAULTS.download);
  softwareCheck(form, download, false);
  const showDownload = add('Yükləmə düyməsi görünsün', 'checkbox', !current.downloadHidden);
  const labels = {};
  const defaults = { az: 'Proqramı yüklə', ru: 'Скачать программу', en: 'Download the app' };
  for (const [lang, text] of Object.entries(defaults)) {
    labels[lang] = add('Düymənin yazısı · ' + lang.toUpperCase() + ' (boşdursa: ' + text + ')', 'text', current.downloadLabel?.[lang] ?? '');
    labels[lang].maxLength = 60;
  }
  const version = add('Versiya (saytda adın yanında görünür; yeni versiyada V2, V3 yazın)', 'text', current.version || SOFTWARE_DEFAULTS.version);
  version.maxLength = 20;
  const prices = {};
  for (const [key, text] of [['price', 'Tam versiyanın indiki qiyməti, ₼'], ['laterPrice', 'Sonrakı (gələcək) qiymət, ₼. İndiki qiymətdən böyük deyilsə, göstərilmir']]) {
    prices[key] = add(text, 'number', current[key] ?? SOFTWARE_DEFAULTS[key]);
    prices[key].min = 0;
    prices[key].step = 1;
  }
  const news = {};
  for (const lang of ['az', 'ru', 'en']) {
    news[lang] = el('textarea');
    news[lang].rows = 4;
    news[lang].maxLength = 1000;
    news[lang].value = current.news?.[lang] ?? '';
    form.append(labelInput('Yeniliklər · ' + lang.toUpperCase() + ' (hər sətir ayrı bənd; boşdursa, bölmə görünmür)', news[lang]));
  }
  const apply = el('button', 'Dəyişiklikləri hazırla', 'gold');
  apply.type = 'submit';
  form.append(apply, btn('Ləğv et', render));
  form.oninput = () => { editor.dirty = true; };
  form.onsubmit = (event) => {
    event.preventDefault();
    const software = {};
    if (version.value.trim() && version.value.trim() !== SOFTWARE_DEFAULTS.version) software.version = version.value.trim();
    for (const [key, input] of Object.entries(prices))
      if (input.value !== '' && Number(input.value) !== SOFTWARE_DEFAULTS[key]) software[key] = Number(input.value);
    const fresh = Object.entries(news).map(([k, i]) => [k, i.value.trim()]).filter(([, v]) => v);
    if (fresh.length) software.news = Object.fromEntries(fresh);
    if (!page.checked) software.hidden = true;
    if (video.value.trim() && video.value.trim() !== SOFTWARE_VIDEO) software.video = video.value.trim();
    if (videoTall.value.trim() && videoTall.value.trim() !== SOFTWARE_VIDEO_TALL) software.videoTall = videoTall.value.trim();
    if (!showVideo.checked) software.videoHidden = true;
    if (download.value.trim() && download.value.trim() !== SOFTWARE_DEFAULTS.download) software.download = download.value.trim();
    if (testDownload.value.trim() && testDownload.value.trim() !== SOFTWARE_DEFAULTS.testDownload) software.testDownload = testDownload.value.trim();
    if (!showDownload.checked) software.downloadHidden = true;
    const written = Object.entries(labels).map(([k, i]) => [k, i.value.trim()]).filter(([, v]) => v);
    if (written.length) software.downloadLabel = Object.fromEntries(written);
    const settings = { ...data.settings };
    if (Object.keys(software).length) settings.software = software;
    else delete settings.software;
    if (!validSoftware(software))
      return status('Qiymətlər tam ədəd olmalıdır. Linkləri də yoxlayın: hər ikisi https:// ilə başlamalıdır; video üçün Yandex Disk-də tək faylın linki və ya .mp4 linki lazımdır.');
    try {
      const next = { ...data, settings };
      validateContent(next);
      checkpoint();
      data = next;
      render();
      status('«Proqram» dəyişiklikləri hazırdır. Yayımlamaq üçün yuxarıdakı saxlama düyməsini basın.');
    } catch (error) {
      status(error.message);
    }
  };
  list.append(el('p', 'Yeni versiya çıxanda: 1) faylı Yandex Disk-ə yükləyib paylaşım linkini «Yükləmə linki»nə yazın və «Linki yoxla» basın; 2) «Versiya»nı dəyişin (məsələn V2), istəsəniz «Yeniliklər» yazın; 3) «Dəyişiklikləri hazırla», sonra yuxarıdakı saxlama düyməsi. Sayt bir neçə dəqiqəyə yenilənir.'));
  list.append(el('p', 'WhatsApp düyməsi həmişə qalır və «Sayt / sosial linklər» bölməsindəki nömrəyə yazır.'), form);
}

// Ana səhifə videosu (settings.homeReel): 16:9 və 9:16, hər birinin 1080p və 4K Yandex linki.
function renderHomeReel(list) {
  const current = data.settings.homeReel ?? {};
  const form = el('form', undefined, 'site-copy-editor');
  const apply = el('button', 'Dəyişiklikləri hazırla', 'gold');
  apply.type = 'submit';
  const editor = { target: {}, pending: {}, dirty: false, dispose: [], loading: 0, apply };
  editing = editor;
  const show = el('input');
  show.type = 'checkbox';
  show.checked = !current.hidden;
  form.append(labelInput('Video ana səhifədə görünsün', show));
  const inputs = {};
  for (const [key, name] of [['wide', 'Kompüter videosu (16:9)'], ['tall', 'Telefon videosu (9:16)']]) {
    form.append(el('h3', name));
    inputs[key] = {};
    for (const [level, text] of [['hd', '1080p · Yandex Disk linki'], ['uhd', '4K · Yandex Disk linki']]) {
      const input = el('input');
      input.type = 'url';
      input.value = current[key]?.[level] ?? '';
      input.placeholder = 'https://disk.yandex.com.tr/i/…';
      form.append(labelInput(text, input));
      softwareCheck(form, input, true);
      inputs[key][level] = input;
    }
    editor.target[key] = current[key]?.poster ?? '';
    imageField(form, editor, key, 'Örtük şəkli (video başlamazdan əvvəl görünür; boşdursa, standart şəkil)');
  }
  form.append(apply, btn('Ləğv et', render));
  form.oninput = () => { editor.dirty = true; };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (editor.loading) return;
    const reel = {};
    if (!show.checked) reel.hidden = true;
    editor.loading++;
    apply.disabled = true;
    try {
      for (const key of ['wide', 'tall']) {
        const hd = inputs[key].hd.value.trim(), uhd = inputs[key].uhd.value.trim();
        if (!hd && !uhd) continue;
        for (const link of [hd, uhd])
          if (link && !isDiskVideo(link)) throw Error('Tək video faylının açıq Yandex Disk linkini yazın.');
        const side = {};
        if (hd) side.hd = hd;
        if (uhd) side.uhd = uhd;
        const poster = editor.target[key];
        if (poster) side.poster = poster;
        if (hd && uhd) {
          const old = current[key];
          if (old?.adaptive && old.hd === hd && old.uhd === uhd) side.adaptive = old.adaptive;
          else {
            status('1080p və 4K faylları yoxlanılır…');
            const { prepareAdaptive } = await import('./adaptive-index.mjs');
            side.adaptive = await prepareAdaptive(hd, uhd);
            if ((side.adaptive.hd.width > side.adaptive.hd.height) !== (key === 'wide'))
              throw Error(key === 'wide' ? 'Kompüter üçün üfüqi (16:9) video seçin.' : 'Telefon üçün şaquli (9:16) video seçin.');
          }
        }
        reel[key] = side;
      }
      if (editing !== editor) return;
      const next = { ...data, settings: { ...data.settings, homeReel: reel } };
      validateContent(next);
      const images = usedUploads(next, { ...uploads, ...editor.pending });
      validateUploads(next, images);
      checkpoint();
      data = next;
      uploads = images;
      render();
      status('Ana səhifə videosu hazırdır. Yayımlamaq üçün yuxarıdakı saxlama düyməsini basın.');
    } catch (error) {
      status(error.message);
    } finally {
      editor.loading--;
      apply.disabled = false;
    }
  };
  list.append(el('p', 'Videonu dəyişmək üçün: yeni faylları Yandex Disk-ə yükləyin, paylaşım linklərini bura yazın, «Dəyişiklikləri hazırla», sonra yuxarıdakı saxlama düyməsi. İki link (1080p və 4K) yazılanda keyfiyyət internet sürətinə görə avtomatik seçilir; bunun üçün fayllar «prepare-video.ps1» skripti ilə hazırlanmalıdır. Tək link də işləyir.'));
  const script = el('a', 'Video hazırlama skripti (prepare-video.ps1)');
  script.href = 'prepare-video.ps1';
  script.download = 'prepare-video.ps1';
  list.append(script, form);
}

// Saxlamazdan əvvəl linkin işlədiyini göstərir: video pleyerdə açılır, fayl üçün Yandex-in cavabı yoxlanılır.
function softwareCheck(form, input, isVideo) {
  const result = el('div');
  result.setAttribute('role', 'status');
  const run = btn(isVideo ? 'Videonu yoxla' : 'Linki yoxla', async () => {
    const url = input.value.trim();
    const disk = /^https:\/\/(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)\/[id]\//i.test(url);
    const source = disk ? '/.netlify/functions/yandex?url=' + encodeURIComponent(url) : url;
    result.replaceChildren();
    if (!/^https:\/\//i.test(url)) return result.append('Link https:// ilə başlamalıdır.');
    if (isVideo) {
      const player = el('video');
      player.controls = true;
      player.preload = 'metadata';
      player.style.maxWidth = '100%';
      const note = el('p', 'Video yoxlanılır…');
      player.onloadedmetadata = () => { note.textContent = 'Video açılır.'; };
      player.onerror = () => { note.textContent = 'Bu link video kimi açılmır. Yandex Disk-də tək MP4 faylının paylaşım linkini yazın.'; };
      player.src = source;
      return result.append(note, player);
    }
    if (!disk) return result.append('Bu Yandex linki deyil: düymə ziyarətçini birbaşa bu ünvana aparacaq. Özünüz açıb yoxlayın.');
    result.append('Yoxlanılır…');
    try {
      const reply = await fetch(source, { redirect: 'manual' });
      result.textContent = reply.type === 'opaqueredirect'
        ? 'Link işləyir: ziyarətçi faylı birbaşa endirəcək.'
        : (await reply.json()).error;
    } catch {
      result.textContent = 'Yoxlamaq alınmadı. İnterneti yoxlayıb yenidən basın (yoxlama yalnız canlı saytdakı paneldə işləyir).';
    }
  });
  form.append(run, result);
}

function renderDesign(list) {
  const defaults = { accentColor: '#cda66d', backgroundColor: '#090a0b', entranceMotion: 'fade' };
  const form = el('form', undefined, 'design-editor');
  const preview = el('div', undefined, 'design-preview');
  const sample = el('div');
  sample.append(
    el('strong', data.settings.heroTitle.az || 'AHADALIFILMS'),
    el('span', 'Portfolio'),
  );
  preview.append(sample);
  const warning = el('small');
  warning.setAttribute('role', 'status');
  const inputs = {};
  const codes = {};
  const motion = el('select');
  motion.name = 'entranceMotion';
  for (const [value, label] of Object.entries(entranceMotions))
    motion.add(new Option(label, value));
  const editor = { dirty: false, dispose: [], loading: 0 };
  editing = editor;

  function luminance(hex) {
    const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
      const n = parseInt(pair, 16) / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function refresh() {
    const accent = inputs.accentColor.value;
    const bg = inputs.backgroundColor.value;
    preview.style.backgroundColor = bg;
    preview.style.setProperty('--sample-accent', accent);
    const dark = luminance(bg) + 0.05;
    warning.textContent = (luminance(accent) + 0.05) / dark < 4.5 || 1 / dark < 4.5
      ? 'Mətn çətin oxuna bilər. Daha tünd fon və ya daha açıq vurğu rəngi seçin.'
      : '';
  }
  function play() {
    sample.getAnimations().forEach(animation => animation.cancel());
    if (motion.value === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = motion.value === 'slide' ? 'translateY(18px)' : 'none';
    sample.animate([{ opacity: 0, transform: start }, { opacity: 1, transform: 'none' }],
      { duration: 550, easing: 'ease-out' });
  }
  const labels = { accentColor: 'Vurğu rəngi', backgroundColor: 'Səhifənin fon rəngi' };
  for (const [key, label] of Object.entries(labels)) {
    const color = el('input');
    color.type = 'color';
    color.name = key;
    const code = el('input');
    code.type = 'text';
    code.required = true;
    code.pattern = '#[0-9a-fA-F]{6}';
    code.maxLength = 7;
    code.title = 'Məsələn, #cda66d';
    code.setAttribute('aria-label', label + ' (HEX)');
    color.oninput = () => { code.value = color.value; refresh(); };
    code.oninput = () => {
      if (code.validity.valid) { color.value = code.value; refresh(); }
    };
    inputs[key] = color;
    codes[key] = code;
    const pair = el('div', undefined, 'design-color');
    pair.append(labelInput(label, color), code);
    form.append(pair);
  }
  function load(settings) {
    for (const [key, input] of Object.entries(inputs)) {
      codes[key].value = input.value = settings[key] ?? defaults[key];
    }
    motion.value = settings.entranceMotion ?? defaults.entranceMotion;
    refresh();
    play();
  }
  motion.onchange = play;
  const reset = btn('İlkin dizaynı bərpa et', () => {
    editor.dirty = true;
    load(defaults);
  });
  const apply = el('button', 'Dəyişiklikləri hazırla', 'gold');
  apply.type = 'submit';
  const actions = el('div', undefined, 'editor-actions');
  actions.append(apply, reset, btn('Ləğv et', render));
  form.append(labelInput('Giriş animasiyası', motion), btn('Animasiyanı sına', play),
    preview, warning, actions);
  list.append(form);
  load(data.settings);
  form.oninput = () => { editor.dirty = true; };
  form.onsubmit = event => {
    event.preventDefault();
    const settings = { ...data.settings, ...Object.fromEntries(new FormData(form)) };
    const next = { ...data, settings };
    try {
      validateContent(next);
      checkpoint();
      data = next;
      render();
      status(local ? 'Dizayn hazırdır. «Bu brauzerdə saxla» düyməsini basın.'
        : 'Dizayn hazırdır. «Yadda saxla və yayımla» düyməsini basın.');
    } catch (error) {
      status(error.message);
    }
  };
}

function panelName(key){
 if(key==='seo')return 'Google SEO və şəxsi brend';
 const custom=data.settings.adminNames?.[key];
 if((key==='projects' && custom==='Portfolio / media') || (key==='gallery' && custom==='Foto qalereya'))return tabs[key];
 return custom || tabs[key];
}
function imageSource11(path){
 if (/^https:\/\/(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)\/[id]\//i.test(path))
   return local ? '' : '/.netlify/functions/yandex?url='+encodeURIComponent(path);
 return new URL(path,base).href;
}
function editNames11(list){
 const form=el('form',undefined,'site-copy-editor');
 const editor=editing={dirty:false,loading:0,dispose:[]};
 const inputs={};
 list.append(el('p','Bu adlar yalnız idarəetmə panelində görünür. Saytdakı adlar üçün “Bölmə adları və menyu” bölməsini açın. Boş saxlasanız, ilkin ad bərpa olunur.'),form);
 for(const [k,label] of Object.entries(tabs)){
  const input=inputs[k]=el('input');input.placeholder=label;input.maxLength=48;
  input.value=data.settings.adminNames?.[k]||'';
  form.append(labelInput(label,input));
 }
 form.oninput=()=>editor.dirty=true;
 const apply=el('button','Adları hazırla','gold');apply.type='submit';
 form.append(apply,btn('İlkin adlar',()=>{for(const i of Object.values(inputs))i.value='';editor.dirty=true}));
 form.onsubmit=e=>{
  e.preventDefault();
  const names=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value.trim()]).filter(([,v])=>v));
  if(new Set(Object.keys(tabs).map(k=>(names[k]||tabs[k]).toLocaleLowerCase('az'))).size!==Object.keys(tabs).length)return status('İki panelə eyni ad verməyin.');
  const next={...data,settings:{...data.settings,adminNames:names}};
  try{validateContent(next);checkpoint();data=next;render();status('Panel adları hazırdır. Dəyişiklikləri yadda saxlayın.')}catch(error){status(error.message)}
 };
}
// Page keys → [panel label, default banner/card art]. Every default exists in assets/.
const coversMap11={
 home:['Ana səhifə','assets/production.webp'],portfolio:['Portfolio','assets/scenes/portfolio.webp'],
 music:[musicLabel.az,'assets/scenes/music.webp'],shorts:['Qısa videolar','assets/scenes/shorts.webp'],
 bts:['Backstage / BTS','assets/scenes/bts.webp'],
 'ai-videos':['Süni intellekt videoları','assets/ai-videos.webp'],
 drone:['Dron çəkilişləri','assets/drone.webp'],
 gallery:['Foto qalereya','assets/scenes/photo-service.webp'],services:['Xidmətlər','assets/scenes/services.webp'],
 equipment:['Avadanlıqlar','assets/equipment/studio-room.webp'],studio:['Post-production & AI','assets/scenes/studio.webp'],
 about:['Haqqımda · ayrıca fon','P'],booking:['Sifariş','assets/scenes/booking.webp'],contact:['Əlaqə','assets/scenes/contact.webp'],
 reviews:['Rəylər','assets/scenes/reviews.webp'],search:['Axtarış',''],privacy:['Məxfilik','']
};

const wallDefaults14={"home":"assets/scenes/studio.webp","about":"assets/scenes/contact.webp","portfolio":"assets/scenes/portfolio.webp","music":"assets/scenes/music.webp","studio":"assets/scenes/studio.webp","equipment":"assets/equipment/studio-room.webp","contact":"assets/scenes/contact.webp","booking":"assets/scenes/booking.webp","search":"assets/scenes/portfolio.webp","reviews":"assets/scenes/reviews.webp","privacy":"assets/scenes/contact.webp","bts":"assets/scenes/bts.webp","ai-videos":"assets/ai-videos.webp","drone":"assets/drone.webp","gallery":"assets/scenes/photo-service.webp","shorts":"assets/scenes/shorts.webp","services":"assets/scenes/services.webp"};
let currentCover11='wall-equipment';
const imageEditState={slot:'aboutHero'};
function covers11(list){
 const pick=el('select');
 const wallpaper=el('optgroup'),banner=el('optgroup');
 wallpaper.label='Tam səhifə fonları';
 banner.label='Üst bannerlər və kart şəkilləri';
 for(const [key,[label]] of Object.entries(coversMap11)){
  const name=key==='about'?'Haqqımda':label;
  wallpaper.append(new Option('Fon · '+(key==='home'?'Ana səhifənin aşağı hissəsi':name),'wall-'+key));
  banner.append(new Option('Örtük · '+name,key));
 }
 pick.append(wallpaper,banner);
 pick.value=currentCover11;
 const isWall=currentCover11.startsWith('wall-');
 const page=isWall?currentCover11.slice(5):currentCover11;
 const [name,im]=coversMap11[page];
 const label=pick.selectedOptions[0].textContent;
 const fallback=isWall?wallDefaults14[page]:im==='P'?data.settings.portrait:im;
 const form=el('form',undefined,'design-editor');
 const apply=el('button','Fonu hazırla','gold');apply.type='submit';
 const editor=editing={target:{picture:data.settings.backgrounds?.[currentCover11]||''},pending:{},loading:0,dispose:[],dirty:false,apply};
 pick.onchange=()=>{if(editor.loading||!confirmDiscard()){pick.value=currentCover11;return}currentCover11=pick.value;render()};
 list.append(labelInput('Şəklin yerini seçin',pick),el('p',isWall?'Şəkil bütün səhifənin fonunda görünəcək. Üst banner və portret dəyişməyəcək. Üfüqi şəkil seçin.':'Bu seçim üst banneri və bölmənin kartını dəyişir. Haqqımda portreti ayrıca saxlanılır.'),form);
 imageField(form,editor,'picture',label);
 const preview=form.querySelector('img');
 if(!editor.target.picture)showImage(preview,fallback);
 form.oninput=()=>editor.dirty=true;
 function commit(path){
  if(editor.loading)return;
  if(path&&!isImage(path))return status('Şəklin tam HTTPS linkini daxil edin.');
  const backgrounds={...data.settings.backgrounds};
  if(path)backgrounds[currentCover11]=path;else delete backgrounds[currentCover11];
  const next={...data,settings:{...data.settings,backgrounds}};
  try{
   const images=usedUploads(next,{...uploads,...editor.pending});validateContent(next);validateUploads(next,images);
   checkpoint();data=next;uploads=images;render();status('Fon hazırdır. Yuxarıdakı saxlama düyməsini basın.');
  }catch(error){status(error.message)}
 }
 form.append(apply,btn('İlkin fonu bərpa et',()=>commit('')),btn('Ləğv et',render));
 form.onsubmit=e=>{e.preventDefault();commit(editor.target.picture)};
}
function tools11(list){
 const bar=el('div',undefined,'tools11'),find=el('input'),filter=el('select'),counter=el('small');
 find.id='find11';find.type='search';find.placeholder='Ad, mətn və ya link üzrə axtar';find.setAttribute('aria-label','Axtarış');
 filter.id='filter11';filter.setAttribute('aria-label','Filtr');
 const options={all:'Hamısı',published:'Aktiv',draft:'Qaralamalar'};
 if(tab==='projects'){
  for (const [key, label] of Object.entries(destinations15)) options[key]=label.az;
  options.missing='Adı çatışmayan kliplər';
 }
 for(const [k,v] of Object.entries(options))filter.add(new Option(v,k));
 bar.append(find,filter);list.append(bar,counter);
 const shortcut = btn('', () => $('add').click());
 if(tab==='projects'){
  shortcut.className='video-add';
  shortcut.hidden=true;
  bar.append(shortcut);
  list.append(el('small','Bölməni seçin və “Video əlavə et” düyməsinə basın. YouTube, TikTok, Instagram, MP4 və açıq Yandex Disk fayl linkləri dəstəklənir. Sıranı oxlarla və ya nömrə yazıb “Yerini dəyiş” ilə, bölməni “Köçür” ilə dəyişin.'));
 }

 function run(){
  const q=find.value.toLocaleLowerCase('az').trim(),mode=filter.value;let n=0;
  if(tab==='projects'){
    shortcut.hidden=!Object.hasOwn(destinations15,mode);
    shortcut.textContent=shortcut.hidden?'':'+ Video əlavə et · '+destinations15[mode].az;
  }
  for(const row of list.querySelectorAll('[data-row]')){
   const r=data[tab][row.dataset.row];
   const show=(mode==='all'||(mode==='draft'&&!r.published)||(mode==='published'&&r.published)||mode===(r.section??(tab==='gallery'?'gallery':null))||(tab==='projects'&&r.alsoIn?.includes(mode))||(mode==='missing'&&(!r.title?.az?.trim() || /^YouTube klipi \d+$/i.test(r.title?.az))))&&(!q||JSON.stringify(r).toLocaleLowerCase('az').includes(q));
   row.hidden=!show;if(show)n++;
  }
  counter.textContent=n+' / '+data[tab].length+' qeyd';
 }
 find.oninput=filter.onchange=run;return run;
}
function batchPhotos11(list){
 const file=el('input');file.type='file';file.multiple=true;file.accept='image/jpeg,image/png,image/webp';
 list.append(labelInput('Bir neçə foto əlavə et · ən çox 12 şəkil, əvvəlcə qaralama kimi',file));
 file.onchange=async()=>{
  const files=Array.from(file.files);file.value='';
  if(!files.length||!confirmDiscard())return;
  if(files.length+Object.keys(uploads).length>12)return status('Əvvəlcə mövcud şəkilləri saxlayın. Bir dəfəyə 12 şəkil qəbul edilir.');
  $('studio').inert=true;
  try{
   const images={...uploads}, gallery=[...data.gallery];
   for(const [i,f] of files.entries()){
    status((i+1)+' / '+files.length+' · '+f.name);
    if(!['image/jpeg','image/webp','image/png'].includes(f.type)||f.size>20*1024*1024)throw Error(f.name+' üçün 20 MB-dək JPG, PNG və ya WebP seçin.');
    const b=await createImageBitmap(f),path='assets/uploads/'+crypto.randomUUID()+'.webp';
    try{if(b.width*b.height>40000000)throw Error('40 meqapikseldən kiçik şəkil seçin.');images[path]=cropImage(b,'auto',50,50)}finally{b.close()}
    gallery.push({id:crypto.randomUUID(),image:path,title:{az:f.name.replace(/\.[^.]+$/,''),ru:''},description:{az:'',ru:''},published:false});
   }
   const next={...data,gallery};validateContent(next);validateUploads(next,images);
   if(new TextEncoder().encode(JSON.stringify({data:next,uploads:images,revision})).length>MAX_REQUEST_BYTES)throw Error('Şəkilləri daha kiçik qruplarla əlavə edin.');
   checkpoint();data=next;uploads=images;render();status('Fotolar hazırdır. Redaktə düyməsi ilə adları yoxlayıb “Qalereyada göstər” seçin.');
  }catch(e){status(e.message)}finally{$('studio').inert=false}
 };
}
