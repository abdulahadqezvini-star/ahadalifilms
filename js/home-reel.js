// Ana səhifə videosu: telefonda (şaquli ekran) 9:16, qalan cihazlarda 16:9. Video Yandex Disk-dən oynadılır.
(() => {
  const box = document.querySelector('.home-reel-frame');
  if (!box) return;
  const phone = matchMedia('(max-width: 760px) and (orientation: portrait)');
  const button = box.querySelector('.home-reel-play');
  const picker = box.parentElement.querySelector('select');
  const message = box.parentElement.querySelector('.home-reel-error');
  const pick = () => {
    const want = phone.matches ? 'tall' : 'wide';
    return box.dataset[want] ? want : want === 'tall' ? 'wide' : 'tall';
  };
  const layout = () => { box.dataset.shape = pick(); };
  let release = null;
  function reset() {
    release?.();
    release = null;
    box.querySelector('video')?.remove();
    box.classList.remove('playing');
    picker.parentElement.hidden = true;
    message.textContent = '';
    layout();
  }
  // Ekran çevriləndə oynamayan video sıfırlanır; oynayan video kəsilmir.
  phone.addEventListener('change', () => {
    const video = box.querySelector('video');
    if (!video || video.paused) reset();
  });
  layout();

  button.addEventListener('click', () => {
    reset();
    const side = pick();
    const link = box.dataset[side];
    const direct = '/.netlify/functions/yandex?url=' + encodeURIComponent(link);
    const video = document.createElement('video');
    video.controls = true;
    video.playsInline = true;
    video.poster = box.dataset[side + 'Poster'] || '';
    box.append(video);
    box.classList.add('playing');
    const play = () => video.play().catch(() => {});
    const fail = () => { message.textContent = message.dataset.text; };
    function progressive() {
      video.addEventListener('error', fail, { once: true });
      video.src = direct;
      play();
    }
    if (box.dataset[side + 'Adaptive'] === undefined) { progressive(); return; }

    const root = '/.netlify/functions/adaptive?id=home-reel-' + side + '&quality=';
    let engine = null, done = false, ready = false;
    picker.value = 'auto';
    picker.parentElement.hidden = false;
    function fallback() {
      if (done) return;
      release?.();
      release = null;
      picker.parentElement.hidden = true;
      progressive();
    }
    function native() {
      const at = video.currentTime;
      video.src = root + picker.value;
      if (at > 0) video.addEventListener('loadedmetadata', () => { video.currentTime = at; }, { once: true });
      play();
    }
    release = () => {
      done = true;
      video.removeEventListener('error', fallback);
      engine?.destroy();
    };
    video.addEventListener('error', fallback);
    picker.onchange = () => {
      if (!engine) return native();
      engine.autoLevelCapping = picker.value === 'auto' && !ready ? 0 : -1;
      engine.nextLevel = { auto: -1, hd: 0, uhd: 1 }[picker.value];
    };
    // iPhone: HLS istifadəçi toxunuşu ilə dərhal başlayır, keyfiyyəti Safari özü seçir.
    if (video.canPlayType('application/vnd.apple.mpegurl') && !window.MediaSource) { native(); return; }
    function attach() {
      if (done) return;
      const Hls = window.Hls;
      if (!Hls?.isSupported()) return video.canPlayType('application/vnd.apple.mpegurl') ? native() : fallback();
      // 1080p ilə başlayır; ilk 4 saniyə yığılandan sonra internet imkan verirsə 4K-ya keçir.
      engine = new Hls({ enableWorker: false, startLevel: 0, capLevelToPlayerSize: false,
        maxBufferLength: 10, maxMaxBufferLength: 16, backBufferLength: 5, maxBufferSize: 32000000,
        abrEwmaDefaultEstimate: 8000000, abrBandWidthUpFactor: .72, abrBandWidthFactor: .88 });
      engine.autoLevelCapping = 0;
      engine.on(Hls.Events.ERROR, (_, e) => { if (e.fatal) fallback(); });
      engine.on(Hls.Events.MANIFEST_PARSED, () => { if (!done) play(); });
      engine.on(Hls.Events.FRAG_BUFFERED, (_, event) => {
        if (done || ready || event.frag.type !== 'main' || event.frag.end < 4) return;
        ready = true;
        if (picker.value === 'auto' && !navigator.connection?.saveData) engine.autoLevelCapping = -1;
      });
      engine.loadSource(root + 'auto');
      engine.attachMedia(video);
    }
    if (window.Hls) { attach(); return; }
    const script = document.createElement('script');
    script.src = box.dataset.hls;
    script.onload = attach;
    script.onerror = fallback;
    document.head.append(script);
  });
})();
