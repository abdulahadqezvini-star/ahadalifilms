import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assetReferences, validateContent} from '../js/studio-content.mjs';

const data = JSON.parse(readFileSync(new URL('../data/content.json', import.meta.url)));
const withSeo = seo => ({...data, settings: {...data.settings, seo}});
const copy = {
  bio: 'Birinci sətir\nİkinci sətir', roles: 'Videoqraf', achievements: '',
  projects: 'Film & TV', homeTitle: 'Əhəd Əliyev', homeDescription: '',
  aboutTitle: 'Haqqımda', aboutDescription: 'Mənim "filmim"',
};
const full = {
  enabled: true, videoEnabled: false, name: 'Əhəd Əliyev', brand: 'Ahad Ali Films',
  birthDate: '2000-02-29', startYear: '2022', brandYear: '2023',
  portrait: 'assets/portraits/portrait.webp', profiles: ['https://example.org/@film'],
  videoDates: {[data.projects[0].id]: '2024-02-29'}, az: copy, ru: copy, en: copy,
};
const good = [
  {}, full, {enabled: false}, {portrait: 'https://example.org/photo?x=1&y=2'},
  {portrait: '', birthDate: '', name: '', brand: '', startYear: '', brandYear: '',
    videoDates: {first: ''}, profiles: [], az: {}, en: {roles: ''}},
];
validateContent(data);
for (const seo of good) validateContent(withSeo(seo));
assert(assetReferences(withSeo(full)).has(full.portrait));
assert(!assetReferences(withSeo(good[3])).has(good[3].portrait));
const bad = [
  null, [], false, 'on', {extra: true}, {enabled: 1}, {videoEnabled: 'false'},
  {name: '<img>'}, {brand: 'a'.repeat(201)}, {birthDate: '2025-02-29'},
  {startYear: 2022}, {brandYear: '0000'}, {birthDate: '2023-4-01'},
  {az: []}, {ru: {bio: null}}, {en: {bio: 'x'.repeat(8001)}}, {az: {unknown: 1}},
  {az: {homeTitle: '</script>'}}, {en: {roles: 'a\u0001b'}},
  {portrait: 'assets/../outside.png'}, {portrait: 'assets/test.js'},
  {profiles: 'https://example.org'}, {profiles: Array(21).fill('https://example.org')},
  {videoDates: []}, {videoDates: {'a/b': '2020-01-01'}},
  {videoDates: {id: '2024-04-31'}}, {videoDates: {id: '2024-00-12'}},
  {videoDates: {['__proto__']: '2023-01-01'}},
  {videoDates: Object.fromEntries(Array.from({length: 501}, (_, i) => [i, '2020-01-01']))},
];
for (const value of ['http://example.org', 'javascript:void(0)', 'https://me@example.org',
  'https:///example.org', 'https://example.org/<script>', 'https://example.org/\u0000', null]) {
  bad.push({profiles: [value]}, {portrait: value});
}
for (const seo of bad) assert.throws(() => validateContent(withSeo(seo)), Error);
console.log('SEO validation passed', good.length + 1, 'valid and', bad.length, 'invalid cases');
