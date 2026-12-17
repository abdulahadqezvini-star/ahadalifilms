import {projectMediaId} from '../js/studio-content.mjs';

export function setupCover18(form,editor,local,call) {
  const p=editor.target;
  const original=p.cover;
  const previous=projectMediaId(p.platform,p.url);
  const url=form.querySelector('input[type=url]');
  const platform=form.querySelector('select');
  const pic=form.querySelector('.preview-image');
  const wrap=pic.parentElement;
  const cover=wrap.querySelector('input');
  const crop=wrap.querySelector('select');
  const area=document.createElement('div');
  area.className='cover18';
  const status=document.createElement('small');
  status.setAttribute('role','status');
  const view=document.createElement('div');
  const auto=document.createElement('button');
  auto.type='button';
  area.append(view,status,auto);
  wrap.before(area);
  let seq=0,timer,lastSource='';
  function show(src,request) {
    const img=new Image();
    img.alt='Şaquli örtük önizləməsi';img.referrerPolicy='no-referrer';
    img.onerror=()=>{if(seq===request){view.hidden=true;status.textContent='Örtük açılmadı. Başqa şəkil linki və ya fayl seçə bilərsiniz.'}};
    img.onload=()=>{if(seq===request){
      const bg=img.cloneNode();bg.alt='';
      const play=document.createElement('i');play.setAttribute('aria-hidden','true');
      view.replaceChildren(bg,img,play);view.hidden=false;
    }};
    img.src=src;
  }
  function update(){
    const request=++seq;
    clearTimeout(timer);
    const id=projectMediaId(p.platform,p.url);
    const social=['instagram','tiktok'].includes(p.platform)&&!(p.platform==='tiktok'&&p.url.includes('/photo/'));
    area.hidden=!social||!id;
    if(area.hidden)return;
    if(lastSource!==id){
      if(!editor.keepCover && previous!==id && original===p.cover && /^assets\/posters\//.test(original||'')){
        cover.value=p.cover='';pic.removeAttribute('src');
      }
      if(!previous || previous!==id){
        crop.value='auto';
      }
      lastSource=id;
    }
    const manual=!!p.cover && p.cover!=='assets/video-preview.svg';
    auto.textContent=manual?'Orijinal örtüyə keç':'Yenidən yoxla';
    view.hidden=true;
    if(manual){
      status.textContent='Seçdiyiniz örtük istifadə olunur.';
      if(pic.getAttribute('src'))show(pic.src,request);
      return;
    }
    if(local){status.textContent='Avtomatik örtüyü canlı admin panelində yoxlaya bilərsiniz.';return;}
    status.textContent='Paylaşımın orijinal örtüyü yoxlanır…';
    timer=setTimeout(async()=>{
      try {
        const res=await call('POST',JSON.stringify({url:p.url}),{dashboard:'cover'});
        if(request!==seq || !area.isConnected)return;
        if(!res.image)throw Error();
        status.textContent='Orijinal örtük. İstəsəniz aşağıdan başqa şəkil seçin.';
        show(res.image,request);
      }catch{
        if(request===seq)status.textContent='Platforma örtüyü təqdim etmədi. Öz şəklinizi seçin və ya standart bölmə örtüyünü saxlayın.';
      }
    },500);
  }
  auto.onclick=()=>{
    cover.value='';
    cover.dispatchEvent(new Event('input',{bubbles:true}));
  };
  for(const input of [platform,url,cover])input.addEventListener('input',update);
  const observer=new MutationObserver(()=>{if(!area.hidden && p.cover && p.cover!=='assets/video-preview.svg')update()});
  observer.observe(pic,{attributes:true,attributeFilter:['src']});
  editor.dispose.push(()=>{++seq;clearTimeout(timer);observer.disconnect()});
  update();
}
