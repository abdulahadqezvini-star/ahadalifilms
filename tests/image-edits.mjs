import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { imageSlots, cleanImageEdits, validateContent } from '../js/studio-content.mjs';

const data = JSON.parse(readFileSync(new URL('../data/content.json', import.meta.url)));
const withEdits = imageEdits => ({ ...data, settings: { ...data.settings, imageEdits } });
// valid
validateContent(withEdits({ aboutHero: { x: 50, y: 20, zoom: 1.4, h: 120 }, headerEmblem: { x: 40, y: 30, zoom: 2 } }));
validateContent(withEdits({}));
// invalid
for (const bad of [
  { unknown: { x: 1, y: 1, zoom: 1 } },
  { aboutHero: { x: 101, y: 0, zoom: 1 } },
  { aboutHero: { x: 0, y: -1, zoom: 1 } },
  { aboutHero: { x: 0, y: 0, zoom: 0.9 } },
  { aboutHero: { x: 0, y: 0, zoom: 3.1 } },
  { aboutHero: { x: 0, y: 0, zoom: 1, h: 69 } },
  { aboutHero: { x: 0, y: 0, zoom: 1, h: 161 } },
  { headerEmblem: { x: 0, y: 0, zoom: 1, h: 100 } },
  { aboutHero: { x: '5', y: 0, zoom: 1 } },
  { aboutHero: { x: NaN, y: 0, zoom: 1 } },
  { aboutHero: { x: 0, y: 0, zoom: 1, extra: 1 } },
  { 'head-gear': { x: 0, y: 0, zoom: 1 } },
])
  assert.throws(() => validateContent(withEdits(bad)), undefined, JSON.stringify(bad));
assert.throws(() => validateContent(withEdits([])));
// clean drops unknown slots, clamps, never throws
assert.deepEqual(cleanImageEdits({ nope: { x: 1, y: 1, zoom: 1 }, headerEmblem: { x: 500, y: -4, zoom: 9, h: 100 }, 'card-music': { x: 10, y: 10, zoom: 1, h: 10 }, bad: 1 }),
  { headerEmblem: { x: 100, y: 0, zoom: 3 }, 'card-music': { x: 10, y: 10, zoom: 1, h: 70 } });
assert.deepEqual(cleanImageEdits('x'), {});
assert.ok(!Object.keys(imageSlots).some(k => /gear|equipment-item|product/.test(k)), 'gear photos are not editable');

// Python slot list must match the JS list
const py = process.env.PYTHON || 'C:/Users/dadas/AppData/Local/Programs/Python/Python313/python.exe';
const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const run = (code, env = {}) => execFileSync(py, ['-c', code], { cwd: root, env: { ...process.env, PYTHONIOENCODING: 'utf-8', ...env }, encoding: 'utf-8' });
const slots = JSON.parse(run('import sys,json;sys.path.insert(0,"scripts");from site_features import IMAGE_SLOTS;print(json.dumps(IMAGE_SLOTS))'));
assert.deepEqual(Object.keys(slots).sort(), Object.keys(imageSlots).sort());
for (const [k, v] of Object.entries(slots)) assert.equal(v, !!imageSlots[k].h, k + ' h flag');

