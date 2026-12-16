// Studio Admin "Şəkil redaktoru": saytın əsas şəkillərinin yeri (X/Y), zoom və kadr hündürlüyü.
// Dəyər settings.imageEdits-də saxlanır; sayt build-i onu object-position/scale kimi tətbiq edir.
import { imageSlots, cleanImageEdits } from '../js/studio-content.mjs';

const mk = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = v => Math.round(v * 10) / 10;
const defaults = slot => ({ x: imageSlots[slot].x, y: imageSlots[slot].y, zoom: 1, h: 100 });
const isDefault = (slot, e) => {
  const d = defaults(slot);
  return e.x === d.x && e.y === d.y && e.zoom === 1 && (e.h ?? 100) === 100;
};

// ctx: {getData, imageUrl(path), onCommit(imageEdits), onSave(), status(text), setEditing(obj|null), current: {slot}}
export function renderImageEditor(list, ctx) {
  const data = ctx.getData();
  const stored = cleanImageEdits(data.settings.imageEdits);
  const work = {};
  for (const slot of Object.keys(imageSlots)) work[slot] = { ...defaults(slot), ...(stored[slot] || {}) };
  let slot = Object.hasOwn(imageSlots, ctx.current.slot) ? ctx.current.slot : 'aboutHero';
  const editing = { dirty: false, loading: 0, dispose: [] };
  ctx.setEditing(editing);

  const source = key => {
    const def = imageSlots[key];
    if (def.art === 'P') return (def.page === 'about' && data.settings.backgrounds?.about) || data.settings.portrait;
    return (def.page && data.settings.backgrounds?.[def.page]) || def.art;
  };
  const changed = key => !isDefault(key, work[key]);
  const differsFromStored = () => Object.keys(imageSlots).some(key => {
    const a = changed(key) ? work[key] : null, b = stored[key] || null;
    return JSON.stringify(a && { x: a.x, y: a.y, zoom: a.zoom, h: imageSlots[key].h && a.h !== 100 ? a.h : undefined }) !==
      JSON.stringify(b && { x: b.x, y: b.y, zoom: b.zoom, h: b.h });
  });

  list.append(mk('p', 'Saytdakı şəkillərin yerini, böyüklüyünü və kadr hündürlüyünü seçin. Şəkli barmaqla/siçanla sürüşdürün, ya da aşağıdakı sürüşdürücülərdən istifadə edin. Seçim bütün dillərdə (AZ/RU/EN) eyni tətbiq olunur. Avadanlıq məhsul şəkilləri bu bölməyə daxil deyil.', 'imgedit-help'));

  const picker = mk('select');
  picker.id = 'imgSlot';
  picker.setAttribute('aria-label', 'Şəkil seçin');
  const groups = {
    top: ['Header və portretlər', ['headerEmblem', 'homeHero', 'aboutCard', 'aboutHero']],
    head: ['Səhifələrin yuxarı şəkilləri', Object.keys(imageSlots).filter(k => k.startsWith('head-'))],
    card: ['Ana səhifədəki bölmə kartları', Object.keys(imageSlots).filter(k => k.startsWith('card-'))],
  };
  for (const [label, keys] of Object.values(groups)) {
    const group = mk('optgroup');
    group.label = label;
    for (const key of keys) group.append(new Option(imageSlots[key].label, key));
    picker.append(group);
  }
  const markOptions = () => {
    for (const option of picker.options) option.textContent = imageSlots[option.value].label + (changed(option.value) ? ' ✎' : '');
  };
  const pickLabel = mk('label', 'Şəkil');
  pickLabel.append(picker);

  const frame = mk('div', undefined, 'imgedit-frame');
  frame.tabIndex = 0;
  frame.setAttribute('role', 'group');
  frame.setAttribute('aria-label', 'Şəklin yerini sürüşdürmək üçün kadr. Ox düymələri ilə də dəyişmək olur.');
  const img = mk('img');
  img.alt = '';
  img.draggable = false;
  frame.append(img);
  const stage = mk('div', undefined, 'imgedit-stage');
  stage.append(frame);

  const controls = mk('div', undefined, 'imgedit-controls');
  const sliders = {};
  const makeSlider = (key, label, min, max, step, suffix) => {
    const row = mk('label', undefined, 'imgedit-row');
    const name = mk('span', label), out = mk('output');
    const input = mk('input');
    input.type = 'range';
    Object.assign(input, { min, max, step });
    input.addEventListener('input', () => {
      work[slot][key] = r1(Number(input.value));
      update();
    });
    row.append(name, input, out);
    controls.append(row);
    sliders[key] = { row, input, out, suffix };
  };
  makeSlider('x', 'Sola ↔ sağa (X)', 0, 100, 0.5, '%');
  makeSlider('y', 'Yuxarı ↕ aşağı (Y)', 0, 100, 0.5, '%');
  makeSlider('zoom', 'Böyüklük (Zoom)', 1, 3, 0.05, '×');
  makeSlider('h', 'Kadr hündürlüyü', 70, 160, 1, '%');

  const note = mk('small', undefined, 'imgedit-note');
  const actions = mk('div', undefined, 'imgedit-actions');
  const button = (text, fn, cls) => { const b = mk('button', text, cls); b.type = 'button'; b.onclick = fn; actions.append(b); return b; };

  function update() {
    const def = imageSlots[slot], e = work[slot];
    const src = ctx.imageUrl(source(slot));
    if (src && img.getAttribute('src') !== src) img.src = src;
    img.style.setProperty('--img-x', e.x + '%');
    img.style.setProperty('--img-y', e.y + '%');
    img.style.setProperty('--img-zoom', String(e.zoom));
    const height = def.h ? e.h : 100;
    frame.style.aspectRatio = String(def.ratio / (height / 100));
    frame.style.width = def.ratio >= 2 ? '100%' : def.ratio >= 1.5 ? 'min(100%,30rem)' : def.ratio === 1 ? 'min(100%,14rem)' : 'min(100%,20rem)';
    frame.classList.toggle('round', !!def.round);
    for (const [key, s] of Object.entries(sliders)) {
      s.row.hidden = key === 'h' && !def.h;
      s.input.value = e[key];
      s.out.textContent = (key === 'zoom' ? e[key].toFixed(2) : e[key]) + s.suffix;
    }
    editing.dirty = differsFromStored();
    reset.disabled = !changed(slot);
    markOptions();
    note.textContent = editing.dirty
      ? 'Dəyişikliklər var. “Tətbiq et” və ya “Saxla və yayımla” düyməsini basın.'
      : 'Hazırda saxlanmış vəziyyət göstərilir.';
  }

  // Pointer drag (mouse, touch, pen). Dragging the picture right shows more of its left side.
  let drag = null;
  const range = () => {
    const rect = frame.getBoundingClientRect(), e = work[slot];
    const nw = img.naturalWidth || rect.width, nh = img.naturalHeight || rect.height;
    const cover = Math.max(rect.width / nw, rect.height / nh);
    const ox = Math.max(0, nw * cover - rect.width), oy = Math.max(0, nh * cover - rect.height);
    return { w: rect.width, h: rect.height, rx: ox * e.zoom + (e.zoom - 1) * rect.width, ry: oy * e.zoom + (e.zoom - 1) * rect.height };
  };
  frame.addEventListener('pointerdown', event => {
    if (event.button > 0) return;
    frame.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, px: event.clientX, py: event.clientY, x: work[slot].x, y: work[slot].y, r: range() };
    frame.classList.add('dragging');
  });
  frame.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const e = work[slot], { r } = drag;
    if (r.rx > 1) e.x = r1(clamp(drag.x - (event.clientX - drag.px) / r.rx * 100, 0, 100));
    if (r.ry > 1) e.y = r1(clamp(drag.y - (event.clientY - drag.py) / r.ry * 100, 0, 100));
    update();
  });
  const stop = event => { if (drag && event.pointerId === drag.id) { drag = null; frame.classList.remove('dragging'); } };
  frame.addEventListener('pointerup', stop);
  frame.addEventListener('pointercancel', stop);
  frame.addEventListener('keydown', event => {
    const step = event.shiftKey ? 5 : 1, e = work[slot];
    const move = { ArrowLeft: ['x', -step], ArrowRight: ['x', step], ArrowUp: ['y', -step], ArrowDown: ['y', step] }[event.key];
    if (!move) return;
    event.preventDefault();
    e[move[0]] = r1(clamp(e[move[0]] + move[1], 0, 100));
    update();
  });
  img.addEventListener('load', update);

  picker.onchange = () => { slot = picker.value; ctx.current.slot = slot; update(); };
  picker.value = slot;

  const reset = button('Sıfırla (ilkin görünüş)', () => { work[slot] = defaults(slot); update(); });
  button('Hamısını sıfırla', () => {
    if (!confirm('Bütün şəkil yerləşdirmələri ilkin vəziyyətə qayıtsın?')) return;
    for (const key of Object.keys(imageSlots)) work[key] = defaults(key);
    update();
  });
  const collect = () => {
    const out = {};
    for (const key of Object.keys(imageSlots)) {
      if (!changed(key)) continue;
      const e = work[key], item = { x: e.x, y: e.y, zoom: e.zoom };
      if (imageSlots[key].h && e.h !== 100) item.h = e.h;
      out[key] = item;
    }
    return out;
  };
  button('Tətbiq et', () => { editing.dirty = false; ctx.onCommit(collect()); }, 'gold');
  button('Saxla və yayımla', () => { editing.dirty = false; ctx.onCommit(collect(), true); }, 'gold');

  list.append(pickLabel, stage, controls, actions, note);
  update();
}
