# dsh-model-hub

> DeepSeek Harness 的模型选择器：**先按 API 通道，再按模型家族** 两级分组的下拉菜单。

把模型列表从「一长条平铺」变成「通道 → 家族」两层目录：DeepSeek 账号 / DeepSeek 官方 / 自建中转站 / 本地 Ollama 各占一行，进入通道后再按 DeepSeek、OpenAI GPT、Anthropic Claude、Google Gemini、Qwen、Kimi、GLM … 分组。OpenRouter 这类中转站动辄 400+ 个模型时，比原生列表好找一个数量级。

![按 API 通道分组](docs/02-menu-channels.png)

## 为什么需要它

原生选择器是「provider 平铺 + 模型平铺」：同一个 DeepSeek 账号同时接受账号池与官方 API 两条通道，混在一起；接一个 OpenRouter key 就会突然多出几百个模型，全部塞在一层列表里。想找一个 Claude，却要在几百行里滚动 —— 这个插件只解决这一件事。

## 功能

- **输入框右侧的下拉按钮**：显示「当前通道 / 当前模型」，点开即用，与原生模型控件并存、共享同一份会话模型状态。
- **两级分类**
  1. 根面板 = API 通道，带类型标签（`账号` / `官方` / `中转站` / `本地` / `自定义`）与模型数量，当前通道打勾；
  2. 通道面板 = 该通道的模型按家族分组，组头吸顶；
  3. 「全部模型（按类别）」= 跨所有通道按家族聚合，行尾标出所属通道，适合「我只想随便找个 Claude」。
- **搜索**：根面板按通道名 + 模型名过滤并直接出模型；通道面板按模型名子串匹配（忽略大小写与 `-` / `_` / `.` 分隔符）。
- **选择即生效**：点击模型行提交到会话（`selectModel`），原生控件同步更新；点当前模型只是关掉菜单。
- **失败可见**：会话被占用（`session/writer-held`）等错误以中文提示留在菜单底部，不会静默丢点。
- **无障碍 / 交互**：`role=menu`、`role=menuitemradio`、`aria-expanded`、`aria-checked`；点击外部或 `Esc` 关闭；菜单优先向上展开并夹在视口内。
- **零依赖**：只用平台基座提供的 `react` / `react-dom`，样式自动注入（`style[data-plugin-css=dsh-model-hub]`），不碰官方组件内部 API。

## 截图

| 输入框右侧按钮 | 通道列表 | 通道内的家族分组 |
| --- | --- | --- |
| ![trigger](docs/01-composer-trigger.png) | ![channels](docs/02-menu-channels.png) | ![families](docs/03-channel-families.png) |

| 家族分组滚动 | 全部模型按类别 | 切换后 |
| --- | --- | --- |
| ![scroll](docs/04-family-scroll.png) | ![all](docs/05-all-models.png) | ![selected](docs/06-selected.png) |

## 安装

### 方式一：本地 link（桌面端 profile，推荐）

1. 克隆本仓库到任意位置，例如 `D:\开源文件\dsh-model-hub`：

   ```powershell
   git clone https://github.com/awawuming/dsh-model-hub.git D:\开源文件\dsh-model-hub
   ```

2. 建一个 junction 指向它（Windows 不需要管理员权限）：

   ```powershell
   cmd /c mklink /J "%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-model-hub" "D:\开源文件\dsh-model-hub"
   ```

3. 在 `%USERPROFILE%\.dsh\profiles\desktop\cordis.patch.yml` **末尾**追加：

   ```yaml
   - insert:
       - id: model-hub
         name: dsh-model-hub
   ```

4. 桌面端会热加载 profile 配置（`dsh-hmr`），浏览器页面按 `Ctrl+R` 刷新一次，输入框右侧就会出现按钮。

### 方式二：插件管理器

DSH 的「插件」页支持从本地路径 / git 地址安装插件包；安装后同样会在 profile 的配置层插入 `id: model-hub` 这一行，效果与方式一一致。