// Build with edits: applied in AZ/RU/EN; default build has no image-edit markup
const tmp = mkdtempSync(join(tmpdir(), 'imgedit-'));
try {
  const build = (name, imageEdits) => {
    const content = join(tmp, name + '.json'), out = join(tmp, name);
    const d = structuredClone(data);
    if (imageEdits) d.settings.imageEdits = imageEdits; else delete d.settings.imageEdits;
    writeFileSync(content, JSON.stringify(d));
    execFileSync(py, ['scripts/build.py'], { cwd: root, stdio: 'pipe', env: { ...process.env, PYTHONIOENCODING: 'utf-8', CONTENT_JSON: content, BUILD_OUT: out, SITE_URL: 'https://example.netlify.app' } });
    return out;
  };
  const read = (out, p) => readFileSync(join(out, p, 'index.html'), 'utf-8');
  const plain = build('plain');
  for (const p of ['', 'about', 'ru/about', 'en/about', 'en', 'music', 'services'])
    assert.ok(!/data-img-edit|has-img-h|image-edits\.css|--img-/.test(read(plain, p)), 'default build must not carry edits: ' + p);
  const edited = build('edited', {
    headerEmblem: { x: 30, y: 40, zoom: 1.5 }, homeHero: { x: 60, y: 10, zoom: 1.2 }, aboutCard: { x: 55, y: 25, zoom: 1.1 },
    aboutHero: { x: 50, y: 30, zoom: 1.3, h: 120 }, 'head-music': { x: 20, y: 70, zoom: 2, h: 80 }, 'card-music': { x: 10, y: 20, zoom: 1.4, h: 90 },
    'head-gear': { x: 1, y: 1, zoom: 1 }, 'card-portfolio': { x: 500, y: 1, zoom: 1 },
  });
  const tags = (html, name) => html.match(new RegExp('<' + name + '\\b[^>]*>', 'g')) || [];
  const imgWith = (html, needle) => tags(html, 'img').find(t => t.includes(needle));
  const style = tag => tag?.match(/style="([^"]*)"/)?.[1];
  for (const prefix of ['', 'ru/', 'en/']) {
    const home = read(edited, prefix.replace(/\/$/, ''));
    assert.match(home, /image-edits\.css/);
    assert.equal(style(imgWith(home, 'ahad-avatar')), '--img-x:30%;--img-y:40%;--img-zoom:1.5');
    assert.equal(style(imgWith(home, 'hero-portrait')), '--img-x:60%;--img-y:10%;--img-zoom:1.2');
    const card = tags(home, 'a').find(t => t.includes('scene-link') && t.includes('/music/'));
    assert.ok(card.includes('has-img-h') && style(card) === '--img-h:90', 'music card frame ' + card);
    const links = home.split('<a ').filter(t => t.includes('scene-link') && t.includes('/music/'))[0];
    assert.equal(style(tags('<a ' + links, 'img')[0]), '--img-x:10%;--img-y:20%;--img-zoom:1.4');
    const portfolio = home.split('<a ').filter(t => t.includes('scene-link') && t.includes('/portfolio/'))[0];
    assert.equal(style(tags('<a ' + portfolio, 'img')[0]), '--img-x:100%;--img-y:1%;--img-zoom:1'); // clamped
    const about = read(edited, prefix + 'about');
    assert.equal(style(imgWith(about, 'about-portrait')), '--img-x:55%;--img-y:25%;--img-zoom:1.1');
    const aboutHead = tags(about, 'section').concat(tags(about, 'div')).find(t => t.includes('scene-heading'));
    assert.ok(aboutHead.includes('has-img-h') && style(aboutHead) === '--img-h:120', aboutHead);
    assert.equal(style(about.split('scene-heading')[1].match(/<img[^>]*>/)[0]), '--img-x:50%;--img-y:30%;--img-zoom:1.3');
    const music = read(edited, prefix + 'music');
    assert.equal(style(music.split('scene-heading')[1].match(/<img[^>]*>/)[0]), '--img-x:20%;--img-y:70%;--img-zoom:2');
    assert.ok(/scene-heading[^"]*has-img-h"[^>]*style="--img-h:80"|style="--img-h:80"[^>]*>/.test(music));
    // gear product images are never touched
    assert.ok(!tags(read(edited, prefix + 'equipment'), 'img').some(t => t.includes('/assets/equipment/') && t.includes('data-img-edit')));
  }
  // other pages stay untouched
  assert.ok(!/has-img-h/.test(read(edited, 'shorts')));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log('PASS image editor: validation, clean, slot parity JS/Python, build AZ/RU/EN, default build unchanged');
