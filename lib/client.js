// dsh-model-hub — browser half (main source).
//
// One contribution: a composer control in `conversation.input.right` that opens a
// menu organised the way the user asked for it — first by API channel (provider /
// API key route / relay station), then by model family (DeepSeek, GPT, Claude,
// Gemini, Qwen, Llama, ...). Relais stations such as OpenRouter expose hundreds of
// models with vendor-prefixed ids (`openai/gpt-5`, `anthropic/claude-sonnet-4`),
// which is exactly what `classifyModel` normalises.
//
// Hand-written ModuleLoader bundle: no build step, no dependency beyond the
// `react`/`react-dom` and `@deepseek-ai/dsh-client-ui-primitives` modules the
// shell already provides. Services are reached with the dynamic
// `ctx.inject([...], cb)` form (NOT `ctx.get`) so a profile without the stock
// model-selection plugin cannot leave this fiber pending.
window.__ModuleLoader__.load({
  id: 'dsh-model-hub',
  factory: (require) => {
    var module = { exports: {} }; var exports = module.exports;
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;
    const { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo, useSyncExternalStore } = React;

    const SLOT = 'conversation.input.right';
    const NS = 'model-hub';

/*
 * dsh-model-hub · 通道(channel) / 模型家族(family) 分类器
 *
 * 单一事实来源。classify.inline.js 由本文件逐行去掉行首 "export " 生成，
 * 两者必须逐字节等价（classify.test.mjs 断言）。
 *
 * 约束（为了被原样内联进手写 ModuleLoader client factory）：
 *   - 只有顶层 const / function 声明，没有 import / export-only / require / 顶层 await
 *   - 纯函数、无副作用、不碰 DOM 与浏览器 API
 *   - 宁可回落到 other，也不要瞎猜：把 gpt-4o 猜成别的家族比归到「其他」更糟
 */

/* ------------------------------------------------------------------ */
/* 家族表：顺序即菜单里的显示顺序                                       */
/* ------------------------------------------------------------------ */

const MH_FAMILY_ORDER = [
  'deepseek', 'openai', 'anthropic', 'google', 'qwen', 'meta', 'mistral',
  'moonshot', 'xai', 'zhipu', 'cohere', 'minimax', 'nvidia', 'microsoft',
  'amazon', 'ai21', 'perplexity', 'baidu', 'bytedance', 'other',
];

const MH_FAMILY_LABELS = {
  deepseek: 'DeepSeek',
  openai: 'OpenAI GPT',
  anthropic: 'Anthropic Claude',
  google: 'Google Gemini',
  qwen: 'Qwen/通义千问',
  meta: 'Meta Llama',
  mistral: 'Mistral',
  moonshot: 'Moonshot Kimi',
  xai: 'xAI Grok',
  zhipu: '智谱 GLM',
  cohere: 'Cohere',
  minimax: 'MiniMax',
  nvidia: 'NVIDIA',
  microsoft: 'Microsoft',
  amazon: 'Amazon',
  ai21: 'AI21',
  perplexity: 'Perplexity',
  baidu: '百度文心',
  bytedance: '字节豆包',
  other: '其他',
};

/* 命名空间段（小写、已去掉 ~）-> 家族。只在段本身是「模型厂商」时命中。 */
const MH_VENDOR_ALIAS = {
  openai: 'openai',
  'openai-codex': 'openai',
  anthropic: 'anthropic',
  google: 'google',
  'google-ai-studio': 'google',
  'google-vertex': 'google',
  deepseek: 'deepseek',
  'deepseek-ai': 'deepseek',
  qwen: 'qwen',
  alibaba: 'qwen',
  'alibaba-cloud': 'qwen',
  tongyi: 'qwen',
  meta: 'meta',
  'meta-llama': 'meta',
  mistral: 'mistral',
  mistralai: 'mistral',
  moonshot: 'moonshot',
  moonshotai: 'moonshot',
  'moonshot-ai': 'moonshot',
  kimi: 'moonshot',
  xai: 'xai',
  'x-ai': 'xai',
  spacexai: 'xai',
  zhipu: 'zhipu',
  zhipuai: 'zhipu',
  'z-ai': 'zhipu',
  zai: 'zhipu',
  'zai-org': 'zhipu',
  cohere: 'cohere',
  'cohere-ai': 'cohere',
  nvidia: 'nvidia',
  nemotron: 'nvidia',
  microsoft: 'microsoft',
  amazon: 'amazon',
  ai21: 'ai21',
  ai21labs: 'ai21',
  perplexity: 'perplexity',
  pplx: 'perplexity',
  minimax: 'minimax',
  minimaxai: 'minimax',
  baidu: 'baidu',
  ernie: 'baidu',
  bytedance: 'bytedance',
  'bytedance-seed': 'bytedance',
  doubao: 'bytedance',
};

/* 平台 / 聚合器命名空间：不决定家族，继续看下一段（如 nvidia/deepseek-ai/xxx）。 */
const MH_PLATFORM_SEGMENTS = [
  'nvidia', 'amazon', 'aws', 'amazon-bedrock', 'azure', 'azure-ai',
  'cloudflare', 'cloudflare-ai-gateway', 'workers-ai', '@cf', 'openrouter',
  'vercel', 'vercel-ai-gateway', 'opencode', 'opencode-go', 'together',
  'together-ai', 'fireworks', 'fireworks-ai', 'baseten', 'groq', 'cerebras',
  'deepinfra', 'hyperbolic', 'novita', 'sambanova', 'huggingface', 'github',
  'github-copilot', 'radius', 'typesafe', 'accounts',
];

/* 路径里不携带语义的段。 */
const MH_SKIP_SEGMENTS = ['models', 'chat', 'publishers', 'provider', 'v1', 'api'];

/* Bedrock 的 region 前缀。 */
const MH_REGION_SEGMENTS = ['us', 'eu', 'apac', 'global', 'jp', 'ca', 'sa', 'me', 'af', 'ap'];

/* 无命名空间时的关键词规则，数组顺序 = 判定优先级（先命中先返回）。 */
const MH_KEYWORD_RULES = [
  ['deepseek', /(^|[^a-z0-9])deepseek(?![a-z])/],
  ['anthropic', /(^|[^a-z0-9])(claude|anthropic)(?![a-z])/],
  ['openai', /(^|[^a-z0-9])(gpt|chatgpt|davinci|whisper|dall|codex)(?![a-z])/],
  ['openai', /(^|[^a-z0-9])o[134](?![a-z0-9])/],
  ['google', /(^|[^a-z0-9])(gemini|gemma|palm|imagen|veo)(?![a-z])/],
  ['qwen', /(^|[^a-z0-9])(qwen|qwq|tongyi)(?![a-z])/],
  ['moonshot', /(^|[^a-z0-9])(kimi|moonshot)(?![a-z])/],
  ['xai', /(^|[^a-z0-9])grok(?![a-z])/],
  ['zhipu', /(^|[^a-z0-9])(glm|chatglm|codegeex)(?![a-z])/],
  ['nvidia', /(^|[^a-z0-9])(nemotron|nvidia)(?![a-z])/],
  ['mistral', /(^|[^a-z0-9])(mistral|mixtral|ministral|codestral|devstral|pixtral|voxtral|magistral)(?![a-z])/],
  ['meta', /(^|[^a-z0-9])(llama|codellama)(?![a-z])/],
  ['microsoft', /(^|[^a-z0-9])(phi|microsoft)(?![a-z])/],
  ['amazon', /(^|[^a-z0-9])(nova|titan|amazon)(?![a-z])/],
  ['ai21', /(^|[^a-z0-9])(jamba|ai21)(?![a-z])/],
  ['perplexity', /(^|[^a-z0-9])(sonar|perplexity|pplx)(?![a-z])/],
  ['minimax', /(^|[^a-z0-9])(minimax|abab)(?![a-z])/],
  ['cohere', /(^|[^a-z0-9])(command|cohere)(?![a-z])/],
  ['baidu', /(^|[^a-z0-9])(ernie|baidu)(?![a-z])/],
  ['bytedance', /(^|[^a-z0-9])(doubao|bytedance|seedream)(?![a-z])/],
];

/* 通道：已知内置/用户通道的展示样式。key 就是 provider id。 */
const CHANNEL_LIST = [
  {
    key: 'deepseek-account',
    label: 'DeepSeek 账号',
    short: '账号',
    kind: 'account',
    accent: '#4d6bfe',
    aliases: ['deepseek-account'],
  },
  {
    key: 'deepseek-official',
    label: 'DeepSeek 官方',
    short: '官方',
    kind: 'official',
    accent: '#2563eb',
    aliases: ['deepseek-official', 'deepseek-api-key'],
  },
  {
    key: 'openrouter',
    label: 'OpenRouter',
    short: 'OpenRouter',
    kind: 'relay',
    accent: '#7c3aed',
    aliases: ['openrouter'],
  },
  {
    key: 'deepseel-r1',
    label: 'ds_r1',
    short: 'ds_r1',
    kind: 'local',
    accent: '#16a34a',
    aliases: ['deepseel-r1', 'ds_r1', 'dsr1'],
  },
  {
    key: 'deepseek1',
    label: 'deepseek',
    short: 'deepseek',
    kind: 'custom',
    accent: '#0f766e',
    aliases: ['deepseek1', 'deepseek'],
  },
];

/* 只能靠 displayName 认出来的通道（id 不可靠时）。 */
const MH_CHANNEL_NAME_ALIASES = { 'ds_r1': 'deepseel-r1', dsr1: 'deepseel-r1' };

const MH_CHANNEL_ACCENTS = {
  account: '#4d6bfe',
  official: '#2563eb',
  relay: '#7c3aed',
  local: '#16a34a',
  custom: '#64748b',
};

const MH_CUSTOM_PALETTE = ['#0f766e', '#b45309', '#be123c', '#4338ca', '#0369a1', '#4d7c0f'];

/* 这些通道只服务 DeepSeek 自家模型：模型 id 完全没线索时兜底到 deepseek。 */
const MH_DEEPSEEK_CHANNEL_KEYS = ['deepseek-account', 'deepseek-official', 'deepseek1'];

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function mhText(value) {
  return typeof value === 'string' ? value : '';
}

function mhNorm(value) {
  const raw = mhText(value);
  if (raw === '') return '';
  return raw.trim().toLowerCase().split('~').join('').split(' ').join('');
}

function mhHas(table, key) {
  return Object.prototype.hasOwnProperty.call(table, key);
}

function mhListed(list, segment) {
  return list.indexOf(segment) !== -1;
}

function mhSlug(value) {
  const raw = mhNorm(value);
  if (raw === '') return '';
  return raw.split('/').join('-').split('.').join('-').split(' ').join('-');
}

function mhCompact(label) {
  if (label.length <= 10) return label;
  return label.slice(0, 9) + '…';
}

function mhHash(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) % 1000003;
  }
  return hash;
}

function mhAccent(kind, key) {
  if (kind === 'custom' || kind === 'local') {
    if (mhText(key) === '') return MH_CHANNEL_ACCENTS[kind] || MH_CHANNEL_ACCENTS.custom;
    return MH_CUSTOM_PALETTE[mhHash(key) % MH_CUSTOM_PALETTE.length];
  }
  return MH_CHANNEL_ACCENTS[kind] || MH_CHANNEL_ACCENTS.custom;
}

/* ------------------------------------------------------------------ */
/* 模型 id -> 家族                                                      */
/* ------------------------------------------------------------------ */

function mhSplitPath(id) {
  let segments = id.split('/').filter(function (segment) { return segment !== ''; });
  if (segments.length === 1) {
    const chunks = segments[0].split('.');
    if (chunks.length > 1) {
      const head = chunks[0];
      if (mhListed(MH_REGION_SEGMENTS, head) || mhHas(MH_VENDOR_ALIAS, head) || mhListed(MH_PLATFORM_SEGMENTS, head)) {
        segments = chunks.filter(function (chunk) { return chunk !== ''; });
      }
    }
  }
  while (segments.length > 0 && mhListed(MH_REGION_SEGMENTS, segments[0])) {
    segments = segments.slice(1);
  }
  return segments;
}

function mhFamilyFromSegments(segments) {
  let namespace = '';
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    if (segment === '') continue;
    if (mhListed(MH_SKIP_SEGMENTS, segment)) continue;
    if (mhListed(MH_PLATFORM_SEGMENTS, segment)) continue;
    if (mhHas(MH_VENDOR_ALIAS, segment)) {
      return { family: MH_VENDOR_ALIAS[segment], vendor: segment };
    }
    if (i === 0 && segments.length > 1) namespace = segment;
    break;
  }
  return { family: '', vendor: namespace };
}

