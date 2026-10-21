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
export const CHANNEL_LIST = [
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

export function classifyChannel(provider) {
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

export function classifyModel(channel, model) {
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

export function familyOrder() {
  return MH_FAMILY_ORDER.slice(0);
}

