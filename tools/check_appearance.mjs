import assert from 'node:assert/strict';
import { WHOLE_PRESETS, wholePreset, validMix, shellColors, mixedCss } from '../packages/ComfyUI-MOSS-Appearance/web/whole-style.mjs';
import { validTitleTag, TAG_DEFAULT } from '../packages/ComfyUI-MOSS-Appearance/web/title-tags.mjs';
import { readTags, DEFAULT_TAGS } from '../packages/ComfyUI-MOSS-Group-Appearance/web/group-tags.mjs';
assert.equal(Object.keys(WHOLE_PRESETS).length, 7);
for (const id of Object.keys(WHOLE_PRESETS)) {
  const preset=wholePreset(id); assert(validMix(preset.mix));
  assert.equal(shellColors(preset,'title').length, 2);
  assert(mixedCss(preset.mix.angle,[preset.mix.first,preset.mix.second]).startsWith('linear-gradient('));
}
assert(!validMix({...wholePreset('mint').mix,angle:360}));
assert(!validMix({...wholePreset('mint').mix,opacity:-0.1}));
assert(validTitleTag(TAG_DEFAULT)); assert(validTitleTag({...TAG_DEFAULT,direction:'custom',angle:359}));
assert(!validTitleTag({...TAG_DEFAULT,direction:'custom',angle:360}));
assert.deepEqual(readTags({}),DEFAULT_TAGS);
assert.equal(readTags({category:'custom',text:'  EXAMPLE  ',container:'split'}).text,'EXAMPLE');
assert.equal(readTags({first:'invalid'}).first,DEFAULT_TAGS.first);
console.log('PASS: 7 node palette configurations, gradient validation, node TAG and group TAG normalization');
