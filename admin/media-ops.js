import {node,input,button,label,menu} from './video-folder.js';
import {videoRatios,isDiskVideo,isPhotoSource} from '../js/studio-content.mjs';
import {localVideoPreview,isLocalVideoUrl} from './media11.js';

const title = p => p.title?.az || p.title?.ru || p.title?.en || p.url || p.id;
const unchanged = ['','Dəyişmə'];

function modal(name) {
  const dialog = node('dialog','','vf-dialog');
  dialog.setAttribute('aria-label',name);
  const bar = node('div','','vf-bar');
  bar.append(node('h2',name),button('Bağla',()=>dialog.close()));
  const body = node('div','','vf-body');
  const footer = node('div','','vf-bar');
  const feedback = node('strong');
  feedback.setAttribute('role','status');
  footer.append(feedback);
  dialog.append(bar,body,footer);
  dialog.onclose = ()=>dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  return {dialog,body,footer,feedback};
}

export function mountOps(anchor, options) {
  document.getElementById('bulkOps')?.remove();
  document.getElementById('healthOps')?.remove();
  if (!options.active) return;
  const bulk = button('Toplu düzəliş',()=>{if(options.confirmDiscard()) edit(options)});
  const health = button('Linkləri yoxla',()=>check(options));
  bulk.id = 'bulkOps';
  health.id = 'healthOps';
  for(const b of [bulk,health]) b.setAttribute('aria-haspopup','dialog');
  document.getElementById('preflight').after(bulk,health);
}

export function transform(projects, ids, {section,ratio,visibility,order}, transfer) {
  if (!ids.size) throw Error('Video seçin.');
  const updated = projects.map(p=>{
    if (!ids.has(p.id)) return p;
    if (ratio==='auto' && p.platform!=='mp4') throw Error('Orijinal formatı yalnız Yandex Disk və birbaşa video faylları üçün seçin.');
    const next = {...p};
    if (section) {
      next.section = section;
      if (p.alsoIn) next.alsoIn = p.alsoIn.filter(id=>id!==section);
    }
    if (visibility) next.published = visibility==='show';
    if (ratio) next.ratio = ratio;
    return section && transfer ? transfer(p,next) : next;
  });
  if (!order) return updated;
  // Stable partition preserves relative order, including projects listed in multiple sections.
  const selected = updated.filter(p=>ids.has(p.id));
  const others = updated.filter(p=>!ids.has(p.id));
  return order==='first' ? selected.concat(others) : others.concat(selected);
}

function edit({data,sections,commit,transfer}) {
  const {dialog,body,footer,feedback} = modal('Toplu düzəliş');
  const choices = Object.entries(sections);
  const filter = menu('filter',[['','Bütün bölmələr'],...choices]);
  const search = input('search','search');
  const section = menu('destination',[unchanged,...choices]);
  const ratio = menu('format',[unchanged,...videoRatios.map(r=>[r,r==='auto'?'Orijinal':r])]);
  const visibility = menu('visibility',[unchanged,['show','Göstər'],['hide','Gizlət']]);
  const order = menu('order',[unchanged,['first','Əvvələ keçir'],['last','Sona keçir']]);
  const settings = node('div','','vf-settings');
  settings.append(label('Əsas bölmə',section),label('Format',ratio),label('Görünüş',visibility),label('Sıra',order),label('Bölməyə görə süz',filter),label('Video axtar',search));
  const all = input('checkbox','all');
  body.append(node('p','Yalnız seçdiyiniz sahələr dəyişir. Sıra dəyişikliyi videonun göründüyü bütün bölmələrə aiddir. Filtri dəyişəndə seçimlər saxlanılır.'),settings,label('Görünənləri seç',all));
  const apply = button('Tətbiq et',()=>{
    try {
      const ids = new Set(rows.filter(r=>r.box.checked).map(r=>r.p.id));
      commit(transform(data.projects,ids,{section:section.value,ratio:ratio.value,visibility:visibility.value,order:order.value},transfer));
      dialog.close();
    } catch(e) { feedback.textContent=e.message; }
  },true);
  footer.append(apply);
  const rows = data.projects.filter(p=>!isPhotoSource(p.platform,p.url)).map((p,i)=>{
    const box = input('checkbox','pick-'+i);
    const row = node('div','','vf-row');
    row.append(label(title(p),box),node('small',sections[p.section]+' · '+p.ratio+(p.published?'':' · Gizli')));
    body.append(row);
    box.onchange = update;
    return {p,box,row,text:JSON.stringify(p).toLocaleLowerCase('az')};
  });
  function update() {
    const q = search.value.trim().toLocaleLowerCase('az');
    let visible=0, marked=0, count=0;
    for (const {p,box,row,text} of rows) {
      row.hidden = !text.includes(q) || !!(filter.value && filter.value!==p.section && !p.alsoIn?.includes(filter.value));
      if (!row.hidden) {visible++;if(box.checked)marked++;}
      if (box.checked) count++;
    }
    all.checked = visible>0 && marked===visible;
    all.indeterminate = marked>0 && marked<visible;
    all.disabled = !visible;
    feedback.textContent = count+' seçilib · '+(count-marked)+' filtrdən kənar';
    apply.disabled = !count || !(section.value||ratio.value||visibility.value||order.value);
  }
  all.onchange = ()=>{for(const r of rows)if(!r.row.hidden)r.box.checked=all.checked;update()};
  settings.onchange = search.oninput = update;
  update();
}

