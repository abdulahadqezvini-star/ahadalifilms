import { isDiskVideo } from '../js/studio-content.mjs';

function node(tag, text) {
  const control = document.createElement(tag);
  if (text) control.textContent = text;
  return control;
}

export function setupAdaptiveFields(link, editor) {
  const item = editor.target;
  const panel = node('details');
  panel.className = 'wide adaptive-fields';
  panel.open = !!item.adaptive;
  const summary = node('summary', 'Yandex Disk · 1080p və 4K (istəyə bağlı)');
  const note = node('small', 'Tək video üçün yalnız əsas link kifayətdir. Avtomatik keyfiyyət üçün eyni videonun iki hazırlanmış faylını Yandex Disk-də ayrıca paylaşın. Əsas link boşdursa, 1080p seçiləcək.');
  const script = node('a', 'Windows üçün video hazırlama skripti');
  script.href = 'prepare-video.ps1';
  script.download = 'prepare-video.ps1';
  const help = node('small', 'FFmpeg və FFprobe tələb olunur. Skripti PowerShell ilə işə salın, ən çox 10 dəqiqəlik 4K videonu seçin. Yaranan hər iki MP4 faylını ayrıca paylaşın (fMP4, H.264 və AAC, 30 kadr/s).');
  const hint = node('small');
  hint.setAttribute('role','status');
  const clear = node('button', 'İki keyfiyyət seçimini sil');
  clear.type = 'button';
  let disposed = false;
  const controls = node('div');
  const fields = ['hd','uhd'].map((key, index) => {
    const label = node('label', index ? '4K · Yandex Disk linki' : '1080p · Yandex Disk linki');
    const input = node('input');
    input.type = 'text';
    input.inputMode = 'url';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.id = 'adaptive-' + key;
    input.placeholder = 'https://disk.yandex.ru/i/…';
    input.value = item.adaptive?.[key]?.url || '';
    label.append(input);
    controls.append(label);
    return input;
  });
  panel.append(summary, note, controls, clear, hint, script, help);
  link.parentElement.after(panel);
  const values = () => fields.map(field => field.value.trim());
  const stamp = () => JSON.stringify([...values(),item.url,item.platform,item.localVideo]);
  function refresh() {
    const [hd,uhd] = values();
    clear.hidden = !hd && !uhd;
    hint.textContent = clear.hidden ? '' :
      item.adaptive && hd === item.adaptive.hd.url && uhd === item.adaptive.uhd.url ?
      'Hər iki keyfiyyət hazırdır.' : 'Fayllar “Dəyişiklikləri hazırla” düyməsinə basanda yoxlanılacaq.';
  }
  clear.onclick = () => {
    fields.forEach(field => {field.value = '';});
    editor.dirty = true;
    refresh();
    hint.textContent = 'Əsas link saxlanılır. Dəyişikliyi hazırlayın.';
  };
  fields.forEach(field => field.addEventListener('input',refresh));
  refresh();
  editor.dispose.push(() => { disposed = true; });
  function reject(message, control) {
    panel.open = true;
    hint.textContent = message;
    control?.focus();
    throw Error(message);
  }
  function checkRatio(pair) {
    const format = pair.hd.width > pair.hd.height ? '16:9' : '9:16';
    if (item.ratio !== format && item.ratio !== 'auto') {
      reject('Bu video üçün “Format” bölməsində “Orijinal” və ya “' + format + '” seçin.', link.form.querySelectorAll('select')[2]);
    }
  }
  editor.preparePair = () => {
    const [hd,uhd] = values();
    if (!hd && !uhd) {
      delete item.adaptive;
      return;
    }
    if (!isDiskVideo(hd)) reject('1080p faylının açıq Yandex Disk linkini yazın.',fields[0]);
    if (!isDiskVideo(uhd)) reject('4K faylının açıq Yandex Disk linkini yazın.',fields[1]);
    if (hd === uhd) reject('1080p və 4K üçün ayrı fayllar seçin.',fields[1]);
    if (!item.url) {
      link.value = hd;
      link.dispatchEvent(new Event('input',{bubbles:true}));
    }
    if (![hd,uhd].includes(item.url) || item.platform !== 'mp4' || item.localVideo) {
      reject('Əsas link bu iki Yandex faylından biri olmalıdır. Tək video üçün iki keyfiyyət seçimini silin.',link);
    }
    if (item.adaptive?.hd.url === hd && item.adaptive.uhd.url === uhd) return checkRatio(item.adaptive);
    return prepare(hd,uhd,stamp());
  };
  async function prepare(hd,uhd,token) {
    panel.open = true;
    hint.textContent = '1080p və 4K faylları yoxlanılır…';
    editor.loading++;
    editor.apply.disabled = true;
    try {
      const {prepareAdaptive} = await import('./adaptive-index.mjs');
      if (disposed) return;
      const pair = await prepareAdaptive(hd,uhd);
      if (disposed) return;
      if (token !== stamp()) throw Error('Linklər dəyişdi. Dəyişikliyi yenidən hazırlayın.');
      item.adaptive = pair;
      refresh();
      checkRatio(pair);
    } catch (error) {
      if (!disposed) reject(error.message || 'Hər iki faylın linkini yoxlayın.');
    } finally {
      editor.apply.disabled = --editor.loading > 0;
    }
  }
}
