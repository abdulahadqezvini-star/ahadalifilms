import {validateContent,validateUploads,MAX_REQUEST_BYTES,isVideo,isDiskVideo,isPhotoSource} from '../js/studio-content.mjs';

// Pure checks only. Do not resolve a link, request metadata or modify draft values.
export function inspectDraft(data, uploads = {}, revision = '', pending = false) {
  const errors = [], warnings = [];
  const projects = Array.isArray(data?.projects) ? data.projects : [];
  const result = {errors,warnings,total:projects.length,published:0};
  if (pending) errors.push('Açıq formadakı dəyişikliklər yoxlamaya daxil edilməyib. Əvvəlcə onları hazırlayın və ya ləğv edin.');
  try {
    validateContent(data);
  } catch (error) {
    errors.push(error.message || 'Qaralamanın quruluşu düzgün deyil.');
    return result;
  }
  try {
    validateUploads(data,uploads);
    const body = JSON.stringify({data,uploads,revision});
    if (new TextEncoder().encode(body).length > MAX_REQUEST_BYTES)
      errors.push('Paket yayım üçün böyükdür. Şəkilləri hissə-hissə saxlayın.');
  } catch (error) {
    errors.push(error.message || 'Şəkilləri yoxlayın.');
  }
  const seen = new Map();
  for (const [index, project] of projects.entries()) {
    const {url,platform,localVideo,cover} = project;
    const label = '#' + (index + 1) + ' · ' + project.id;
    if (project.published) result.published++;
    const photo = isPhotoSource(platform,url);
    for (const value of new Set([url,localVideo].filter(Boolean))) {
      if (value.startsWith('assets/')) continue;
      const link = new URL(value);
      if (link.hostname === 'local-video.invalid')
        errors.push(label + ' · Yerli videonu canlı paneldə yenidən yükləyin.');
      link.hash = '';
      // Never collapse separate files inside the same Yandex directory.
      const key = isDiskVideo(value)
        ? link.pathname.replace(/\/$/,'') + '|' + (link.searchParams.get('path') || '')
        : link.href;
      if (seen.has(key) && seen.get(key) !== label)
        warnings.push(label + ' · Bu keçid ' + seen.get(key) + ' layihəsində də var. İkinci bölmə üçün “Burada da göstər” seçə bilərsiniz.');
      else seen.set(key,label);
    }
    if (platform === 'mp4' && !isVideo(url))
      warnings.push(label + ' · Birbaşa video formatı tanınmadı. Faylın pleyerdə açıldığını yoxlayın.');
    if (!project.published) continue;
    if (!photo && (!cover || cover === 'assets/video-preview.svg'))
      warnings.push(label + ' · Fərdi örtük yoxdur. Avtomatik və ya standart örtüyü nəzərdən keçirin.');
    if (project.hideInfo || project.textMode === 'none') continue;
    const fields = [];
    for (const [key,title] of [['title','başlıq'],['description','açıqlama'],['category','kateqoriya']]) {
      const missing = ['az','ru','en'].filter(lang=>!project[key][lang]?.trim());
      if (missing.length && missing.length < 3)
        fields.push(title + ' (' + missing.join(', ').toUpperCase() + ')');
    }
    if (fields.length) warnings.push(label + ' · Admin panelində tərcümə sahələri boşdur — ' + fields.join(', ') + '.');
  }
  return result;
}

export function showPreflight(dialog,result) {
  const node = (tag,text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const {errors,warnings,published,total} = result;
  const title = node('h2',errors.length ? 'Düzəliş tələb olunur' : 'Yerli yoxlama tamamlandı');
  title.id = 'preflightHeading';
  const close = node('button','Bağla');
  close.type = 'button';
  close.onclick = () => dialog.close();
  const header = node('header','');
  header.append(title,close);
  const summary = node('p',total + ' layihə · ' + published + ' aktiv · ' + errors.length + ' xəta · ' + warnings.length + ' xəbərdarlıq');
  summary.id = 'preflightSummary';
  dialog.replaceChildren(header,summary,node('p','Heç nə saxlanmadı və yayımlanmadı. Faylların mövcudluğu, keçidlərin açılması, paylaşım icazələri və serverdəki son versiya yoxlanılmır.'));
  for (const [label,items,open] of [['Xətalar',errors,true],['Xəbərdarlıqlar',warnings,!errors.length]]) {
    if (!items.length) continue;
    const group = node('details','');
    group.open = open;
    const list = node('ul','');
    for (const text of items) list.append(node('li',text));
    group.append(node('summary',label+' ('+items.length+')'),list);
    if (items === warnings) group.append(node('small','Xəbərdarlıqlar yayımı dayandırmır. Video mətnləri istəyə bağlıdır. Paneldə EN sahəsi boş olsa belə, sayt ingilis dilindəki mətni ayrıca tərcümə lüğətindən götürə bilər.'));
    dialog.append(group);
  }
  dialog.showModal();
  dialog.scrollTop = 0;
  close.focus();
}
