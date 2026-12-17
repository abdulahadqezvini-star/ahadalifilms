function node(tag,text,className) {
  const control = document.createElement(tag);
  if (text) control.textContent = text;
  if (className) control.className = className;
  return control;
}
function button(text,action) {
  const control = node('button',text);
  control.type = 'button';
  control.onclick = action;
  return control;
}
function set(control,value) {
  control.value = value;
  control.dispatchEvent(new Event('input',{bubbles:true}));
}

// Focal points belong to the displayed image, not to the uploaded bitmap crop.
export function setupFocus(editor, preview) {
  const item = editor.target;
  const panel = node('details',null,'cover-focus');
  const row = node('div');
  const pictures = ['Şaquli görünüş','Üfüqi görünüş'].map(alt=>{
    const img = node('img');
    img.alt = alt;
    row.append(img);
    return img;
  });
  panel.append(node('summary','Örtüyün fokus nöqtəsi'),row);
  const axes = ['Üfüqi mövqe','Şaquli mövqe'].map(text=>{
    const label = node('label',text);
    const axis = node('input');
    axis.type = 'range';
    axis.min = 0;
    axis.max = 100;
    axis.oninput = () => {
      editor.dirty = true;
      item.coverFocus = axes.map(el=>el.valueAsNumber);
      paint();
    };
    label.append(axis);
    panel.append(label);
    return axis;
  });
  function paint() {
    const [x,y] = item.coverFocus || [50,50];
    axes[0].value = x;
    axes[1].value = y;
    for (const img of pictures) img.style.objectPosition = x+'% '+y+'%';
  }
  panel.append(button('Mərkəzə qaytar',()=>{
    delete item.coverFocus;
    editor.dirty = true;
    paint();
  }));
  function refresh() {
    const src = preview.getAttribute('src');
    panel.hidden = !src || item.cover==='assets/video-preview.svg';
    for (const img of pictures) {
      if (panel.hidden) img.removeAttribute('src');
      else img.src = src;
    }
    paint();
  }
  const observer = new MutationObserver(refresh);
  observer.observe(preview,{attributes:true,attributeFilter:['src']});
  editor.dispose.push(()=>observer.disconnect());
  preview.after(panel);
  refresh();
}

export function setupVideoTools(form,editor,previous) {
  const video = form.querySelector('.project-media-preview');
  const link = form.querySelector('input[type=url]');
  const ratio = form.querySelectorAll('select')[2];
  const item = editor.target;
  const info = node('small');
  info.setAttribute('role','status');
  let manual = !!previous;
  ratio.addEventListener('change',()=>{manual=true;});
  const use = button('Aşkarlanan formatı seç',()=>applyRatio(true));
  use.hidden = true;
  editor.detectedRatio = () => {
    if (!video.videoWidth || !video.videoHeight || video.hidden) return;
    const actual = video.videoWidth / video.videoHeight;
    const match = [...ratio.options].find(opt=>{
      const [w,h] = opt.value.split(':').map(Number);
      return Math.abs(w/h/actual-1) < .01;
    });
    return match?.value || (item.platform==='mp4' ? 'auto' : '');
  };
  function applyRatio(force=false) {
    const detected = editor.detectedRatio();
    if (!detected) return;
    const label = detected==='auto' ? 'Orijinal' : detected;
    if (force || (!manual && item.platform==='mp4')) {
      set(ratio,detected);
      if (force) manual=true;
    }
    info.textContent = 'Aşkarlanan format · '+label;
    use.hidden = ratio.value === detected;
  }
  video.addEventListener('loadedmetadata',()=>{
    editor.detectedSource = item.url;
    applyRatio();
  });
  link.addEventListener('input',()=>{
    if (link.disabled && video.src.startsWith('blob:')) {
      editor.detectedSource = item.url;
      applyRatio();
    }
  });
  ratio.addEventListener('change',()=>applyRatio());
  video.addEventListener('emptied',()=>{info.textContent='';use.hidden=true;});
  video.after(info,use);
  if (!previous || previous.platform==='image') return;

  const panel = node('details',null,'wide replace-video');
  const before = node('small','Əvvəlki link · '+previous.url);
  const after = node('small');
  panel.append(node('summary','Videonu əvəz et'),before,after,
    node('small','Yeni linki yuxarıya yazın. Saxlanacaq məlumatları seçin. İşarələnməyən sahələr təmizlənəcək. Sosial video dəyişəndə əvvəlki layihə və fərdi portfolio linklərini yeniləmək lazım gələ bilər.'));
  const options = ['Başlıq','Açıqlama','Örtük və fokus','Format'].map(name=>{
    const label = node('label',name);
    const check = node('input');
    check.type = 'checkbox';
    check.checked = true;
    label.prepend(check);
    panel.append(label);
    return check;
  });
  const notice = node('small');
  notice.setAttribute('role','status');
  const keep = button('Seçimi formaya tətbiq et',()=>{
    const fields = form.querySelectorAll('textarea');
    const cover = form.querySelector('.preview-image').parentElement.querySelector('input');
    for (const [i,key] of ['title','description'].entries()) {
      ['az','ru','en'].forEach((lang,n)=>set(fields[i*3+n],options[i].checked ? previous[key]?.[lang] || '' : ''));
    }
    editor.keepCover = options[2].checked;
    if (editor.keepCover && previous.coverFocus) item.coverFocus = [...previous.coverFocus];
    else delete item.coverFocus;
    set(cover,editor.keepCover ? previous.cover || '' : '');
    manual = options[3].checked && (previous.ratio!=='auto'||item.platform==='mp4');
    set(ratio,manual ? previous.ratio : item.platform==='mp4' ? 'auto' :
      ['instagram','tiktok'].includes(item.platform)||item.url.includes('/shorts/') ? '9:16' : '16:9');
    applyRatio();
    notice.textContent = 'Forma yeniləndi. Örtüyü və formatı yoxlayın, sonra dəyişiklikləri hazırlayın.';
  });
  function compare() {
    editor.keepCover=false;
    after.textContent = 'Yeni link · '+link.value.trim();
    keep.disabled = !link.value.trim() || link.value.trim()===previous.url;
    notice.textContent = '';
  }
  link.addEventListener('input',compare);
  compare();
  panel.append(keep,notice);
  link.parentElement.after(panel);
}