function probe(src,video,signal) {
  return new Promise(resolve=>{
    const media = video ? node('video') : new Image();
    const timer = setTimeout(()=>finish('Vaxt bitdi'),12000);
    function finish(result) {
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      media.onerror=media.onload=media.onloadedmetadata=null;
      media.removeAttribute('src');
      if (video) media.load();
      resolve(result);
    }
    function cancel(){finish('Dayandırıldı')}
    if (signal.aborted) return cancel();
    signal.addEventListener('abort',cancel,{once:true});
    if(video) {
      media.preload='metadata';
      media.onloadedmetadata=()=>finish(media.videoWidth?'OK':'Video kadrı yoxdur');
    } else media.onload=()=>finish('OK');
    media.onerror=()=>finish('Açılmadı');
    media.src=src;
  });
}

async function inspect(job,options,signal) {
  const {url,kind}=job;
  if (kind==='social') return 'Əl ilə yoxlayın';
  let src, blob;
  if (kind==='image') src = options.imageUrl(url);
  else if (isDiskVideo(url)) src='/.netlify/functions/yandex?url='+encodeURIComponent(url);
  else if (isLocalVideoUrl(url)) src=blob=await localVideoPreview(url);
  else src=new URL(url,new URL('../',import.meta.url)).href;
  if (!src) return 'Mənbə yoxdur';
  if (options.local && src.includes('/.netlify/functions/')) return 'Server tələb olunur';
  try {return await probe(src,kind==='video',signal)}
  finally {if(blob) URL.revokeObjectURL(blob)}
}

function check(options) {
  const {dialog,body,footer,feedback} = modal('Linkləri yoxla');
  const jobs = new Map();
  function add(record,url,kind,type) {
    if (!url) return;
    const key = kind+' '+url;
    if(!jobs.has(key))jobs.set(key,{url,kind,names:[]});
    jobs.get(key).names.push(type+' · '+title(record));
  }
  for (const p of options.data.projects) {
    add(p,p.url,p.platform==='mp4'?'video':p.platform==='image'?'image':'social',p.platform);
    add(p,p.localVideo,'video','Əlavə video');
    add(p,p.cover,'image','Örtük');
  }
  for (const p of options.data.gallery||[]) add(p,p.image,'image','Foto');
  body.append(node('p','Saxlanmış siyahıdakı şəkillər və video fayllarının texniki məlumatları yüklənəcək. Bu, trafik sərf edir. Sosial şəbəkələrdə videonu ayrıca açıb yoxlayın. Tam oynatma yoxlanılmır.'));
  const results=node('div');
  body.append(results);
  const start=button('Yoxlamaya başla',run,true);
  footer.append(start);
  feedback.textContent=jobs.size+' unikal link';
  async function run() {
    const controller=new AbortController();
    const {signal}=controller;
    const stop = ()=>controller.abort();
    dialog.addEventListener('close',stop,{once:true});
    start.textContent='Dayandır';
    start.onclick=stop;
    results.replaceChildren();
    let done=0, passed=0, manual=0;
    const queue=jobs.values();
    async function worker() {
      for (const job of queue) {
        if(signal.aborted) return;
        const status=await inspect(job,options,signal).catch(()=>'Yoxlama alınmadı');
        if(signal.aborted) return;
        done++;
        if(status==='OK') passed++;
        else {
          const row=node('div','','vf-row');
          row.append(node('span',job.names.join(' / ')),node('strong',status));
          if(job.kind==='social'||status==='Server tələb olunur') manual++;
          if(/^https:\/\//i.test(job.url) && !isLocalVideoUrl(job.url)) {
            const link=node('a','Aç ↗');
            link.href=job.url;
            link.target='_blank';
            link.rel='noopener noreferrer';
            row.append(link);
          }
          results.append(row);
        }
        feedback.textContent=done+'/'+jobs.size+' · Açıldı '+passed+' · Problem '+(done-passed-manual)+' · Əl ilə '+manual;
      }
    }
    await Promise.all([worker(),worker(),worker()]);
    dialog.removeEventListener('close',stop);
    if(signal.aborted)feedback.textContent+=' · Dayandırıldı';
    start.textContent='Təkrar yoxla';
    start.onclick=run;
  }
}