function mhFamilyFromKeywords(text) {
  for (let i = 0; i < MH_KEYWORD_RULES.length; i += 1) {
    const rule = MH_KEYWORD_RULES[i];
    if (rule[1].test(text)) return rule[0];
  }
  return '';
}

function mhFamilyFromId(id) {
  if (id === '') return { family: '', vendor: '' };
  const verdict = mhFamilyFromSegments(mhSplitPath(id));
  if (verdict.family !== '') return verdict;
  const keywordFamily = mhFamilyFromKeywords(id);
  if (keywordFamily !== '') return { family: keywordFamily, vendor: verdict.vendor };
  return verdict;
}

function mhChannelKey(channel) {
  if (typeof channel === 'string') return mhNorm(channel);
  if (channel && typeof channel === 'object') {
    const key = mhNorm(channel.key) || mhNorm(channel.id) || mhNorm(channel.provider);
    if (key !== '') return key;
    return mhNorm(channel.name) || mhNorm(channel.displayName);
  }
  return '';
}

/* ------------------------------------------------------------------ */
/* 通道分类                                                            */
/* ------------------------------------------------------------------ */

function mhChannelPreset(key) {
  if (key === '') return null;
  for (let i = 0; i < CHANNEL_LIST.length; i += 1) {
    const preset = CHANNEL_LIST[i];
    if (mhNorm(preset.key) === key) return preset;
    for (let j = 0; j < preset.aliases.length; j += 1) {
      if (mhNorm(preset.aliases[j]) === key) return preset;
    }
  }
  return null;
}

