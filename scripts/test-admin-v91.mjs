import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const dir of ['../', '../dist/']) {
  const root = new URL(dir, import.meta.url);
  const { validateContent } = await import(new URL('js/studio-content.mjs', root));
  const data = JSON.parse(readFileSync(new URL('data/content.json', root), 'utf8'));
  assert.ok(!Object.hasOwn(data.settings, 'clipSectionNote'));
  validateContent(data);

  const label = { az: 'Kliplər', ru: 'Клипы' };
  for (const scope of ['menu', 'titles', 'sections']) {
    const group = { music: label, bts: label };
    data.settings.copy = { [scope]: group };
    validateContent(data);

    group['other-key'] = label;
    assert.throws(() => validateContent(data), /Sayt parametrləri/);
    delete group['other-key'];
    group.music = { ...label, az: '<b>Kliplər</b>' };
    assert.throws(() => validateContent(data), /Sayt parametrləri/);
  }
  console.log('Admin validation passed for', root.pathname);
}
