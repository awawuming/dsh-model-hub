/*
 * dsh-model-hub · 通道 / 模型家族分类器单测
 * 运行：node classify.test.mjs
 *
 * 覆盖：inline 版本无模块语法 + 与 classify.mjs 零漂移 + 两个版本行为一致
 *      + 100 条真实模型 id 的家族归类 + 通道分类 + 家族顺序 / 展示名 / vendor
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHANNEL_LIST, classifyChannel, classifyModel, familyOrder } from './classify.mjs';

const mjsSource = readFileSync(new URL('./classify.mjs', import.meta.url), 'utf8');
const inlineSource = readFileSync(new URL('./classify.inline.js', import.meta.url), 'utf8');

const FAMILY_LABELS = {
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

/* 五个真实通道 + 两个虚构通道（真实 group 形状：{ id, name, models }）。 */
const CHANNELS = {
  account: { id: 'deepseek-account', name: 'DeepSeek 账号', models: [] },
  official: { id: 'deepseek-official', name: 'DeepSeek', models: [] },
  router: { id: 'openrouter', name: 'OpenRouter', models: [] },
  local: { id: 'deepseel-r1', name: 'ds_r1', models: [] },
  custom: { id: 'deepseek1', name: 'deepseek', models: [] },
  relayUnknown: { id: 'my-relay-01', name: 'My Relay', models: [] },
  bareUnknown: { id: 'lab-7', name: 'Lab 7', models: [] },
};

