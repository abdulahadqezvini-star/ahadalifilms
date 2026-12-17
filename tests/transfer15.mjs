import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {validateContent,isPhotoSource} from '../js/studio-content.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('admin/admin.js');
// The generated site must ship the same admin code (run the build first).
if(existsSync(new URL('../dist/admin/admin.js',import.meta.url)))assert.equal(source,read('dist/admin/admin.js'));
else console.log('NOTE dist/admin/admin.js missing: build check skipped');
const data=JSON.parse(read('data/content.json'));
// The fixture uses default labels even if real BTS projects have custom categories.
const bts={id:'bts-fixture',platform:'mp4',section:'bts',ratio:'auto',url:'https://disk.yandex.ru/i/btsfixture',
  cover:'assets/video-preview.svg',localVideo:'',title:{az:'Kadr arxası',ru:'За кадром'},description:{az:'',ru:''},
  category:{az:'Backstage / BTS',ru:'Backstage / BTS'},featured:false,published:true};
data.projects.push(bts);
validateContent(data);
const initial=structuredClone(data);
const count=section=>initial.projects.filter(p=>p.section===section).length;
const env={validateContent,isPhotoSource,data,local:true,weddingLabel13:{az:'Toy klipləri',ru:'Свадебные клипы'},
 musicLabel:{az:'Musiqi klipləri',ru:'Клипы'},history:[],uploads:{},confirmDiscard:()=>true,
 document:{createElement:()=>({children:[],add(o){this.children.push(o)},append(...els){this.children.push(...els)},setAttribute(){}})},
 Option:class {constructor(label,value){this.label=label;this.value=value}},
 $:id=>({value:'bts',onchange(){}}),render(){},status:msg=>{if(!msg.includes('→'))throw Error(msg)}};
const block=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const api=Function(...Object.keys(env),block('function el(tag','function confirmDiscard')+block('function checkpoint()', 'function usedUploads')+block('function title(record)','\n}')+'\n}\n'+block('const destinations15','function move(index')+'return {transferControls15,transfer15,get:()=>data}')( ...Object.values(env));
const index=data.projects.indexOf(bts),item=data.projects[index];
const row={querySelector(){},insertBefore(group){this.group=group}};
api.transferControls15(row,item,index);
const [select,btn]=row.group.children;
// Toy klipləri (love-story) was removed: only the six site sections are offered.
assert.deepEqual(select.children.map(o=>o.value),['','portfolio','music','shorts','ai-videos','drone']);
assert(!/gizlidir/.test(select.children.find(o=>o.value==='music').label));
assert(btn.disabled);select.value='shorts';select.onchange();assert(!btn.disabled);btn.onclick();
const next=api.get(),moved=next.projects[index];
assert.equal(next.projects.length,initial.projects.length);
assert.equal(next.projects.filter(p=>p.section==='shorts').length,count('shorts')+1);
assert.equal(next.projects.filter(p=>p.section==='bts').length,count('bts')-1);
assert.deepEqual(moved,{...item,section:'shorts',category:{az:'Qısa videolar',ru:'Короткие видео'}});
assert.deepEqual(env.history.pop().data,initial);
assert.deepEqual(api.transfer15(moved,{...moved,section:'bts'}),item);
assert.equal(api.transfer15(item,{...item,section:'music'}).section,'music');
assert.throws(()=>api.transfer15(item,{...item,platform:'image',section:'music'}));
assert.throws(()=>api.transfer15(item,{...item,section:'love-story'}));
// Existing music clips keep their own upper-case category label when moved.
const clip=initial.projects.find(p=>p.section==='music'&&p.category.az==='MUSİQİ KLİPİ');
if(clip)assert.deepEqual(api.transfer15(clip,{...clip,section:'portfolio'}).category,{az:'Portfolio',ru:'Портфолио',...(clip.category.en?{en:'Portfolio'}:{})});
const english={...item,category:{...item.category,en:'BACKSTAGE / BTS'}};
const ai=api.transfer15(english,{...english,section:'ai-videos'});
assert.deepEqual(ai.category,{az:'Süni intellekt videoları',ru:'Видео с ИИ',en:'AI videos'});
assert.deepEqual(api.transfer15(ai,{...ai,section:'shorts'}).category.en,'Short videos');
const drone=api.transfer15(ai,{...ai,section:'drone'});
assert.deepEqual(drone.category,{az:'Dron çəkilişləri',ru:'Аэросъёмка',en:'Drone Videography'});
assert.deepEqual(api.transfer15(drone,{...drone,section:'ai-videos'}),ai);
for(const section of ['shorts','portfolio','ai-videos','drone']){
 const custom={...item,category:{az:'Reklam',ru:'Реклама',en:'Campaign'},cover:'assets/video-preview.svg'};
 assert.deepEqual(api.transfer15(custom,{...custom,section}),{...custom,section});
}
assert.deepEqual(initial,data);
console.log('PASS video move button, compatible destinations, no love-story, history, captions, custom categories, cover, no duplicate or source changes');
