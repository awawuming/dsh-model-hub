import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPreferences, updatePreferences, modelKey, PREFERENCE_KEY } from './preferences.mjs';
function memory() {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
}
test('favorites separate same model across channels and toggle persistently', () => {
  const storage = memory();
  updatePreferences(storage, 'favorite', { provider: 'a', model: 'same' });
  updatePreferences(storage, 'favorite', { provider: 'b', model: 'same' });
  assert.equal(readPreferences(storage).favorites.length, 2);
  updatePreferences(storage, 'favorite', { provider: 'a', model: 'same' });
  assert.deepEqual(readPreferences(storage).favorites, [{ provider: 'b', model: 'same' }]);
  assert.notEqual(modelKey('a:b', 'c'), modelKey('a', 'b:c'));
});
test('recent entries deduplicate, move to front and stop at ten', () => {
  const storage = memory();
  for (let i = 0; i < 12; i++) updatePreferences(storage, 'recent', { provider: 'a', model: String(i) });
  const value = updatePreferences(storage, 'recent', { provider: 'a', model: '5' });
  assert.equal(value.recent.length, 10);
  assert.equal(value.recent[0].model, '5');
  assert.equal(value.recent.filter(pair => pair.model === '5').length, 1);
});
test('invalid storage and malformed records recover without storing extra metadata', () => {
  const storage = memory(); storage.setItem(PREFERENCE_KEY, '{bad');
  assert.deepEqual(readPreferences(storage), { favorites: [], recent: [] });
  storage.setItem(PREFERENCE_KEY, JSON.stringify({ version: 1, favorites: [null, 1, {provider:'a',model:'x',secret:'no'}, {provider:'a',model:'x'}] }));
  assert.deepEqual(readPreferences(storage).favorites, [{ provider: 'a', model: 'x' }]);
  const result = updatePreferences(null, 'favorite', {provider:'a',model:'x'});
  assert.equal(result.saved, false);
  assert.equal(result.favorites.length, 1);
});
