import { validateAdaptive } from './adaptive-schema.mjs';
import { isPhotoLink } from './photo18.mjs';
export const MAX_REQUEST_BYTES = 4_500_000;
export const MAX_IMAGE_BASE64 = 650_000;
export const MAX_IMAGE_EDGE = 1280;
export const UPLOAD_PATH =
  /^assets\/uploads\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.webp$/;
const projectIdPattern = /^[A-Za-z0-9_-]{1,100}$/;
const youtubeId = /^[\w-]{11}$/;
const isHexColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
export const entranceMotions = Object.freeze({
  fade: 'Tədricən görünmə',
  slide: 'Aşağıdan sürüşmə',
  none: 'Animasiyasız',
});
// AHADALIFILMS section model. 'music' (/music/) is the clip section.
export const sections = ['portfolio', 'music', 'shorts', 'bts', 'ai-videos', 'drone'];
// Sections that may only hold videos (no photo posts).
export const videoOnlySections = ['music'];
// Video formats. 'auto' (Orijinal = the file's own aspect ratio) is allowed only
// for platform 'mp4', i.e. direct video files and Yandex Disk video links.
export const videoRatios = ['auto', '16:9', '9:16', '1:1', '3:4', '4:5'];
// Optional project.alsoIn: extra sections where the same video is ALSO listed
// (its own page, id and comments stay in project.section). Absent = [].
export function projectSections(item) {
  return [item.section, ...(Array.isArray(item.alsoIn) ? item.alsoIn : [])];
}
function validAlsoIn(item) {
  if (item.alsoIn === undefined) return true;
  return Array.isArray(item.alsoIn) &&
    item.alsoIn.length < sections.length &&
    new Set(item.alsoIn).size === item.alsoIn.length &&
    item.alsoIn.every(key => typeof key === 'string' && sections.includes(key) && key !== item.section) &&
    (item.alsoIn.length === 0 || (item.platform !== 'image' && !isPhotoSource(item.platform, item.url)));
}
const hideablePages = [
  ...sections,
  'services',
  'gallery',
  'equipment',
  'studio',
  'about',
  'booking',
  'contact',
  'reviews',
  'search',
];