/* [通道, 模型 id, 期望家族] —— 全部为真实世界 / 真实目录里出现过的 id。 */
const MODEL_CASES = [
  /* openrouter 风格：vendor/model 前缀优先 */
  ['router', 'openai/gpt-5', 'openai'],
  ['router', 'openai/gpt-5.2-codex', 'openai'],
  ['router', 'openai/gpt-4o-mini', 'openai'],
  ['router', 'openai/o3-pro', 'openai'],
  ['router', 'openai/gpt-oss-120b', 'openai'],
  ['router', 'anthropic/claude-sonnet-4', 'anthropic'],
  ['router', 'anthropic/claude-opus-5.5', 'anthropic'],
  ['router', 'google/gemini-2.5-pro', 'google'],
  ['router', 'google/gemma-3-12b-it', 'google'],
  ['router', 'deepseek/deepseek-chat', 'deepseek'],
  ['router', 'deepseek/deepseek-r1:free', 'deepseek'],
  ['router', 'deepseek-ai/deepseek-v4.1-flash', 'deepseek'],
  ['router', 'x-ai/grok-4', 'xai'],
  ['router', 'spacexai/grok-5', 'xai'],
  ['router', 'qwen/qwen3-235b-a22b', 'qwen'],
  ['router', 'Qwen/Qwen2.5-72B-Instruct', 'qwen'],
  ['router', 'alibaba/qwen3-max', 'qwen'],
  ['router', 'moonshotai/kimi-k2', 'moonshot'],
  ['router', 'moonshotai/kimi-k2.5', 'moonshot'],
  ['router', 'mistralai/mistral-large', 'mistral'],
  ['router', 'mistralai/mistral-medium-3', 'mistral'],
  ['router', 'z-ai/glm-4.6', 'zhipu'],
  ['router', 'zai-org/glm-5.3', 'zhipu'],
  ['router', 'zai/glm-4.7', 'zhipu'],
  ['router', 'cohere/command-r-plus', 'cohere'],
  ['router', 'meta-llama/llama-4-maverick', 'meta'],
  ['router', 'meta/llama-3.3-70b-instruct', 'meta'],
  ['router', 'nvidia/nemotron-4-340b-instruct', 'nvidia'],
  ['router', 'nvidia/deepseek-ai/deepseek-v4.1-flash', 'deepseek'],
  ['router', 'nvidia/google/gemma-3-12b-it', 'google'],
  ['router', 'nvidia/openai/gpt-oss-20b', 'openai'],
  ['router', 'microsoft/phi-4', 'microsoft'],
  ['router', 'amazon/nova-pro-v1', 'amazon'],
  ['router', 'MiniMaxAI/MiniMax-M3', 'minimax'],
  ['router', '~openai/gpt-5-nano', 'openai'],
  ['router', '~anthropic/claude-fable-5', 'anthropic'],
  ['router', 'accounts/fireworks/models/deepseek-v3', 'deepseek'],
  ['router', 'bytedance-seed/seed-1.6-flash', 'bytedance'],
  ['router', '@cf/meta/llama-3.1-8b-instruct', 'meta'],
  ['router', 'xiaomi/mimo-v2.5', 'other'],
  ['router', 'thinkingmachines/inkling', 'other'],
  ['router', 'poolside/laguna-s-3', 'other'],
  ['router', 'openrouter/auto', 'other'],

  /* 无前缀的裸 id：关键词兜底 */
  ['official', 'deepseek-flash', 'deepseek'],
  ['official', 'deepseek-v4-pro', 'deepseek'],
  ['official', 'gpt-4o', 'openai'],
  ['official', 'gpt-4o-mini', 'openai'],
  ['official', 'gpt-5.1-codex', 'openai'],
  ['official', 'o3-mini', 'openai'],
  ['official', 'o1', 'openai'],
  ['official', 'o4-mini', 'openai'],
  ['official', 'gpt-oss-120b', 'openai'],
  ['official', 'text-davinci-003', 'openai'],
  ['official', 'claude-3-5-sonnet-latest', 'anthropic'],
  ['official', 'claude-opus-4-5', 'anthropic'],
  ['official', 'gemini-1.5-flash', 'google'],
  ['official', 'gemini-2.5-pro', 'google'],
  ['official', 'gemma-2-9b', 'google'],
  ['official', 'qwen2.5-72b-instruct', 'qwen'],
  ['official', 'qwen3-coder-plus', 'qwen'],
  ['official', 'llama-3.3-70b', 'meta'],
  ['official', 'llama-4-scout', 'meta'],
  ['official', 'codellama-34b', 'meta'],
  ['official', 'kimi-k2', 'moonshot'],
  ['official', 'kimi-k3', 'moonshot'],
  ['official', 'grok-2', 'xai'],
  ['official', 'glm-4', 'zhipu'],
  ['official', 'glm-5.2', 'zhipu'],
  ['official', 'glm-5-2', 'zhipu'],
  ['official', 'phi-4', 'microsoft'],
  ['official', 'phi4', 'microsoft'],
  ['official', 'phi-3.5-mini', 'microsoft'],
  ['official', 'mistral-large-latest', 'mistral'],
  ['official', 'mixtral-8x22b', 'mistral'],
  ['official', 'ministral-8b', 'mistral'],
  ['official', 'codestral-25.01', 'mistral'],
  ['official', 'command-r', 'cohere'],
  ['official', 'nova-2-lite', 'amazon'],
  ['official', 'jamba-1.5-large', 'ai21'],
  ['official', 'sonar-pro', 'perplexity'],
  ['official', 'MiniMax-M3', 'minimax'],
  ['official', 'ernie-4.5', 'baidu'],
  ['official', 'doubao-pro-32k', 'bytedance'],
  ['relayUnknown', 'yi-large', 'other'],
  ['relayUnknown', 'muse-spark-1.1', 'other'],
  ['relayUnknown', 'agent', 'other'],

  /* 本机 ollama 通道：带 :tag 的裸 id */
  ['local', 'deepseek-r1:8b', 'deepseek'],
  ['local', 'llama3.2:3b', 'meta'],
  ['local', 'qwen2.5:7b', 'qwen'],
  ['local', 'gemma2:9b', 'google'],
  ['local', 'mistral:7b', 'mistral'],

  /* bedrock 点号风格 */
  ['official', 'anthropic.claude-sonnet-4-5-v1:0', 'anthropic'],
  ['official', 'us.anthropic.claude-opus-4-5-v1:0', 'anthropic'],
  ['official', 'meta.llama3-1-70b-instruct-v1:0', 'meta'],
  ['official', 'amazon.nova-2-lite-v1:0', 'amazon'],
  ['official', 'qwen.qwen3-235b-a22b-2507-v1:0', 'qwen'],
  ['official', 'deepseek.v3-v1:0', 'deepseek'],
  ['official', 'zai.glm-4.7', 'zhipu'],
  ['official', 'moonshotai.kimi-k2.5', 'moonshot'],
  ['official', 'openai.gpt-oss-120b', 'openai'],
  ['official', 'mistral.mistral-large', 'mistral'],
  ['official', 'cohere.command-r-plus', 'cohere'],

  /* 用户自定义 deepseek 通道 */
  ['custom', 'deepseek-flash', 'deepseek'],
  ['custom', 'deepseek-v4-pro', 'deepseek'],
];

