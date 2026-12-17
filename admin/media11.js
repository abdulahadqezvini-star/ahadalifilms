import { attachFramePicker } from './frame-picker.js';
import { lookupYouTubeText } from '../js/youtube10.js';
import { httpsUrl, projectMediaId, isDiskVideo } from '../js/studio-content.mjs';
import { MAX_VIDEO_BYTES, uploadVideo } from './video11.js';

const platformNames = {
  youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram',
  mp4: 'Yandex Disk / Birbaşa video', image: 'Şəkil',
};
const socialPlatforms = ['youtube', 'tiktok', 'instagram'];
const localPrefix = 'https://local-video.invalid/';
const localPattern = /^https:\/\/local-video\.invalid\/[0-9a-f-]{36}\.mp4$/i;

export function isLocalVideoUrl(value) {
  return typeof value === 'string' && localPattern.test(value);
}

const shortTikTok = /^https:\/\/(?:(?:vm|vt)\.tiktok\.com\/|(?:(?:www|m)\.)?tiktok\.com\/t\/)[\w-]{4,100}\/?(?:[?#].*)?$/i;
export function detectMediaPlatform(value) {
  if (shortTikTok.test(value)) return 'tiktok';
  const url = httpsUrl(value);
  if (!url) return null;
  for (const name of socialPlatforms) {
    if (projectMediaId(name, value)) return name;
  }
  if (isDiskVideo(value) || /\.(?:mp4|webm|m4v)$/i.test(url.pathname) ||
      (url.pathname === '/.netlify/functions/video' && /\.mp4$/i.test(url.searchParams.get('id') || '')))
    return 'mp4';
  if (/\.(avif|gif|jpe?g|png|svg|webp)$/i.test(url.pathname)) return 'image';
  return null;
}

function localStorageOperation(method, key, value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ahadalifilms-project-videos', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('videos');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('videos', method === 'get' ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('videos');
      const operation = method === 'get' ? store.get(key) : store.put(value, key);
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

// The caller owns the returned object URL and should revoke it after use.
export async function localVideoPreview(url) {
  if (!isLocalVideoUrl(url)) return null;
  const file = await localStorageOperation('get', url);
  return file ? URL.createObjectURL(file) : null;
}

function fieldValue(control, value) {
  if (!control || control.value === value) return;
  control.value = value;
  control.dispatchEvent(new Event('input', { bubbles: true }));
}

function mediaKey(platform, value) {
  const url = httpsUrl(value);
  if (!url) return null;
  return socialPlatforms.includes(platform) ? projectMediaId(platform, value) : url.href;
}

async function storeLocalVideo(file) {
  const signature = new Uint8Array(await file.slice(4, 8).arrayBuffer());
  if (String.fromCharCode(...signature) !== 'ftyp') throw Error('Fayl etibarlı MP4 deyil.');
  const url = localPrefix + crypto.randomUUID() + '.mp4';
  try {
    await localStorageOperation('put', url, file);
  } catch {
    throw Error('Video bu brauzerdə saxlanmadı. Brauzerdə boş yer və saytın yaddaş icazəsini yoxlayın.');
  }
  return url;
}

export function setupMedia(form, editor, local, call, status) {
  const item = editor.target;
  const platform = form.querySelector('select');
  const url = form.querySelector('input[type=url]');
  const ratio = form.querySelectorAll('select')[2];
  const original = ratio.querySelector('option[value="auto"]');
  let manualRatio = !!item.url;
  ratio.addEventListener('change', () => { manualRatio = true; });
  // Match the pair controls in admin.js, leaving the following category fields alone.
  const keys = ['title', 'description'].flatMap(key =>
    ['az', 'ru', 'en'].map(lang => [key, lang]));
  const textFields = [...form.querySelectorAll('textarea')].slice(0, keys.length);
  const info = document.createElement('section');
  info.className = 'wide video-text-mode';
  const modeLabel = document.createElement('label');
  modeLabel.textContent = 'Video məlumatı';
  const mode = document.createElement('select');
  mode.name = 'textMode';
  mode.add(new Option('Özüm yazım', 'manual'));
  mode.add(new Option('Paylaşımdan götür', 'source'));
  mode.add(new Option('Mətn göstərmə', 'none'));
  mode.value = item.hideInfo ? 'none' : item.textMode || 'manual';
  modeLabel.append(mode);
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Boş sahələri doldur';
  const message = document.createElement('small');
  message.setAttribute('role', 'status');
  info.append(modeLabel, retry, message);
  textFields[0].parentElement.before(info);

  // Only remove values inserted by this editor when switching posts.
  const inserted = new Map();
  const edited = new Set();
  textFields.forEach(control => control.addEventListener('input', () => {
    inserted.delete(control);
    edited.add(control);
  }));
  let textTicket = 0;
  let textKey = item.platform + ':' + item.url;
  async function importText(explicit = false) {
    const ticket = ++textTicket;
    if (explicit) edited.clear();
    const id = projectMediaId(item.platform, item.url);
    if (!id) {
      message.textContent = 'Əvvəlcə paylaşımın tam linkini daxil edin.';
      return;
    }
    if (local) {
      message.textContent = 'Paylaşım məlumatları canlı paneldə alınır. Burada mətni özünüz yaza bilərsiniz.';
      return;
    }
    message.textContent = 'Paylaşım yoxlanılır…';
    retry.disabled = true;
    editor.loading++;
    editor.apply.disabled = true;
    try {
      const data = item.platform === 'youtube' ? await lookupYouTubeText(id)
        : await call('POST', JSON.stringify({url:item.url, textOnly:true}), {dashboard:'cover'});
      if (ticket !== textTicket) return;
      if (!data?.title && !data?.description) throw Error();
      let filled = 0;
      keys.forEach(([key,lang], i) => {
        const control = textFields[i];
        if (typeof data[key] !== 'string' || !data[key].trim() ||
            control.value.trim() || edited.has(control)) return;
        control.value = data[key];
        item[key][lang] = control.value;
        inserted.set(control, [key,lang,control.value]);
        editor.dirty = true;
        filled++;
      });
      message.textContent = filled ? 'Açıq məlumatlar əlavə edildi. Mətni redaktə edə bilərsiniz.'
        : 'Mövcud mətnlər saxlanıldı. Əlavə açıq məlumat tapılmadı.';
    } catch {
      if (ticket === textTicket) message.textContent = 'Məlumat alınmadı. Əl ilə yazın və ya boş saxlayın.';
    } finally {
      if (ticket === textTicket) retry.disabled = false;
      editor.apply.disabled = --editor.loading > 0;
    }
  }
  function textOptions(chosen = false) {
    const nextKey = item.platform + ':' + item.url;
    const changed = textKey !== nextKey;
    const social = socialPlatforms.includes(item.platform);
    if (changed || chosen) {
      ++textTicket;
      retry.disabled = false;
      message.textContent = '';
    }
    if (changed) {
      for (const [control, [key,lang,value]] of inserted) {
        if (control.value !== value || item[key][lang] !== value) continue;
        control.value = '';
        if (lang === 'en') delete item[key].en;
        else item[key][lang] = '';
      }
      inserted.clear();
      edited.clear();
      textKey = nextKey;
    }
    info.hidden = item.platform === 'image';
    mode.options[1].disabled = !social;
    if (!social && mode.value === 'source') mode.value = 'manual';
    if (info.hidden) {
      delete item.textMode;
      delete item.hideInfo;
    } else {
      item.textMode = mode.value;
      if (mode.value === 'none') item.hideInfo = true;
      else delete item.hideInfo;
    }
    retry.hidden = mode.value !== 'source' || info.hidden;
    for (const field of textFields) field.parentElement.hidden = !!item.hideInfo;
    if (item.hideInfo) message.textContent = 'Mətnlər paneldə saxlanılır və saytda göstərilmir.';
    if (!retry.hidden && (chosen || changed)) void importText();
  }
  mode.addEventListener('input', () => textOptions(true));
  retry.addEventListener('click', () => void importText(true));
  editor.dispose.push(() => { ++textTicket; });
  function mediaOptions() {
    const direct = item.platform === 'mp4';
    original.hidden = original.disabled = !direct;
    if (!manualRatio || (!direct && ratio.value === 'auto')) {
      fieldValue(ratio, direct ? ((uploading || url.value.trim()===editor.detectedSource) && editor.detectedRatio?.() || 'auto') : (['instagram','tiktok'].includes(item.platform) || (item.platform==='youtube' && item.url.includes('/shorts/'))) ? '9:16' : '16:9');
    }
    textOptions();
  }
  const cover = form.querySelector('.preview-image')?.parentElement.querySelector('input');
  const legacy = [...form.querySelectorAll('input')].find(input =>
    input.parentElement.textContent.includes('Təmiz 9:16 player üçün Yandex Disk MP4 linki'));
  if(legacy){
    legacy.placeholder='https://disk.yandex.com/d/...';
    const sourceHelp=document.createElement('small');
    sourceHelp.textContent='Instagram/TikTok panelini göstərməyən təmiz player üçün orijinal MP4 faylını Yandex Disk-ə yükləyin, açıq fayl linkini bura daxil edin. Video Netlify hostinqinə köçürülmür. Boş saxlasanız rəsmi sosial player işləyəcək.';
    legacy.parentElement.append(sourceHelp);
  }

  for (const option of platform.options) option.textContent = platformNames[option.value];
  url.parentElement.firstChild.textContent = 'Paylaşım və ya birbaşa media linki';
  url.placeholder = 'https://…';
  const linkHelp = document.createElement('small');
  linkHelp.className = 'project-link-help';
  linkHelp.id = 'project-link-help';
  url.setAttribute('aria-describedby', linkHelp.id);
  url.parentElement.append(linkHelp);

  const panel = document.createElement('section');
  panel.className = 'wide project-media-upload';
  panel.setAttribute('aria-label', 'MP4 video faylı');
  const label = document.createElement('label');
  label.textContent = 'MP4 video faylı seç';
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.mp4,video/mp4';
  label.append(fileInput);
  const help = document.createElement('small');
  help.id = 'project-upload-help';
  help.textContent = `Maksimum ${MAX_VIDEO_BYTES / 1024 / 1024} MB. Faylı seçəndə yükləmə başlayır.` + (local
    ? ' Demo videosu bu brauzerdə qalır. Canlı sayta əlavə etmək üçün server rejimində faylı yenidən yükləyin.'
    : ' Yüklənən video keçidi olan hər kəsə açıqdır. Saytda göstərmək üçün layihəni yayımlayın.');
  fileInput.setAttribute('aria-describedby', help.id);
  const progress = document.createElement('progress');
  progress.max = 100;
  progress.hidden = true;
  progress.setAttribute('aria-label', 'MP4 yükləmə gedişi');
  const note = document.createElement('small');
  note.setAttribute('role', 'status');
  const video = document.createElement('video');
  video.className = 'project-media-preview';
  video.controls = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.width = 250;
  video.hidden = true;
  video.setAttribute('aria-label', 'Video önizləməsi');
  const playbackNote = document.createElement('small');
  playbackNote.setAttribute('role', 'status');
  video.addEventListener('error', () => {
    if (video.hasAttribute('src')) playbackNote.textContent = 'Video önizləməsi açılmadı. Linki və ya MP4 formatını yoxlayın.';
  });
  video.addEventListener('loadedmetadata', () => {
    playbackNote.textContent = video.videoWidth && video.videoHeight
      ? 'Orijinal ölçü ' + video.videoWidth + ' × ' + video.videoHeight : '';
  });
  panel.append(label, help, progress, note, video, playbackNote);
  form.querySelector('h2').after(panel);

  let disposed = false;
  let uploading = false;
  let previewGeneration = 0;
  let previewUrl = null;
  let temporaryUrl;
  let sourceKey = mediaKey(item.platform, item.url);
  let sourcePlatform = item.platform;
  let sourceUrl = item.url;
  const localWarning = 'Video bu brauzerdə saxlanır. Canlı saytda istifadə üçün faylı server rejimində yenidən yükləyin.';

  function showPreview(src, temporary = false) {
    if (temporaryUrl && temporaryUrl !== src) URL.revokeObjectURL(temporaryUrl);
    temporaryUrl = temporary ? src : null;
    playbackNote.textContent = '';
    video.hidden = !src;
    if (src) video.src = src;
    else {
      video.removeAttribute('src');
      video.load();
    }
  }

  async function preview() {
    if (uploading) return;
    const detected = detectMediaPlatform(item.url);
    const alternate = typeof item.localVideo === 'string' ? item.localVideo.trim() : '';
    const alternateUrl = httpsUrl(alternate);
    const alternateSource = alternateUrl &&
      (isDiskVideo(alternate) || /\.(mp4|m4v|webm)$/i.test(alternateUrl.pathname))
      ? alternate : '';
    const src = alternateSource ||
      (item.platform === 'mp4' && (!detected || detected === 'mp4') ? httpsUrl(item.url)?.href : null);
    if (src === previewUrl) return;
    previewUrl = src;
    const generation = ++previewGeneration;
    if (isDiskVideo(src)) {
      const endpoint = new URL('../.netlify/functions/yandex', import.meta.url);
      endpoint.searchParams.set('url', src);
      showPreview(local ? null : endpoint.href);
      if (local) playbackNote.textContent = 'Yandex Disk videosunun önizləməsi server rejimində açılır.';
      return;
    }
    if (!isLocalVideoUrl(src)) {
      showPreview(src);
      return;
    }
    showPreview(null);
    const objectUrl = await localVideoPreview(src).catch(() => null);
    if (disposed || generation !== previewGeneration) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      return;
    }
    if (objectUrl) showPreview(objectUrl, true);
    else playbackNote.textContent = 'Demo videosu bu brauzerdə tapılmadı. MP4 faylını yenidən seçin.';
  }

  function refresh() {
    const key = mediaKey(item.platform, item.url);
    if (key && sourceKey && (key !== sourceKey || sourcePlatform !== item.platform)) {
      const coverMatch = item.cover.match(/^https:\/\/(?:i\.ytimg\.com|img\.youtube\.com)\/vi\/([\w-]{11})\/(?:maxresdefault|hqdefault)\.jpg$/i);
      const autoYouTubeCover = sourcePlatform === 'youtube' && coverMatch?.[1] === sourceKey;
      if (autoYouTubeCover || (sourcePlatform === 'image' && item.cover === sourceUrl)) {
        fieldValue(cover, '');
        item.cover = '';
      }
      if (item.localVideo) {
        fieldValue(legacy, '');
        item.localVideo = '';
      }
    }
    if (key) {
      sourceKey = key;
      sourcePlatform = item.platform;
      sourceUrl = item.url;
    }
    mediaOptions();
    if (legacy) legacy.parentElement.hidden = item.platform==='mp4' && !item.localVideo;
    if (item.platform==='mp4' && isDiskVideo(item.url)) linkHelp.textContent='Video Yandex Disk-də qalır. Bölməni seçin. Orijinal nisbəti saxlaya və ya formatı dəyişə bilərsiniz. Başlıq və açıqlama məcburi deyil.';
    else if (isLocalVideoUrl(item.url)) linkHelp.textContent = localWarning;
    else if (item.platform === 'tiktok') linkHelp.textContent = shortNote || 'TikTok videosunun qısa və ya tam HTTPS linkini daxil edin.';
    else if (item.platform === 'instagram') linkHelp.textContent = 'Instagram paylaşımının və ya Reels videosunun HTTPS linkini daxil edin.';
    else if (item.platform === 'mp4') linkHelp.textContent = 'Birbaşa MP4, M4V, WebM faylının və ya Yandex Disk paylaşımının HTTPS linkini daxil edin. Kompüterdən yalnız MP4 faylı seçə bilərsiniz.';
    else if (item.platform === 'image') linkHelp.textContent = 'Şəklin birbaşa HTTPS linkini daxil edin.';
    else linkHelp.textContent = 'YouTube, TikTok, Instagram, Yandex Disk və ya birbaşa MP4, M4V, WebM linkini yapışdırın. Platforma avtomatik seçilir.';
    void preview();
  }

  let shortNote = '', shortJob = null;
  function cancelShort() {
    if (!shortJob) return;
    clearTimeout(shortJob.timer);
    shortJob = null;
    editor.apply.disabled = --editor.loading > 0;
  }
  function scheduleShort(value) {
    cancelShort();
    shortNote = '';
    if (!shortTikTok.test(value)) return;
    if (local) {
      shortNote = 'Demo rejimində TikTok videosunu brauzerdə açıb tam linki daxil edin.';
      return;
    }
    shortNote = 'TikTok keçidi yoxlanılır…';
    const job = shortJob = {};
    ++editor.loading;
    editor.apply.disabled = true;
    job.timer = setTimeout(async () => {
      try {
        const res = await call('POST', JSON.stringify({url:value,resolveShort:true}), {dashboard:'cover'});
        if (job !== shortJob || disposed || url.value.trim() !== value) return;
        if (!projectMediaId('tiktok', res.url) || !res.url.includes('/video/')) throw Error();
        fieldValue(url, res.url);
      } catch {
        if (job === shortJob && !disposed) {
          shortNote = 'Qısa keçid açılmadı. Videonu brauzerdə açıb tam TikTok linkini daxil edin.';
          linkHelp.textContent = shortNote;
        }
      } finally {
        if (job === shortJob) cancelShort();
      }
    }, 350);
  }
  editor.dispose.push(cancelShort);
  platform.addEventListener('input', () => {
    if (platform.value !== 'tiktok') cancelShort();
    refresh();
  });
  legacy?.addEventListener('input', () => {
    mediaOptions();
    previewUrl = null;
    void preview();
  });
  url.addEventListener('input', () => {
    scheduleShort(url.value.trim());
    const detected = detectMediaPlatform(url.value.trim());
    if (detected && detected !== platform.value) fieldValue(platform, detected);
    else refresh();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file || uploading) return;
    if (!/\.mp4$/i.test(file.name) || (file.type && file.type !== 'video/mp4') || !file.size || file.size > MAX_VIDEO_BYTES) {
      fileInput.value = '';
      note.textContent = `Maksimum ${MAX_VIDEO_BYTES / 1024 / 1024} MB ölçüdə MP4 faylı seçin.`;
      status(note.textContent);
      return;
    }
    uploading = true;
    previewGeneration++;
    ++editor.loading;
    editor.apply.disabled = fileInput.disabled = platform.disabled = url.disabled = true;
    progress.hidden = false;
    progress.value = 0;
    note.textContent = local ? 'Video bu brauzerdə saxlanılır…' : 'Video yüklənir…';
    showPreview(URL.createObjectURL(file), true);
    let uploaded = false;
    try {
      const source = local ? await storeLocalVideo(file) : await uploadVideo(file, call, value => {
        if (!disposed) progress.value = value;
      });
      if (disposed) return;
      fieldValue(url, source);
      fieldValue(platform, 'mp4');
      previewUrl = source;
      uploaded = true;
      note.textContent = local ? 'Video demo qaralamasına əlavə olundu.' : 'Video yükləndi. Layihə dəyişikliklərini hazırlaya bilərsiniz.';
      status(note.textContent);
    } catch (error) {
      if (!disposed) {
        note.textContent = error.message || 'Video yüklənmədi.';
        status(note.textContent);
      }
    } finally {
      editor.apply.disabled = --editor.loading > 0;
      if (!disposed) {
        uploading = false;
        fileInput.disabled = platform.disabled = url.disabled = false;
        fileInput.value = '';
        progress.hidden = true;
        if (!uploaded) {
          previewUrl = undefined;
          void preview();
        }
      }
    }
  });

  editor.dispose.push(() => {
    disposed = true;
    previewGeneration++;
    showPreview(null);
  });
  if (editor.pickCover) attachFramePicker({
    editor, form, item, fileInput, url,
    getSource: () => video.getAttribute('src') || (
      /^assets\/instagram\/[\w.-]+\.mp4$/i.test(item.localVideo || '')
        ? new URL('../' + item.localVideo, import.meta.url).href : ''),
    onPick: editor.pickCover,
  });
  refresh();
}
