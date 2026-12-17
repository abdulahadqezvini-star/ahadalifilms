import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateContent,isDiskVideo} from '../js/studio-content.mjs';
const data=JSON.parse(readFileSync(new URL('../data/content.json',import.meta.url),'utf8'));
const source=JSON.stringify(data);
const text=()=>({az:'',ru:''});
const rows=[];
for (const section of ['portfolio','music','shorts','bts','ai-videos','drone']) {
  for (const ratio of ['auto','16:9','9:16','1:1','3:4','4:5']) {
    const id='sample-mp4-'+rows.length;
    rows.push({id,section,ratio,platform:'mp4',url:'https://disk.yandex.ru/i/'+id,
      title:text(),category:text(),description:text(),localVideo:'',cover:'assets/video-preview.svg',
      hideInfo:ratio==='auto',published:true,featured:false});
  }
}
validateContent({...data,projects:[...data.projects,...rows]});
assert.equal(JSON.stringify(data),source);
const item=rows.find(x=>x.section==='music');
// Orijinal (auto) is for direct files and Yandex Disk videos only; 3:4 works everywhere.
const yt={...data.projects.find(p=>p.platform==='youtube')};
validateContent({...data,projects:data.projects.map(p=>p.id===yt.id?{...yt,ratio:'3:4'}:p)});
assert.throws(()=>validateContent({...data,projects:data.projects.map(p=>p.id===yt.id?{...yt,ratio:'auto'}:p)}));
for(const override of [{section:'love-story'},{ratio:'3/4'},{ratio:'2:3'},{ratio:'Orijinal'},{ratio:'9/16'},{hideInfo:1},{url:'https://example.com/photo.jpg'},
                       {url:item.url+'?path=/album'},{url:'http://disk.yandex.ru/d/abcdef'}])
  assert.throws(()=>validateContent({...data,projects:data.projects.concat({...item,...override})}));
assert(isDiskVideo('https://disk.yandex.com/d/abcdef'));
assert(!isDiskVideo('https://disk.yandex.ru.invalid/d/abcdef'));
console.log('PASS 36 MP4/Yandex section and format combinations (Orijinal, 16:9, 9:16, 1:1, 3:4, 4:5), YouTube 3:4, no Orijinal for social links, blank titles, optional text, invalid inputs');