// Image editor slots (Studio Admin "Şəkil redaktoru"). settings.imageEdits maps slot -> {x,y,zoom,h?}.
// x/y = focal point 0-100 (%), zoom 1-3, h = frame height 70-160 (%, headings and cards only).
// Gear (equipment) product photos are intentionally NOT part of this list.
const slotPages = {
  portfolio: 'Portfolio', music: 'Musiqi klipləri', shorts: 'Qısa videolar', bts: 'Backstage / BTS', 'ai-videos': 'Süni intellekt videoları', drone: 'Dron çəkilişləri',
  gallery: 'Foto qalereya', equipment: 'Avadanlıqlar', services: 'Xidmətlər', studio: 'Post-production & AI',
  booking: 'Sifariş', contact: 'Əlaqə', reviews: 'Rəylər',
};
export const imageSlots = Object.freeze({
  headerEmblem: { label: 'Header · kiçik dairəvi portret', art: 'assets/ahad-avatar.webp', ratio: 1, x: 50, y: 50, round: true },
  homeHero: { label: 'Ana səhifə · böyük portret', art: 'assets/ehad-aliyev-portrait.webp', ratio: 0.9, x: 50, y: 18 },
  aboutCard: { label: 'Haqqımda bölməsi · böyük portret kartı', art: 'P', ratio: 0.9, x: 50, y: 32 },
  aboutHero: { label: 'Haqqımda səhifəsi · yuxarı geniş şəkil', art: 'P', ratio: 3.1, x: 50, y: 14, h: true },
  ...Object.fromEntries(Object.entries(slotPages).map(([k, name]) => [
    'head-' + k, { label: name + ' · səhifənin yuxarı şəkli', art: k === 'equipment' ? 'assets/equipment/studio-room.webp' : ['ai-videos','drone'].includes(k) ? 'assets/' + k + '.webp' : k === 'gallery' ? 'assets/scenes/photo-service.webp' : 'assets/scenes/' + k + '.webp', page: k, ratio: 3.1, x: 50, y: 50, h: true }])),
  ...Object.fromEntries(Object.entries({ ...slotPages, about: 'Haqqımda' }).map(([k, name]) => [
    'card-' + k, { label: name + ' · ana səhifə kartı', art: k === 'about' ? 'P' : k === 'equipment' ? 'assets/equipment/studio-room.webp' : ['ai-videos','drone'].includes(k) ? 'assets/' + k + '.webp' : k === 'gallery' ? 'assets/scenes/photo-service.webp' : 'assets/scenes/' + k + '.webp', page: k, ratio: 1.8, x: 50, y: k === 'about' ? 22 : 50, h: true }])),
});
const imageEditKeys = ['x', 'y', 'zoom', 'h'];
const inRange = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
function validImageEdits(value) {
  return record(value) &&
    Object.keys(value).length <= Object.keys(imageSlots).length &&
    Object.entries(value).every(([slot, edit]) =>
      Object.hasOwn(imageSlots, slot) && record(edit) && onlyKeys(edit, imageEditKeys) &&
      inRange(edit.x, 0, 100) && inRange(edit.y, 0, 100) && inRange(edit.zoom, 1, 3) &&
      (edit.h === undefined || (imageSlots[slot].h === true && inRange(edit.h, 70, 160))));
}
// Drops unknown slots and clamps values (old backups / imports); never throws.
export function cleanImageEdits(value) {
  const out = {};
  if (!record(value)) return out;
  const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 10) / 10)) : d; };
  for (const [slot, edit] of Object.entries(value)) {
    if (!Object.hasOwn(imageSlots, slot) || !record(edit)) continue;
    const def = imageSlots[slot], next = { x: num(edit.x, 0, 100, def.x), y: num(edit.y, 0, 100, def.y), zoom: num(edit.zoom, 1, 3, 1) };
    if (def.h && edit.h !== undefined) next.h = num(edit.h, 70, 160, 100);
    out[slot] = next;
  }
  return out;
}
const categories = {
  equipment: ['camera', 'lens', 'drone', 'light', 'audio', 'gimbal'],
  tools: ['software', 'ai'],
};
const record = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const pair = (value) =>
  record(value) &&
  onlyKeys(value, ['az', 'ru', 'en']) &&
  ['az', 'ru'].every(
    (key) => typeof value[key] === 'string' && value[key].length <= 8000,
  ) &&
  // English is optional: when it is empty the site shows its built-in English text.
  (value.en === undefined || (typeof value.en === 'string' && value.en.length <= 8000));

