const labels18 = {
  stars:'Ulduzla qiymətləndirmə', avatar:'Profil şəklinin keçidi', service:'Xidmət seçimi',
  reply:'Studiyanın cavabı', badge:'Yeni rəy bildirişi'
};
const services18={wedding:'Toy çəkilişi',clip:'Musiqi klipi',photo:'Foto çəkilişi',video:'Video çəkilişi',advert:'Reklam',other:'Digər'};
function part(tag,text='',css='') {
  const node=document.createElement(tag);
  if(text) node.textContent=text;
  if(css) node.className=css;
  return node;
}
function button18(text,action,cls='') {
  const button=part('button',text,cls);
  button.type='button'; button.onclick=action; return button;
}
let ticker18, currentBadge, checkedAt=0, count18=0;
let split18={site:0,project:0};
// The badge counts everything waiting: site reviews and project comments.
function badgeTitle(count){
  return count+' rəy/şərh təsdiq gözləyir · ümumi '+split18.site+' · layihə üzrə '+split18.project;
}
function setCount(count,counts){
  count18=count;
  if(counts)split18=counts;
  checkedAt=Date.now();
  if(!currentBadge)return;
  currentBadge.hidden=!count;
  currentBadge.textContent=String(count);
  currentBadge.title=badgeTitle(count);
}
// Which item a comment belongs to: 'Video: <title>' (link to the project page)
// or 'Foto: <title>' (link to the photo on the gallery page).
export function targetInfo18(projectId,projects=[],gallery=[],hint){
  const project=projects.find(item=>item.id===projectId);
  const photo=!project||hint==='photo'?gallery.find(item=>item.id===projectId):null;
  const item=photo||project;
  const kind=photo?'photo':project?'video':hint==='photo'?'photo':'video';
  const name=item?(item.title?.az?.trim()||item.title?.ru?.trim()||projectId):projectId;
  const path=kind==='photo'?'gallery/#'+encodeURIComponent(projectId):'project/'+encodeURIComponent(projectId)+'/';
  return {kind,label:(kind==='photo'?'Foto: ':'Video: ')+name,path,found:!!item,published:!!item?.published};
}
export function projectLabel18(projectId,projects=[],siteBase,gallery=[],hint){
  const info=targetInfo18(projectId,projects,gallery,hint);
  const box=part('div','','review-project18');
  if(info.found && info.published){
    const link=part('a',info.label);
    link.href=new URL(info.path,siteBase||location.origin+'/').href;
    link.target='_blank';link.rel='noopener';
    box.append(link);
  } else box.append(part('strong',info.label),part('small',info.found?' (qaralama)':' (tapılmadı)'));
  return box;
}
export function reviewBadge18(button,{local,call,settings}) {
  clearInterval(ticker18);
  currentBadge=null;
  if(local || settings.reviewOptions?.badge===false){checkedAt=0;count18=0;return;}
  const badge=part('span','','count18');
  badge.hidden=true;
  currentBadge=badge;
  button.append(badge);
  async function refresh(){
    if(!button.isConnected || button.closest('[hidden]')){clearInterval(ticker18);return;}
    if(document.hidden)return;
    if(Date.now()-checkedAt<45000){badge.hidden=!count18;badge.textContent=String(count18);badge.title=badgeTitle(count18);return;}
    try {
      const {pending,counts}=await call('GET',undefined,{dashboard:'reviews',count:1});
      if(currentBadge===badge)setCount(pending,counts);
    } catch { /* The inbox itself displays a detailed connection error. */ }
  }
  ticker18=setInterval(refresh,60000);
  queueMicrotask(refresh);
}

