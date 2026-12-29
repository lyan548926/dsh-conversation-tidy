# Conversation Tidy

<img src="icon.svg" width="72" height="72" alt="Conversation Tidy icon">

**对话整理**：DSH 插件，整理会话标题、在会话标题栏一键总结当前对话，并把一个混入两个不相关话题的对话拆成两个独立对话。

> A DSH plugin that audits and regenerates conversation titles and splits a conversation with unrelated topics into two conversations.

## 安装

- 在 DSH 的插件管理器中安装本仓库：`github:lyan548926/dsh-conversation-tidy`，或使用仓库地址。
- 安装后刷新 DSH 窗口；侧边栏会出现 **对话整理**，也可以输入 `/tidy`。
- 兼容 DSH `0.3.0-rc.4` 与 `0.3.0-rc.5`；`engines.dsh` 限制为 `>=0.3.0-rc.4 <0.4.0`。
- 安装会取代基础包原来的 first-prompt 标题提供者；卸载 bundle 可恢复。只禁用插件条目不会恢复，详见 [docs/DETAIL.md](docs/DETAIL.md)。

## 入口

- 会话标题栏的 **总结标题** 按钮（为当前对话总结一个简短标题）
- 侧边栏 **对话整理** 页面
- `/tidy` 斜杠命令（打开页面）
- 智能体工具 `tidy_conversations`（`list` / `inspect` / `refresh_title` / `rename` / `split`）

## 行为摘要

- 自动标题改用全部用户提问生成；手动“生成标题”和批量“优化标题”会从会话的用户提问重新生成并固定为手动标题。
- **标题栏总结**：点一下会话标题栏的 **总结标题**，为当前对话生成简短标题并立即改名；按钮会显示“总结中 / 已更新 / 重试”。只改当前会话，不调用智能体工具。
- **标题长度更协调**：重新生成标题时，会参考其他干净、未归档会话的标题长度中位数（中文按汉字数、英文按词数），让新标题和其他标题观感接近。硬上限是 10 个汉字或 6 个英文单词，超出会被裁剪。
- 拆分在用户提问边界处进行：前半段是原生 fork，后半段是带承接稿的新对话，原对话默认归档。
- 运行中的对话不能拆分；后半段的承接稿不会逐条复制工具调用结果。
- 详细说明和限制见 [docs/DETAIL.md](docs/DETAIL.md)。

## 目录

```
index.js            Host 插件：标题 provider、/api/conversation-tidy 路由、智能体工具
client.js           浏览器插件：标题栏“总结标题”按钮、侧边栏页面、/tidy 命令
lib/text.js         纯文本工具：标题启发式、标题长度画像、提问分段、话题切换建议、承接稿
lib/title-core.js   标题生成：通过 ctx.llm 调用模型，裁剪超长标题，并按 session/title-llm-request 记录辅助请求
lib/operations.js   Host 业务操作：列表、详情、改名、重新生成标题、拆分
test/               单元测试：文本工具、列表/拆分操作、自动标题 provider、客户端接线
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
