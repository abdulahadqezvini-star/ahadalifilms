import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { setEnvironmentContext } from '@netlify/blobs';
import publicHandler from '../netlify/functions/engagement.mjs';
import studioHandler from '../netlify/functions/studio.mjs';

const origin = 'https://example.netlify.app';
const password = 'Test only';
const salt = 'a'.repeat(32);
process.env.STUDIO_PASSWORD_HASH = salt + ':' + scryptSync(password, salt, 32).toString('hex');
process.env.STUDIO_GITHUB_REPO = 'example/test';
process.env.STUDIO_GITHUB_TOKEN = 'mock';
const context = { ip: 'test', deploy: { context: 'production' } };
const blobs = new Map();
let revision = 0;
setEnvironmentContext({
  siteID: 'test-site', token: 'mock', edgeURL: 'https://blobs.example',
  uncachedEdgeURL: 'https://blobs.example', primaryRegion: 'us-east-1',
});

global.fetch = async (input, options) => {
  const url = new URL(input);
  assert.equal(url.hostname, 'blobs.example');
  const path = decodeURIComponent(url.pathname);
  const current = blobs.get(path);
  const headers = new Headers(options.headers);
  if (options.method === 'put') {
    if ((headers.get('if-match') && headers.get('if-match') !== current?.etag) ||
        (headers.get('if-none-match') === '*' && current)) return new Response(null, { status: 412 });
    const etag = '"' + (++revision) + '"';
    blobs.set(path, { body: options.body, etag });
    return new Response(null, { status: 200, headers: { etag } });
  }
  if (url.searchParams.has('prefix')) {
    const prefix = url.searchParams.get('prefix');
    const entries = [...blobs.keys()].filter(key => key.startsWith(path + '/' + prefix));
    // Exercise iteration beyond the first page as well as an empty bucket.
    const i = Number(url.searchParams.get('cursor') || 0);
    return Response.json({
      blobs: entries.slice(i, i + 1).map(entry => ({ key: entry.slice(path.length + 1), etag: blobs.get(entry).etag })),
      next_cursor: i + 1 < entries.length ? String(i + 1) : undefined,
    });
  }
  return current ? new Response(current.body, { headers: { etag: current.etag } }) : new Response(null, { status: 404 });
};