### 卸载

删掉 junction 与 `cordis.patch.yml` 里那三行，刷新页面即可。

## 使用

点输入框右侧的「通道 / 模型」按钮：

1. 根面板选通道（顶部搜索可直接搜模型名，跨通道命中）；
2. 进入通道后按家族浏览，或继续输入关键字过滤；
3. 点一行 → 菜单关闭，当前会话模型切换，原生控件同步；
4. 「全部模型（按类别）」适合不知道模型在哪个通道、只认家族的时候。

## 工作原理（写 DSH 客户端插件可参考）

插件是标准的 DSH 客户端 bundle：`cordis.patch.yml` 插入一条 Loader 记录，宿主把 `lib/client.js` 以 `window.__ModuleLoader__.load(...)` 形式加载进 Web 壳。真正踩过的坑都在这段契约里：

```js
// 1) 必须显式声明服务依赖：第三方插件拿到的是受保护 ctx，
//    未声明的服务访问会抛 cannot get property "remote.session" without inject
export const inject = ['slots', 'modelDirectories', 'sessions', 'remote', 'remote.session'];

export function apply(ctx) {
  const slots = ctx.slots;
  const resolver = ctx.modelDirectories;

  // 2) slots.inject 的注册器必须是 generator（yield 出登记项）：
  //    槽位由父级登记项的 children 表声明，generator 才能被槽服务在声明变更时恢复重跑；
  //    普通函数返回登记项会静默不渲染、也不报错。
  slots.inject('conversation.input.right', function* () {
    yield slots.register({
      name: 'conversation.input.right',
      id: 'model-hub',
      order: 60,
      label: () => '按 API 通道选择模型',
      inject: (sessionId) => ({ resolver, sessionId }), // 会话作用域插槽靠 inject 拿 sessionId
    }, ModelHubControl);
  });
}
```

模型数据来自 `ctx.modelDirectories.directoryFor(sessionId)`：它不是 store，而是持有 `directory.store`（`subscribe` / `getSnapshot` 的快照 store）以及 `directory.load()` / `directory.select({ provider, model })`。`load()` 可能 reject、`select()` 可能抛错，两处都必须兜住，否则整个格子渲染成空。

## 分类规则

分类器是纯函数，构建时内联进 `lib/client.js`：

- `classifyChannel(provider) -> { key, label, short, kind, accent }`
  - `deepseek-account` → DeepSeek 账号（`账号`）；`deepseek-official` → DeepSeek 官方（`官方`）；
  - `openrouter` / 名称含 relay、gateway、oneapi / 非官方 baseURL → 中转站；
  - `127.0.0.1` / `localhost` / `:11434` / ollama → 本地；
  - 其余按 displayName 原样展示，类型记为自定义。
- `classifyModel(channel, model) -> { family, vendor, label }`
  - 先看 OpenRouter 风格的 `vendor/model` 前缀（`openai/gpt-5`、`anthropic/claude-sonnet-4`、`qwen/qwen3-235b-a22b`、`z-ai/glm-4.6`…）；
  - 再按模型 id / 名称里的关键字判断（gpt、claude、gemini、qwen、kimi、llama、mistral、grok、glm、command-r…）；
  - 最后按通道兜底：DeepSeek 通道下的未知模型归 DeepSeek，绝不跨通道瞎猜；认不出的宁可 `other`。
- 家族顺序：DeepSeek → OpenAI GPT → Anthropic Claude → Google Gemini → Qwen → Meta Llama → Mistral → Moonshot Kimi → xAI Grok → 智谱 GLM → Cohere → MiniMax → NVIDIA → Microsoft → Amazon → AI21 → Perplexity → 百度 → 字节豆包 → 其他。
- 已处理的中转站 id 坑：`~openai/…` 变体前缀、`accounts/` 前缀、`nvidia/amazon/azure/@cf/together` 这类平台段落、Bedrock 点号 id（`meta.llama3-1-70b-instruct-v1:0`、`us.anthropic.claude-*`）、`z-ai` / `zai-org` / `x-ai` 等别名。

