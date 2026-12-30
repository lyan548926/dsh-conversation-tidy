# Conversation Tidy

<img src="icon.svg" width="72" height="72" alt="Conversation Tidy icon">

**对话整理**：DSH 插件，整理会话标题、在会话标题栏一键总结当前对话、在对话卡片上快捷归档或永久删除对话（自动删除不与其他人共用的工作目录），在卡片上推荐可拆分的对话，并把一个混入两个不相关话题的对话拆成两个独立对话。

> A DSH plugin that audits and regenerates conversation titles, summarizes the current conversation from its header, archives or permanently removes conversations from their cards (automatically removing a working directory that is not shared), recommends split points on conversation cards, and splits a conversation with unrelated topics into two conversations.

## 安装

- 在 DSH 的插件管理器中安装本仓库：`github:lyan548926/dsh-conversation-tidy`，或使用仓库地址。
- 安装后刷新 DSH 窗口；侧边栏会出现 **对话整理**，也可以输入 `/tidy`。
- 兼容 DSH `0.3.0-rc.4` 与 `0.3.0-rc.5`；`engines.dsh` 限制为 `>=0.3.0-rc.4 <0.4.0`。
- 安装会取代基础包原来的 first-prompt 标题提供者；卸载 bundle 可恢复。只禁用插件条目不会恢复，详见 [docs/DETAIL.md](docs/DETAIL.md)。

## 入口

- 会话标题栏的 **总结标题** 按钮（为当前对话总结一个简短标题）
- 对话整理页面里每张对话卡片右上角的快捷按钮：**归档**（已归档时为 **取消归档**）和 **删除**；可拆分的对话卡片还会显示 **建议拆分** 提示和 **推荐拆分** 按钮
- 侧边栏 **对话整理** 页面
- `/tidy` 斜杠命令（打开页面）
- 智能体工具 `tidy_conversations`（`list` / `inspect` / `refresh_title` / `rename` / `split`）

## 行为摘要

- 自动标题改用全部用户提问生成；手动“生成标题”和批量“优化标题”会从会话的用户提问重新生成并固定为手动标题。
- **标题栏总结**：点一下会话标题栏的 **总结标题**，为当前对话生成简短标题并立即改名；按钮会显示“总结中 / 已更新 / 重试”。只改当前会话，不调用智能体工具。
- **标题长度更协调**：重新生成标题时，会参考其他干净、未归档会话的标题长度中位数（中文按汉字数、英文按词数），让新标题和其他标题观感接近。硬上限是 10 个汉字或 6 个英文单词，超出会被裁剪。
- **快捷归档**：卡片右上角的 **归档** 调用 DSH 的工作区归档。若对话还有进行中的活动，会先弹出确认，确认后先停止这些活动再归档。归档只隐藏会话，勾选页面上的“显示已归档”后可用 **取消归档** 恢复。
- **快捷删除（永久，无二次确认）**：仅对没有打开的活动 agent 且不在运行的冷会话生效。点击 **删除** 会直接永久删除会话（包括它的子代理会话目录）；如果该对话的工作目录不与其他人共用，也会把整个工作目录（DSH 文件树显示的根目录）永久删除。若工作目录被其他对话共用、等于或包含已注册工作区、无法安全判断或删除失败，则只删除会话并保留工作目录。删除不进回收站，无法从插件恢复；运行中的对话会被拦截，仍打开的对话会提示先切换。
- **推荐拆分**：列表加载后按批次在本地分析会话的用户提问边界。检测到明显话题切换时，卡片显示 **建议拆分** 标签、前后半段标题，以及主按钮 **推荐拆分**；点击会直接打开拆分视图并选中该边界。没有建议时仍可手动点 **拆分** 选择任意边界。
- 拆分在用户提问边界处进行：前半段是原生 fork，后半段是带承接稿的新对话，原对话默认归档。
- 运行中的对话不能拆分；后半段的承接稿不会逐条复制工具调用结果。
- 详细说明和限制见 [docs/DETAIL.md](docs/DETAIL.md)。

