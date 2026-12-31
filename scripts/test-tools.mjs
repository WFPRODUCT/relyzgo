// node --experimental-strip-types scripts/test-tools.mjs
import assert from 'node:assert/strict';
import { checkCode, gs1Digit, isrcPretty, releaseKind, coverVerdict, beatContract, clock, loudest, wav } from '../src/tools.ts';
const st = (c) => checkCode(c, 2026).state, ti = (c) => checkCode(c, 2026).title;
assert.equal(st(''), 'empty'); assert.equal(st('AA-6QZ-20-00047'), 'ok'); assert.equal(st('ISRC AA6QZ2000047'), 'ok'); assert.equal(st('aa 6qz 20 00047'), 'ok');
assert.equal(isrcPretty('AA6QZ2000047'), 'AA-6QZ-20-00047'); assert.equal(st('ISRC12000047'), 'ok');
assert.equal(ti('АA6QZ2000047'), 'В коде русские буквы'); assert.equal(ti('AA6QZ20O0047'), 'Ошибка в конце кода'); assert.equal(ti('1A6QZ2000047'), 'Ошибка в начале кода');
assert.equal(ti('AA6QZ200004'), 'Не та длина'); assert.equal(ti('AA6QZ5000047'), 'Год ещё не наступил'); assert.match(checkCode('AA6QZ9900047', 2026).parts[1].text, /1999/);
assert.equal(st('036000291452'), 'ok'); assert.equal(st('4006381333931'), 'ok'); assert.equal(ti('036000291453'), 'Контрольная цифра не сходится'); assert.equal(st('0036000291452'), 'ok'); assert.equal(gs1Digit('03600029145'), 2);
assert.equal(ti('12345'), 'Не та длина');
for (const [a, k] of [[[1, 3, false], 'single'], [[3, 29, false], 'single'], [[1, 12, false], 'ep'], [[2, 14, true], 'ep'], [[3, 31, true], 'album'], [[4, 14, false], 'ep'], [[6, 30, false], 'ep'], [[6, 31, false], 'album'], [[7, 20, false], 'album'], [[12, 40, false], 'album']]) assert.equal(releaseKind(...a), k, String(a));
const V = (...a) => coverVerdict(...a).tone;
assert.deepEqual(['own', 'minus', 'words'].map((w) => ['modern', 'old'].map((s) => ['yes', 'no'].map((p) => V(w, s, p)).join('/')).join(' ')), ['ok/no ok/ok', 'wait/no ok/no', 'wait/no ok/ok']);
for (const kind of ['assign', 'exclusive', 'simple']) { const t = beatContract({ kind, title: 'Night', price: '12 000', years: '5' }); assert.match(t, /«Night»/); assert.match(t, /12\s000/); assert.ok(!/undefined|null|NaN/.test(t)); }
assert.match(beatContract({ kind: 'simple', title: '', price: '', years: '3' }), /3 года/); assert.match(beatContract({ kind: 'simple', title: '', price: '', years: 'all' }), /весь срок/);
assert.equal(clock(64), '1:04'); assert.equal(loudest([1, 1, 5, 6, 5, 1], 3), 2); assert.equal(loudest([0, 0, 0], 2), 0);
const w = new DataView(wav([new Float32Array(1000).fill(.5), new Float32Array(1000).fill(.5)], 44100, 100, 600, false)); assert.equal(w.byteLength, 44 + 500 * 4); assert.equal(w.getUint32(24, true), 44100); assert.equal(w.getInt16(44, true), 16383);
console.log('all tool checks passed');
