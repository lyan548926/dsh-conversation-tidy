# Conversation Tidy

<img src="icon.svg" width="72" height="72" alt="Conversation Tidy icon">

**对话整理**：DSH 插件，整理会话标题、在会话标题栏一键总结当前对话、在对话卡片上快捷归档或删除对话，并把一个混入两个不相关话题的对话拆成两个独立对话。

> A DSH plugin that audits and regenerates conversation titles, summarizes the current conversation from its header, archives or removes conversations from their cards, and splits a conversation with unrelated topics into two conversations.

## 安装

- 在 DSH 的插件管理器中安装本仓库：`github:lyan548926/dsh-conversation-tidy`，或使用仓库地址。
- 安装后刷新 DSH 窗口；侧边栏会出现 **对话整理**，也可以输入 `/tidy`。
- 兼容 DSH `0.3.0-rc.4` 与 `0.3.0-rc.5`；`engines.dsh` 限制为 `>=0.3.0-rc.4 <0.4.0`。
- 安装会取代基础包原来的 first-prompt 标题提供者；卸载 bundle 可恢复。只禁用插件条目不会恢复，详见 [docs/DETAIL.md](docs/DETAIL.md)。

## 入口

- 会话标题栏的 **总结标题** 按钮（为当前对话总结一个简短标题）
- 对话整理页面里每张对话卡片右上角的快捷按钮：**归档**（已归档时为 **取消归档**）和 **删除**
- 侧边栏 **对话整理** 页面
- `/tidy` 斜杠命令（打开页面）
- 智能体工具 `tidy_conversations`（`list` / `inspect` / `refresh_title` / `rename` / `split`）

## 行为摘要

- 自动标题改用全部用户提问生成；手动“生成标题”和批量“优化标题”会从会话的用户提问重新生成并固定为手动标题。
- **标题栏总结**：点一下会话标题栏的 **总结标题**，为当前对话生成简短标题并立即改名；按钮会显示“总结中 / 已更新 / 重试”。只改当前会话，不调用智能体工具。
- **标题长度更协调**：重新生成标题时，会参考其他干净、未归档会话的标题长度中位数（中文按汉字数、英文按词数），让新标题和其他标题观感接近。硬上限是 10 个汉字或 6 个英文单词，超出会被裁剪。
- **快捷归档**：卡片右上角的 **归档** 调用 DSH 的工作区归档。若对话还有进行中的活动，会先弹出确认，确认后先停止这些活动再归档。归档只隐藏会话，勾选页面上的“显示已归档”后可用 **取消归档** 恢复。
- **快捷删除**：仅对没有打开的活动 agent 且不在运行的冷会话生效。点击 **删除** 后会在页面内二次确认；确认后把整个会话存储目录移到 DSH 数据目录下的本地回收站 `conversation-tidy-trash`，再从会话列表里移除。共享附件不会被删除，也不会做永久删除。运行中的对话会被拦截，仍打开的对话会提示先切换。
- 拆分在用户提问边界处进行：前半段是原生 fork，后半段是带承接稿的新对话，原对话默认归档。
- 运行中的对话不能拆分；后半段的承接稿不会逐条复制工具调用结果。
- 详细说明和限制见 [docs/DETAIL.md](docs/DETAIL.md)。

## 删除与回收站

- 删除只适用于冷会话（DSH 没有为它保留打开的活动 agent，且 `running` 为 false）。正在运行的对话、仍在其他窗口或标签页打开的对话会被拒绝；先等回合结束或切换到其他对话再试。
- 删除确认后，Host 用 `ctx.sessionPersistence.stat()` 找到会话文件，校验路径形如 `<DSH_HOME>/sessions/<工作区目录>/<sessionId>/...`，再把整个 `<sessionId>` 文件夹移动到 `<DSH_HOME>/conversation-tidy-trash/<UTC 时间戳>-<sessionId>/`，随后发出 `api-session/removed` 事件让 DSH 会话列表收起它。`DSH_HOME` 默认是 `~/.dsh`。共享附件目录 `attachments` 不移动。
- 手动恢复：把回收站里的文件夹名称改回 `<sessionId>`，并移回 `<DSH_HOME>/sessions/<原工作区目录>/<sessionId>/`，然后重新打开或刷新 DSH 窗口让它重新扫描。插件没有恢复按钮，也不会自动清空回收站。
- 如果会话尚未落盘、存储路径不符合预期或文件正被占用，删除会被拒绝并给出原因，不会尝试猜测路径。归档遇到活动时的确认只在点击 **停止并归档** 后才会带 `stopActivity: true` 重试。

## 目录

```
index.js            Host 插件：标题 provider、/api/conversation-tidy 路由（含归档/删除）、智能体工具
client.js           浏览器插件：标题栏“总结标题”按钮、带快捷归档/删除的侧边栏页面、/tidy 命令
lib/text.js         纯文本工具：标题启发式、标题长度画像、提问分段、话题切换建议、承接稿
lib/title-core.js   标题生成：通过 ctx.llm 调用模型，裁剪超长标题，并按 session/title-llm-request 记录辅助请求
lib/operations.js   Host 业务操作：列表、详情、改名、重新生成标题、归档/取消归档、删除、拆分
test/               单元测试：文本工具、列表/拆分/归档/删除操作、自动标题 provider、客户端接线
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
