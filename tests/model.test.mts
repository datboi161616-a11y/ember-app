import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describePin, csv, parseBackup, merge, newLog, worst, validLog, sortTimes } from '../src/model.ts';
import { reportHtml, tally } from '../src/report.ts';
import { pinColor } from '../src/silhouette.ts';

test('front view mirrors sides: viewer-left is her right', () => {
  assert.equal(describePin({ side: 'front', x: 70, y: 220 }), 'Right lower abdomen');
  assert.equal(describePin({ side: 'front', x: 130, y: 220 }), 'Left lower abdomen');
  assert.equal(describePin({ side: 'front', x: 100, y: 220 }), 'Lower abdomen (middle)');
  assert.equal(describePin({ side: 'back', x: 70, y: 220 }), 'Left lower back');
});
test('special areas', () => {
  assert.equal(describePin({ side: 'front', x: 100, y: 248 }), 'Pelvis / pubic area');
  assert.equal(describePin({ side: 'front', x: 100, y: 266 }), 'Vulva / vaginal area');
  assert.equal(describePin({ side: 'back', x: 100, y: 246 }), 'Tailbone');
  assert.equal(describePin({ side: 'back', x: 100, y: 266 }), 'Rectum / anal area');
  assert.equal(describePin({ side: 'front', x: 80, y: 300 }), 'Right thigh');
  assert.equal(describePin({ side: 'front', x: 30, y: 200 }), 'Right arm');
  assert.equal(describePin({ side: 'front', x: 100, y: 30 }), 'Head');
});
test('worst counts pins', () => {
  const l = { ...newLog(), pain: 3, pins: [{ id: 'a', side: 'front' as const, x: 100, y: 220, level: 8, feel: [] }] };
  assert.equal(worst(l), 8);
  assert.ok(validLog(l));
});
test('backup round trip and merge', () => {
  const l = { ...newLog(), feelings: ['Cramping'], bleeding: 'None' };
  const b = parseBackup(JSON.stringify({ app: 'ember', logs: [l], hormones: [{ id: 'h', date: '2026-12-01', source: 'Urine monitor', values: { lh: 12 } }] }));
  assert.equal(b.logs.length, 1);
  assert.throws(() => parseBackup(JSON.stringify({ app: 'other', logs: [], hormones: [] })));
  assert.equal(merge([l], [{ ...l, note: 'x' }])[0].note, 'x');
});
test('csv escapes quotes', () => assert.ok(csv([{ ...newLog(), note: 'said "ow"' }]).includes('"said ""ow"""')));
test('report escapes and counts cramping without blood', () => {
  const now = new Date();
  const l = { ...newLog(), at: now.toISOString(), feelings: ['Cramping'], bleeding: 'None', note: '<script>' };
  const d = now.toISOString().slice(0, 10);
  const html = reportHtml([l], [], '2000-01-01', '2100-01-01', '');
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(/<b>1<\/b>check-ins with cramping/.test(html));
  assert.ok(d.length === 10);
});
test('helpers', () => {
  assert.deepEqual(tally(['a', 'b', 'a']), [['a', 2], ['b', 1]]);
  assert.deepEqual(sortTimes(['20:00', '09:00', '20:00']), ['09:00', '20:00']);
  assert.equal(pinColor(10), 'rgb(255,45,85)');
});
