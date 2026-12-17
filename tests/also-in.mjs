import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateContent,isPhotoSource,projectSections} from '../js/studio-content.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('admin/admin.js');
const data=JSON.parse(read('data/content.json'));
const short=data.projects.findIndex(p=>p.section==='shorts'&&!p.alsoIn?.length&&!isPhotoSource(p.platform,p.url));
assert(short>=0);
const item=data.projects[short];
const initial=structuredClone(data);
const withAlso=alsoIn=>({...data,projects:data.projects.map((p,i)=>i===short?{...item,alsoIn}:p)});

// Schema: valid placements.
validateContent(data);                                   // old data without alsoIn
for(const alsoIn of [[],['bts'],['bts','portfolio'],['music','bts','portfolio'],['music','bts','portfolio','ai-videos'],['music','bts','portfolio','ai-videos','drone']])
  validateContent(withAlso(alsoIn));
assert.deepEqual(projectSections({section:'shorts'}),['shorts']);
assert.deepEqual(projectSections({section:'shorts',alsoIn:['bts']}),['shorts','bts']);
// Schema: invalid placements.
for(const alsoIn of [['shorts'],['bts','bts'],['drone','drone'],['gallery'],['singer-clips'],['video'],[1],'bts',{bts:true},null,
  ['love-story'],['bts','love-story'],['music','bts','portfolio','shorts']])
  assert.throws(()=>validateContent(withAlso(alsoIn)),String(alsoIn));
// Photo posts cannot be shown elsewhere.
const photo={...item,platform:'instagram',url:'https://www.instagram.com/p/AbCdEf123/',id:'AbCdEf123',alsoIn:['bts']};
assert(isPhotoSource(photo.platform,photo.url));
assert.throws(()=>validateContent({...data,projects:[...data.projects,photo]}));
validateContent({...data,projects:[...data.projects,{...photo,alsoIn:[]}]});

// Admin: Köçür / Burada da göstər / × with undo.
const env={validateContent,isPhotoSource,data,local:true,weddingLabel13:{az:'Toy klipləri',ru:'Свадебные клипы'},
 musicLabel:{az:'Musiqi klipləri',ru:'Клипы'},history:[],uploads:{},confirmDiscard:()=>true,
 document:{createElement:tag=>({tag,children:[],add(o){this.children.push(o)},append(...els){this.children.push(...els)},setAttribute(){}})},
 Option:class {constructor(label,value){this.label=label;this.value=value}},
 $:id=>({value:'',onchange(){}}),render(){},messages:[]};
env.status=msg=>env.messages.push(msg);
const block=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const make=()=>Function(...Object.keys(env),block('function el(tag','function confirmDiscard')+block('function checkpoint()', 'function usedUploads')+block('function title(record)','\n}')+'\n}\n'+block('const destinations15','function move(index')+'return {transferControls15,transfer15,cleanAlsoIn15,get:()=>data}')( ...Object.values(env));
let api=make();
const controls=(index)=>{const row={querySelector(){},insertBefore(group){this.group=group}};api.transferControls15(row,api.get().projects[index],index);return row.group.children};
let [select,move,also,chips]=controls(short);
assert(select.children.some(o=>o.value==='ai-videos'));
assert(select.children.some(o=>o.value==='drone'));
assert.equal(move.children.length,0);
assert.deepEqual([move.textContent,also.textContent],['Köçür','Burada da göstər']);
assert(move.disabled&&also.disabled&&chips===undefined);
select.value='bts';select.onchange();assert(!move.disabled&&!also.disabled);
also.onclick();
let current=api.get().projects[short];
assert.deepEqual(current,{...item,alsoIn:['bts']});            // stays in shorts, also in BTS
assert.equal(current.section,'shorts');
assert.deepEqual(env.history.at(-1).data,initial);              // one undo step
[select,move,also,chips]=controls(short);
select.value='bts';select.onchange();assert(also.disabled&&!move.disabled); // already shown there
select.value='portfolio';select.onchange();also.onclick();
assert.deepEqual(api.get().projects[short].alsoIn,['bts','portfolio']);
[select,move,also,chips]=controls(short);
const chipButtons=chips.children.slice(1).map(chip=>chip.children[0]);
assert.equal(chipButtons.length,2);
chipButtons[0].onclick();                                       // × removes BTS again
assert.deepEqual(api.get().projects[short].alsoIn,['portfolio']);
// Köçür into an extra section: target removed from alsoIn, old section not duplicated.
[select,move,also,chips]=controls(short);
select.value='portfolio';select.onchange();move.onclick();
current=api.get().projects[short];
assert.equal(current.section,'portfolio');
assert.equal(current.alsoIn,undefined);
validateContent(api.get());
// Moving keeps the other extra placements.
assert.deepEqual(api.transfer15({...item,alsoIn:['bts','music']},{...item,alsoIn:['bts','music'],section:'bts'}).alsoIn,['music']);
assert.deepEqual(api.cleanAlsoIn15({...item,alsoIn:['shorts','bts','bts']}),{...item,alsoIn:['bts']});
assert.equal('alsoIn' in api.cleanAlsoIn15({...item,alsoIn:[]}),false);
assert.equal('alsoIn' in api.cleanAlsoIn15({...photo}),false);
assert.equal(env.history.length,4);
assert.equal(env.messages.length,4);
assert.deepEqual(initial.projects[short],item);
console.log('PASS alsoIn schema, old data, photo posts, Burada da göstər, chips removal, Köçür cleanup, undo steps');
