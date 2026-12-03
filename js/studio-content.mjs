export const MAX_REQUEST_BYTES = 4_500_000;
export const MAX_IMAGE_BASE64 = 650_000;
export const MAX_IMAGE_EDGE = 1280;
export const UPLOAD_PATH =
  /^assets\/uploads\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.webp$/;
const projectIdPattern = /^[A-Za-z0-9_-]{1,100}$/;
const youtubeId = /^[\w-]{11}$/;
const sections = ['portfolio', 'music', 'shorts', 'bts'];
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
const categories = {
  equipment: ['camera', 'lens', 'drone', 'light', 'audio', 'gimbal'],
  tools: ['software', 'ai'],
};
const record = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const pair = (value) =>
  record(value) &&
  onlyKeys(value, ['az', 'ru']) &&
  ['az', 'ru'].every(
    (key) => typeof value[key] === 'string' && value[key].length <= 8000,
  );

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
    ['www.instagram.com', 'instagram.com'].includes(url.hostname)
  ) {
    return (
      url.pathname.match(/^\/(?:reel|reels|p|tv)\/([\w-]{1,100})\/?$/)?.[1] ??
      null
    );
  }
  return null;
}

function isAsset(value, extensions) {
  if (value === '') return true;
  if (httpsUrl(value)) return true;
  if (typeof value !== 'string') return false;
  if (value.startsWith('assets/uploads/'))
    return extensions.includes('webp') && UPLOAD_PATH.test(value);
  const local = value.match(/^assets\/(?:[\w-]+\/)*[\w-]+\.([\w]+)$/);
  return !!local && extensions.includes(local[1].toLowerCase());
}
export const isImage = (value) =>
  isAsset(value, ['webp', 'jpg', 'jpeg', 'png', 'svg']);
export const isVideo = (value) => isAsset(value, ['mp4']);

function onlyKeys(value, allowed) {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function siteCopy(value) {
  return record(value) && onlyKeys(value, ['menu', 'titles', 'sections']) &&
    Object.values(value).every(group =>
      record(group) && Object.keys(group).length <= 40 &&
      Object.entries(group).every(([key, text]) =>
        /^[a-zA-Z][a-zA-Z0-9]{0,35}$/.test(key) && pair(text) &&
        Object.values(text).every(label => label.length <= 72 && !/[<>\r\n]/u.test(label))
      )
    );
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
      'youtube',
      'tiktok',
      'heroTitle',
      'heroText',
      'about',
      'portrait',
      'showreel',
      'hiddenPages',
      'analyticsId',
      'featuredIds',
      'copy',
    ]) ||
    (s.copy !== undefined && !siteCopy(s.copy)) ||
    !httpsUrl(s.youtube) ||
    !httpsUrl(s.tiktok) ||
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
    !/^(?:G-[A-Z0-9]{1,32})?$/.test(s.analyticsId) ||
    (s.featuredIds !== undefined && (
      !Array.isArray(s.featuredIds) || s.featuredIds.length > 3 ||
      new Set(s.featuredIds).size !== s.featuredIds.length ||
      s.featuredIds.some(id => typeof id !== 'string' || !projectIdPattern.test(id))
    ))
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

function validateItem(group, item) {
  const keys = (...fields) => onlyKeys(item, ['id', 'published', ...fields]);
  if (group === 'projects') {
    const social = ['youtube', 'tiktok', 'instagram'].includes(item.platform);
    if (
      !keys(
        'platform',
        'section',
        'ratio',
        'url',
        'cover',
        'localVideo',
        'title',
        'description',
        'category',
        'featured',
      ) ||
      !(social || ['mp4', 'image'].includes(item.platform)) ||
      !sections.includes(item.section) ||
      !['16:9', '9:16', '1:1', '4:5'].includes(item.ratio) ||
      !httpsUrl(item.url) ||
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
    !keys('title', 'description', ...(['gallery', 'services', 'reviews'].includes(group) ? ['image'] : [])) ||
    !pair(item.title) ||
    !pair(item.description) ||
    (group === 'gallery' && !item.image) ||
    !isImage(item.image ?? '')
  )
    throw Error('Mətn məlumatı düzgün deyil.');
}

export function assetReferences(data) {
  const paths = [
    data.settings.portrait,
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