function request(path, payload, authorized = false) {
  return new Request(origin + '/.netlify/functions/' + path, {
    method: payload ? 'POST' : 'GET',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      ...(authorized ? { Authorization: 'Studio ' + Buffer.from(password).toString('base64') } : {}),
    },
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
}

const engagement = (kind, payload) => publicHandler(request('engagement?kind=' + kind, payload), context);
const dashboard = (what, payload) => studioHandler(request('studio?dashboard=' + what, payload, true), context);
const rows = async (response) => (await response.json()).reviews;

const payload = {
  name:'Nərgiz', text:'Çəkilişdən çox razı qaldıq!', service:'wedding',
  stars:'5', avatar:'https://example.org/photo.jpg', reply:'Untrusted', state:'published'
};
for (const extra of [{stars:6},{stars:true},{stars:'3.5'},{service:'liar'},{avatar:'data:image/png;base64,xxx'},{avatar:'https://127.0.0.1/'},{avatar:'javascript:alert()'}])
  assert.equal((await engagement('reviews',{...payload,...extra})).status,400);
assert.equal((await engagement('reviews',payload)).status,202);
assert.deepEqual(await rows(await engagement('reviews')),[]);
assert.equal((await (await dashboard('reviews&count=1')).json()).pending,1);
const [review] = await rows(await dashboard('reviews'));
assert.equal(review.reply,undefined);
assert.equal(review.state,'pending');
const response={id:review.id,from:'pending',to:'reply',reply:'Təşəkkür edirik!'};
assert.equal((await studioHandler(request('studio?dashboard=reviews',response),context)).status,401);
assert.equal((await dashboard('reviews',response)).status,200);
assert.deepEqual(await rows(await engagement('reviews')),[]);
assert.equal((await dashboard('reviews',response)).status,409);
assert.equal((await dashboard('reviews',{id:review.id,from:'pending',to:'published'})).status,200);
assert.equal((await (await dashboard('reviews&count=1')).json()).pending,0);
assert.deepEqual(await rows(await engagement('reviews')),[
  {name:review.name,date:review.date,text:review.text,stars:5,service:'wedding',avatar:payload.avatar,reply:response.reply}
]);
assert.equal((await dashboard('reviews',{...response,from:'published',reply:'',previous:response.reply})).status,200);
assert.equal((await rows(await engagement('reviews')))[0].reply,undefined);
assert.equal((await dashboard('reviews',{id:review.id,from:'published',to:'hidden'})).status,200);
assert.deepEqual(await rows(await engagement('reviews')),[]);

// Project comments: same inbox, isolated public lists.
const content = (await import('../data/content.json', {with:{type:'json'}})).default;
const hidden = new Set(content.settings.hiddenPages);
const project = content.projects.find(p => p.published && !hidden.has(p.section)).id;
const other = content.projects.find(p => p.published && !hidden.has(p.section) && p.id !== project).id;
const from = (ip, query, body) => publicHandler(request('engagement?' + query, body), { ...context, ip });
const comment = { name:'Aysel', text:'Bu klip çox gözəl alınıb, təbriklər!', stars:'4' };
for (const projectId of ['bad id!', 'x'.repeat(101), 'nope-not-a-project', 42, ['a'], {}])
  assert.equal((await from('c0', 'reviews=1', { ...comment, projectId })).status, 400);
assert.equal((await from('c1', 'reviews=1', { ...comment, projectId: project, website:'bot' })).status, 202);
assert.equal((await from('c2', 'reviews=1', { ...comment, projectId: project })).status, 202);
assert.equal((await from('c2', 'reviews=1', { ...comment, projectId: project })).status, 429);
assert.equal((await from('c3', 'kind=reviews', { ...comment, text:'Ümumi rəy, sayt haqqında.' })).status, 202);
assert.equal((await from('c4', 'reviews=1&project=' + encodeURIComponent('bad id!'))).status, 400);
assert.deepEqual(await rows(await from('c4', 'reviews=1&project=' + project)), []);
const waiting = await (await dashboard('reviews&count=1')).json();
assert.deepEqual([waiting.pending, waiting.counts], [2, { site: 1, project: 1 }]);
assert.equal((await dashboard('reviews&scope=evil!')).status, 400);
const [projectRow] = await rows(await dashboard('reviews&scope=project'));
assert.equal(projectRow.projectId, project);
assert.equal((await rows(await dashboard('reviews&scope=' + project))).length, 1);
assert.equal((await rows(await dashboard('reviews&scope=' + other))).length, 0);
const [siteRow] = await rows(await dashboard('reviews&scope=site'));
assert.equal(siteRow.projectId, undefined);
assert.equal((await rows(await dashboard('reviews&scope=all'))).length, 2);
assert.equal((await dashboard('reviews', { id: projectRow.id, from:'pending', to:'reply', reply:'Sağ olun!' })).status, 200);
for (const row of [projectRow, siteRow])
  assert.equal((await dashboard('reviews', { id: row.id, from:'pending', to:'published' })).status, 200);
const onProject = await rows(await from('c5', 'reviews=1&project=' + project));
assert.deepEqual(onProject, [{ name:'Aysel', text:comment.text, date:projectRow.date, stars:4, reply:'Sağ olun!' }]);
assert.deepEqual(await rows(await from('c5', 'reviews=1&project=' + other)), []);
const general = await rows(await from('c5', 'kind=reviews'));
assert.deepEqual(general.map(r => r.text), ['Ümumi rəy, sayt haqqında.']);
assert.deepEqual(await rows(await from('c5', 'reviews=1')), general);
assert.equal((await dashboard('reviews', { id: projectRow.id, from:'published', to:'hidden' })).status, 200);
assert.deepEqual(await rows(await from('c5', 'reviews=1&project=' + project)), []);
assert.equal((await dashboard('reviews', { id: projectRow.id, from:'hidden', to:'delete' })).status, 200);
assert.deepEqual(await rows(await dashboard('reviews&state=hidden&scope=project')), []);

// Gallery photos can be commented as well; the target is checked against content.
const { commentTarget } = await import('../netlify/lib/engagement.mjs');
const { targetInfo18 } = await import('../admin/reviews18.js');
const photoItem = { id:'photo-1', published:true, image:'assets/scenes/portfolio.webp', title:{az:'Gəlin portreti',ru:''}, description:{az:'',ru:''} };
const fixture = { ...content, gallery:[photoItem, { ...photoItem, id:'photo-draft', published:false }] };
assert.equal(commentTarget(project, fixture), 'video');
assert.equal(commentTarget('photo-1', fixture), 'photo');
assert.equal(commentTarget('photo-draft', fixture), null);
assert.equal(commentTarget('photo-1', { ...fixture, settings:{ ...fixture.settings, hiddenPages:['gallery'] } }), null);
for (const bad of ['bad id!', '', null, 7, 'nope']) assert.equal(commentTarget(bad, fixture), null);
assert.equal(commentTarget('photo-1'), content.gallery.some(g => g.id === 'photo-1' && g.published) ? 'photo' : null);
// Unknown photo ids are rejected by the public endpoint like unknown videos.
assert.equal((await from('g1', 'reviews=1', { ...comment, projectId:'photo-unknown-1' })).status, 400);
const video = targetInfo18(project, content.projects, fixture.gallery, 'video');
assert.equal(video.kind, 'video');
assert.match(video.label, /^Video: /);
assert.equal(video.path, 'project/' + project + '/');
const pic = targetInfo18('photo-1', content.projects, fixture.gallery, 'photo');
assert.deepEqual([pic.kind, pic.label, pic.path, pic.published], ['photo', 'Foto: Gəlin portreti', 'gallery/#photo-1', true]);
assert.deepEqual([targetInfo18('gone', [], [], 'photo').label, targetInfo18('gone', [], [], 'photo').found], ['Foto: gone', false]);
assert.equal(targetInfo18('gone', [], []).label, 'Video: gone');
console.log('PASS moderated rating, service, external avatar, badge count, admin reply access, conflicts and moderation; project & photo comments: validation, Video/Foto labels, honeypot, rate limit, isolated lists, scope filter, counts, reply, hide, delete.');
