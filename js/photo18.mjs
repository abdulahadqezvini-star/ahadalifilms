const diskHost18 = /^(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)$/i;
export function isPhotoLink(value) {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value) ||
      value.length > 4096 || /[\s<>"'\\\x00-\x1f]/u.test(value)) return false;
  try {
    const u = new URL(value);
    if (!u.hostname || u.username || u.password || u.protocol !== 'https:') return false;
    if (!diskHost18.test(u.hostname)) return true;
    if (u.port || u.hash || !/^\/[id]\/[\w-]{6,128}\/?$/.test(u.pathname)) return false;
    if (!u.search) return true;
    const p = u.searchParams.get('path');
    return u.pathname.startsWith('/d/') && u.searchParams.size === 1 &&
      !!p && p.startsWith('/') && !/[\x00-\x1f\\]/.test(p) &&
      p.slice(1).split('/').every(x => x && x !== '.' && x !== '..');
  } catch { return false; }
}
export function photoKey(value) {
  if(!isPhotoLink(value))return value;
  const u=new URL(value);
  u.hash='';
  if(diskHost18.test(u.hostname))return 'disk:'+u.pathname.replace(/\/$/,'')+':'+(u.searchParams.get('path')||'');
  return u.href;
}
export function photoSrc(value, width=640) {
  if (/^assets\/[\w./-]+$/.test(value) && !value.includes('..')) return new URL('../'+value,import.meta.url).href;
  if (!isPhotoLink(value)) return '';
  if (!diskHost18.test(new URL(value).hostname)) return value;
  return '/.netlify/functions/yandex?url='+encodeURIComponent(value)+(width?'&width='+Math.max(160,Math.min(2048,Math.round(width))) : '');
}
