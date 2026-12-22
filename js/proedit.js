// Yandex Disk videosu birbaşa açılmasa, qısaömürlü storage ünvanını alıb yenidən yoxla (bir dəfə).
const video = document.querySelector('.pe-video video[data-disk]');
if (video) {
  const endpoint = video.getAttribute('src');
  let tried = false;
  const resolve = async () => {
    if (tried) return;
    tried = true;
    try {
      const response = await fetch(endpoint + '&play=1', { cache: 'no-store' });
      const url = new URL((await response.json()).src);
      if (url.protocol === 'https:' && url.hostname.endsWith('.storage.yandex.net')) video.src = url.href;
    } catch {}
  };
  video.addEventListener('error', resolve);
  if (video.error) resolve();
}