function mhLooksLocal(haystack, baseURL) {
  const localHint = /(^|[^a-z0-9])(ollama|lmstudio|lm-studio|llamacpp|llama-cpp|vllm|sglang|localhost|local|lmdeploy|xinference)(?![a-z])/;
  if (localHint.test(haystack)) return true;
  if (baseURL.indexOf('127.0.0.1') !== -1) return true;
  if (baseURL.indexOf('localhost') !== -1) return true;
  if (baseURL.indexOf('0.0.0.0') !== -1) return true;
  if (baseURL.indexOf('192.168.') !== -1) return true;
  if (baseURL.indexOf(':11434') !== -1) return true;
  if (baseURL.indexOf(':1234') !== -1) return true;
  return false;
}

function mhLooksRelay(haystack) {
  const relayHint = /(^|[^a-z0-9])(openrouter|vercel|gateway|relay|proxy|oneapi|one-api|newapi|new-api|aihubmix|siliconflow|deepinfra|novita|together|fireworks|groq|cerebras|sambanova|hyperbolic|cloudflare|opencode|typesafe|huggingface|coding|token-plan)(?![a-z])/;
  return relayHint.test(haystack);
}

function mhDetectKind(id, name, baseURL) {
  if (id === '' && name === '') return 'custom';
  const haystack = id + ' ' + mhNorm(name) + ' ' + baseURL;
  if (/(^|[^a-z0-9])account(?![a-z])/.test(haystack) || name.indexOf('账号') !== -1) return 'account';
  if (/(^|[^a-z0-9])official(?![a-z])/.test(haystack) || name.indexOf('官方') !== -1) return 'official';
  if (mhLooksLocal(haystack, baseURL)) return 'local';
  if (mhLooksRelay(haystack)) return 'relay';
  return 'custom';
}

function classifyChannel(provider) {
  const source = typeof provider === 'string'
    ? { id: provider }
    : (provider && typeof provider === 'object' ? provider : {});
  /* 幂等：已经分类过的通道对象直接返回，方便父级反复调用。 */
  if (mhText(source.key) !== '' && mhText(source.label) !== '' && mhText(source.kind) !== '') {
    return {
      key: mhText(source.key),
      label: mhText(source.label),
      short: mhText(source.short) || mhCompact(mhText(source.label)),
      kind: mhText(source.kind),
      accent: mhText(source.accent) || mhAccent(mhText(source.kind), mhText(source.key)),
    };
  }
  const id = mhNorm(source.id) || mhNorm(source.provider) || mhNorm(source.channel);
  const name = (mhText(source.name) || mhText(source.displayName) || mhText(source.label)).trim();
  const baseURL = mhNorm(source.baseURL) || mhNorm(source.baseUrl) || mhNorm(source.apiBase);
  const nameAlias = mhHas(MH_CHANNEL_NAME_ALIASES, mhNorm(name)) ? MH_CHANNEL_NAME_ALIASES[mhNorm(name)] : '';
  const preset = mhChannelPreset(id) || mhChannelPreset(nameAlias);
  const kind = preset === null ? mhDetectKind(id, name, baseURL) : preset.kind;
  const key = id !== '' ? id : (preset !== null ? preset.key : mhSlug(name));
  let label = preset !== null ? preset.label : (name || key);
  if (preset !== null && preset.kind === 'relay') label = name || preset.label;
  if (preset !== null && preset.kind === 'local') label = name || preset.label;
  if (preset !== null && preset.kind === 'custom') label = name || preset.label;
  if (preset !== null && preset.kind === 'official' && name !== '' && mhNorm(name) !== 'deepseek') label = name;
  if (label === '') label = '未命名通道';
  const short = preset !== null && mhText(preset.short) !== '' ? preset.short : mhCompact(label);
  const accent = preset !== null ? preset.accent : mhAccent(kind, key);
  return { key: key, label: label, short: short, kind: kind, accent: accent };
}

/* ------------------------------------------------------------------ */
/* 模型分类                                                            */
/* ------------------------------------------------------------------ */

function mhModelValue(model) {
  if (typeof model === 'string') return model;
  if (model === null || typeof model !== 'object') return '';
  return mhText(model.id) || mhText(model.model) || mhText(model.slug) || mhText(model.name);
}