export function renderInbox18(list,{local,call,status,settings,commit,projects=[],gallery=[],siteBase}){
  const options=settings.reviewOptions || {};
  const details=part('details','','review-settings18');
  const checks=part('div');
  for (const [key,text] of Object.entries(labels18)) {
    const label=part('label',text), box=part('input');
    box.type='checkbox'; box.name=key; box.checked=options[key]!==false;
    box.onchange=()=>{
      commit({...options,[key]:box.checked});
      const updated=list.querySelector('.review-settings18');
      if(updated){updated.open=true;updated.querySelector('input[name="'+key+'"]')?.focus({preventScroll:true});}
      status('Seçim hazırdır. Qüvvəyə minməsi üçün dəyişiklikləri yadda saxlayın.');
    };
    label.prepend(box);checks.append(label);
  }
  details.append(part('summary','Rəy forması və bildirişlər'),checks,
    part('small','Seçimləri dəyişdikdən sonra yadda saxlayın. Müştəri rəyləri yalnız təsdiqinizlə yayımlanır.'));
  list.append(details);
  if(local){details.open=true;list.append(part('p','Rəyləri idarə etmək üçün canlı admin panelinə daxil olun.'));return;}
  const toolbar=part('div','','review-tools18');
  const field=part('label','Rəy statusu'), select=part('select');
  for(const [key,label] of Object.entries({pending:'Gözləyən',published:'Yayımlanan',hidden:'Gizlədilən'}))
    select.add(new Option(label,key));
  field.append(select);
  const scopeField=part('label','Rəy növü'), scope=part('select');
  for(const [key,label] of Object.entries({all:'Hamısı',site:'Ümumi',project:'Layihə üzrə (video / foto)'}))
    scope.add(new Option(label,key));
  scopeField.append(scope);
  const summary=part('small','','review-counts18');
  const panel=part('div');
  panel.setAttribute('aria-live','polite');
  toolbar.append(field,scopeField,button18('Yenilə',load));
  list.append(toolbar,summary,part('small','Rəylərin statusu və cavablar dərhal saxlanılır. Gözləyən rəyə yazılan cavab onunla birlikdə yayımlanır.'),panel);
  let request=0;
  async function load(){
    const seq=++request, state=select.value, kind=scope.value;
    panel.replaceChildren(part('p','Rəylər yüklənir…'));
    try {
      const {reviews,pending,counts}=await call('GET',undefined,{dashboard:'reviews',state,scope:kind});
      if(seq!==request || !panel.isConnected)return;
      setCount(pending,counts);
      summary.textContent='Gözləyən: '+pending+' · ümumi rəy '+(counts?.site??0)+' · video/foto şərhi '+(counts?.project??0);
      panel.replaceChildren();
      if(!reviews.length)panel.append(part('p','Bu statusda rəy yoxdur.'));
      for(const review of reviews){
        const record=part('article','','record review-record');
        const date=new Intl.DateTimeFormat('az-AZ',{timeZone:'Asia/Baku',dateStyle:'medium'});
        record.append(part('strong',review.name+' '),part('small',date.format(new Date(review.date))));
        record.append(review.projectId?projectLabel18(review.projectId,projects,siteBase,gallery,review.target):part('small','Ümumi rəy','review-kind18'));
        if(review.service)record.append(part('small',services18[review.service]));
        if(review.stars)record.append(part('div','★'.repeat(review.stars)+'☆'.repeat(5-review.stars),'stars18'));
        if(review.avatar){
          const show=button18('Profil şəklinə bax',()=>{
            const image=part('img','','review-face18');
            image.alt='Profil şəkli'; image.referrerPolicy='no-referrer';
            image.onerror=()=>image.replaceWith(part('small','Şəkil açılmadı.'));
            image.src=review.avatar; show.replaceWith(image);
          });
          const source=part('div');
          source.append(show,part('small',new URL(review.avatar).hostname));record.append(source);
        }
        record.append(part('p',review.text));
        const actions=part('div');
        async function update(to,extra={}){
          if(to==='delete' && !confirm('Bu rəy birdəfəlik silinsin?'))return;
          record.inert=true;
          try {
            await call('POST',JSON.stringify({id:review.id,from:state,to,...extra}),{dashboard:'reviews'});
            status(to==='reply'?'Cavab saxlanıldı.':to==='delete'?'Rəy silindi.':'Rəyin statusu dəyişdi.');
            await load();
          } catch(error){status(error.message);record.inert=false;}
        }
        if(options.reply!==false){
          const editor=part('details');
          const label=part('label','Studiyanın cavabı');
          const input=part('textarea');
          input.maxLength=1200;input.value=review.reply || '';label.append(input);
          editor.append(part('summary',review.reply?'Cavabı redaktə et':'Cavab yaz'),label,
            button18('Cavabı saxla',()=>{if(!input.value.trim())return status('Cavab yazın.');return update('reply',{reply:input.value.trim(),previous:review.reply||''});}));
          if(review.reply){
            record.append(part('small','Studiyanın cavabı'),part('p',review.reply));
            editor.append(button18('Cavabı sil',()=>{if(confirm('Cavabı silmək istəyirsiniz?'))return update('reply',{reply:'',previous:review.reply});}));
          }
          record.append(editor);
        }
        for(const [key,text] of Object.entries({published:'Yayımla',hidden:'Gizlət',delete:'Sil'})){
          if(key!==state)actions.append(button18(text,()=>update(key),key==='published'?'gold':''));
        }
        record.append(actions);
        panel.append(record);
      }
    } catch(error){if(seq===request)panel.replaceChildren(part('p',error.message));}
  }
  select.onchange=scope.onchange=load;
  load();
}
