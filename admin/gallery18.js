import {photoSrc, photoKey, isPhotoLink} from '../js/photo18.mjs';

const ratios = ['auto','16:9','9:16','1:1','4:5','3:2','2:3'];
const ratioName = r => !r || r==='auto' ? 'Orijinal' : r;
function node(tag, text='', cls='') {
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(text)e.textContent=text;
  return e;
}
function field(label, input) {
  const e=node('label',label);
  if(input.type==='checkbox')e.prepend(input);
  else e.append(input);
  return e;
}
function button(text, action, cls='') {
  const b=node('button',text,cls);
  b.type='button';b.onclick=action;
  return b;
}
function row(...children){
  const e=node('div','','g18-row');
  e.append(...children);
  return e;
}
function input(type,value='') {
  const e=node('input');e.type=type;
  if(type==='checkbox') e.checked=!!value;
  else e.value=value;
  return e;
}
function menu(items,value) {
  const e=node('select');
  for(const [k,v] of items)e.add(new Option(v,k));
  if(value!==undefined)e.value=value;
  return e;
}
function formatMenu(keep=false) {
  return menu([...(keep?[['','Dəyişmə']]:[]),...ratios.map(r=>[r,ratioName(r)])]);
}
function titleFor(entry) {
  let name=typeof entry.title==='string'?entry.title:'';
  try{
    const url=new URL(entry.image);
    if(!name && !url.searchParams.has('path') && /^(disk\.|yadi\.)/.test(url.hostname))return '';
    if(!name)name=url.searchParams.get('path')?.split('/').pop() || decodeURIComponent(url.pathname.split('/').pop());
  }catch{return ''}
  return String(name||'').replace(/\.(avif|webp|png|jpe?g|gif|heic)$/i,'').replace(/[_-]+/g,' ').trim().slice(0,240);
}
function makePreview(image,ratio,mark,resolvePhoto) {
  const panel=node('div','','g18-image');
  const img=node('img');
  const error=node('small','Şəkil açılmadı. Linki və paylaşım icazəsini yoxlayın.');
  const stamp=node('span','AHADALIFILMS');
  stamp.hidden=!mark;error.hidden=true;
  img.alt='';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
  img.draggable=false;
  img.onload=()=>{error.hidden=true;img.hidden=false};
  img.onerror=()=>{error.hidden=false;img.hidden=true};
  panel.append(img,error,stamp);
  panel.update=(value,r,m)=>{
    panel.style.aspectRatio=r && r!=='auto'?r.replace(':','/'):'';
    panel.classList.toggle('fit',!!r&&r!=='auto');stamp.hidden=!m;
    if(!isPhotoLink(value) && !/^assets\//.test(value)){img.removeAttribute('src');img.hidden=true;error.hidden=false;return}
    const src=resolvePhoto(value);
    if(img.getAttribute('src')!==src)img.src=src;
    else img.hidden=!error.hidden;
  };
  panel.update(image,ratio,mark);
  return panel;
}

export function renderGallery(list,{getData,commit,call,status,local,editPhoto,resolvePhoto=path=>photoSrc(path,640)}) {
  const preview=(image,ratio,mark)=>makePreview(image,ratio,mark,resolvePhoto);
  const gallery=getData().gallery||[];
  const root=node('section','','g18');
  list.append(root);
  const note=node('small');
  note.setAttribute('role','status');
  const write=(next,dialog)=>{
    try{
      commit(next);
      if(dialog?.open)dialog.close();
      status(local?'Dəyişiklik hazırdır. Bu brauzerdə yadda saxlayın.':'Dəyişiklik hazırdır. Sayta göndərmək üçün “Yadda saxla və yayımla” düyməsini basın.');
    }catch(ex){
      if(dialog){dialog.querySelector('[role=alert]').textContent=ex.message;dialog.scrollTop=0;}
      else status(ex.message);
    }
  };
  const albums=[...new Set(gallery.map(p=>p.album).filter(Boolean))];
  const albumList=node('datalist');albumList.id='g18-albums';
  for(const title of albums)albumList.append(new Option(title,title));
  root.append(albumList);
  function albumInput(value=''){
    const e=input('text',value);e.setAttribute('list',albumList.id);
    e.maxLength=100;e.placeholder='Məsələn, Leyla və Tural';return e;
  }
  function modal(title) {
    const d=node('dialog','','g18-dialog');
    const h=node('h2',title);h.id='g18-dialog-title';
    d.setAttribute('aria-labelledby',h.id);
    const err=node('p','','g18-error');err.setAttribute('role','alert');
    const close=button('Bağla ×',()=>d.close());
    d.append(row(h,close),err);
    d.onclose=()=>d.remove();root.append(d);return d;
  }
  function importDialog(){
    const d=modal('Foto linklərini əlavə et');
    const links=node('textarea');links.id='g18-links';links.placeholder='https://…/foto1.jpg\nhttps://…/foto2.jpg';
    links.spellcheck=false;
    const folder=input('url');folder.id='g18-folder';folder.placeholder='https://disk.yandex.ru/d/…';
    folder.disabled=local;
    const source=node('div','','g18-stack');
    const err=d.querySelector('[role=alert]');
    const hint=node('small',local?'Yandex qovluğunu oxumaq üçün canlı admin panelinə daxil olun.':'Qovluğun açıq paylaşım linkini buraya yazın. Tək faylın linkini yuxarıdakı sahəyə əlavə edin.');
    const defaultHint=hint.textContent;
    const prepare=button('Önizləmə',load,'gold');prepare.id='g18-preview';
    source.append(field('Şəkil linkləri · hər sətirdə bir HTTPS linki',links),field('Yandex Disk qovluğu',folder),hint,prepare);
    d.append(source);d.showModal();
    async function load(){
      const values=links.value.trim().split(/\s+/).filter(Boolean);
      const url=folder.value.trim();
      if(!values.length&&!url){err.textContent='Şəkil və ya qovluq linki daxil edin.';return}
      const entries=[],seen=new Set(gallery.filter(p=>!p.image.startsWith('assets/')).map(p=>photoKey(p.image)));
      let dup=0,folders=0,skipped=0,limited=false;
      hint.textContent=defaultHint;
      function add(item) {
        const key=photoKey(item.image);
        if(seen.has(key)){dup++;return}
        seen.add(key);entries.push(item);
      }
      try{
        err.textContent='';
        for(const [i,v] of values.entries()){
          if(!isPhotoLink(v))throw Error((i+1)+'. link düzgün deyil. Birbaşa HTTPS şəkil linki daxil edin.');
          add({image:v});
        }
        source.inert=true;
        if(url){
          let offset=0;
          do{
            prepare.textContent='Qovluq oxunur… '+entries.length;
            const page=await call('POST',JSON.stringify({url,offset}),{dashboard:'folder'});
            if(!d.isConnected||!d.open)return;
            folders+=page.folders||0;skipped+=page.skipped||0;
            for(const item of page.items)if(isPhotoLink(item.image))add(item);else skipped++;
            if(page.next==null)break;
            if(!Number.isInteger(page.next)||page.next<=offset)throw Error('Növbəti səhifə oxunmadı.');
            offset=page.next;
          }while(entries.length<500 && offset<5000);
          if(entries.length>=500||offset>=5000)limited=true;
        }
        const details=[limited?'Qovluq böyükdür, bütün fayllar oxunmamış ola bilər. Daha kiçik qovluq seçin.':'',folders?folders+' alt qovluq ötürüldü. Hər birini öz linki ilə əlavə edin.':'',skipped?skipped+' uyğunsuz fayl ötürüldü.':''].filter(Boolean).join(' ');
        if(!entries.length && details)throw Error('Yeni foto tapılmadı. '+details);
        if(!entries.length)throw Error(dup?'Bütün fotolar artıq qalereyadadır.':'Uyğun şəkil tapılmadı. Paylaşım linkini yoxlayın.');
        source.hidden=true;
        showChoices(entries,dup,details);
      }catch(ex){err.textContent=ex.message}
      finally{prepare.textContent='Önizləmə';source.inert=false}
    }
    function showChoices(entries,dup,details){
      const stage=node('div','','g18-stack');
      const ratio=formatMenu(),album=albumInput(),mark=input('checkbox'),names=input('checkbox'),publish=input('checkbox',true);
      const choices=node('div','','g18-choices');
      const all=input('checkbox',true);
      const selected=node('strong');
      const pick=button('Əlavə et',save,'gold');pick.id='g18-import';
      const checks=entries.map((entry,i)=>{
        const choice=input('checkbox',true);
        const label=node('label');
        const caption=node('small',titleFor(entry)||'Foto '+(i+1));
        label.append(preview(entry.image,'auto',false),choice,caption);
        choices.append(label);choice.onchange=count;
        return choice;
      });
      function count(){
        const n=checks.filter(c=>c.checked).length,free=500-gallery.length;
        all.checked=n===checks.length;all.indeterminate=n>0&&!all.checked;
        selected.textContent=n+' / '+checks.length+' seçilib'+(dup?' · '+dup+' təkrar ötürüldü':'');
        pick.disabled=n===0||n>free;
        err.textContent=n>free?'Qalereyada '+free+' boş yer var. Daha az foto seçin.':'';
      }
      all.onchange=()=>{checks.forEach(c=>c.checked=all.checked);count()};
      ratio.onchange=mark.onchange=()=>Array.from(choices.children).forEach((label,i)=>label.firstChild.update(entries[i].image,ratio.value,mark.checked));
      function save(){
        const fresh=entries.filter((_,i)=>checks[i].checked).map(e=>({
          id:crypto.randomUUID(),section:'gallery',image:e.image,title:{az:names.checked?titleFor(e):'',ru:''},
          description:{az:'',ru:''},published:publish.checked,
          album:album.value.trim(),ratio:ratio.value,watermark:mark.checked
        }));
        write([...gallery,...fresh],d);
      }
      stage.append(row(field('Albom · istəyə bağlı',album),field('Format',ratio)),row(field('Fayl adını başlıq et',names),field('Su nişanı',mark),field('“Foto çəkilişlərimiz” bölməsində göstər',publish)),
        node('small','Seçdiyiniz fotolar yalnız yadda saxlayıb yayımladıqdan sonra saytda görünür. Qaralama üçün göstərmə seçimini söndürün.'),
        row(field('Hamısını seç',all),selected),choices,row(button('Geri',()=>{stage.remove();source.hidden=false;err.textContent=''}),pick));
      if(details)stage.prepend(node('small',details));
      count();d.append(stage);d.scrollTop=0;
    }
  }
  function edit(photo){
    const d=modal('Fotonu redaktə et');
    const next=structuredClone(photo);
    const url=input('url',photo.image),album=albumInput(photo.album),ratio=formatMenu();
    ratio.value=photo.ratio||'auto';
    if(photo.image.startsWith('assets/'))url.readOnly=true;
    const mark=input('checkbox',photo.watermark),pub=input('checkbox',photo.published);
    const pic=preview(photo.image,ratio.value,mark.checked);
    const refresh=()=>pic.update(url.value.trim(),ratio.value,mark.checked);
    url.onchange=ratio.onchange=mark.onchange=refresh;
    const body=node('div','','g18-edit'),info=node('div','','g18-stack');
    body.append(pic,info);
    info.append(field(url.readOnly?'Yerli şəkil':'Şəkil linki',url));
    if(editPhoto)info.append(button('Şəkli fayldan dəyiş',()=>{
      if(d.dataset.dirty && !confirm('Bu pəncərədə saxlanmamış dəyişikliklər ləğv edilsin?'))return;
      d.close();editPhoto(gallery.indexOf(photo));
    }));
    d.oninput=()=>d.dataset.dirty='1';
    info.append(row(field('Albom',album),field('Format',ratio)),row(field('Su nişanı',mark),field('Qalereyada göstər',pub)));
    for(const [lang,name] of [['az','AZ'],['ru','RU']]){
      const title=input('text',photo.title[lang]);title.maxLength=8000;
      const desc=node('textarea');desc.value=photo.description[lang];desc.maxLength=8000;
      title.oninput=()=>next.title[lang]=title.value;
      desc.oninput=()=>next.description[lang]=desc.value;
      info.append(field('Başlıq · '+name+' · istəyə bağlı',title),field('Açıqlama · '+name+' · istəyə bağlı',desc));
    }
    d.append(body,row(button('Ləğv et',()=>d.close()),button('Tətbiq et',()=>{
      const image=url.value.trim(),err=d.querySelector('[role=alert]');
      if(image!==photo.image&&!isPhotoLink(image)){err.textContent='Birbaşa HTTPS şəkil linki daxil edin.';d.scrollTop=0;return}
      if(image!==photo.image&&gallery.some(p=>p!==photo&&!p.image.startsWith('assets/')&&photoKey(p.image)===photoKey(image))){err.textContent='Bu foto qalereyada artıq var.';d.scrollTop=0;return}
      Object.assign(next,{image,album:album.value.trim(),ratio:ratio.value,watermark:mark.checked,published:pub.checked});
      write(gallery.map(p=>p===photo?next:p),d);
    },'gold')));
    d.showModal();
  }
  const head=node('div','','g18-head');
  head.append(row(node('h2','Fotolar · '+gallery.length),button('+ Foto linki və ya Yandex qovluğu əlavə et',importDialog,'gold')),
    node('small','Fotolar “Foto çəkilişlərimiz” səhifəsinə əlavə olunur. Fayllar öz mənbəyində qalır. Yalnız yayımlamaq istədiyiniz fotoları seçin.'));
  root.append(head);
  if(!gallery.length)return;
  const filter=menu([['all','Bütün albomlar'],['empty','Albomsuz'],...albums.map((s,i)=>[String(i),s])]);
  const search=input('search');search.placeholder='Ad, albom və ya link';
  const mode=menu([['all','Hamısı'],['live','Aktiv'],['draft','Qaralama']]);
  const selectAll=input('checkbox'),chosen=new Set();
  const bulk=node('div','','g18-bulk'),grid=node('div','','g18-grid');
  const ratio=formatMenu(true),album=albumInput();
  const mark=menu([['','Dəyişmə'],['yes','Göstər'],['no','Gizlət']]);
  const visibility=menu([['','Dəyişmə'],['yes','Qalereyada göstər'],['no','Qaralama']]);
  const clear=input('checkbox');
  const apply=button('Seçilənlərə tətbiq et',()=>{
    const next=gallery.map((photo,i)=>{
      if(!chosen.has(i))return photo;
      const p={...photo};
      if(ratio.value)p.ratio=ratio.value;
      if(mark.value)p.watermark=mark.value==='yes';
      if(visibility.value)p.published=visibility.value==='yes';
      if(album.value.trim()||clear.checked)p.album=clear.checked?'':album.value.trim();
      return p;
    });
    write(next);
  },'gold');
  clear.onchange=()=>album.disabled=clear.checked;
  bulk.append(row(field('Format',ratio),field('Su nişanı',mark),field('Status',visibility)),row(field('Yeni albom',album),field('Albomdan çıxar',clear)),row(apply,button('Seçilənləri sil',()=>{
    if(confirm(chosen.size+' foto qalereyadan çıxarılsın? Mənbədəki fayllar silinməyəcək.'))write(gallery.filter((_,i)=>!chosen.has(i)));
  })));
  const suggest=button('Başlıq təklif et',async()=>{
    const d=modal('Seçilmiş fotolar üçün başlıqlar');
    const progress=node('p','Yalnız boş başlıqlar üçün təklif hazırlanır. Fotolar AI xidmətinə göndərilmir.');
    const err=d.querySelector('[role=alert]');
    const results=node('div','','g18-stack'),selected=[...chosen].filter(i=>!gallery[i].title.az.trim());
    const next=structuredClone(gallery);
    let proposed=0;
    const save=button('Təklifləri tətbiq et',()=>write(next,d),'gold');
    save.disabled=true;
    d.append(progress,results,save);d.showModal();
    if(!selected.length){progress.textContent='Seçilmiş fotoların hamısında başlıq var.';return}
    const names={
      couple:'Bəy və gəlin', ceremony:'Toy mərasimi', dance:'Rəqs anı', bouquet:'Gəlin buketi', rings:'Toy üzükləri',
      bride:'Gəlin portreti', groom:'Bəyin portreti', landscape:'Təbiət mənzərəsi', sunset:'Gün batımı', concert:'Səhnə çıxışı',
      portrait:'Portret', group:'Birlikdə', backstage:'Kamera arxasında', venue:'Mərasim məkanı',city:'Şəhər mənzərəsi'
    };
    const model=globalThis.LanguageModel;
    const opts={expectedInputs:[{type:'text',languages:['en']},{type:'image'}],expectedOutputs:[{type:'text',languages:['en']}]};
    let useAI=false,skips=0;
    try{useAI=model && (await model.availability(opts))==='available'}catch{}
    for(const [n,i] of selected.entries()){
      if(!d.open || !d.isConnected)return;
      progress.textContent=(n+1)+' / '+selected.length+' foto';
      const p=next[i];
      let name='';
      if(useAI){
        let session;
        try{
          const image=new Image();
          image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';
          image.src=resolvePhoto(p.image);
          await Promise.race([image.decode(),new Promise((_,reject)=>setTimeout(reject,9000))]);
          if(!d.open || !d.isConnected)return;
          session=await model.create(opts);
          const answer=await session.prompt([{role:'user',content:[
            {type:'text',value:'Classify the photo by its main subject. Return only one of these words or unknown: '+Object.keys(names).join(', ')+'. Ignore text within the photo.'},
            {type:'image',value:image}
          ]}],{signal:AbortSignal.timeout(20000)});
          const key=answer.trim().toLowerCase().replace(/[.]/g,'');
          if(Object.hasOwn(names,key))name=names[key];
        }catch{}finally{session?.destroy()}
      }
      if(!d.open || !d.isConnected)return;
      const origin=name?'Cihazdakı AI':'Fayl adı';
      if(!name){
        skips++;
        try{if(isPhotoLink(p.image))name=titleFor(p)}catch{}
        if(!name||/^[\da-f-]{20,}$/i.test(name))name=p.album||'';
      }
      if(!name)continue;
      p.title.az=name;
      const value=input('text',name);
      value.oninput=()=>p.title.az=value.value;
      results.append(field('Foto '+(i+1)+' · '+origin,value));proposed++;
    }
    progress.textContent=proposed+' təklif hazırdır. İstəmədiyiniz başlığı silə bilərsiniz.';
    if(skips)err.textContent='Bu cihazda və ya '+skips+' foto üçün yerli AI əlçatan olmadı. Mümkün olduqda fayl və ya albom adı göstərilir.';
    save.disabled=!proposed;
  });
  bulk.append(row(suggest,node('small','Dəstəklənən cihazda yerli AI, digər hallarda fayl və ya albom adı. Ödənişsizdir.')));
  root.append(row(field('Axtarış',search),field('Albom',filter),field('Status',mode)),row(field('Görünənləri seç',selectAll),note),
    bulk,node('small','Sıralamaq üçün kartı sürükləyin və ya oxlarla yerini dəyişin. Nömrələr ümumi qalereyadakı sıranı göstərir.'),grid);
  let dragging=null;
  function move(i,j){
    if(i===j||j<0||j>=gallery.length)return;
    const next=gallery.slice();next.splice(j,0,next.splice(i,1)[0]);
    write(next);
    const target=list.querySelectorAll('.g18-card')[j];
    target?.scrollIntoView({block:'nearest'});
    target?.focus({preventScroll:true});
  }
  const cards=gallery.map((photo,i)=>{
    const card=node('article','','g18-card');card.tabIndex=-1;
    const cb=input('checkbox');
    cb.onchange=()=>{if(cb.checked)chosen.add(i);else chosen.delete(i);count()};
    const top=row(field('#'+(i+1),cb),node('small',photo.published?'Aktiv':'Qaralama'));
    const tools=row();
    for(const [symbol,name,to] of [['⇈','Ən yuxarı',0],['↑','Yuxarı',i-1],['↓','Aşağı',i+1],['⇊','Ən aşağı',gallery.length-1]]){
      const b=button(symbol,()=>move(i,to));b.title=name;b.setAttribute('aria-label',name+' · '+(i+1));
      b.disabled=i===to||to<0||to>=gallery.length;tools.append(b);
    }
    const pic=preview(photo.image,photo.ratio,photo.watermark);
    card.append(top,pic,node('strong',photo.title.az||photo.title.ru||'Foto '+(i+1)),node('small',[photo.album,ratioName(photo.ratio)].filter(Boolean).join(' · ')),
      tools,row(button('Redaktə et',()=>edit(photo)),button(photo.published?'Gizlət':'Göstər',()=>write(gallery.map(p=>p===photo?{...p,published:!p.published}:p)))));
    card.draggable=true;
    card.ondragstart=e=>{dragging=i;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i))};
    card.ondragover=e=>{if(dragging!==null){e.preventDefault();card.classList.add('g18-over')}};
    card.ondragleave=card.ondragend=()=>{card.classList.remove('g18-over')};
    card.ondrop=e=>{if(dragging===null)return;e.preventDefault();card.classList.remove('g18-over');move(dragging,i);dragging=null};
    card.addEventListener('dragend',()=>dragging=null);
    grid.append(card);return {card,cb};
  });
  function count(){
    const visible=cards.filter(x=>!x.card.hidden).length;
    selectAll.checked=visible>0&&visible===chosen.size;
    selectAll.indeterminate=chosen.size>0&&!selectAll.checked;
    note.textContent=visible+' foto · '+chosen.size+' seçilib';
    bulk.hidden=!chosen.size;
  }
  function run(){
    chosen.clear();
    const q=search.value.trim().toLocaleLowerCase('az');
    cards.forEach(({card,cb},i)=>{
      const p=gallery[i];cb.checked=false;
      card.hidden=(mode.value!=='all'&&p.published!==(mode.value==='live'))||
        (filter.value!=='all'&&(filter.value==='empty'?!!p.album:p.album!==albums[Number(filter.value)]))||
        (q&&!JSON.stringify(p).toLocaleLowerCase('az').includes(q));
    });count();
  }
  search.oninput=filter.onchange=mode.onchange=run;
  selectAll.onchange=()=>{cards.forEach(({card,cb},i)=>{if(card.hidden)return;cb.checked=selectAll.checked;if(cb.checked)chosen.add(i);else chosen.delete(i)});count()};
  run();
}