const results = [];
function section(name, fn) {
  try {
    fn();
    results.push({ name: name, ok: true });
  } catch (error) {
    results.push({ name: name, ok: false, error: error });
  }
}

/* 1. inline 产物必须是纯声明：无模块语法、无 require、无顶层 await */
section('inline: 无 import/export/require/await', () => {
  const inlineCode = inlineSource
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^[ \t]*\/\/.*$/gm, ' ');
  assert.equal(/^[ \t]*(import|export)\b/m.test(inlineCode), false, 'inline 里还有 import/export');
  assert.equal(/\brequire\s*\(/.test(inlineCode), false, 'inline 里还有 require()');
  assert.equal(/\bawait\b/.test(inlineCode), false, 'inline 里还有 await');
  assert.equal(inlineSource.trimEnd().slice(-1), '}', 'inline 应以函数体结尾');
});

/* 2. inline 必须可由 mjs 逐行去 export 得到（防两版漂移） */
section('inline: 与 classify.mjs 去 export 后逐字节一致', () => {
  const derived = mjsSource
    .split('\n')
    .map((line) => (line.startsWith('export ') ? line.slice('export '.length) : line))
    .join('\n');
  assert.equal(inlineSource, derived, 'classify.inline.js 需要重新生成');
});

/* 3. 在函数体里求值 inline（模拟被拼进 ModuleLoader factory） */
const inlineApi = new Function(inlineSource + '\nreturn { CHANNEL_LIST: CHANNEL_LIST, classifyChannel: classifyChannel, classifyModel: classifyModel, familyOrder: familyOrder };')();

section('inline: 在函数作用域内可求值且导出同样四个名字', () => {
  assert.equal(typeof inlineApi.classifyModel, 'function');
  assert.equal(typeof inlineApi.classifyChannel, 'function');
  assert.equal(typeof inlineApi.familyOrder, 'function');
  assert.equal(Array.isArray(inlineApi.CHANNEL_LIST), true);
  assert.equal(inlineApi.CHANNEL_LIST.length, CHANNEL_LIST.length);
});

/* 4. 模型家族用例：mjs 与 inline 双版本都要对，且两者结果完全一致 */
let modelPass = 0;
const modelFails = [];
for (const row of MODEL_CASES) {
  const channel = CHANNELS[row[0]];
  const modelId = row[1];
  const expected = row[2];
  const viaMjs = classifyModel(channel, modelId);
  const viaInline = inlineApi.classifyModel(channel, modelId);
  const problems = [];
  if (viaMjs.family !== expected) problems.push('mjs=' + viaMjs.family);
  if (viaInline.family !== expected) problems.push('inline=' + viaInline.family);
  if (viaMjs.label !== FAMILY_LABELS[expected]) problems.push('label=' + viaMjs.label);
  if (viaMjs.vendor !== viaInline.vendor) problems.push('vendor 不一致');
  if (JSON.stringify(viaMjs) !== JSON.stringify(viaInline)) problems.push('两版结果不一致');
  if (problems.length === 0) modelPass += 1;
  else modelFails.push('  ' + channel.id + ' · ' + modelId + ' → 期望 ' + expected + '，实际 ' + problems.join(' / '));
}
section('模型家族: ' + modelPass + '/' + MODEL_CASES.length + ' 用例归到期望家族并带正确中文名', () => {
  assert.equal(modelFails.length, 0, modelFails.length + ' 条不符：\n' + modelFails.join('\n'));
});

