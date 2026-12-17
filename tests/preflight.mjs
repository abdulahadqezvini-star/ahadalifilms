import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inspectDraft} from '../admin/preflight.mjs';
const data = JSON.parse(readFileSync(new URL('../data/content.json',import.meta.url)));
const before = structuredClone(data);
const item = {
  id:'preflight-001',platform:'mp4',section:'ai-videos',ratio:'auto',
  url:'https://example.org/test.mp4',localVideo:'',cover:'assets/ai-videos.webp',
  title:{az:'',ru:''},description:{az:'',ru:''},category:{az:'',ru:''},published:true,featured:false,
};
const draft = (...projects) => ({...data,projects});
const check = changes => inspectDraft(draft({...item,...changes}));
const live = inspectDraft(data);
assert.deepEqual(live.errors,[]);
assert.equal(live.published,data.projects.filter(x=>x.published).length);
assert.deepEqual(check({}),{total:1,published:1,errors:[],warnings:[]});
assert(check({section:'missing'}).errors.length);
assert(check({url:'https://local-video.invalid/video.mp4'}).errors.length);
assert(check({cover:''}).warnings.some(x=>x.includes('örtük')));
assert(check({url:'https://example.org/post/'}).warnings.some(x=>x.includes('format')));
assert(check({title:{az:'Klip',ru:''}}).warnings.some(x=>x.includes('RU, EN')));
assert.deepEqual(check({title:{az:'Klip',ru:''},hideInfo:true}).warnings,[]);
assert.deepEqual(check({title:{az:'Klip',ru:''},textMode:'none'}).warnings,[]);
assert.deepEqual(check({title:{az:'Klip',ru:''},published:false,cover:''}).warnings,[]);
assert(inspectDraft(data,{},'',true).errors.length);
assert(inspectDraft(data,{bad:'bad'}).errors.length);
const second={...item,id:'preflight-002',url:item.url+'#t=4'};
assert(inspectDraft(draft(item,second)).warnings.some(x=>x.includes('keçid')));
const a={...item,url:'https://disk.yandex.ru/d/abc123?path=%2Fa.mp4'};
const b={...second,url:'https://disk.yandex.ru/d/abc123?path=%2Fb.mp4'};
assert.deepEqual(inspectDraft(draft(a,b)).warnings,[]);
assert.deepEqual(data,before);
console.log('PASS preflight, validation, media, optional captions, covers, translations, duplicates, distinct folder files, no mutations');
