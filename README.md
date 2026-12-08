# Pi Config

一套用于 [Pi](https://github.com/badlogic/pi-mono) 的个人配置：提供自定义扩展、主题、Agent、Skill 和 Prompt，并以 Bun 管理开发与测试。

> 配置默认假定仓库位于 `~/bin/pi-config`：Pi 的 `settings.json` 用这个路径把 `extensions/` 活加载进来，而那份文件由 [`jwu/dotfiles`](https://github.com/jwu/dotfiles) 的 chezmoi 源渲染。若放在其他位置，请改那边的 `create_settings.json.tmpl`。

## 特性

| 功能 | 内容 |
| --- | --- |
| 基础设置 | One Dark 主题、安静启动、Python 经由 `uv run` 转发，以及常用 package/tool 配置。 |
| System Prompt 追加 | `APPEND_SYSTEM.md` 会追加到 system prompt，例如约束 thinking 语言。已迁至 `dotfiles` 仓库。 |
| 按键绑定 | `keybindings.json` 将剪贴板粘贴映射到 `Ctrl+Shift+V`，并将全屏模式的历史搜索改为 `Ctrl+F`。已迁至 `dotfiles` 仓库。 |
| 当前会话 Agent | [`custom-agent`](extensions/custom-agent.ts) 让 `pi --agent <name>` 在当前 session 加载 Markdown Agent，支持工具白名单、模型、思考等级、Skill 与 system prompt 模式。 |
| 自调思考等级 | [`thk-lv`](extensions/thk-lv.ts) 注册 `thk_lv` 工具，让 Agent 在会话中查看（`get`）或调整（`set`）自己的思考等级，新等级从下一次模型请求起生效。工具默认不启用，需在 Agent 的 `tools` 中列出；由 `pi --agent`、`subagent` 和 `hc_subagent` 启动的会话均受当前角色的 `thinkingLevels` 限制。 |
| System Prompt 调试 | [`debug-system-prompt`](extensions/debug-system-prompt.ts) 会在外部编辑器中只读预览当前 session 的最终 system prompt。 |
| 模糊文件补全 | [`fuzzy-at`](extensions/fuzzy-at.ts) 为 `@` 文件引用提供跨路径的 fuzzy 匹配、命中高亮与长路径折叠。 |
| Herdr 会话分屏 | [`herdr-split`](extensions/herdr-split.ts) 在 Herdr 中通过 `/split` 与 `/vsplit` 打开分屏，并在其中 fork 当前 session。 |
| 搜索结果增强 | [`grep-highlight`](extensions/grep-highlight.ts) 优化 `grep` 调用和搜索结果的 TUI 渲染。 |
| 工具调用守卫 | [`tool-call-guard`](extensions/tool-call-guard.ts) 在 `tool_call` 拦下 bash 里的 `grep`（`git grep` 与 `rg` 放行），提示改用 grep 工具或 rg；防的是裸 `grep -r` 递归扫 `target/`。 |
| 文件阅读增强 | [`read`](extensions/read.ts) 优化 `read` 调用、代码高亮和折叠状态下的文件预览。 |
| 终端状态反馈 | [`terminal-signals`](extensions/terminal-signals.ts) 在 Agent 工作期间发送终端进度信号，并更新终端标签动画。 |
| 剪贴板回传 | [`clipboard-osc52`](extensions/clipboard-osc52.ts) 让 pi 的复制在交互式终端里额外走 OSC 52，把内容送到客户端所在机器的剪贴板，而不是只写远端剪贴板。 |
| 工作流资源 | 内置提交 Prompt、编码与 Neovim Skill，以及多种可复用 Agent。 |

## 前置条件

- 已安装并完成基本配置的 Pi。
- [Bun](https://bun.sh/)（用于安装依赖和运行检查）。
- 建议安装 `fd` 或 `ripgrep`，以获得更快的 `@` 文件补全；未安装时会自动回退至 `find`。
- 仅 [`herdr-split`](extensions/herdr-split.ts) 需要 Herdr（`herdr-app` 在 PATH 上，且 Pi 运行在 Herdr 的 pane 里）；其他配置不依赖它。

## 安装与同步

本仓库现在只管一件事：**扩展工程本身**。

配置全部迁到了 [`jwu/dotfiles`](https://github.com/jwu/dotfiles) 的 chezmoi 源：
`agents/`、`prompts/`、`skills/`、`themes/`、`keybindings.json`、`APPEND_SYSTEM.md` 由
`chezmoi apply` 同步到 `~/.pi/agent/`；`settings.json` 与 `mcp.json` 是 `create_` 目标，只在目标
不存在时初始化一次，之后 Pi 自己回写的内容不会再被覆盖。**不要再从这个仓库复制任何配置**：
两边都以为自己拥有同一批文件。

`extensions/` 也不需要复制：`settings.json` 的 `extensions` 字段把它 live 加载进 Pi。npm 插件
同样不需要手动装：Pi 首次启动时会按 `settings.json` 的 `packages` 自行安装。

### 通过 npm 安装扩展

```bash
pi install npm:@johnnywu/pi-config
```

npm 包会加载 `extensions/`。如果已经通过 Pi 设置加载本地 checkout 的同一组扩展，请在两种安装方式中选一种。

### 克隆与安装依赖

```bash
# 固定到模板渲染出的位置
mkdir -p ~/bin
git clone git@github.com:jwu/pi-config.git ~/bin/pi-config
cd ~/bin/pi-config

# 安装开发依赖（扩展的 typecheck 与测试）
bun install
```

本仓库**不再部署任何文件**，也没有部署脚本：dotfiles 那边渲染出的 `extensions` 用绝对路径
指向 `~/bin/pi-config/extensions`，所以仓库待在 `~/bin/pi-config` 就行。部署配置请去 dotfiles
仓库跑 `chezmoi apply`。

`settings.json` 与 `mcp.json` 由 dotfiles 的 `create_` 目标初始化，所以源里那份是**新机器的
初始值**：`packages` 用 npm 包名，Unix 与 Windows 的 `extensions` 路径各按平台渲染。落地之后
它们归 Pi 管，要改 `packages` 或 MCP server 得手工同步回 dotfiles 源，否则下次装机又是旧值。

`extensions-settings/` 留在仓库里**只是参考模板**（想知道插件设置有哪些时对照用），不部署。

### 更新

```bash
cd ~/bin/pi-config
git pull
bun install     # 仅在依赖有变化时需要
```

配置文件的更新走 dotfiles：`chezmoi apply`。随后在 Pi 内执行 `/reload`。`extensions/` 由
`settings.json` 指向仓库目录，是即时加载的，修改扩展本身不需要重新部署。`settings.json` 与
`mcp.json` 是 `create_` 目标，`apply` 不会碰盘上已有的那两份——**改源不等于改本机**，要手工同步。

### 启用可选扩展

[`extensions-optional/auto-format.ts`](extensions-optional/auto-format.ts) 会在 `edit` 或 `write` 成功修改 TypeScript 文件后调用 Prettier。默认未启用；如需启用，将其目录加入 `~/.pi/agent/settings.json` 的 `extensions`：

```json
{
  "extensions": [
    "~/bin/pi-config/extensions",
    "~/bin/pi-config/extensions-optional"
  ]
}
```

保留原有 `settings.json` 的其他字段；不要直接用此片段覆盖整个文件。

### 按键绑定

`keybindings.json`（现在由 dotfiles 仓库部署到 `~/.pi/agent/`）包含两项：

| 键 | 动作 | 说明 |
| --- | --- | --- |
| `Ctrl+Shift+V` | `app.clipboard.pasteImage` | 粘贴剪贴板图片（无图片时回退为文本）。需要终端**不要**自己消费这个组合键，否则按键到不了 Pi：Ghostty 默认把它绑为 `paste_from_clipboard`，需在 dotfiles 仓库 `configs` 的 `linux/.config/ghostty/config.ghostty` 中加上 `keybind = ctrl+shift+v=unbind`。 |
| `Ctrl+F` | `tui.altScreen.search` | 全屏模式下打开历史记录搜索。 |

`Ctrl+F` 的注意点：进入全屏后，视口输入处理在编辑器之前拦截该按键，因此 `tui.editor.cursorRight` 默认的 `Ctrl+F`（向右移光标）在全屏模式下会被搜索覆盖，可用方向键 `→` 代替。Ghostty 的 `ctrl+shift+f`（终端原生搜索）不受影响。

修改后终端重载配置，并在 Pi 内执行 `/reload` 生效。

## 使用

### 自定义 Agent

Agent 定义现在由 dotfiles 仓库部署到 `~/.pi/agent/agents/`。例如：

```bash
pi --agent coder
pi --agent scout
```

`coder` 是高思考等级的编码 Agent；`scout` 用于只读侦察。`debug-*` Agent 用于验证 system prompt 与 Skill 注入。Agent frontmatter 支持 `tools`、`models`、`thinking`、`thinkingLevels`、`skills`、`allowedAgents`、`systemPrompt` 等字段；完整规则见 [`docs/custom-agent.md`](docs/custom-agent.md)。

### 调试 System Prompt

在 Agent 会话中执行以下命令，可在外部编辑器中只读预览最终 system prompt：

```text
/debug-system-prompt
```

该命令会应用 `custom-agent` 的最终 prompt 注入结果，适合检查 `append`、`replace` 与 `replace-all` 模式，以及 Skill、工具和可用子 Agent 是否符合预期。请先设置 `$VISUAL` 或 `$EDITOR`；非交互模式不能使用此命令。

### `@` 模糊文件补全

在输入框中输入 `@` 加查询即可搜索项目文件。查询按子序列匹配完整路径：

```text
@mpafbar  →  my/path/foobar.md
@foobar/  →  path/to/foobar/
```

匹配项会使用当前主题的 accent 色高亮；含空格的路径会自动以引号形式补全。实现细节和限制见 [`docs/fuzzy-at.md`](docs/fuzzy-at.md)。

### read、grep 阅读增强

[`read`](extensions/read.ts) 和 [`grep-highlight`](extensions/grep-highlight.ts) 会自动接管 Pi 同名工具的 TUI 渲染，无需额外命令：

- `read`：保留代码语法高亮；在折叠状态下压缩显示文档、资源文件与 Skill 的内容，并为普通文件保留简短预览。
- `grep`：以路径、行号和匹配内容的不同颜色展示结果；折叠时默认显示前 15 行，并提示可展开查看余下输出和截断信息。

它们不改变工具的读取或搜索语义。`grep` 仅在 Pi 中启用该工具时生效；dotfiles 的 `create_settings.json.tmpl` 已将其加入工具列表。

### 终端状态信号

[`terminal-signals`](extensions/terminal-signals.ts) 自动在 Agent 开始工作时向终端发送进度信号，并在结束时清除进度、标记命令完成：

- 运行期间，终端标签显示 spinner 与当前工作目录。
- 空闲时，标签恢复为 `π - <目录名>`。
- 在 ssh 会话里（`SSH_CONNECTION` / `SSH_TTY` 存在），标签前面会加 `🖥(<远端本机IP>) `，
  这样远程运行的 Pi 不会把本地 shell 设的 ssh 标记盖掉。IP 取 `SSH_CONNECTION` 的第 3 段
  （sshd 自己的地址）；只有 `SSH_TTY` 时回退为主机名。
- 支持 OSC 进度信号的终端（如 Ghostty、WezTerm、iTerm2、Kitty、Windows Terminal 和 VS Code Terminal）会显示相应进度；不支持的终端会忽略这些信号，不影响使用。

### Herdr 分屏

在已保存 session 的 Pi 中使用：

```text
/split   # 在下方创建分屏
/vsplit  # 在右侧创建分屏
```

新分屏在当前 Pi 所在 pane 旁打开，用 `pi --fork <当前 session>` 启动：复制出一个新 ID 的独立
session，原 session 不变，两个进程各写各的文件。需要从更早的节点分叉时，在新分屏里用 `/tree`
回溯。Pi 退出后分屏留在登录 shell。session 还没有消息（文件尚未落盘）时拒绝分屏。

旧的 Ghostty 版本（AppleScript，`pi --session` 让两个进程共享同一个 session 文件）已移到
[`deprecated/ghostty-split.ts`](deprecated/ghostty-split.ts)。

### 提交 Prompt

使用 `/commit` 分析并按逻辑批次提交当前改动：

```text
/commit        # 展示方案后直接提交
/commit --ask  # 展示方案后等待确认
```

详细提交规则位于 dotfiles 仓库的 `dot_pi/agent/prompts/commit.md`（部署后为
`~/.pi/agent/prompts/commit.md`）。

## 目录说明

```text
.
├── docs/                   # 扩展设计与使用说明
├── extensions/             # 默认启用的本地 Pi 扩展（live 加载，不复制）
├── extensions-optional/    # 按需启用的扩展
├── extensions-settings/    # package 扩展的全局配置——仅作参考模板，不部署
├── tests/                  # 扩展单元测试
└── deprecated/             # 已废弃的扩展，仅作保留
```

已迁往 [`jwu/dotfiles`](https://github.com/jwu/dotfiles) 的 chezmoi 源（部署到 `~/.pi/agent/`）：
`agents/`、`prompts/`、`skills/`、`themes/`、`keybindings.json`、`APPEND_SYSTEM.md`，以及作为
`create_` 目标的 `settings.json` 与 `mcp.json`。

## 本地开发

```bash
bun run format:check  # 检查扩展格式
bun run typecheck     # TypeScript 类型检查
bun test              # 运行全部测试
bun run lint          # 依次运行格式、类型和测试检查
```

修改扩展后可在 Pi 中执行 `/reload`，无需重启会话。提交前建议运行 `bun run lint`。

## 相关文档

- [`docs/custom-agent.md`](docs/custom-agent.md) — `custom-agent` 的 frontmatter、Skill 解析与 system prompt 注入模型。
- [`docs/fuzzy-at.md`](docs/fuzzy-at.md) — `@` fuzzy 补全的匹配、排序、展示和测试说明。
- [`docs/snacks-fuzzy-search.md`](docs/snacks-fuzzy-search.md) — Snacks.nvim fuzzy 搜索实现的调研笔记。
- `dot_pi/agent/skills/coding-guidelines/SKILL.md`（dotfiles 仓库）— 面向编码、审查与重构的行为指南。