## 删除与工作目录

- 删除只适用于冷会话（DSH 没有为它保留打开的活动 agent，且 `running` 为 false）。正在运行的对话、仍在其他窗口或标签页打开的对话会被拒绝；先等回合结束或切换到其他对话再试。
- **删除会话**：Host 用 `ctx.sessionPersistence.stat()` 找到会话文件并校验路径形如 `<DSH_HOME>/sessions/<工作区目录>/<sessionId>/...`。新版本 DSH 优先调用 `workspaceRegistry.deleteSession(sessionId)` 永久删除会话及其子代理；旧版本回退为列出后代会话，通过 `sessionPersistence.reserveDeletion()` 取得删除预留后删除根会话及每个后代目录；没有预留 API 时用 `rm(..., { recursive: true, force: true })`。删除后发出 `api-session/removed` 事件让列表收起。`DSH_HOME` 默认是 `~/.dsh`，共享附件目录 `attachments` 不会被单独删除。该操作是永久删除，不进入回收站。
- **工作目录**：取会话的 `workingDirectory` 投影，缺省取 `cwd`（`session.header.cwd`）。工作目录中的所有文件与文件夹都会一起永久删除，不读取、不筛选内容；这不是只删“本次对话新产生的文件”。如果会话没有记录工作目录，则只删除会话。
- **自动删除的条件**：只有能确定工作目录由当前对话独占时才会自动删除；删除顺序是先删会话，成功后 `rm(..., { recursive: true, force: true })` 删除工作目录。工作目录删除失败会在返回结果里带 `workspaceRetainedReason: "delete-failed"` 和 `workspaceError`，页面用警告提示；不会回滚已删除的会话。
- **保留工作目录的情况**：
  - `shared`：其他非子代理对话的工作目录与目标重叠（相同、位于目标内，或目标位于其内；同时检查路径原文和 `realpath` 规范化后的路径）；或者目标目录等于/包含一个已注册工作区（含尚无会话的已注册工作区）。只删除会话，保留工作目录。
  - `unsafe`：目标是磁盘根，或目标等于/包含用户主目录、DSH 数据目录、程序目录，或目标位于 DSH 数据目录/程序目录内；目录是符号链接或普通文件。只删除会话，保留目标。
  - `missing`：工作目录不存在。只删除会话。
  - `no-workspace`：会话没有记录工作目录。只删除会话。
  - `unverified`：会话列表、工作区注册表读取失败，或 `realpath` 无法解析；无法判断是否共享时只删除会话，保留工作目录。
- **安全限制**：Host 会在删除前再次检查 `ctx.agents.get(sessionId)`，即使绕过前端也会拒绝活动会话（`conversation-tidy/session-in-use`）。会话尚未落盘或存储路径不符合预期时会拒绝删除整个请求，不会尝试猜测路径。归档遇到活动时的确认只在点击 **停止并归档** 后才会带 `stopActivity: true` 重试。

## 目录

```
index.js            Host 插件：标题 provider、/api/conversation-tidy 路由（含归档/永久删除/拆分推荐）、智能体工具
client.js           浏览器插件：标题栏“总结标题”按钮、带快捷归档/删除和推荐拆分的侧边栏页面、/tidy 命令
lib/text.js         纯文本工具：标题启发式、标题长度画像、提问分段、话题切换建议、承接稿
lib/title-core.js   标题生成：通过 ctx.llm 调用模型，裁剪超长标题，并按 session/title-llm-request 记录辅助请求
lib/operations.js   Host 业务操作：列表、详情、拆分推荐、改名、重新生成标题、归档/取消归档、永久删除（含非共享工作目录）、拆分
test/               单元测试：文本工具、列表/拆分/归档/删除（含工作目录）操作、自动标题 provider、客户端接线
```

## 开发

测试不需要安装依赖，Node.js 20+ 可直接运行：

```bash
node test/text.test.mjs
node test/operations.test.mjs
node test/title-provider.test.mjs
node test/client.test.mjs
```

## 许可证

MIT
