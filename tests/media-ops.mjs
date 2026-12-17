import assert from 'node:assert/strict';
import {folderMatches} from '../admin/video-folder.js';
import {transform} from '../admin/media-ops.js';

const share='https://disk.yandex.ru/d/Abcdefgh';
const projects=[
  {id:'a',section:'portfolio',platform:'mp4',url:share+'?path=%2Ftest.mp4',title:{az:'Klip'},alsoIn:['drone','shorts']},
  {id:'b',section:'bts',platform:'youtube',localVideo:share+'?path=%2FToy%2FB.mp4'},
  {id:'c',section:'bts',platform:'mp4',url:share+'?path=%2FToy%2FAlt%2FC.mp4'},
];
const original=structuredClone(projects);
assert.deepEqual([...folderMatches(share,projects).values()],['test.mp4']);
for(const suffix of ['/Toy','?path=%2FToy','/Toy/'])
  assert.deepEqual([...folderMatches(share+suffix,projects).values()],['B.mp4']);
assert.equal(folderMatches(share+'2',projects).size,0);
const updated=transform(projects,new Set(['c','a']),{section:'drone',order:'last',ratio:'auto',visibility:'hide'});
assert.deepEqual(updated.map(p=>p.id),['b','a','c']);
assert.deepEqual(updated[1].alsoIn,['shorts']);
assert.equal(updated[1].published,false);
assert.equal(updated[1].title.az,'Klip');
assert.throws(()=>transform(projects,new Set(['a','b']),{ratio:'auto'}));
const tagged={...projects[0],category:{az:'Portfolio',ru:'Авторская рубрика',en:'Portfolio'}};
const [moved]=transform([tagged],new Set(['a']),{section:'drone'},(before,after)=>{
  assert.equal(before.section,'portfolio');
  assert.equal(after.section,'drone');
  return {...after,category:{...after.category,az:'Dron çəkilişləri',en:'Drone Videography'}};
});
assert.deepEqual(moved.category,{az:'Dron çəkilişləri',ru:'Авторская рубрика',en:'Drone Videography'});
assert.equal(tagged.category.az,'Portfolio');
assert.deepEqual(projects,original);
console.log('PASS folder comparison, bulk update, stable order, no mutation');
