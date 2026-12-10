import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawEditorialFrame, visualAt } from './verdict.js';
import { editorDirection } from './editor-direction.js';

const card = { name: 'YARDAS', labels: ['GB', 'DAL'], values: [415, 510], note: 'Final' };
const base = { index: 1, total: 4, segment: 15, elapsed: 4, options: { stats: true }, card };
test('visually establishes and returns to the presenter around a stat cut', () => {
  assert.equal(visualAt({ ...base, index: 0 }).kind, 'presenter');
  assert.equal(visualAt({ ...base, elapsed: 0 }).kind, 'presenter');
  assert.equal(visualAt(base).kind, 'stats');
  assert.equal(visualAt({ ...base, elapsed: 10 }).kind, 'presenter');
  assert.equal(visualAt({ ...base, index: 3 }).kind, 'presenter');
  assert.equal(visualAt({ ...base, options: { stats: false } }).kind, 'presenter');
});
test('retains photos and allows a shorter visual break with more camera', () => {
  const photo = {};
  assert.deepEqual(visualAt({ ...base, options: { photosList: [photo] } }),
    { kind: 'photo', photo, progress: 1 });
  assert.equal(visualAt({ ...base, options: { stats: true, face: true } }).kind, 'presenter');
});
test('render uses the presenter across the image width, with no picture-in-picture on cards', () => {
  const calls = [];
  const ctx = {
    canvas: { width: 720, height: 1280 },
    save() {}, restore() {}, scale() {}, fillRect() {},
    measureText: text => ({ width: text.length * 16 }),
    fillText: (text, ...box) => calls.push(['text', text, ...box]),
    drawImage: (...args) => calls.push(['image', ...args]),
  };
  const camera = { videoWidth: 720, videoHeight: 1280 };
  const episode = { code: ['GB', 'DAL'], cards: [null, card], source: 'Packers.com' };
  const cue = ['LA PRUEBA', 'El marcador engaña', '', 27, 0];
  drawEditorialFrame(ctx, camera, episode, 'post', cue, { ...base, elapsed: 0 });
  assert.deepEqual(calls.filter(line => line[0] === 'image')[0].slice(-4), [0, 0, 1080, 1200]);
  assert.ok(calls.some(line => line[0] === 'text' && line[1] === 'GB  27–0  DAL'));
  calls.length = 0;
  drawEditorialFrame(ctx, camera, episode, 'post', cue, base);
  assert.equal(calls.some(line => line[0] === 'image'), false);
  assert.ok(calls.some(line => line[0] === 'text' && line[1] === '415'));
  assert.ok(calls.some(line => line[0] === 'text' && line[1] === 'GB  27–0  DAL'));
});
test('Spanish editing directions keep the prior choices except for named options', () => {
  const from = { ...editorDirection.defaults, face: true };
  const { result } = editorDirection.parse('Pon fotos reales y más estadísticas, sin animación, menos cámara', from);
  assert.deepEqual(result, { stats: true, motion: false, photos: true, face: false, featured: '' });
});