/* 5. 通道分类 */
const channelCases = [
  ['account', CHANNELS.account, { key: 'deepseek-account', label: 'DeepSeek 账号', short: '账号', kind: 'account', accent: '#4d6bfe' }],
  ['official', CHANNELS.official, { key: 'deepseek-official', label: 'DeepSeek 官方', short: '官方', kind: 'official', accent: '#2563eb' }],
  ['router', CHANNELS.router, { key: 'openrouter', label: 'OpenRouter', short: 'OpenRouter', kind: 'relay', accent: '#7c3aed' }],
  ['local', CHANNELS.local, { key: 'deepseel-r1', label: 'ds_r1', short: 'ds_r1', kind: 'local', accent: '#16a34a' }],
  ['custom', CHANNELS.custom, { key: 'deepseek1', label: 'deepseek', short: 'deepseek', kind: 'custom', accent: '#0f766e' }],
  ['string', 'openrouter', { key: 'openrouter', label: 'OpenRouter', short: 'OpenRouter', kind: 'relay', accent: '#7c3aed' }],
  ['relayUnknown', CHANNELS.relayUnknown, { key: 'my-relay-01', label: 'My Relay', kind: 'relay', accent: '#7c3aed' }],
  ['bareUnknown', CHANNELS.bareUnknown, { key: 'lab-7', label: 'Lab 7', kind: 'custom' }],
];
let channelPass = 0;
const channelFails = [];
for (const row of channelCases) {
  const viaMjs = classifyChannel(row[1]);
  const viaInline = inlineApi.classifyChannel(row[1]);
  const want = row[2];
  const problems = [];
  if (viaMjs.key !== want.key) problems.push('key=' + viaMjs.key);
  if (viaMjs.label !== want.label) problems.push('label=' + viaMjs.label);
  if (want.short !== undefined && viaMjs.short !== want.short) problems.push('short=' + viaMjs.short);
  if (viaMjs.kind !== want.kind) problems.push('kind=' + viaMjs.kind);
  if (want.accent !== undefined && viaMjs.accent !== want.accent) problems.push('accent=' + viaMjs.accent);
  if (JSON.stringify(viaMjs) !== JSON.stringify(viaInline)) problems.push('两版结果不一致');
  if (problems.length === 0) channelPass += 1;
  else channelFails.push('  ' + row[0] + ' → 期望 ' + JSON.stringify(want) + '，实际 ' + problems.join(' / '));
}
section('通道分类: ' + channelPass + '/' + channelCases.length + ' 用例通过', () => {
  assert.equal(channelFails.length, 0, channelFails.length + ' 条不符：\n' + channelFails.join('\n'));
});

section('通道分类: displayName / baseURL / 幂等 / 空值', () => {
  /* 名字别名：id 记不住时靠 displayName 认出 ds_r1 */
  const byName = classifyChannel({ id: 'my-ollama-route', name: 'ds_r1' });
  assert.equal(byName.key, 'my-ollama-route');
  assert.equal(byName.label, 'ds_r1');
  assert.equal(byName.kind, 'local');

  /* baseURL 指向本机 → local，即使 id 看不出来 */
  const byBaseUrl = classifyChannel({ id: 'box-2', name: 'Box 2', baseURL: 'http://127.0.0.1:11434/v1' });
  assert.equal(byBaseUrl.kind, 'local');

  /* account 的中文展示名是硬编码特例，不允许被 displayName 覆盖 */
  assert.equal(classifyChannel({ id: 'deepseek-account', name: '随便什么名字' }).label, 'DeepSeek 账号');
  /* official 允许用自定义 displayName，但默认叫「DeepSeek 官方」而不是裸 DeepSeek */
  assert.equal(classifyChannel({ id: 'deepseek-official', name: 'DeepSeek' }).label, 'DeepSeek 官方');
  assert.equal(classifyChannel({ id: 'deepseek-official', name: '官方通道' }).label, '官方通道');

  /* 幂等 */
  const once = classifyChannel(CHANNELS.router);
  const twice = classifyChannel(once);
  assert.deepEqual(twice, once);

  /* 空/坏输入不抛错 */
  const empty = classifyChannel(null);
  assert.equal(empty.key, '');
  assert.equal(empty.label, '未命名通道');
  assert.equal(empty.kind, 'custom');
  assert.equal(classifyChannel('').key, '');
  assert.equal(classifyChannel({}).kind, 'custom');
});