export function httpsUrl(value) {
  if (
    typeof value !== 'string' ||
    !/^https:\/\//.test(value) ||
    value.length >= 2000 ||
    /[\s<>"'\\]/u.test(value)
  )
    return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function projectMediaId(platform, value) {
  const url = httpsUrl(value);
  if (!url || url.port) return null;
  if (platform === 'youtube') {
    const parts = url.pathname.split('/').filter(Boolean);
    const youtubeHost = [
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'www.youtube-nocookie.com',
    ].includes(url.hostname);
    const id =
      url.hostname === 'youtu.be' && parts.length === 1
        ? parts[0]
        : youtubeHost && url.pathname === '/watch'
          ? url.searchParams.get('v')
          : youtubeHost &&
              parts.length === 2 &&
              ['embed', 'shorts', 'live'].includes(parts[0])
            ? parts[1]
            : null;
    return youtubeId.test(id || '') ? id : null;
  }
  if (
    platform === 'tiktok' &&
    ['www.tiktok.com', 'tiktok.com', 'm.tiktok.com'].includes(url.hostname)
  ) {
    return (
      url.pathname.match(/^\/@[^/]+\/(?:video|photo)\/(\d{8,30})\/?$/)?.[1] ??
      null
    );
  }
  if (
    platform === 'instagram' &&
    ['www.instagram.com', 'instagram.com', 'm.instagram.com'].includes(url.hostname)
  ) {
    return (
      url.pathname.match(/^\/(?:[\w.]+\/)?(?:reel|reels|p|tv)\/([\w-]{1,100})\/?$/)?.[1] ??
      null
    );
  }
  return null;
}

export function isDiskVideo(value) {
  if(typeof value!=='string'||value.length>=2000)return false;
  const match=value.match(/^https:\/\/(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)\/([id])\/[A-Za-z0-9_-]{6,128}\/?(?:\?path=([^#&]+))?$/i);
  if(!match)return false;
  if(!match[2])return true;
  try{
    const path=decodeURIComponent(match[2].replace(/\+/g,' '));
    return match[1]==='d' && /^\//.test(path) && !/[\x00-\x1f\x7f\\]/.test(path)
      && path.slice(1).split('/').every(x=>x && x!=='.' && x!=='..')
      && /\.(mp4|webm|m4v)$/i.test(path);
  }catch{return false}
}
function validDiskShare(value) {
  const url=httpsUrl(value);
  if(!url || !/^(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)$/i.test(url.hostname))return true;
  if(!isDiskVideo(value))
    throw Error('Yandex Disk üçün tək faylın açıq linkini seçin. Toplu əlavə üçün “Yandex qovluğundan əlavə et” düyməsini seçin.');
  return true;
}
function isAsset(value, extensions) {
  if (value === '') return true;
  if (httpsUrl(value)) return validDiskShare(value);
  if (typeof value !== 'string') return false;
  if (value.startsWith('assets/uploads/'))
    return extensions.includes('webp') && UPLOAD_PATH.test(value);
  const local = value.match(/^assets\/(?:[\w-]+\/)*[\w-]+\.([\w]+)$/);
  return !!local && extensions.includes(local[1].toLowerCase());
}
export const isImage = (value) =>
  isAsset(value, ['webp', 'jpg', 'jpeg', 'png', 'svg']);
export const isVideo = (value) => {
  if (value === '') return true;
  // Clean MP4 copies that already ship with the site (assets/instagram/*.mp4 …).
  if (typeof value === 'string' && !value.startsWith('assets/uploads/') &&
      /^assets\/(?:[\w-]+\/)*[\w.-]+\.(?:mp4|webm|m4v)$/i.test(value) && !value.includes('..'))
    return true;
  const url = httpsUrl(value);
  if (!url) return false;
  if (/^(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)$/i.test(url.hostname))
    return validDiskShare(value);
  return /\.(?:mp4|webm|m4v)$/i.test(url.pathname) ||
    (url.pathname === '/.netlify/functions/video' && /\.mp4$/i.test(url.searchParams.get('id') || ''));
};

function onlyKeys(value, allowed) {
  return Object.keys(value).every((key) => allowed.includes(key));
}

// Studio Admin «Proqram»: video (Yandex Disk və ya birbaşa MP4), yükləmə linki, düymə yazısı, görünüş.
// Standart izah videosu. scripts/software_page.py-dəki DEFAULT_VIDEO ilə eyni olmalıdır.
export const SOFTWARE_VIDEO = 'https://disk.yandex.com.tr/i/ihUDg0TIWNStdQ';
// Telefon (9:16) videosu; kompüter videosu dəyişdirilibsə, işlənmir.
export const SOFTWARE_VIDEO_TALL = 'https://disk.yandex.com.tr/i/sm_E5EgwbgGsBQ';
// Boş sahələrin standart dəyərləri. scripts/software_page.py ilə eyni olmalıdır.
export const SOFTWARE_DEFAULTS = { download: 'https://disk.yandex.com.tr/d/5iaVeTBaZFKh8A', testDownload: 'https://disk.yandex.com.tr/d/PUeLYHFM6mFUTA', version: 'V1.2', trialPrice: 10, price: 35, laterPrice: 55 };
// Ana səhifə videosu: üfüqi (16:9) və şaquli (9:16) variant, hər biri 1080p və/və ya 4K Yandex linki ilə.
export function validHomeReel(value) {
  if (!record(value) || !onlyKeys(value, ['hidden', 'wide', 'tall'])) return false;
  if (value.hidden !== undefined && typeof value.hidden !== 'boolean') return false;
  for (const key of ['wide', 'tall']) {
    const side = value[key];
    if (side === undefined) continue;
    if (!record(side) || !onlyKeys(side, ['hd', 'uhd', 'poster', 'adaptive'])) return false;
    if (!side.hd && !side.uhd) return false;
    for (const link of [side.hd, side.uhd])
      if (link !== undefined && link !== '' && !isDiskVideo(link)) return false;
    if (side.poster !== undefined && !isImage(side.poster)) return false;
    const a = side.adaptive;
    if (a !== undefined && (!validateAdaptive(a) || a.hd.url !== side.hd || a.uhd.url !== side.uhd ||
        (key === 'wide') !== (a.hd.width > a.hd.height))) return false;
  }
  return true;
}

export function validSoftware(value) {
  if (!record(value) || !onlyKeys(value, ['hidden', 'video', 'videoTall', 'videoHidden', 'download', 'downloadHidden', 'downloadLabel',
    'version', 'trialPrice', 'price', 'laterPrice', 'news', 'testDownload'])) return false;
  const { version = '', news = {} } = value;
  if (typeof version !== 'string' || version.length > 20) return false;
  for (const key of ['trialPrice', 'price', 'laterPrice'])
    if (value[key] !== undefined && !(Number.isInteger(value[key]) && value[key] >= 0 && value[key] <= 100000)) return false;
  if (!record(news) || !onlyKeys(news, ['az', 'ru', 'en']) || !Object.values(news).every(text => typeof text === 'string' && text.length <= 1000)) return false;
  for (const key of ['hidden', 'videoHidden', 'downloadHidden'])
    if (value[key] !== undefined && typeof value[key] !== 'boolean') return false;
  const { video = '', videoTall = '', download = '', downloadLabel: label = {} } = value;
  for (const link of [video, videoTall]) {
    if (link === '') continue;
    const url = httpsUrl(link);
    if (!url || !(isDiskVideo(link) || /\.(mp4|webm|m4v)$/i.test(url.pathname))) return false;
  }
  if (download !== '' && !httpsUrl(download)) return false;
  if (value.testDownload !== undefined && value.testDownload !== '' && !httpsUrl(value.testDownload)) return false;
  return record(label) && onlyKeys(label, ['az', 'ru', 'en']) &&
    Object.values(label).every(text => typeof text === 'string' && text.length <= 60);
}

function siteCopy(value) {
  return record(value) && onlyKeys(value, ['menu', 'titles', 'sections']) &&
    Object.values(value).every(group =>
      record(group) && Object.keys(group).length <= 40 &&
      Object.entries(group).every(([key, text]) =>
        (key === 'ai-videos' || /^[a-zA-Z][a-zA-Z0-9]{0,35}$/.test(key)) &&
        pair(text) &&
        Object.values(text).every(label => label.length <= (key === 'studioHint' ? 200 : 72) && !/[<>\r\n]/u.test(label))
      )
    );
}

const seoTextLimits = {
  bio: 8000, roles: 1000, achievements: 8000, projects: 8000,
  homeTitle: 200, homeDescription: 1000, aboutTitle: 200, aboutDescription: 1000,
};
const seoLocales = ['az', 'ru', 'en'];
const seoKeys = [
  'enabled', 'videoEnabled', 'name', 'brand', 'portrait', 'birthDate',
  'startYear', 'brandYear', 'profiles', 'videoDates', ...seoLocales,
];
const seoText = (value, limit) => typeof value === 'string' &&
  value.length <= limit && !/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);

function seoDate(value) {
  if (value === '') return true;
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function seoLink(value) {
  return !!httpsUrl(value) && !/[\u0000-\u001f\u007f]/u.test(value) &&
    /^https:\/\/[^/?#@]+(?:[/?#]|$)/.test(value);
}

function validSeo(seo) {
  if (!record(seo) || !onlyKeys(seo, seoKeys)) return false;
  for (const key of ['enabled', 'videoEnabled']) {
    if (seo[key] !== undefined && typeof seo[key] !== 'boolean') return false;
  }
  for (const key of ['name', 'brand']) {
    if (seo[key] !== undefined && !seoText(seo[key], 200)) return false;
  }
  for (const key of ['startYear', 'brandYear']) {
    const year = seo[key];
    if (year !== undefined && year !== '' &&
        (typeof year !== 'string' || !/^[1-9]\d{3}$/.test(year))) return false;
  }
  if (seo.birthDate !== undefined && !seoDate(seo.birthDate)) return false;
  const {portrait, profiles, videoDates} = seo;
  if (portrait !== undefined && portrait !== '' && !seoLink(portrait) &&
      !(typeof portrait === 'string' && portrait.length <= 512 &&
        portrait.startsWith('assets/') && isImage(portrait))) return false;
  if (profiles !== undefined && (!Array.isArray(profiles) ||
      profiles.length > 20 || !profiles.every(seoLink))) return false;
  if (videoDates !== undefined && (!record(videoDates) ||
      Object.keys(videoDates).length > 500 ||
      !Object.entries(videoDates).every(([id, date]) => projectIdPattern.test(id) &&
        !['__proto__', 'constructor', 'prototype'].includes(id) && seoDate(date)))) return false;
  return seoLocales.every(lang => {
    const copy = seo[lang];
    return copy === undefined || (record(copy) && onlyKeys(copy, Object.keys(seoTextLimits)) &&
      Object.entries(copy).every(([key, text]) => seoText(text, seoTextLimits[key])));
  });
}

export function validateContent(data) {
  const groups = [
    'projects',
    'equipment',
    'services',
    'gallery',
    'tools',
    'reviews',
    'comparisons',
    'faq',
  ];
  if (!record(data) || !onlyKeys(data, ['settings', 'calendar', ...groups]))
    throw Error('Məlumat formatı düzgün deyil.');
  const s = data.settings;
  if (
    !record(s) ||
    !onlyKeys(s, [
      'reviewOptions', 'seo',
      'youtube',
      'tiktok',
      'instagram',
      'heroTitle',
      'heroText',
      'about',
      'portrait',
      'showreel',
      'hiddenPages',
      'analyticsId',
      'copy',
      'accentColor',
      'backgroundColor',
      'entranceMotion','wfolio','adminNames','backgrounds','imageEdits','phone','whatsapp','software','homeReel',
    ]) ||
    (s.seo !== undefined && !validSeo(s.seo)) ||
    (s.software !== undefined && !validSoftware(s.software)) ||
    (s.homeReel !== undefined && !validHomeReel(s.homeReel)) ||
    (s.reviewOptions !== undefined && (!record(s.reviewOptions) ||
      !onlyKeys(s.reviewOptions,['stars','avatar','service','reply','badge']) ||
      Object.values(s.reviewOptions).some(v=>typeof v!=='boolean'))) ||
    (s.wfolio !== undefined && s.wfolio !== '' && !httpsUrl(s.wfolio)) ||
    (s.adminNames !== undefined && (!record(s.adminNames) ||
      !onlyKeys(s.adminNames, ['projects','siteCopy','design','stats','inbox','equipment','gallery','services','tools','reviews','comparisons','calendar','faq','settings','backgrounds','imageEdits','adminNames','software']) ||
      Object.values(s.adminNames).some(name=>typeof name !== 'string' || !name.trim() || name.length>48 || /[<>\r\n]/.test(name)))) ||
    (s.backgrounds !== undefined && (!record(s.backgrounds) ||
      !onlyKeys(s.backgrounds,[...hideablePages,'video','home','privacy'].flatMap(k=>[k,'wall-'+k])) ||
      Object.values(s.backgrounds).some(v=>!isImage(v)))) ||
    (s.imageEdits !== undefined && !validImageEdits(s.imageEdits)) ||
    (s.phone !== undefined && (typeof s.phone !== 'string' || !/^\+[1-9]\d{6,14}$/.test(s.phone))) ||
    (s.whatsapp !== undefined && (!httpsUrl(s.whatsapp) || !['wa.me','api.whatsapp.com','www.whatsapp.com'].includes(httpsUrl(s.whatsapp).hostname))) ||
    (s.accentColor !== undefined && !isHexColor(s.accentColor)) ||
    (s.backgroundColor !== undefined && !isHexColor(s.backgroundColor)) ||
    (s.entranceMotion !== undefined && (
      typeof s.entranceMotion !== 'string' || !Object.hasOwn(entranceMotions, s.entranceMotion)
    )) ||
    (s.copy !== undefined && !siteCopy(s.copy)) ||
    !httpsUrl(s.youtube) ||
    !httpsUrl(s.tiktok) ||
    !httpsUrl(s.instagram) ||
    !pair(s.heroTitle) ||
    !pair(s.heroText) ||
    !pair(s.about) ||
    !isImage(s.portrait) ||
    typeof s.showreel !== 'string' ||
    (s.showreel !== '' && !youtubeId.test(s.showreel)) ||
    !Array.isArray(s.hiddenPages) ||
    s.hiddenPages.length > hideablePages.length ||
    s.hiddenPages.some((key) => !hideablePages.includes(key)) ||
    typeof s.analyticsId !== 'string' ||
    !/^(?:G-[A-Z0-9]{1,32})?$/.test(s.analyticsId)
  )
    throw Error('Sayt parametrləri düzgün deyil.');
  for (const group of groups) {
    const rows = group === 'gallery' && data.gallery === undefined ? [] : data[group];
    if (!Array.isArray(rows) || rows.length > 500)
      throw Error('Siyahı formatı və ya limiti: ' + group);
    const ids = new Set();
    for (const item of rows) {
      if (
        !record(item) ||
        typeof item.id !== 'string' ||
        !projectIdPattern.test(item.id) ||
        ids.has(item.id) ||
        typeof item.published !== 'boolean'
      ) {
        throw Error('Qeyd ID və ya status xətası: ' + group);
      }
      ids.add(item.id);
      validateItem(group, item);
    }
  }
  if (
    !Array.isArray(data.calendar) ||
    data.calendar.length > 1000 ||
    data.calendar.some((value) => {
      if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.startsWith('0000')
      )
        return true;
      const date = new Date(value);
      return (
        !Number.isFinite(date.getTime()) ||
        date.toISOString().slice(0, 10) !== value
      );
    })
  )
    throw Error('Təqvim düzgün deyil.');
}

export function isPhotoSource(platform, value) {
  if(platform==='image')return true;
  const url=httpsUrl(value);
  if(!url)return false;
  let path=url.pathname;
  try{path=decodeURIComponent(path)}catch{}
  return /\.(avif|bmp|gif|heic|heif|ico|jpe?g|jxl|png|svgz?|tiff?|webp)\/?$/i.test(path)
    || (/(^|\.)tiktok\.com$/i.test(url.hostname) && /\/photo\//i.test(path))
    || (/(^|\.)instagram\.com$/i.test(url.hostname) && /^\/p\//i.test(path));
}

function validateItem(group, item) {
  const keys = (...fields) => onlyKeys(item, ['id', 'published', ...fields]);
  if (group === 'projects') {
    if (item.adaptive !== undefined) {
      const a = item.adaptive;
      if (item.platform !== 'mp4' || item.localVideo || !validateAdaptive(a) ||
          !isDiskVideo(a.hd.url) || !isDiskVideo(a.uhd.url) ||
          ![a.hd.url, a.uhd.url].includes(item.url) ||
          !['auto', a.hd.width > a.hd.height ? '16:9' : '9:16'].includes(item.ratio))
        throw Error('1080p və 4K videolarının linklərini, formatını və ölçüsünü yoxlayın.');
    }
    const social = ['youtube', 'tiktok', 'instagram'].includes(item.platform);
    if (
      !keys(
        'platform',
        'section',
        'ratio',
        'url',
        'cover',
        'localVideo',
        'adaptive',
        'hideInfo',
        'textMode',
        'title',
        'description',
        'category',
        'featured',
        'alsoIn',
        'coverFocus',
      ) ||
      !validAlsoIn(item) ||
      (item.coverFocus !== undefined && !(Array.isArray(item.coverFocus) && item.coverFocus.length === 2 &&
        item.coverFocus.every(n => Number.isInteger(n) && n >= 0 && n <= 100))) ||
      !(social || ['mp4', 'image'].includes(item.platform)) ||
      !sections.includes(item.section) ||
      (videoOnlySections.includes(item.section) && isPhotoSource(item.platform,item.url)) ||
      !videoRatios.includes(item.ratio) ||
      (item.ratio === 'auto' && item.platform !== 'mp4') ||
      (item.hideInfo !== undefined && (typeof item.hideInfo !== 'boolean' || item.platform==='image')) ||
      (item.textMode !== undefined && (!['manual','source','none'].includes(item.textMode) || item.platform==='image')) ||
      !httpsUrl(item.url) || !validDiskShare(item.url) ||
      !isImage(item.cover) ||
      !isVideo(item.localVideo) ||
      !pair(item.title) ||
      !pair(item.description) ||
      !pair(item.category) ||
      typeof item.featured !== 'boolean' ||
      (social && projectMediaId(item.platform, item.url) !== item.id)
    )
      throw Error('Portfolio məlumatı və ya paylaşım linki düzgün deyil.');
  } else if (Object.hasOwn(categories, group)) {
    if (
      !keys(
        'name',
        'category',
        'description',
        'image',
        ...(group === 'equipment'
          ? ['quantity', 'imageSource', 'imageCredit']
          : []),
      ) ||
      typeof item.name !== 'string' ||
      !item.name.trim() ||
      item.name.length > 250 ||
      !pair(item.description) ||
      !isImage(item.image) ||
      !categories[group].includes(item.category)
    ) {
      throw Error('Avadanlıq və ya proqram məlumatı düzgün deyil.');
    }
    if (
      group === 'equipment' &&
      ((item.imageSource !== undefined &&
        item.imageSource !== '' &&
        !httpsUrl(item.imageSource)) ||
        (item.imageCredit !== undefined &&
          (typeof item.imageCredit !== 'string' ||
            item.imageCredit.length > 250)))
    ) {
      throw Error('Avadanlıq şəklinin mənbəyi düzgün deyil.');
    }
    if (
      group === 'equipment' &&
      (!Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 1000)
    )
      throw Error('Avadanlıq sayı 1–1000 olmalıdır.');
  } else if (group === 'comparisons') {
    if (
      !keys('title', 'before', 'after') ||
      !pair(item.title) ||
      !item.before ||
      !item.after ||
      !isImage(item.before) ||
      !isImage(item.after)
    ) {
      throw Error('Müqayisə üçün iki düzgün şəkil seçin.');
    }
  } else if (
    !keys('title', 'description', ...(group === 'gallery' ? ['section','album','ratio','watermark'] : []), ...(['gallery', 'services', 'reviews'].includes(group) ? ['image'] : [])) ||
    !pair(item.title) ||
    !pair(item.description) ||
    (group === 'gallery' && (!item.image || (item.section !== undefined && item.section !== 'gallery'))) ||
    (group === 'gallery' && (
      (item.album !== undefined && (typeof item.album !== 'string' || item.album.length>100 || /[<>\r\n]/.test(item.album))) ||
      (item.ratio !== undefined && !['auto','16:9','9:16','1:1','4:5','3:2','2:3'].includes(item.ratio)) ||
      (item.watermark !== undefined && typeof item.watermark!=='boolean'))) ||
    !(group==='gallery' && isPhotoLink(item.image) || isImage(item.image ?? ''))
  )
    throw Error('Mətn məlumatı düzgün deyil.');
}

export function assetReferences(data) {
  const paths = [
    data.settings.portrait, data.settings.seo?.portrait,
    data.settings.homeReel?.wide?.poster, data.settings.homeReel?.tall?.poster, ...Object.values(data.settings.backgrounds || {}),
    ...data.projects.flatMap((item) => [item.cover, item.localVideo]),
    ...[...data.equipment, ...data.tools, ...data.reviews, ...data.services, ...(data.gallery || [])].map(
      (item) => item.image,
    ),
    ...data.comparisons.flatMap((item) => [item.before, item.after]),
  ];
  return new Set(paths.filter((path) => path?.startsWith('assets/')));
}

export function validateUploads(data, uploads) {
  if (!record(uploads) || Object.keys(uploads).length > 12)
    throw Error('Bir dəfəyə maksimum 12 şəkil seçin.');
  const used = assetReferences(data);
  for (const [path, base64] of Object.entries(uploads)) {
    if (
      !UPLOAD_PATH.test(path) ||
      !used.has(path) ||
      typeof base64 !== 'string' ||
      base64.length > MAX_IMAGE_BASE64 ||
      base64.length < 16 ||
      base64.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)
    ) {
      throw Error('Şəkil məlumatı düzgün deyil.');
    }
  }
}
