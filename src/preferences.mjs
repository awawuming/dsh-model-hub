// Only provider/model identifiers are persisted. No names, URLs or credentials.
export const PREFERENCE_KEY = 'dsh-model-hub:preferences:v1';
export function modelKey(provider, model) {
  return JSON.stringify([provider, model]);
}
export function cleanPairs(value, limit) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.filter(pair => {
    if (!pair || typeof pair.provider !== 'string' || typeof pair.model !== 'string') return false;
    if (!pair.provider || !pair.model || pair.provider.length > 500 || pair.model.length > 500) return false;
    const key = modelKey(pair.provider, pair.model);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, limit).map(pair => ({ provider: pair.provider, model: pair.model }));
}
export function readPreferences(storage) {
  try {
    const value = JSON.parse(storage.getItem(PREFERENCE_KEY));
    if (value && value.version === 1) return {
      favorites: cleanPairs(value.favorites, 200), recent: cleanPairs(value.recent, 10),
    };
  } catch (error) { /* Storage can be blocked or corrupt. */ }
  return { favorites: [], recent: [] };
}
export function updatePreferences(storage, kind, pair) {
  const value = readPreferences(storage);
  const key = modelKey(pair.provider, pair.model);
  if (kind === 'favorite') {
    const exists = value.favorites.some(item => modelKey(item.provider, item.model) === key);
    value.favorites = exists
      ? value.favorites.filter(item => modelKey(item.provider, item.model) !== key)
      : cleanPairs(value.favorites.concat(pair), 200);
  } else if (kind === 'recent') {
    value.recent = cleanPairs([pair].concat(value.recent), 10);
  }
  let saved = true;
  try { storage.setItem(PREFERENCE_KEY, JSON.stringify({ version: 1, ...value })); }
  catch (error) { saved = false; }
  return { ...value, saved };
}
