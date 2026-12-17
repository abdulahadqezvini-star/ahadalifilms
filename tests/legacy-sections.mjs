import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {cleanImageEdits,validateContent,sections,videoOnlySections,videoRatios,isPhotoSource} from '../js/studio-content.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('admin/admin.js');
const data=JSON.parse(read('data/content.json'));
validateContent(data);
// Section contract: no Toy klipləri (love-story), no featured projects.
assert.deepEqual(sections,['portfolio','music','shorts','bts','ai-videos','drone']);
assert.deepEqual(videoOnlySections,['music']);
assert.deepEqual(videoRatios,['auto','16:9','9:16','1:1','3:4','4:5']);
assert(!data.settings.hiddenPages.includes('love-story'));
assert(!('featuredIds' in data.settings));
assert.equal(data.settings.instagram,'https://www.instagram.com/ahadalifilms/');
validateContent({...data,settings:{...data.settings,hiddenPages:['ai-videos'],copy:{menu:{'ai-videos':{az:'Süni intellekt',ru:'ИИ',en:'AI'}}},backgrounds:{'wall-ai-videos':'assets/scenes/studio.webp'}}});
validateContent({...data,settings:{...data.settings,hiddenPages:['drone'],copy:{menu:{drone:{az:'Dron',ru:'Аэросъёмка',en:'Drone Videography'}}},backgrounds:{'wall-drone':'assets/drone.webp',drone:'assets/drone.webp'}}});
const legacy=structuredClone(data);
const [a,b,c]=legacy.projects;
for(const [change,why] of [[{...a,section:'love-story'},'section'],[{...a,alsoIn:['love-story']},'alsoIn'],[{...a,section:'singer-clips'},'singer']])
  assert.throws(()=>validateContent({...legacy,projects:[change,...legacy.projects.slice(1)]}),why);
for(const settings of [{hiddenPages:['love-story']},{copy:{menu:{'love-story':{az:'Toy',ru:'Свадьба'}}}},{backgrounds:{'wall-love-story':'assets/scenes/portfolio.webp'}},{featuredIds:[]}])
  assert.throws(()=>validateContent({...legacy,settings:{...legacy.settings,...settings}}));

// Old drafts/backups are converted instead of failing.
const block=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)));
const normalizeLegacy=Function("cleanImageEdits",block('const brandDefaults','const schemas = {')+'return normalizeLegacy;')(cleanImageEdits);
const {phone,whatsapp,instagram,...oldSettings}=legacy.settings;
const backup={...legacy,
  settings:{...oldSettings,featuredIds:[a.id],hiddenPages:['love-story','singer-clips','bts'],
    adminNames:{featured:'Seçilmiş',projects:'Videolar'},
    copy:{menu:{'love-story':{az:'Toy',ru:'Свадьба'},'singer-clips':{az:'Kliplər',ru:'Клипы'}},titles:{'love-story':{az:'Toy',ru:'Свадьба'}}},
    backgrounds:{'love-story':'assets/scenes/portfolio.webp','wall-love-story':'assets/scenes/bts.webp','wall-singer-clips':'assets/scenes/music.webp',bts:'assets/scenes/bts.webp'}},
  projects:[{...a,section:'love-story',alsoIn:['bts','love-story']},{...b,section:'singer-clips',alsoIn:['love-story']},{...c,section:'shorts',alsoIn:['portfolio','singer-clips','portfolio']},...legacy.projects.slice(3)]};
const before=JSON.stringify(backup);
const fixed=normalizeLegacy(backup);
assert.equal(JSON.stringify(backup),before);                     // input not mutated
validateContent(fixed);
assert.equal(fixed.projects[0].section,'portfolio');            // Toy klipləri → Portfolio
assert.deepEqual(fixed.projects[0].alsoIn,['bts']);
assert.equal(fixed.projects[1].section,'music');                // reference singer-clips → music
assert.equal('alsoIn' in fixed.projects[1],false);
assert.deepEqual(fixed.projects[2].alsoIn,['portfolio','music']);
assert.deepEqual(fixed.settings.hiddenPages,['music','bts']);
assert.deepEqual(fixed.settings.copy,{menu:{music:{az:'Kliplər',ru:'Клипы'}},titles:{}});
assert.deepEqual(fixed.settings.backgrounds,{'wall-music':'assets/scenes/music.webp',bts:'assets/scenes/bts.webp'});
assert.deepEqual(fixed.settings.adminNames,{projects:'Videolar'});
assert.equal('featuredIds' in fixed.settings,false);
assert.deepEqual([fixed.settings.phone,fixed.settings.whatsapp,fixed.settings.instagram],[phone,whatsapp,instagram]);
assert.equal(normalizeLegacy(null),null);
// The admin UI no longer offers love-story anywhere.
const ui=source.replace(block('// Sections that no longer exist here.','const schemas = {'),'');
assert(!/love-story|Toy klipləri/.test(ui));
assert(!/love-story/.test(read('admin/video-folder.js')));
assert(isPhotoSource('instagram','https://www.instagram.com/p/AbCdEf123/'));
if(existsSync(new URL('../dist/admin/admin.js',import.meta.url)))
  for(const file of ['admin/admin.js','admin/video-folder.js','js/studio-content.mjs'])assert.equal(read(file),read('dist/'+file));
console.log('PASS six sections, ratios, love-story/singer-clips/featured legacy conversion (projects, alsoIn, hiddenPages, copy, backgrounds), no love-story in admin UI, deployed scripts');
