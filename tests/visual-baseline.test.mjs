import test from 'node:test';
import assert from 'node:assert/strict';
import { validateVisualBaseline } from '../scripts/visual-baseline.mjs';

const loaders = [{ id: 'ring', category: 'spinner', dimension: '2d' }];
const valid = { ring: { id: 'ring', category: 'spinner', dimension: '2d', size: 100, hash: 'a'.repeat(64) } };

test('visual baselines accept a complete valid registry', () => {
  assert.doesNotThrow(() => validateVisualBaseline(valid, loaders));
});

test('visual baselines reject missing and extra registry entries', () => {
  assert.throws(() => validateVisualBaseline({}, loaders), /Missing: ring/);
  assert.throws(() => validateVisualBaseline({ ...valid, extra: valid.ring }, loaders), /Extra: extra/);
});

test('visual baselines reject corrupt records and metadata drift', () => {
  assert.throws(() => validateVisualBaseline(null, loaders), /JSON object/);
  assert.throws(() => validateVisualBaseline({ ring: { ...valid.ring, hash: 'bad' } }, loaders), /invalid for ring/);
  assert.throws(() => validateVisualBaseline({ ring: { ...valid.ring, dimension: '3d' } }, loaders), /invalid for ring/);
  assert.throws(() => validateVisualBaseline({ ring: { ...valid.ring, size: 0 } }, loaders), /invalid for ring/);
});
