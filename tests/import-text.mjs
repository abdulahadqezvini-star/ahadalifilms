import assert from 'node:assert/strict';
import {setupMedia} from '../admin/media11.js';

// Exercise setupMedia without a network, DOM dependencies or user data.
class Field extends EventTarget {
  value = '';
  options = [];
  parentElement = {before() {}, append() {}, firstChild: {}, textContent: ''};
  add(option) { this.options.push(option); }
  append() {}
  after() {}
  setAttribute() {}
  removeAttribute() {}
  load() {}
  querySelector() { return {}; }
  input(value) { this.value = value; this.dispatchEvent(new Event('input')); }
}
const created = [];
globalThis.document = {createElement(tag) {
  const field = new Field();
  created.push({tag, field});
  return field;
}};
globalThis.Option = class { constructor(text, value) {this.value = value;} };
const item = {platform: 'instagram', url: 'https://www.instagram.com/reel/ABC/', cover: '',
  title: {az:'Manual', ru:''}, description: {az:'', ru:''}, category: {az:'Film'}};
const url = new Field(), platform = new Field();
platform.value = item.platform;
url.value = item.url;
url.addEventListener('input', () => {item.url = url.value;});
const fields = ['title','description','category'].flatMap(key => ['az','ru','en'].map(lang => {
  const control = new Field();
  control.value = item[key][lang] || '';
  control.addEventListener('input', () => {item[key][lang] = control.value;});
  return control;
}));
const form = {
  querySelector: sel => ({select:platform, 'input[type=url]':url, h2:new Field()})[sel],
  querySelectorAll: sel => ({select:[platform,new Field(),new Field()], textarea:fields, input:[url]})[sel]
};
const editor = {target:item, apply:{}, loading:0, dispose:[]};
const pending = [];
setupMedia(form, editor, false, () => new Promise(resolve => pending.push(resolve)), () => {});
const mode = created.find(({tag})=>tag==='select').field;
const retry = created.find(({tag})=>tag==='button').field;
const respond = async (title, description) => {
  pending.shift()({title,description});
  await Promise.resolve();
};
mode.input('source');
await respond('Title', 'Description');
assert.deepEqual(fields.map(f => f.value), ['Manual','Title','Title','Description','Description','Description','Film','','']);
assert.deepEqual(item.title, {az:'Manual',ru:'Title',en:'Title'});
assert.deepEqual(item.description, {az:'Description',ru:'Description',en:'Description'});
fields[4].input('Edited');
url.input('https://www.instagram.com/reel/DEF/');
url.input('https://www.instagram.com/reel/GHI/');
await respond('Stale','Stale');
assert.deepEqual(item.title,{az:'Manual',ru:''});
fields[5].input('Typing');
fields[5].input('');
await respond('Final','New');
assert.deepEqual(item.description, {az:'New',ru:'Edited',en:''});
assert.equal(item.title.en,'Final');
retry.dispatchEvent(new Event('click'));
await respond('Retry','Retried');
assert.equal(item.description.en,'Retried');
mode.input('none');
assert(fields.slice(0,6).every(f => f.parentElement.hidden));
assert.equal(item.hideInfo,true);
mode.input('manual');
assert(fields.slice(0,6).every(f => !f.parentElement.hidden));
assert.equal(item.description.ru,'Edited');
assert.equal(item.title.az,'Manual');
assert.equal(editor.loading,0);
assert(!editor.apply.disabled);
console.log('PASS source import AZ/RU/EN, stale requests, manual edits, empty fields, retry and hide');
