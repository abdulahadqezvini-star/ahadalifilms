const frameError = 'Kadr alınmadı. Video formatını və mənbənin giriş icazələrini yoxlayın. Örtük şəklini ayrıca da seçə bilərsiniz.';

function frameTime(seconds) {
  const tenths = Math.round(seconds * 10);
  return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2,'0') + '.' + tenths % 10;
}

// Install listeners before setting src/currentTime. A source change or closed
// editor must release the waiter even if the browser never emits an error.
function waitForFrame(video, event, start, signal) {
  return new Promise((resolve,reject) => {
    function finish(error) {
      clearTimeout(timeout);
      video.removeEventListener(event, ready);
      video.removeEventListener('error', fail);
      signal.removeEventListener('abort', fail);
      if (error) reject(error); else resolve();
    }
    const ready = () => finish();
    const fail = () => finish(new Error(frameError));
    const timeout = setTimeout(fail,10000);
    video.addEventListener(event,ready);
    video.addEventListener('error',fail);
    signal.addEventListener('abort',fail);
    if (signal.aborted) return fail();
    try { start(); } catch { fail(); }
  });
}

export function attachFramePicker({editor, form, item, fileInput, url, getSource, onPick}) {
  const panel = form.querySelector('.project-media-upload');
  if (!panel) return;
  const box = document.createElement('div');
  box.className = 'frame-picker';
  const button = text => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    return b;
  };
  const open = button('Videodan örtük seç');
  open.id = 'framePickerButton';
  const local = button('Yalnız örtük üçün MP4 seç');
  local.id = 'framePickerLocal';
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.id = 'framePickerFile';
  picker.accept = '.mp4,video/mp4';
  picker.hidden = true;
  // Sampling a separate local file must not mark the project draft as edited.
  picker.addEventListener('input',event=>event.stopPropagation());
  picker.addEventListener('change',event=>event.stopPropagation());
  const hint = document.createElement('small');
  hint.textContent = 'Yalnız örtük üçün seçilən MP4 cihazda qalır. Layihənin video linki dəyişmir.';
  const cancel = button('Ləğv et');
  cancel.id = 'framePickerCancel';
  cancel.hidden = true;
  const status = document.createElement('small');
  status.id = 'framePickerStatus';
  status.setAttribute('role','status');
  const grid = document.createElement('div');
  grid.className = 'frame-picker-grid';
  grid.setAttribute('role','group');
  grid.setAttribute('aria-label','Örtük üçün kadrlar');
  const precise = document.createElement('details');
  precise.className = 'frame-precise';
  precise.hidden = true;
  box.append(open,local,picker,cancel,hint,status,grid,precise);
  panel.append(box);

  let current = null, localUrl = '';
  function stop(message = '') {
    current?.abort();
    if (localUrl) URL.revokeObjectURL(localUrl);
    localUrl = '';
    current = null;
    grid.replaceChildren();
    precise.replaceChildren();
    precise.hidden = true;
    precise.open = false;
    open.disabled = false;
    cancel.hidden = true;
    cancel.textContent = 'Ləğv et';
    status.textContent = message;
  }
  const reset = () => stop();
  const sources = [url,fileInput,form.querySelector('select'),
    form.querySelector('input[placeholder*="disk.yandex"]')].filter(Boolean);
  for (const source of sources)
    source.addEventListener(source === fileInput ? 'change' : 'input',reset);
  editor.dispose.push(() => {
    for (const source of sources)
      source.removeEventListener(source === fileInput ? 'change' : 'input',reset);
    stop();
  });
  cancel.onclick = () => {stop('Kadr seçimi bağlandı.');open.focus();};

  local.onclick = () => picker.click();
  picker.onchange = () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    stop();
    if (!/\.mp4$/i.test(file.name) || !file.size || (file.type && file.type !== 'video/mp4')) {
      status.textContent = 'Örtük üçün MP4 video faylı seçin.';
      return;
    }
    localUrl = URL.createObjectURL(file);
    void sample(localUrl,true);
  };
  open.onclick = () => sample(getSource(),false);
  async function sample(src,fromFile) {
    if (current) return;
    if (!src || (!fromFile && item.platform === 'image')) {
      status.textContent = 'Kadr seçmək üçün birbaşa açılan video və ya MP4 faylı lazımdır. Sosial paylaşım üçün orijinal video əlavə edin. Yandex Disk önizləməsi canlı paneldə açılır.';
      return;
    }
    const job = current = new AbortController();
    open.disabled = true;
    cancel.hidden = false;
    status.textContent = 'Video yoxlanılır…';
    const video = document.createElement('video');
    job.signal.addEventListener('abort',()=>{
      video.pause();
      video.removeAttribute('src');
      video.load();
    },{once:true});
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    function active() {
      if (current !== job) return false;
      if (!fromFile && getSource() !== src) {stop('Video dəyişdi. Kadrları yenidən açın.');return false;}
      return true;
    }
    const timer = setTimeout(()=>{
      if (current === job) stop('Kadrların hazırlanması çox vaxt apardı. Yenidən sınayın və ya şəkil seçin.');
    },30000);
    try {
      await waitForFrame(video,'loadedmetadata',()=>{video.src=src;},job.signal);
      if (!active()) return;
      const {duration,videoWidth,videoHeight} = video;
      if (!(duration > 0 && Number.isFinite(duration) && videoWidth && videoHeight))
        throw Error(frameError);
      const scale = Math.min(1,1280 / Math.max(videoWidth,videoHeight));
      function makeChoice(time) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1,Math.round(videoWidth * scale));
        canvas.height = Math.max(1,Math.round(videoHeight * scale));
        canvas.setAttribute('aria-hidden','true');
        const ctx = canvas.getContext('2d',{alpha:false});
        ctx.drawImage(video,0,0,canvas.width,canvas.height);
        const stamp = frameTime(time);
        const choice = button(stamp);
        choice.disabled = true;
        choice.setAttribute('aria-label',stamp + ' anındakı kadrı örtük seç');
        choice.prepend(canvas);
        choice.onclick = async () => {
          if (!active() || choice.disabled) return;
          for (const b of box.querySelectorAll('.frame-precise button,.frame-picker-grid button')) b.disabled = true;
          video.pause();
          status.textContent = 'Örtük hazırlanır…';
          try {
            const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.87));
            if (!active()) return;
            if (!blob || blob.type !== 'image/webp') throw Error(frameError);
            const ok = await onPick(blob);
            if (!active()) return;
            stop(ok === false ? frameError : 'Seçilən kadr örtüyə ötürüldü. Önizləməni yoxlayın və dəyişiklikləri hazırlayın.');
            open.focus();
          } catch {
            if (active()) stop(frameError);
          }
        };
        return choice;
      }

      const summary = document.createElement('summary');
      summary.textContent = 'Dəqiq vaxtdan kadr seç';
      const label = document.createElement('label');
      label.textContent = 'Vaxt (saniyə)';
      const seconds = document.createElement('input');
      seconds.type = 'number';
      seconds.min = '0';
      seconds.max = String(Math.max(0,Math.floor(duration*1000-1)/1000));
      seconds.step = 'any';
      label.append(seconds);
      const select = button('Bu kadrı örtük seç');
      video.controls = true;
      function sync() {
        if (document.activeElement !== seconds)
          seconds.value = Math.min(Number(seconds.max),video.currentTime).toFixed(3);
      }
      video.addEventListener('timeupdate',sync);
      video.addEventListener('seeking',()=>select.disabled=true);
      video.addEventListener('seeked',()=>{sync(); select.disabled=false;});
      seconds.onfocus = () => video.pause();
      seconds.oninput = event => {
        event.stopPropagation();
        if (Number.isFinite(seconds.valueAsNumber) && seconds.validity.valid) {
          select.disabled=true;
          video.currentTime = seconds.valueAsNumber;
        } else select.disabled=true;
      };
      seconds.onkeydown = event => {if (event.key==='Enter') {event.preventDefault();seconds.blur();}};
      seconds.onblur = () => {sync();select.disabled=video.seeking;};
      select.onclick = () => {
        if (!active() || video.seeking || video.readyState < 2) return;
        video.pause();
        const choice = makeChoice(video.currentTime);
        choice.disabled = false;
        choice.click();
      };
      precise.ontoggle = () => { if (!precise.open) video.pause(); };
      precise.append(summary,video,label,select);

      // One paused decoder, at most five seeks, no separate downloads for previews.
      const count = Math.min(5,Math.max(1,Math.floor(duration * 5)));
      for (let n=0;n<count;n++) {
        const time = duration * (n + .5) / count;
        await waitForFrame(video,'seeked',()=>{video.currentTime=time;},job.signal);
        if (!active()) return;
        grid.append(makeChoice(time));

        status.textContent = 'Kadrlar hazırlanır · ' + (n+1) + ' / ' + count;
      }
      sync();
      precise.hidden = false;
      status.textContent = 'Örtük üçün bir kadr seçin.';
    } catch {
      if (active() && !job.signal.aborted) {
        if (!grid.childElementCount) stop(frameError);
        else status.textContent = 'Bəzi kadrlar açılmadı. Hazır kadrlardan birini seçə bilərsiniz.';
      }
    } finally {
      clearTimeout(timer);
      if (current === job) {
        cancel.textContent = 'Bağla';
        for (const b of grid.children) b.disabled = false;
      }
    }
  }
}