section('通道: CHANNEL_LIST 结构完整、kind 合法、accent 是颜色', () => {
  assert.equal(Array.isArray(CHANNEL_LIST), true);
  assert.equal(CHANNEL_LIST.length >= 5, true);
  const kinds = ['account', 'official', 'relay', 'local', 'custom'];
  const seen = {};
  for (const preset of CHANNEL_LIST) {
    assert.equal(typeof preset.key, 'string');
    assert.equal(preset.key.length > 0, true);
    assert.equal(typeof preset.label, 'string');
    assert.equal(typeof preset.short, 'string');
    assert.equal(kinds.indexOf(preset.kind) !== -1, true, '非法 kind: ' + preset.kind);
    assert.equal(/^#[0-9a-f]{6}$/.test(preset.accent), true, '非法 accent: ' + preset.accent);
    assert.equal(Array.isArray(preset.aliases), true);
    assert.equal(preset.aliases.indexOf(preset.key) !== -1, true, '每个 key 必须自带同名 alias');
    assert.equal(seen[preset.key], undefined, '重复 key: ' + preset.key);
    seen[preset.key] = true;
  }
  /* 五个真实通道都在表里 */
  for (const key of ['deepseek-account', 'deepseek-official', 'openrouter', 'deepseel-r1', 'deepseek1']) {
    assert.equal(seen[key], true, 'CHANNEL_LIST 缺少 ' + key);
  }
});

section('familyOrder: 20 个稳定 key、deepseek 第一、other 最后', () => {
  const order = familyOrder();
  const inlineOrder = inlineApi.familyOrder();
  assert.deepEqual(inlineOrder, order);
  assert.equal(order.length, 20);
  assert.equal(order[0], 'deepseek');
  assert.equal(order[order.length - 1], 'other');
  for (const family of order) {
    assert.equal(typeof FAMILY_LABELS[family], 'string', '缺少展示名: ' + family);
  }
  /* 返回的是副本：改它不能影响下一次调用 */
  order.push('oops');
  assert.equal(familyOrder().length, 20);
  assert.deepEqual(familyOrder(), inlineApi.familyOrder());
});

section('vendor: 记录决定分类的命名空间段', () => {
  assert.equal(classifyModel(CHANNELS.router, 'openai/gpt-5').vendor, 'openai');
  assert.equal(classifyModel(CHANNELS.router, 'meta-llama/llama-4-maverick').vendor, 'meta-llama');
  assert.equal(classifyModel(CHANNELS.router, 'z-ai/glm-4.6').vendor, 'z-ai');
  assert.equal(classifyModel(CHANNELS.router, 'nvidia/deepseek-ai/deepseek-v4.1-flash').vendor, 'deepseek-ai');
  assert.equal(classifyModel(CHANNELS.router, 'xiaomi/mimo-v2.5').vendor, 'xiaomi');
  assert.equal(classifyModel(CHANNELS.official, 'gpt-4o').vendor, '');
});

section('兜底: 模型 id 无线索时按通道兜底，且不跨通道乱猜', () => {
  /* 名字里有线索 → 用名字 */
  assert.equal(classifyModel(CHANNELS.custom, { id: 'chat', name: 'DeepSeek-V4-Pro' }).family, 'deepseek');
  /* 名字也没线索，但通道是 DeepSeek 专用 → 兜底 deepseek */
  assert.equal(classifyModel(CHANNELS.custom, { id: 'chat' }).family, 'deepseek');
  assert.equal(classifyModel(CHANNELS.account, { id: 'default' }).family, 'deepseek');
  /* openrouter 上完全无线索的 id 必须落在 other */
  assert.equal(classifyModel(CHANNELS.router, { id: 'chat' }).family, 'other');
  assert.equal(classifyModel(CHANNELS.relayUnknown, { id: 'chat' }).family, 'other');
  /* 空模型 */
  assert.equal(classifyModel(null, '').family, 'other');
  assert.equal(classifyModel(undefined, undefined).family, 'other');
});

section('健壮性: 稀奇古怪的输入都不抛错', () => {
  const weird = [undefined, null, '', '   ', '/', 'a/b/c', '///', '模型', '…', 'gpt-4o', 'openrouter/auto'];
  for (const value of weird) {
    const mjs = classifyModel(CHANNELS.router, value);
    const inline = inlineApi.classifyModel(CHANNELS.router, value);
    assert.equal(typeof mjs.family, 'string');
    assert.equal(typeof mjs.label, 'string');
    assert.equal(mjs.family, inline.family);
    assert.equal(classifyChannel(value).kind !== undefined, true);
  }
});

/* 汇总 */
let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log('✔ ' + result.name);
  } else {
    failed += 1;
    const message = result.error && result.error.message ? result.error.message : String(result.error);
    console.log('✘ ' + result.name + '\n' + message);
  }
}
console.log('');
console.log('模型家族用例: ' + modelPass + '/' + MODEL_CASES.length);
console.log('通道分类用例: ' + channelPass + '/' + channelCases.length);
console.log('检查分组: ' + (results.length - failed) + '/' + results.length);
console.log(failed === 0 ? '全部通过 ✅' : '存在失败 ❌');
if (failed !== 0) process.exitCode = 1;