function mhModelName(model) {
  if (model === null || typeof model !== 'object') return '';
  return mhText(model.name) || mhText(model.label);
}

function mhUnprefixed(id) {
  return id.indexOf('/') === -1 && id.indexOf('.') === -1;
}

function classifyModel(channel, model) {
  const id = mhNorm(mhModelValue(model));
  const name = mhNorm(mhModelName(model));
  let verdict = mhFamilyFromId(id);
  if (verdict.family === '' && name !== '') {
    const nameVerdict = mhFamilyFromId(name);
    if (nameVerdict.family !== '') verdict = { family: nameVerdict.family, vendor: '' };
  }
  if (verdict.family === '' && id !== '' && mhUnprefixed(id)) {
    const channelKey = mhChannelKey(channel);
    const channelPreset = mhChannelPreset(channelKey);
    const deepseekRoute = mhListed(MH_DEEPSEEK_CHANNEL_KEYS, channelKey)
      || (channelPreset !== null && (channelPreset.kind === 'account' || channelPreset.kind === 'official'));
    if (deepseekRoute) verdict = { family: 'deepseek', vendor: '' };
  }
  const family = verdict.family === '' ? 'other' : verdict.family;
  return {
    family: family,
    vendor: verdict.vendor,
    label: MH_FAMILY_LABELS[family] || MH_FAMILY_LABELS.other,
  };
}

/* ------------------------------------------------------------------ */
/* 家族顺序                                                            */
/* ------------------------------------------------------------------ */

function familyOrder() {
  return MH_FAMILY_ORDER.slice(0);
}
    // Only provider/model identifiers are persisted. No names, URLs or credentials.
