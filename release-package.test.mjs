import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateRawSync, crc32 } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { releaseZip } from './release-zip.mjs';
import { yandexReviewProductIds } from './online/yandex-perks-config.mjs';

const good = { MOONSHOT_PERKS_REVIEW:'1', MOONSHOT_PERK_INCOME_SKU:'moonshot_qa_income_x2', MOONSHOT_PERK_RANGE_SKU:'moonshot_qa_range_x2' };
test('paid product ids fail closed; explicit review approval is not a production flag', () => {
  assert.equal(yandexReviewProductIds({}), null);
  assert.throws(() => yandexReviewProductIds(good), /never a release build/);
  assert.throws(() => yandexReviewProductIds(good, { namedPreview:'release-perks-build' }), /named -qa-build/);
  assert.deepEqual(yandexReviewProductIds(good, { namedPreview:'release-perks-purchase-qa-build' }), { income:good.MOONSHOT_PERK_INCOME_SKU, range:good.MOONSHOT_PERK_RANGE_SKU });
  assert.throws(() => yandexReviewProductIds({ ...good, MOONSHOT_PERKS_REVIEW:'0' }, { check:true }), /requires/);
  for (const invalid of ['', 'https://example.com', 'id secret', '..', 'a/b', 'a?b', '<script>', 'x'.repeat(97), good.MOONSHOT_PERK_INCOME_SKU.toUpperCase()]) {
    assert.throws(() => yandexReviewProductIds({ ...good, MOONSHOT_PERK_RANGE_SKU:invalid }, { check:true }), /two distinct/);
  }
  assert.throws(() => yandexReviewProductIds({ ...good, MOONSHOT_PERK_INCOME_SKU:'' }, { check:true }), /two distinct/);
});
test('archive names are explicit, unique and relative; ZIP offsets, sizes, CRC and decompression match', () => {
  for (const name of ['', '../package.json', './file', 'C:/file.js', '/file.js','a//file','a\\file','a/../file','file..js','a\nb','a:b']) {
    assert.throws(() => releaseZip([[name, 'content']]), /Unsafe/);
  }
  assert.throws(() => releaseZip([['x.js','a'],['X.js','b']]), /duplicate/);
  const files = [['index.html','ё or 🚀'],['online/server.mjs','second'],['README-RU.md','third']];
  const blob = releaseZip(files);
  assert.deepEqual(blob, releaseZip(files));
  const ending = blob.length - 22;
  assert.equal(blob.readUInt32LE(ending),0x06054b50);
  assert.equal(blob.readUInt16LE(ending+10),files.length);
  let pos = blob.readUInt32LE(ending+16);
  assert.equal(pos + blob.readUInt32LE(ending+12),ending);
  for (const [name,text] of files) {
    assert.equal(blob.readUInt32LE(pos),0x02014b50);
    const local = blob.readUInt32LE(pos+42);
    const length = blob.readUInt16LE(pos+28);
    assert.equal(blob.subarray(pos+46,pos+46+length).toString(),name);
    assert.equal(blob.readUInt32LE(local),0x04034b50);
    assert.equal(blob.readUInt32LE(local+18),blob.readUInt32LE(pos+20));
    const content = inflateRawSync(blob.subarray(local+30+length,local+30+length+blob.readUInt32LE(pos+20)));
    assert.equal(content.toString(),text);
    assert.equal(crc32(content),blob.readUInt32LE(pos+16));
    assert.equal(content.length,blob.readUInt32LE(pos+24));
    pos += 46+length;
  }
  assert.equal(pos,ending);
});
test('direct production build and handoff reject a review checkout config before writing anything', () => {
  const cwd = fileURLToPath(new URL('.',import.meta.url));
  for (const args of [
    ['build.mjs','yandex'], ['build.mjs','yandex','--preview=release-perks-build'],
    ['package-release.mjs','--preview=release-perks-build'], ['package-release.mjs','--preview=review-only-qa-build'],
  ]) {
    const result = spawnSync(process.execPath,args,{cwd,env:{...process.env,...good},encoding:'utf8', windowsHide:true});
    assert.equal(result.status,1);
    assert.match(result.stderr,/release|QA build/);
  }
});