## 目录结构

```
dsh-model-hub/
├─ package.json            # dsh.client.platform=web + dsh.bundle.patch
├─ entry.js                # 宿主半侧：空实现（本插件只做 UI）
├─ cordis.patch.yml        # bundle 层：insert id=model-hub
├─ lib/client.js           # 浏览器半侧（构建产物，已提交，安装时不需要构建）
├─ src/client.main.js      # 浏览器半侧源码（手写 ModuleLoader bundle，含 @MH_CLASSIFY@ 标记）
├─ src/classify.mjs        # 分类器（单一事实来源）
├─ src/classify.inline.js  # 构建生成：去掉 export 前缀的版本（供单测比对）
├─ src/classify.test.mjs   # 分类器单测，100+ 真实模型 id
├─ scripts/build.mjs       # 构建：内联分类器 + 语法校验 → lib/client.js
└─ docs/                   # 截图
```

## 开发

```powershell
npm run build   # src/classify.mjs + src/client.main.js -> lib/client.js
npm test        # 分类器单测（node src/classify.test.mjs）
```

改分类规则：编辑 `src/classify.mjs` → `npm test` → `npm run build` → 刷新页面（HMR 按文件 mtime 重新加载客户端 bundle，无需重启桌面端）。

## 兼容性

- 平台：DSH Web / 桌面端（`dsh.client.platform = web`）；
- 开发与验证版本：DeepSeek Harness `0.2.1-rc.2`；
- 依赖服务：`slots`、`modelDirectories`（模型选择 UI 自带），无需额外安装。

## 已知限制

- 不接管原生的单槽模型控件（`conversation.input.model`），而是新增一个并列按钮：接管单槽会连带失去原生的推理等级（High 等）交互；
- 菜单里不提供推理等级切换，切完模型可在原生控件里调；
- 分类是启发式的，冷门模型可能落到「其他」，欢迎提 PR 补关键字。

## License

[MIT](LICENSE) © 2026 awawuming


## 收藏、最近使用与键盘操作

每个模型右侧的 ☆ 可加入收藏，再次点击 ★ 取消。收藏按「通道 ID＋模型 ID」保存，同名模型在不同通道独立记录。根菜单显示当前仍可用的收藏和最近十个成功切换的模型。失效条目会隐藏，通道恢复后可重新出现。失败或点选当前模型不计入最近使用。

收藏与最近使用保存在当前浏览器 origin 的 `dsh-model-hub:preferences:v1` 中，只写通道及模型 ID，最多 200 个收藏。多个已挂载控件通过事件同步，跨窗口通过 storage 事件更新。存储不可用时显示提示，仍可切换模型。

聚焦触发按钮后按 ↓ 打开菜单并定位搜索框。菜单内 ↑/↓、Home/End 移动焦点，Enter 或空格激活按钮，Esc 关闭并恢复触发按钮焦点。在按钮上按 `/` 回到搜索框。输入法组合输入期间保留按键。搜索同时匹配通道名与模型名，忽略模型 ID 中的连字符、下划线和点号。

本轮验证包括原分类测试、三个偏好存储测试以及一个模拟宿主 DOM 集成用例。开发期 DOM 验证可运行以下命令，生产包仍只使用宿主提供的 React。

```sh
npm install --no-save --package-lock=false react@19.3.1 react-dom@19.3.1 jsdom@31.0.1
npm run build
npm test
node --test tests/control.test.cjs
```

模拟宿主验证了分类菜单、收藏、通道名搜索、键盘打开和焦点移动、成功切换记录、失败时历史不变以及 Esc 恢复焦点。真实 DSH 桌面宿主与视觉布局本轮尚未验证。安装后需在真实会话中确认共享状态、宿主主题及键盘事件兼容。
