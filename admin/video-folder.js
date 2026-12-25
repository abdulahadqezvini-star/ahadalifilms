import {isDiskVideo} from '../js/studio-content.mjs';
function node(tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

function input(type, id) {
  const element = node('input');
  element.type = type;
  element.id = 'vf-' + id;
  return element;
}

function button(text, action, primary = false) {
  const element = node('button', text, primary ? 'gold' : '');
  element.type = 'button';
  element.onclick = action;
  return element;
}

function label(text, control) {
  const element = node('label', text);
  if (control.type === 'checkbox') element.prepend(control);
  else element.append(control);
  return element;
}

function menu(id, options) {
  const element = node('select');
  element.id = 'vf-' + id;
  for (const [value, name] of options) element.add(new Option(name, value));
  return element;
}

function key(value) {
  try {
    if (!isDiskVideo(value)) return '';
    const u = new URL(value);
    return u.pathname.replace(/\/$/, '') + '\n' + (u.searchParams.get('path') || '');
  } catch { return ''; }
}

// Compare only the same share and immediate folder. Nested shares must be scanned separately.
export function folderMatches(url, projects) {
  const u = new URL(url);
  const [, share, rest] = u.pathname.match(/^(\/d\/[\w-]+)(.*)$/);
  const parent = u.searchParams.get('path') || decodeURIComponent(rest.replace(/\/$/, ''));
  const existing = new Map();
  for (const p of projects) for (const value of [p.url, p.localVideo]) {
    const id = key(value);
    if (!id) continue;
    const [base, path] = id.split('\n');
    if (base === share && path && path.slice(0,path.lastIndexOf('/')) === parent)
      existing.set(id, path.split('/').pop());
  }
  return existing;
}

export function openVideoFolder({section, destinations, local, call, projects, commit, status}) {
  const dialog = node('dialog', '', 'vf-dialog');
  dialog.setAttribute('aria-labelledby', 'vf-heading');
  const heading = node('h2', 'Yandex Disk-dən video əlavə et');
  heading.id = 'vf-heading';
  const header = node('div', '', 'vf-bar');
  header.append(heading, button('Bağla', () => dialog.close()));
  const body = node('div', '', 'vf-body');
  const warning = node('p', 'Qovluğun linkini görən hər kəs bütün faylları aça bilər. Yalnız paylaşmağa icazəniz olan videoları ayrıca açıq qovluğa qoyun. Fayllar Yandex Disk-də qalır.');
  const folder = input('url', 'folder');
  folder.placeholder = 'https://disk.yandex.ru/d/…';
  folder.required = true;
  const form = node('form', '', 'vf-grid');
  const scan = node('button', 'Qovluğu müqayisə et', 'gold');
  scan.id = 'vf-preview';
  scan.type = 'submit';
  form.append(label('Açıq qovluq linki', folder), scan);
  const stage = node('div', '', 'vf-grid');
  stage.hidden = true;
  const error = node('div', '', 'vf-error');
  error.setAttribute('role','alert');
  const footer = node('div', '', 'vf-bar');
  const actions = node('div', '', 'vf-bar');
  const counter = node('strong');
  counter.setAttribute('role','status');
  actions.hidden = true;
  footer.append(counter, actions);
  body.append(warning,form,stage);
  dialog.append(header,body,error,footer);
  const free = Math.max(0,500-projects.length);
  const player = node('video');
  player.controls = player.playsInline = true;
  function stop() {
    player.pause();
    player.removeAttribute('src');
    player.load();
    player.remove();
    error.textContent = '';
  }
  dialog.onclose = () => { stop(); dialog.remove(); };
  document.body.append(dialog);
  dialog.showModal();
  if (local) {
    form.hidden = true;
    counter.textContent = 'Qovluğu oxumaq üçün canlı admin panelinə daxil olun.';
    return;
  }
  folder.focus();
  form.onsubmit = async event => {
    event.preventDefault();
    const url = folder.value.trim();
    if (!/^https:\/\/(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)\/d\/[\w-]{6,128}(?:\/[^?#]*)?(?:\?path=[^&#]+)?$/i.test(url)) {
      error.textContent = 'Yandex Disk qovluğunun açıq /d/ linkini daxil edin.';
      return;
    }
    const seen = new Set(), matches = [];
    let missing;
    const entries = [];
    let offset = 0, duplicates = 0, folders = 0, skipped = 0;
    form.inert = true;
    error.textContent = '';
    try {
      missing = folderMatches(url,projects);
      do {
        counter.textContent = 'Qovluq oxunur… ' + entries.length;
        const page = await call('POST',JSON.stringify({url,offset,media:'video'}),{dashboard:'folder'});
        if (!dialog.open) return;
        folders += page.folders || 0;
        skipped += page.skipped || 0;
        for (const item of page.items) {
          const id = key(item.url);
          if (!id) { skipped++; continue; }
          if (seen.has(id)) { duplicates++; continue; }
          seen.add(id);
          if (missing.has(id)) {
            matches.push(missing.get(id));
            missing.delete(id);
          } else entries.push(item);
        }
        if (page.next == null) break;
        if (!Number.isInteger(page.next) || page.next <= offset) throw Error('Növbəti səhifə oxunmadı.');
        offset = page.next;
      } while (offset < 5000);
      const detail = [
        offset >= 5000 ? 'Qovluq böyükdür. Qalan fayllar üçün daha kiçik qovluq seçin.' : '',
        duplicates ? duplicates + ' təkrar ötürüldü.' : '',
        skipped ? skipped + ' uyğun olmayan fayl ötürüldü.' : '',
        folders ? folders + ' alt qovluq ötürüldü. Onları ayrı linklərlə əlavə edin.' : ''
      ].filter(Boolean).join(' ');
      show(entries, detail, matches, offset >= 5000 ? null : [...missing.values()]);
    } catch (e) {
      error.textContent = e.message;
      counter.textContent = '';
    } finally { form.inert = false; }
  };

  function show(entries, detail, matches, missing) {
    form.hidden = true;
    stage.hidden = actions.hidden = false;
    stage.replaceChildren();
    const target = menu('section',Object.entries(destinations).map(([id,d]) => [id,d.az]));
    if (Object.hasOwn(destinations,section)) target.value = section;
    const ratio = menu('ratio',['auto','16:9','9:16','1:1','3:4','4:5'].map(r => [r,r==='auto'?'Orijinal':r]));
    const mode = menu('title',[['none','Mətnsiz'],['filename','Fayl adı'],['manual','Başlığı özüm yazım']]);
    const publish = input('checkbox','publish');
    publish.checked = true;
    const settings = node('div','','vf-settings');
    settings.append(label('Bölmə',target),label('Format',ratio),label('Başlıq',mode),label('Yadda saxlayıb yayımlayanda saytda göstər',publish));
    const all = input('checkbox','all');
    const save = button('Əlavə et',add,true);
    save.id = 'vf-import';
    const back = button('Geri',()=>{
      stop();
      stage.hidden = actions.hidden = true;
      form.hidden = false;
      stage.replaceChildren();
      counter.textContent = '';
      folder.focus();
    });
    actions.replaceChildren(back,save);
    stage.append(node('strong','Yeni video · '+entries.length));
    for (const [text,names] of [['Əvvəl əlavə olunub',matches],['Qovluqda tapılmadı',missing]]) {
      if (!names) continue;
      const group = node('details');
      group.append(node('summary',text+' · '+names.length));
      for (const name of names) group.append(node('div',name));
      stage.append(group);
    }
    stage.append(node('small','Müqayisə yalnız bu qovluğun fayl yollarına əsaslanır. Ayrı paylaşım linki ilə əlavə edilmiş eyni video yeni görünə bilər. Mövcud videolar, onların adları və sırası dəyişmir.'));
    if (entries.length && free) stage.append(settings,label('Hamısını seç',all));
    save.hidden = !entries.length || !free;
    if (!free) stage.append(node('small','500 layihə limiti dolub.'));
    if (detail) stage.append(node('small',detail));
    const rows = entries.map((item,i)=>{
      const name = String(item.title || 'Video '+(i+1)).replace(/\.(mp4|webm|m4v)$/i,'');
      const row = node('div','','vf-row');
      const check = input('checkbox','choice-'+i);
      check.checked = i < free;
      check.onchange = count;
      const title = input('text','name-'+i);
      title.maxLength = 500;
      title.placeholder = 'Başlıq (istəyə bağlı)';
      title.setAttribute('aria-label',name+' üçün başlıq');
      title.hidden = true;
      const play = button('Önizləmə',()=>{
        const same = row.contains(player);
        stop();
        if (same) return;
        row.append(player);
        player.setAttribute('aria-label',name);
        player.src = '/.netlify/functions/yandex?url=' + encodeURIComponent(item.url);
        player.play().catch(()=>{});
        player.scrollIntoView({block:'nearest'});
      });
      play.setAttribute('aria-label','Önizləmə · '+name);
      row.append(label(name,check),play,title);
      stage.append(row);
      return {check,title,name,item};
    });
    player.onerror = () => { if (player.isConnected) error.textContent = 'Video açılmadı. Fayl formatını və paylaşım icazəsini yoxlayın.'; };
    mode.onchange = () => rows.forEach(r=>{ r.title.hidden = mode.value!=='manual'; });
    all.onchange = () => { rows.forEach(r=>{ r.check.checked = all.checked; }); count(); };
    function count() {
      const n = rows.filter(r=>r.check.checked).length;
      all.checked = n===rows.length;
      all.indeterminate = n>0 && n<rows.length;
      save.disabled = n===0 || n>free;
      counter.textContent = n+' / '+rows.length+' seçilib · '+free+' boş yer';
      error.textContent = n>free ? '500 layihə limiti üçün daha az video seçin.' : '';
    }
    count();
    body.scrollTop = 0;
    (target.isConnected ? target : back).focus({preventScroll:true});
    function add() {
      const selected = rows.filter(r=>r.check.checked);
      if (!selected.length || selected.length>free) return;
      const videos = selected.map(({title,name,item})=>{
        const text = mode.value==='filename' ? name : mode.value==='manual' ? title.value.trim() : '';
        return {
          id:crypto.randomUUID(),section:target.value,platform:'mp4',url:item.url,
          ratio:ratio.value,cover:'assets/video-preview.svg',localVideo:'',
          title:{az:text,ru:''},description:{az:'',ru:''},category:{az:'',ru:''},
          hideInfo:mode.value==='none',textMode:mode.value==='none'?'none':'manual',
          published:publish.checked,featured:false
        };
      });
      try {
        commit(videos);
        dialog.close();
      } catch(e) { error.textContent = e.message; }
    }
  }
}

export {node, input, button, label, menu};