const PREFERENCE_KEY = 'dsh-model-hub:preferences:v1';
function modelKey(provider, model) {
  return JSON.stringify([provider, model]);
}
function cleanPairs(value, limit) {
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
function readPreferences(storage) {
  try {
    const value = JSON.parse(storage.getItem(PREFERENCE_KEY));
    if (value && value.version === 1) return {
      favorites: cleanPairs(value.favorites, 200), recent: cleanPairs(value.recent, 10),
    };
  } catch (error) { /* Storage can be blocked or corrupt. */ }
  return { favorites: [], recent: [] };
}
function updatePreferences(storage, kind, pair) {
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

    // ── fallbacks (kept compiling before/without the classifier) ─────────────
    function familyOf(channel, model) {
      if (typeof classifyModel === 'function') return classifyModel(channel, model);
      return { family: 'other', vendor: '', label: '其他' };
    }
    function channelOf(provider) {
      if (typeof classifyChannel === 'function') return classifyChannel(provider);
      return { key: provider && provider.id, label: (provider && (provider.name || provider.id)) || '未知通道', short: (provider && (provider.name || provider.id)) || '?', kind: 'custom' };
    }
    function familyRank(f) {
      // familyOrder() hands back the family precedence list; rank = its index.
      if (typeof familyOrder === 'function') {
        try {
          // Accepted shapes: familyOrder(family) -> number, or familyOrder() -> the
          // precedence array (the shipped classifier returns the array).
          if (familyOrder.length === 0) {
            const order = familyOrder();
            if (Array.isArray(order)) { const i = order.indexOf(f); return i < 0 ? order.length : i; }
            if (typeof order === 'number') return order;
          } else {
            const rank = familyOrder(f);
            if (typeof rank === 'number') return rank;
          }
        } catch (e) { /* fall through to the neutral rank */ }
      }
      return 99;
    }

    const PROVIDER_FIRST = ['deepseek-account', 'deepseek-official'];
    function orderProviders(groups) {
      const arr = Array.isArray(groups) ? groups.slice() : [];
      const first = []; const rest = [];
      for (const g of arr) {
        const i = PROVIDER_FIRST.indexOf(g && g.id);
        if (i >= 0) first.push([i, g]); else rest.push(g);
      }
      first.sort((a, b) => a[0] - b[0]);
      return first.map((x) => x[1]).concat(rest);
    }

    const KIND_LABEL = { account: '账号', official: '官方', relay: '中转站', local: '本地', custom: '自定义' };

    // ── style ────────────────────────────────────────────────────────────────
    let styleDone = false;
    function ensureStyle() {
      if (styleDone || typeof document === 'undefined') return;
      styleDone = true;
      const css = [
        '.mh-wrap{display:inline-flex;align-items:center;min-width:0}',
        '.mh-trigger{display:inline-flex;align-items:center;gap:6px;height:28px;min-width:0;max-width:19rem;padding:0 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1;cursor:pointer}',
        '.mh-trigger:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
        '.mh-trigger[data-open="1"]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
        '.mh-trigger:disabled{opacity:.55;cursor:default}',
        '.mh-tchan{flex:none;max-width:7.5rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-caption);font-size:11px}',
        '.mh-tsep{flex:none;color:var(--dsw-alias-label-dimmed);font-size:11px}',
        '.mh-tname{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit}',
        '.mh-caret{flex:none;opacity:.7}',
        '.mh-menu{position:fixed;z-index:2147483000;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-alias-bg-module-platform);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);font-size:13px;font-family:inherit;line-height:1.35}',
        '.mh-head{display:flex;align-items:center;gap:6px;padding:8px 10px 6px;flex:none}',
        '.mh-head-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;font-size:12px;color:var(--dsw-alias-label-secondary)}',
        '.mh-badge{flex:none;font-size:11px;color:var(--dsw-alias-label-caption);font-variant-numeric:tabular-nums}',
        '.mh-back{flex:none;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;cursor:pointer;padding:0}',
        '.mh-back:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
        '.mh-list{flex:1 1 auto;overflow:auto;padding:0 6px 6px;display:flex;flex-direction:column;gap:1px;scrollbar-width:thin;scrollbar-color:var(--dsw-alias-scrollbar-bg-l2) transparent}',
        '.mh-row{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;padding:7px 8px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}',
        '.mh-model-row{display:flex;align-items:center;min-width:0}',
        '.mh-model-row>.mh-row{flex:1;min-width:0}',
        '.mh-star{flex:none;border:0;background:transparent;color:inherit;width:30px;height:30px;cursor:pointer;font-size:17px}',
        '.mh-star:focus-visible{outline:2px solid var(--dsw-focus-ring-color)}',
        '.mh-row:hover{background:var(--dsw-alias-interactive-bg-hover)}',
        '.mh-row:focus-visible{outline:none;background:var(--dsw-alias-interactive-bg-hover);box-shadow:inset 0 0 0 1px var(--dsw-focus-ring-color)}',
        '.mh-row[data-selected="1"]{color:var(--dsw-alias-state-business-primary)}',
        '.mh-row:disabled{opacity:.5;cursor:default}',
        '.mh-grow{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.mh-sub{flex:none;font-size:11px;color:var(--dsw-alias-label-caption);max-width:8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.mh-chip{flex:none;font-size:10px;line-height:1.6;padding:0 5px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-caption)}',
        '.mh-check{flex:none;color:var(--dsw-alias-state-business-primary);font-size:12px;width:12px;text-align:center}',
        '.mh-chev{flex:none;opacity:.5}',
        '.mh-group{display:flex;flex-direction:column;gap:1px}',
        '.mh-gh{position:sticky;top:0;z-index:1;display:flex;align-items:center;gap:6px;padding:7px 8px 4px;background:var(--dsw-alias-bg-module-platform);font-size:11px;font-weight:600;color:var(--dsw-alias-label-caption)}',
        '.mh-gh-count{margin-left:auto;font-weight:400;font-variant-numeric:tabular-nums}',
        '.mh-search{flex:none;padding:0 8px 6px;display:flex;align-items:center;gap:6px}',
        '.mh-search input{flex:1;min-width:0;height:28px;box-sizing:border-box;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;outline:none}',
        '.mh-search input:focus{border-color:var(--dsw-focus-ring-color)}',
        '.mh-search input::placeholder{color:var(--dsw-alias-label-dimmed)}',
        '.mh-foot{flex:none;display:flex;align-items:center;gap:6px;padding:6px 10px 8px;border-top:1px solid var(--dsw-alias-border-l1);font-size:11px;color:var(--dsw-alias-label-caption)}',
        '.mh-err{flex:none;padding:6px 10px;color:var(--dsw-alias-state-error-primary);font-size:12px}',
        '.mh-empty{flex:none;padding:10px 12px;color:var(--dsw-alias-label-caption);font-size:12px}',
      ].join('');
      const el = document.createElement('style');
      el.setAttribute('data-plugin-css', 'dsh-model-hub');
      el.textContent = css;
      document.head.appendChild(el);
    }

    const MEASURE_STYLE = { position: 'fixed', left: 0, top: 0, visibility: 'hidden', width: 380 };

    // ── helpers ──────────────────────────────────────────────────────────────
    function matches(query, text) {
      if (!query) return true;
      const tokens = query.toLowerCase().replace(/[-_.]/g, '').split(/\s+/).filter(Boolean);
      const hay = String(text || '').toLowerCase().replace(/[-_.]/g, '');
      for (const t of tokens) { if (hay.indexOf(t) === -1) return false; }
      return true;
    }

    function rankModels(models, query) {
      const list = Array.isArray(models) ? models : [];
      if (!query) return list;
      const exact = []; const prefix = []; const rest = [];
      for (const m of list) {
        const name = String(m.name || m.id || '').toLowerCase();
        const id = String(m.id || '').toLowerCase();
        if (!matches(query, name + ' ' + id)) continue;
        if (name === query || id === query) exact.push(m);
        else if (name.startsWith(query) || id.startsWith(query)) prefix.push(m);
        else rest.push(m);
      }
      return exact.concat(prefix, rest);
    }

    function collectFamilies(items) {
      // items: [{ channel, model, family }] -> [{ family, label, items: [...] }]
      const map = new Map();
      for (const it of items) {
        const key = it.family.family || 'other';
        let bucket = map.get(key);
        if (!bucket) { bucket = { family: key, label: it.family.label || '其他', items: [] }; map.set(key, bucket); }
        bucket.items.push(it);
      }
      const out = Array.from(map.values());
      out.sort((a, b) => {
        const ra = familyRank(a.family); const rb = familyRank(b.family);
        if (ra !== rb) return ra - rb;
        return b.items.length - a.items.length;
      });
      for (const g of out) g.items.sort((a, b) => String(a.model.name || a.model.id).localeCompare(String(b.model.name || b.model.id)));
      return out;
    }

    // ── icons (guarded: the shell's icon exports are not a hard contract) ────
    function svgIcon(d) {
      return function Icon() {
        return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, 'aria-hidden': true },
          h('path', { d, strokeLinecap: 'round', strokeLinejoin: 'round' }));
      };
    }
    const IconApi = svgIcon('M4 7h16M4 12h10M4 17h7');
    const IconChev = svgIcon('M6 9l6 6 6-6');
    const IconChevRight = svgIcon('M9 6l6 6-6 6');
    const IconBack = svgIcon('M15 18l-6-6 6-6');

    // Stable fallback snapshot: useSyncExternalStore demands a referentially
    // stable value when there is no store yet.
    const EMPTY_STATE = { current: null, groups: [], status: 'loading', pending: null, error: null, failures: [] };

    function safeStorage() {
      try { return window.localStorage; } catch (error) { return null; }
    }

    // ── the control ──────────────────────────────────────────────────────────
    function ModelHubInner(props) {
      const resolver = props.resolver;
      const sessionId = props.sessionId;
      // ModelDirectory itself is not a store: the shared snapshot store hangs
      // off it as `.store` (createSnapshotStore -> subscribe/getSnapshot).
      const directory = useMemo(() => {
        if (!sessionId || !resolver || typeof resolver.directoryFor !== 'function') return null;
        try { return resolver.directoryFor(sessionId) || null; } catch (e) { return null; }
      }, [resolver, sessionId]);
      const store = directory && directory.store ? directory.store : null;

      const [preferences, setPreferences] = useState(() => readPreferences(safeStorage()));
      const [storageError, setStorageError] = useState(false);
      const selectionLock = useRef(false);
      const [open, setOpen] = useState(false);
      const [pane, setPane] = useState('root');
      const [channelId, setChannelId] = useState(null);
      const [query, setQuery] = useState('');
      const [pos, setPos] = useState(null);
      const [error, setError] = useState(null);
      const [selecting, setSelecting] = useState(false);

      const wrapRef = useRef(null);
      const triggerRef = useRef(null);
      const menuRef = useRef(null);
      const searchRef = useRef(null);

      const subscribe = useCallback((cb) => (store ? store.subscribe(cb) : () => {}), [store]);
      const snapshot = useCallback(() => (store ? store.getSnapshot() : EMPTY_STATE), [store]);
      const state = useSyncExternalStore(subscribe, snapshot, () => EMPTY_STATE);

      useEffect(() => { ensureStyle(); }, []);
      useEffect(() => {
        const refresh = () => setPreferences(readPreferences(safeStorage()));
        window.addEventListener('storage', refresh);
        window.addEventListener('mh-preferences', refresh);
        return () => {
          window.removeEventListener('storage', refresh);
          window.removeEventListener('mh-preferences', refresh);
        };
      }, []);
      const remember = useCallback((kind, provider, model) => {
        const next = updatePreferences(safeStorage(), kind, { provider, model });
        setPreferences(next);
        setStorageError(!next.saved);
        if (next.saved) window.dispatchEvent(new Event('mh-preferences'));
      }, []);
      useEffect(() => {
        if (!directory || typeof directory.load !== 'function') return;
        // load() rejects (assertAvailable/remote failure); never let it escape the
        // effect. The store carries the failure as state.error either way.
        try { Promise.resolve(directory.load()).catch(() => {}); } catch (e) {}
      }, [directory]);

      const channels = useMemo(() => orderProviders(state && state.groups).map((g) => {
        const meta = channelOf(g);
        return { group: g, meta, models: Array.isArray(g.models) ? g.models : [], count: (Array.isArray(g.models) ? g.models : []).length };
      }), [state && state.groups]);

      const current = state && state.current;
      const busy = selecting || !!(state && state.status === 'selecting');
      const currentChannel = useMemo(() => {
        if (!current) return null;
        for (const c of channels) if (c.group.id === current.provider) return c;
        return null;
      }, [channels, current && current.provider]);
      const currentModel = useMemo(() => {
        if (!current || !currentChannel) return null;
        for (const m of currentChannel.models) if (m.id === current.model) return m;
        return null;
      }, [currentChannel, current && current.model]);

      // close on outside pointerdown / Escape
      useEffect(() => {
        if (!open) return;
        const onDown = (ev) => {
          const t = ev.target;
          if (wrapRef.current && wrapRef.current.contains(t)) return;
          if (menuRef.current && menuRef.current.contains(t)) return;
          setOpen(false);
        };
        const onKey = (ev) => { if (ev.key === 'Escape' && !ev.isComposing) { ev.stopPropagation(); setOpen(false); triggerRef.current?.focus(); } };
        document.addEventListener('pointerdown', onDown, true);
        document.addEventListener('keydown', onKey, true);
        return () => {
          document.removeEventListener('pointerdown', onDown, true);
          document.removeEventListener('keydown', onKey, true);
        };
      }, [open]);

      // placement: above the trigger when there is room, like the stock picker
      useLayoutEffect(() => {
        if (!open) { setPos(null); return; }
        const place = () => {
          const rect = triggerRef.current ? triggerRef.current.getBoundingClientRect() : null;
          const menu = menuRef.current;
          if (!rect || !menu) return;
          const MARGIN = 12;
          const width = Math.min(400, window.innerWidth - MARGIN * 2);
          const h2 = menu.offsetHeight || 0;
          let x = rect.right - width;
          let y = rect.top - 8 - h2;
          if (y < MARGIN && rect.bottom + 8 + h2 <= window.innerHeight - MARGIN) y = rect.bottom + 8;
          x = Math.min(Math.max(x, MARGIN), Math.max(MARGIN, window.innerWidth - width - MARGIN));
          y = Math.min(Math.max(y, MARGIN), Math.max(MARGIN, window.innerHeight - h2 - MARGIN));
          setPos({ left: x, top: y, width, maxHeight: Math.min(460, window.innerHeight - MARGIN * 2) });
        };
        place();
        const ro = typeof ResizeObserver !== 'undefined' && menuRef.current ? new ResizeObserver(place) : null;
        if (ro && menuRef.current) ro.observe(menuRef.current);
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => {
          if (ro) ro.disconnect();
          window.removeEventListener('resize', place);
          window.removeEventListener('scroll', place, true);
        };
      }, [open, pane, channelId, query, state && state.status]);

      useEffect(() => {
        if (!open) return;
        if (searchRef.current) { try { searchRef.current.focus(); } catch (e) {} }
      }, [open, pane]);

      const close = useCallback(() => { triggerRef.current?.focus(); setOpen(false); setPane('root'); setChannelId(null); setQuery(''); setError(null); }, []);

      const choose = useCallback(async (providerId, modelId) => {
        if (!directory || selectionLock.current) return;
        if (current && current.provider === providerId && current.model === modelId) { close(); return; }
        setError(null);
        selectionLock.current = true;
        setSelecting(true);
        try {
          const result = await directory.select({ provider: providerId, model: modelId });
          if (result && result.ok) { remember('recent', providerId, modelId); close(); }
          else {
            const code = result && result.error && result.error.code;
            setError(code === 'session/writer-held' ? '当前会话正忙，无法切换模型' : '切换失败：' + (code || 'unknown'));
          }
        } catch (e) {
          setError('切换失败：' + String((e && e.message) || e));
        } finally {
          selectionLock.current = false;
          setSelecting(false);
        }
      }, [directory, current && current.provider, current && current.model, close, remember]);

      const openMenu = useCallback(() => {
        ensureStyle();
        setError(null);
        setQuery('');
        setPane('root');
        setChannelId(null);
        setOpen(true);
        if (directory && typeof directory.load === 'function') { try { Promise.resolve(directory.load()).catch(() => {}); } catch (e) {} }
      }, [directory]);

      const modelsByFamily = useMemo(() => {
        const items = [];
        for (const c of channels) {
          if (pane === 'channel' && channelId !== null && c.group.id !== channelId) continue;
          for (const m of c.models) {
            if (!matches(query, String(m.name || '') + ' ' + String(m.id || '') + ' ' + c.meta.label + ' ' + c.group.id)) continue;
            items.push({ channel: c, model: m, family: familyOf(c.meta, m) });
          }
        }
        return collectFamilies(items);
      }, [channels, pane, channelId, query]);

      const filteredChannels = useMemo(() => channels.map((c) => ({
        channel: c,
        models: rankModels(c.models, query),
      })).filter((x) => x.models.length > 0), [channels, query]);

      if (!directory) return null;

      const trigger = h('span', { className: 'mh-wrap', ref: wrapRef },
        h('button', {
          ref: triggerRef,
          type: 'button',
          className: 'mh-trigger',
          'data-mh-trigger': '1',
          'data-open': open ? '1' : '0',
          'aria-haspopup': 'menu',
          'aria-expanded': open ? 'true' : 'false',
          'aria-label': currentModel ? ('当前模型 ' + (currentModel.name || currentModel.id) + '，按 API 通道选择模型') : '按 API 通道选择模型',
          title: currentModel ? ('当前：' + (currentChannel ? currentChannel.meta.label : '') + ' · ' + (currentModel.name || currentModel.id)) : '按 API 通道 / 模型类别选择模型',
          disabled: !sessionId,
          onClick: () => { if (open) close(); else openMenu(); },
          onKeyDown: (event) => {
            if (event.key === 'ArrowDown') { event.preventDefault(); openMenu(); }
          },
        },
          h(IconApi, null),
          currentChannel ? h('span', { className: 'mh-tchan' }, currentChannel.meta.short || currentChannel.meta.label) : null,
          currentChannel ? h('span', { className: 'mh-tsep' }, '/') : null,
          h('span', { className: 'mh-tname' }, currentModel ? (currentModel.name || currentModel.id) : (state && state.status === 'loading' ? '加载模型…' : '选择模型')),
          h('span', { className: 'mh-caret' }, h(IconChev, null)),
        ),
      );

      if (!open) return trigger;

      function modelRow(it, showChannel) {
        const provider = it.channel.group.id;
        const model = it.model.id;
        const key = modelKey(provider, model);
        const favorite = preferences.favorites.some(pair => modelKey(pair.provider, pair.model) === key);
        const selected = current && current.provider === provider && current.model === model;
        const label = String(it.model.name || model);
        return h('div', { key, className: 'mh-model-row', role: 'none' },
          h('button', {
            type: 'button', className: 'mh-row', 'data-mh-model': model, 'data-provider': provider,
            role: 'menuitemradio', 'aria-checked': !!selected, 'data-selected': selected ? '1' : '0',
            disabled: busy, title: label + ' · ' + it.channel.meta.label,
            onClick: () => choose(provider, model),
          }, h('span', { className: 'mh-grow' }, label),
          showChannel ? h('span', { className: 'mh-sub' }, it.channel.meta.short || it.channel.meta.label) : null,
          selected ? h('span', { className: 'mh-check' }, '✓') : null),
          h('button', {
            type: 'button', className: 'mh-star', 'aria-pressed': favorite,
            'aria-label': (favorite ? '取消收藏 ' : '收藏 ') + label + ' · ' + it.channel.meta.label,
            onClick: () => remember('favorite', provider, model),
          }, favorite ? '★' : '☆'));
      }
      function savedGroup(title, pairs) {
        const items = pairs.flatMap(pair => {
          const channel = channels.find(c => c.group.id === pair.provider);
          const model = channel?.models.find(m => m.id === pair.model);
          return model ? [{ channel, model }] : [];
        });
        if (!items.length) return null;
        return h('div', { className: 'mh-group', key: title },
          h('div', { className: 'mh-gh' }, title), items.map(item => modelRow(item, true)));
      }
      function menuKeys(event) {
        if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === '/' && event.target.tagName !== 'INPUT') {
          event.preventDefault(); searchRef.current?.focus(); return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
        if (event.target.tagName === 'INPUT' && ['Home', 'End'].includes(event.key)) return;
        const buttons = Array.from(menuRef.current.querySelectorAll('button:not(:disabled)'));
        if (!buttons.length) return;
        event.preventDefault();
        const currentIndex = buttons.indexOf(document.activeElement);
        let next = event.key === 'ArrowUp' ? (currentIndex <= 0 ? buttons.length - 1 : currentIndex - 1) : (currentIndex + 1) % buttons.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = buttons.length - 1;
        buttons[next].focus();
        buttons[next].scrollIntoView?.({ block: 'nearest' });
      }
      const rows = [];


      if (pane === 'root') {
        rows.push(h('div', { className: 'mh-head', key: 'head' },
          h('span', { className: 'mh-head-title' }, 'API 通道'),
          h('span', { className: 'mh-badge' }, String(channels.length) + ' 个通道'),
        ));
        rows.push(h('div', { className: 'mh-search', key: 'search' },
          h('input', {
            type: 'search',
            ref: searchRef,
            'aria-label': '搜索模型或通道',
            placeholder: '搜索模型 / 通道…',
            value: query,
            onChange: (ev) => setQuery(ev.target.value),
          }),
        ));
        const listRows = [];
        if (state && state.status === 'loading' && channels.length === 0) {
          listRows.push(h('div', { className: 'mh-empty', key: 'loading' }, '正在加载模型列表…'));
        }
        if (state && state.error && channels.length === 0) {
          listRows.push(h('div', { className: 'mh-err', key: 'errload' }, String(state.error)));
        }
        if (query) {
          for (const f of modelsByFamily) {
            listRows.push(h('div', { className: 'mh-group', key: 'g:' + f.family },
              h('div', { className: 'mh-gh' }, h('span', null, f.label), h('span', { className: 'mh-gh-count' }, String(f.items.length))),
              f.items.map((it) => modelRow(it, true)),
            ));
          }
          if (listRows.length === 0) listRows.push(h('div', { className: 'mh-empty', key: 'noresult' }, '没有匹配的模型'));
        } else {
          listRows.push(savedGroup('收藏', preferences.favorites));
          listRows.push(savedGroup('最近使用', preferences.recent));
          listRows.push(h('button', {
            key: 'all-families',
            type: 'button',
            className: 'mh-row',
            'data-mh-all': '1',
            role: 'menuitem',
            onClick: () => { setPane('all'); setQuery(''); },
          },
            h('span', { className: 'mh-grow' }, '全部模型（按类别）'),
            h('span', { className: 'mh-sub' }, String(channels.reduce((n, c) => n + c.count, 0)) + ' 个'),
            h('span', { className: 'mh-chev' }, h(IconChevRight, null)),
          ));
          for (const c of channels) {
            const isCurrentChannel = current && current.provider === c.group.id;
            listRows.push(h('button', {
              key: 'p:' + c.group.id,
              type: 'button',
              className: 'mh-row',
              'data-mh-provider': c.group.id,
              role: 'menuitem',
              'data-selected': isCurrentChannel ? '1' : '0',
              onClick: () => { setPane('channel'); setChannelId(c.group.id); setQuery(''); },
            },
              h('span', { className: 'mh-grow' }, c.meta.label),
              h('span', { className: 'mh-chip' }, KIND_LABEL[c.meta.kind] || c.meta.kind || '通道'),
              h('span', { className: 'mh-sub' }, String(c.count) + ' 个模型'),
              isCurrentChannel ? h('span', { className: 'mh-check' }, '✓') : h('span', { className: 'mh-chev' }, h(IconChevRight, null)),
            ));
          }
          if (state && Array.isArray(state.failures)) {
            for (const f of state.failures) {
              listRows.push(h('div', { className: 'mh-err', key: 'fail:' + f.id }, '通道 ' + (f.name || f.id) + ' 加载失败：' + (f.message || '')));
            }
          }
        }
        rows.push(h('div', { className: 'mh-list', key: 'list', role: 'menu', 'aria-label': 'API 通道' }, listRows));
      } else {
        const activeChannel = channelId !== null ? channels.filter((c) => c.group.id === channelId)[0] : null;
        const title = pane === 'all' ? '全部模型 · 按类别' : (activeChannel ? activeChannel.meta.label : '模型');
        rows.push(h('div', { className: 'mh-head', key: 'head' },
          h('button', { type: 'button', className: 'mh-back', 'aria-label': '返回通道列表', onClick: () => { setPane('root'); setChannelId(null); setQuery(''); } }, h(IconBack, null)),
          h('span', { className: 'mh-head-title' }, title),
          h('span', { className: 'mh-badge' }, String(modelsByFamily.reduce((n, f) => n + f.items.length, 0)) + ' 个模型'),
        ));
        rows.push(h('div', { className: 'mh-search', key: 'search' },
          h('input', {
            ref: searchRef,
            type: 'search',
            'aria-label': '搜索模型',
            placeholder: '搜索模型…',
            value: query,
            onChange: (ev) => setQuery(ev.target.value),
          }),
        ));
        const listRows = [];
        for (const f of modelsByFamily) {
          listRows.push(h('div', { className: 'mh-group', key: 'g:' + f.family },
            h('div', { className: 'mh-gh' }, h('span', null, f.label), h('span', { className: 'mh-gh-count' }, String(f.items.length))),
            f.items.map((it) => modelRow(it, pane === 'all')),
          ));
        }
        if (listRows.length === 0) listRows.push(h('div', { className: 'mh-empty', key: 'none' }, query ? '没有匹配的模型' : '这个通道还没有发现模型'));
        rows.push(h('div', { className: 'mh-list', key: 'list', role: 'menu', 'aria-label': '模型' }, listRows));
      }

      if (storageError) rows.push(h('div', { className: 'mh-err', key: 'storage', role: 'status' }, '浏览器无法保存收藏与历史，本次仍可切换模型。'));
      if (error) rows.push(h('div', { className: 'mh-err', key: 'err' }, error));

      if (busy) rows.push(h('div', { className: 'mh-foot', key: 'busy' }, '正在切换模型…'));

      const menu = h('div', {
        ref: menuRef,
        className: 'mh-menu',
        'data-mh-menu': '1',
        onKeyDown: menuKeys,
        role: 'dialog',
        'aria-label': '按 API 通道选择模型',
        style: pos ? { left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxHeight } : MEASURE_STYLE,
      }, rows);

      return h(React.Fragment, null, trigger, ReactDOM.createPortal(menu, document.body));
    }


    // Renders whatever the inner control could not: without this, a render throw
    // inside a slot cell is swallowed by the slot renderer (no console output).
    class ModelHubBoundary extends React.Component {
      constructor(p) { super(p); this.state = { err: null }; }
      static getDerivedStateFromError(err) { return { err }; }
      componentDidCatch(err, info) {
        console.log('[mh] render error:', err && (err.stack || err.message || String(err)), info && info.componentStack);
      }
      render() {
        if (this.state.err) {
          return h('span', {
            'data-mh-error': '1',
            title: String((this.state.err && (this.state.err.stack || this.state.err.message)) || this.state.err),
            style: { color: 'var(--dsw-alias-state-error-primary, #f66)', padding: '0 4px', fontSize: '11px' },
          }, '模型分类加载失败');
        }
        return this.props.children;
      }
    }

    function ModelHubControl(props) {
      return h(ModelHubBoundary, null, h(ModelHubInner, props));
    }
    // ── wiring ───────────────────────────────────────────────────────────────
    // `modelDirectories` (ModelDirectoryResolver) reaches `remote.session` while
    // building a directory, so this plugin must declare it too — without the
    // declaration the guarded context throws "cannot get property ... without inject".
    const inject = ['slots', 'modelDirectories', 'sessions', 'remote', 'remote.session'];

    // Declaration-aware registration: the registrant MUST be a generator that
    // yields every registration, because the slot service resumes it whenever
    // the declaring parent (conversation.composer.bar) re-declares its children
    // (children are released on each re-declaration, and re-registering from a
    // plain one-shot callback leaves the cell permanently missing).
    function apply(ctx) {
      const slots = ctx.slots;
      const resolver = ctx.modelDirectories;
      if (!slots || !resolver) return;
      slots.inject(SLOT, function* registrant() {
        yield slots.register({
          name: SLOT,
          id: 'model-hub',
          order: 60,
          label: () => '按 API 通道选择模型',
          // session-scoped list registrant: the object returned here becomes the
          // component props for that session.
          inject: (sessionId) => ({ resolver, sessionId }),
        }, ModelHubControl);
      });
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});

