function seoNode(tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

export function renderSeo(container, {data, apply, status}) {
  const make = seoNode;
  if (!document.querySelector('[data-studio-seo-css]')) {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = new URL('./seo.css', import.meta.url).href;
    style.dataset.studioSeoCss = '';
    document.head.append(style);
  }
  const settings = data.settings || {};
  const saved = settings.seo || {};
  const root = make('div', null, 'studio-seo');
  root.id = 'studioSeoEditor';
  const message = make('small', 'Dəyişikliklər avtomatik saxlanmır.');
  message.setAttribute('role', 'status');
  const controls = [];
  function field(parent, label, value, kind = 'text', hint = '') {
    const wrap = make('label',label);
    const input = make(kind === 'area' ? 'textarea' : 'input');
    if (kind !== 'area') input.type = kind;
    if (kind === 'checkbox') {
      input.checked = !!value;
      wrap.prepend(input);
    } else {
      input.value = value ?? '';
      input.placeholder = hint;
      wrap.append(input);
    }
    parent.append(wrap);
    controls.push(input);
    return input;
  }
  function group(title) {
    const card = make('section',null,'seo-card');
    card.append(make('h3',title));
    root.append(card);
    return card;
  }
  function button(parent, label) {
    const b = make('button',label);
    b.type = 'button';
    parent.append(b);
    return b;
  }
  const heading = make('div',null,'seo-heading');
  heading.append(make('h2','Google və axtarış görünüşü'),make('p','Şəxsi profil, brend və videolar üçün axtarış məlumatlarını bir yerdən idarə edin.'));
  root.append(heading);
  const privacy = group('Yayım seçimləri');
  const enabled = field(privacy,'Profil üçün SEO məlumatlarını aktiv et',saved.enabled,'checkbox');
  const videoEnabled = field(privacy,'Videolar üçün avtomatik VideoObject məlumatı yarat',saved.videoEnabled,'checkbox');
  privacy.append(make('p','Yalnız ictimai məlumat yazın. Parol və gizli açar daxil etməyin. Profil söndürülsə belə doğum tarixi, foto və keçidlər repozitoriyada və saytın açıq fayllarında qala bilər.','seo-notice'));
  const identity = group('Şəxs və brend');
  const grid = make('div',null,'seo-grid');
  identity.append(grid);
  const common = {};
  common.name = field(grid,'Ad və soyad',saved.name ?? 'Əhəd Əliyev');
  common.brand = field(grid,'Brend adı',saved.brand ?? 'AHADALIFILMS');
  common.startYear = field(grid,'Fəaliyyətə başladığınız il',saved.startYear ?? '2022');
  common.brandYear = field(grid,'Brendin yarandığı il',saved.brandYear ?? '2023');
  for (const key of ['startYear','brandYear']) common[key].inputMode = 'numeric';
  common.birthDate = field(grid,'Doğum tarixi (istəyə görə)',saved.birthDate,'date');
  common.portrait = field(grid,'Portretin ünvanı',saved.portrait ?? settings.portrait,'text','assets/…');
  const profiles = field(identity,'Rəsmi profillər • hər sətirdə bir keçid',
    (saved.profiles ?? [...new Set([settings.instagram,settings.youtube,settings.tiktok,settings.facebook].filter(Boolean))]).join('\n'),'area','https://…');
  identity.append(make('small','Bioqrafiya və fəaliyyət barədə mətnləri ziyarətçilərin gördüyü səhifəyə uyğun yazın. Tarixləri və nailiyyətləri yalnız səhifədə göstərilirsə işarələyirik. Bu bölmə görünən mətni dəyişmir.'));
  const languages = group('Dil və mətnlər');
  const tabs = make('div',null,'seo-tabs');
  tabs.setAttribute('role','group');
  tabs.setAttribute('aria-label','Redaktə dili');
  languages.append(tabs);
  const local = {};
  const panels = {};
  const choices = {};
  const locales = ['az','ru','en'];
  let selected = 'az';
  const preview = group('Axtarış nəticəsinin nümunəsi');
  preview.append(make('small','Google nəticəni sorğuya görə dəyişə bilər. Bu görünüş yalnız nümunədir.'));
  const previews = {};
  for (const type of ['home','about']) {
    const box = make('article',null,'seo-result');
    const title = make('h4');
    const body = make('p');
    const path = make('small');
    box.append(path,title,body);
    preview.append(box);
    previews[type] = {title,body,path};
  }
  function updatePreview() {
    const fields = local[selected];
    const brand = common.brand.value.trim();
    const name = common.name.value.trim();
    const prefix = selected === 'az' ? '/' : '/' + selected + '/';
    for (const type of ['home','about']) {
      const home = type === 'home';
      const {title,body,path} = previews[type];
      title.lang = body.lang = selected;
      path.textContent = brand + '  ›  ' + prefix + (home ? '' : 'about/');
      title.textContent = fields[type+'Title'].value.trim() || (home ? [brand,name] : [name,brand]).filter(Boolean).join(' | ');
      body.textContent = fields[type+'Description'].value.trim() || (home && settings.heroText?.[selected]) || fields.bio.value.trim() || 'Açıqlama əlavə edin';
    }
  }
  const suggestions = {
    az:['Əhəd Əliyev — videoqraf | AHADALIFILMS','Əhəd Əliyevin toy, tədbir və dron çəkilişləri, musiqi klipləri və reklam videoları.','Əhəd Əliyev — videoqraf və montajçı | AHADALIFILMS','Əhəd Əliyevin videoqrafiya, montaj və süni intellektlə video hazırlamaq sahəsində gördüyü işlərlə tanış olun.'],
    ru:['Ахад Алиев — видеограф | AHADALIFILMS','Свадьбы, мероприятия, аэросъёмка, музыкальные клипы и реклама. Работы Ахада Алиева.','Ахад Алиев — видеограф и монтажёр | AHADALIFILMS','О видеографе Ахаде Алиеве, его работе над клипами, монтаже и создании видео с помощью ИИ.'],
    en:['Ahad Aliyev — Videographer | AHADALIFILMS','Explore weddings, events, aerial footage, music videos and commercials by Ahad Aliyev.','Ahad Aliyev — Videographer and Editor | AHADALIFILMS','Learn about Ahad Aliyev’s work in videography, editing, music videos and AI-assisted video production.']
  };
  for (const lang of locales) {
    const fields = local[lang] = {};
    const content = saved[lang] || {};
    const panel = panels[lang] = make('div',null,'seo-fields');
    const tab = choices[lang] = button(tabs,lang.toUpperCase());
    languages.append(panel);
    panel.hidden = lang !== selected;
    tab.setAttribute('aria-pressed',String(!panel.hidden));
    tab.addEventListener('click',()=>{
      selected = lang;
      for (const key of locales) {
        panels[key].hidden = key !== lang;
        choices[key].setAttribute('aria-pressed',String(key === lang));
      }
      updatePreview();
    });
    const originalBio = settings.about?.[lang] ?? '';
    const defaultBio = lang === 'ru' ? originalBio.replace('Меня зовут Эхад Алиев.', 'Меня зовут Ахад Алиев.') : originalBio;
    fields.bio = field(panel,'Bioqrafiya',content.bio ?? defaultBio,'area');
    fields.roles = field(panel,'Peşə və fəaliyyət sahələri',content.roles);
    fields.achievements = field(panel,'Nailiyyətlər (istəyə görə)',content.achievements,'area');
    fields.projects = field(panel,'Seçilmiş layihələr',content.projects,'area');
    for (const [key,label] of [['home','Ana səhifə'],['about','Haqqımda']]) {
      fields[key+'Title'] = field(panel,label+' • axtarış başlığı',content[key+'Title']);
      fields[key+'Description'] = field(panel,label+' • qısa açıqlama',content[key+'Description'],'area');
    }
    const keys = ['homeTitle','homeDescription','aboutTitle','aboutDescription'];
    keys.forEach((key,i) => { if (content[key] == null) fields[key].value = suggestions[lang][i]; });
    for (const input of Object.values(fields)) input.lang = lang;
  }
  updatePreview();
  const dates = make('details',null,'seo-card');
  dates.append(make('summary','Videoların ilk yayım tarixləri'),make('small','Yalnız təsdiqlənmiş ilk yayım tarixini yazın. Tarixi məlum olmayan videoların sahəsini boş saxlayın.'));
  const verified = {I5CH23PC7Ww:'2026-04-30','2vj5O-jU7KI':'2023-09-10',Nyrnf3fzpP8:'2024-08-23',_UyseScmQWY:'2026-10-11',NSaQ0EOMd4E:'2024-10-04',lYctCEvOIn0:'2024-12-09',Mfu_AdxfcmY:'2025-08-21',TyqncRew_IU:'2023-08-19',KKvWUKEDWd8:'2025-06-28'};
  const dateInputs = new Map();
  const dated = make('div',null,'seo-dates');
  dates.append(dated);
  for (const project of data.projects || []) {
    if (!project.id || dateInputs.has(project.id) || !['youtube','mp4'].includes(project.platform)) continue;
    const title = project.title?.az || project.title?.ru || project.title?.en || project.id;
    const date = field(dated,title+' · '+project.id,saved.videoDates ? saved.videoDates[project.id] : (project.platform === 'youtube' ? verified[project.id] : ''),'date');
    dateInputs.set(project.id,date);
  }
  if (!dateInputs.size) dated.append(make('small','Hələ video əlavə edilməyib.'));
  root.append(dates);
  const footer = make('div',null,'seo-footer');
  const save = button(footer,'SEO dəyişikliklərini hazırla');
  save.id = 'seoPrepare';
  save.className = 'gold';
  footer.append(message);
  root.append(footer);
  root.addEventListener('input',()=>{
    updatePreview();
    message.textContent = 'Hazırlanmamış dəyişikliklər var.';
  });
  const values = fields => Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]));
  save.addEventListener('click',async()=>{
    if (save.disabled) return;
    for (const input of controls) {
      if (input.validity.badInput) {
        if (dated.contains(input)) dates.open = true;
        input.reportValidity();
        return;
      }
    }
    const seo = {...values(common),enabled:enabled.checked,videoEnabled:videoEnabled.checked,
      profiles:[...new Set(profiles.value.split(/\r?\n/).map(url=>url.trim()).filter(Boolean))],
      videoDates:Object.fromEntries([...dateInputs].filter(([,input])=>input.value).map(([id,input])=>[id,input.value]))};
    for (const lang of locales) seo[lang] = values(local[lang]);
    save.disabled = true;
    try {
      const result = await apply(seo);
      if (result !== false) message.textContent = 'Hazırdır. Sayta göndərmək üçün “Yadda saxla və yayımla” seçin.';
      else message.textContent = 'Dəyişikliklər hazırlanmadı. Məlumatları yoxlayın.';
    } catch (error) {
      message.textContent = error?.message || 'Məlumatları yoxlayın.';
      status?.(message.textContent,true);
    } finally {
      save.disabled = false;
    }
  });
  container.replaceChildren(root);
}
