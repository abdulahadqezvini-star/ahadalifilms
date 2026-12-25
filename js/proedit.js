// Telefonda 9:16 video (admin paneldə verilibsə), kompüterdə 16:9. Yandex Disk videosu birbaşa açılmasa,
// qısaömürlü storage ünvanını alıb yenidən yoxla (bir dəfə).
const video = document.querySelector('.pe-video video');
if (video) {
  if (video.dataset.tall && matchMedia('(max-width: 700px)').matches) {
    if (video.dataset.tallPoster) video.poster = video.dataset.tallPoster;
    else video.removeAttribute('poster');
    video.classList.add('pe-tall');
    video.src = video.dataset.tall;
    const link = document.querySelector('.pe-on-disk a');
    if (link && video.dataset.tallLink) link.href = video.dataset.tallLink;
    else if (link) link.parentElement.hidden = true;
  }
  const endpoint = video.getAttribute('src');
  if (endpoint.startsWith('/.netlify/functions/yandex?')) {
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
}
