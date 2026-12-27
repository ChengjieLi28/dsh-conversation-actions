# 对话操作（Conversation actions）

[English](README.md)

[![CI](https://github.com/ChengjieLi28/dsh-conversation-actions/actions/workflows/ci.yml/badge.svg)](https://github.com/ChengjieLi28/dsh-conversation-actions/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ChengjieLi28/dsh-conversation-actions)](https://github.com/ChengjieLi28/dsh-conversation-actions/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

在 DeepSeek Harness 对话里直接对消息进行操作。右键任意消息，从该处切出一个新的会话分支继续对话——Codex 式的「创建聊天分支」，以 DSH 客户端插件实现，源会话不受影响。

这是一个**消息级**插件：通过右键菜单操作对话本身的消息，不管理会话树、不改写侧栏布局；每个分支都是 DSH 的普通独立会话。

![右键消息，从该处切出新的会话分支](docs/preview.svg)

## 功能

- **从此消息分支（不含它的回答）**：右键你自己发的一条用户消息。新会话保留到这条消息为止的历史（含这条消息，不含它的助手回答），之后你可以在新会话里继续输入新消息。
- **在此轮结束后分支（含整轮回答）**：右键某轮对话里的任意消息（助手回复、工具卡片、轮次末尾）。新会话保留整轮对话（含助手的完整回答）。保留的持久前缀与递增标题与 DSH 轮次末尾内置的「在新对话中分支」按钮一致；本插件直接打开新会话，不调整它在侧栏中的位置。
- 分支是一个独立的普通会话：精确继承持久事件前缀（历史）、工作目录、工作区与智能体预设；标题自动递增（`标题 (1)`、`标题 (2)`……）；创建后立即打开。源会话照常保留/继续运行。
- 文本操作：选中文字后右键，菜单还会提供「复制选中的文本」，成功/失败都有提示。
- 安全默认：只有已完成轮次提供轮次末尾剪切；子智能体会话不可分支；菜单遵循当前用户的分支权限；带自己菜单的控件（链接、按钮、输入框、图片）保持原有行为。

## 要求

- 带标准组合的 DSH Desktop 或 Web（Chat、上下文菜单、Session Controller、Workspace）。要求 DSH 0.4 系列 `0.4.0-rc.1` 或更高（`engines.dsh: ^0.4.0-rc.1`）；已用 DSH `0.4.0-rc.1` 的 bundle 校验器、单元测试以及 0.4 源码/升级指南对照核查。DSH 0.3.x 用户可安装 0.3.0 版本，DSH 0.2.x 用户可安装 0.2.1 版本。
- 无需构建、无运行时依赖：浏览器半侧是普通 classic script，Host 半侧是空 `apply()`。

## 安装

插件可以通过 Discover 插件索引、Git 仓库、Release tarball 或本地目录方式安装。本地目录安装会把检出目录链接进 profile，**请保留该目录**——删除或移动目录会让插件失效；Git 与 tarball 安装会把包复制进 profile 的包存储，重新执行安装命令即可更新。

### 通过 Discover（插件索引）安装

DSH 的 **Discover** 页签用于浏览插件索引。本项目发布了一个 DSH 插件索引（format 1），因此可以直接在插件页里发现并安装：

1. **插件** → **实验性插件** → 打开 **自定义插件索引**；
2. 打开 **Discover** 页签 → **添加索引源**，输入：

   ```text
   https://cdn.jsdelivr.net/gh/ChengjieLi28/dsh-conversation-actions@main/index.json
   ```

3. 搜索 **对话操作（Conversation actions）**，安装列出的版本；确认框会显示安装所用的 Git 仓库与固定 commit。

索引文件是 format 1 的[插件市场索引](index.json)，每个版本都指向本仓库的某个 commit，安装不依赖 npm registry，也不需要构建。

### 从 GitHub 安装

图形界面：**插件** → **添加插件** → 安装第三方插件 → 输入 `github:ChengjieLi28/dsh-conversation-actions`。

或在终端执行（先完全退出 DSH Desktop）：

```powershell
& 'D:\DSH\resources\runtime\cli\bin\dsh.cmd' plugin --profile desktop add github:ChengjieLi28/dsh-conversation-actions
```

可用 `github:ChengjieLi28/dsh-conversation-actions#<完整 commit sha>` 固定版本。

### 从 Release tarball 安装

从 [Releases](https://github.com/ChengjieLi28/dsh-conversation-actions/releases) 下载 `dsh-conversation-actions-<版本>.tgz` 和 `SHA256SUMS.txt`（可自行校验），然后安装该文件：

图形界面：**插件** → **添加插件** → 输入下载得到的 `.tgz` 文件绝对路径。

命令行：

```powershell
& 'D:\DSH\resources\runtime\cli\bin\dsh.cmd' plugin --profile desktop add 'C:\Users\you\Downloads\dsh-conversation-actions-<版本>.tgz'
```

命令行也支持直接用 Release tarball 的 URL 作为安装参数。

### 从本地目录安装

图形界面：**插件** → **添加插件** → 输入绝对路径（例如 `D:\workspace\dsh-conversation-actions`）。

命令行：

```powershell
& 'D:\DSH\resources\runtime\cli\bin\dsh.cmd' plugin --profile desktop add 'D:\workspace\dsh-conversation-actions'
```

卸载：`plugin ... remove dsh-conversation-actions`。

### 从 0.1.0 升级

0.1.0 在本仓库里以 `dsh-session-branch` 为包名分发。改名会改变 profile 中的插件身份：先移除旧包（`plugin ... remove dsh-session-branch`），再按上面的方式安装 `dsh-conversation-actions`。

### 从 0.3.x 升级

0.4.0 声明 DSH 0.4 的运行时范围，并修复分支创建后工作区挂载失败时的本地化提示。本地目录（link）安装会在 DSH 下次重启时生效；Git 仓库或 tarball 安装请重新安装 0.4.0。DSH 0.3.x 继续使用 0.3.0 版本，DSH 0.2.x 继续使用 0.2.1 版本（插件索引里仍然保留）。

### npm

未发布。本插件不依赖 npm 账号：用 Git 仓库或 Release tarball 安装即可。`dsh-conversation-actions` 这个包名目前未被占用，如果以后要发布到 npm 可以直接使用。

## 使用

1. 在对话历史中找到要分叉的位置。
2. 右键该消息：
   - 你自己的提示词 → 「从此消息分支（不含它的回答）」或「在此轮结束后分支（含整轮回答）」；
   - 助手回复 / 工具卡片 / 轮次末尾 → 「在此轮结束后分支（含整轮回答）」。
3. 新会话自动打开，在其中继续提问即可；原对话保留在侧栏，不受影响。

| 菜单项 | 剪切点 | 分支保留的内容 |
| --- | --- | --- |
| 从此消息分支（不含它的回答） | 被点击的 `user/message` 事件（含） | 到该消息为止的历史；丢弃它的助手回答 |
| 在此轮结束后分支（含整轮回答） | 所属的 `turn/end` 事件（含） | 整轮已完成的对话 |

说明：

- 正在生成的轮次只能从其中的用户消息分支；其轮次末尾分支会显示为不可用并说明原因。
- 分支与源会话是两个独立会话：DSH 不记录父链接（与当前 DSH 普通 fork 一致），唯一可见关系是递增后的标题。
- 从用户消息分支时，该消息所在轮次以 `forked` 原因收口，你的下一条消息开启新轮次。
- 模型的推理强度不属于 fork 前缀：Host 只用 provider/model 创建子会话，分支的首次请求可能使用适配器默认强度。若需要，可在分支里重新选择模型/推理强度。

## 限制

- 仅在 Chat 对话视图内生效（轨迹等其他视图、侧栏、输入框不响应）。
- 在符合条件的消息行上，右键会打开本插件的菜单，替换浏览器原生菜单；链接、按钮、输入框、可编辑区域和图片保留它们自己的菜单。
- 仅支持鼠标/触控板右键；键盘用户仍可使用 DSH 轮次末尾内置的分支按钮。
- 子智能体会话（例如右侧栏里打开的子代理对话）不支持分支。
- 浏览器半侧通过 Chat 现有的 DOM 锚点（`data-conversation-session`、`data-chat-flow`、`data-chat-node-key`）定位被点击的行，并从公开的 Chat 快照读取该行的持久事件序号。未来 DSH 若重命名这些锚点，需要调整 [`client.js`](client.js) 中的选择器常量。

## 实现方式

- **Host 半侧**（[`index.js`](index.js)）刻意留空：创建分支复用 Session Controller 现有远程接口。
- **浏览器半侧**（[`client.js`](client.js)）是无需构建的 classic script，通过 `window.__ModuleLoader__.load({ id, factory })` 加载。它监听消息行上的 `contextmenu`，向 DSH 共享上下文菜单（`ctx.contextMenus`）注册一个私有的 `chatBranch` 目标族，通过 `ctx.locale` 提供中英文案，用 `ctx.sessions.fork({ sessionId, atSeq, increaseTitle: true })` 创建分支，并调用 `ctx.uiWorkspace.openSession(childId)` 打开子会话。
- 失败反馈已本地化：源会话需要格式升级、剪切点不可用、无权限、工作区挂载失败、创建后打开失败；创建成功但标题重命名失败时仍会打开已创建的分支。

## 开发

测试需要 Node.js 24+；插件本身无需构建。

```sh
node --check index.js
node --check client.js
node test/plugin.test.cjs
```

单元测试用假 DOM 与假客户端上下文加载浏览器产物，覆盖右键手势、两种剪切点、菜单动作、fork 参数、导航、权限/禁用状态、失败反馈与监听器清理。

安装前只读校验额外需要本机 DSH 安装（会从打包应用里导入 DSH 自己的 bundle/patch/detail 库）。用 DSH Desktop 的 Electron-as-Node 运行，例如 Windows：

```powershell
$env:DSH_DESKTOP_NODE_EXECUTABLE = $env:DSH_NODE_EXECUTABLE
& 'D:\DSH\resources\runtime\bin\node.cmd' scripts\validate-bundle.mjs .
```

CI 在 Node 24 上运行语法检查与单元测试（[workflow](.github/workflows/ci.yml)）。

### 发布

更新 `package.json` 的 `version` 与 `CHANGELOG.md` 顶部，提交并推送 `main`，再推一个匹配的 tag（tag 必须是 `v` 加该确切版本号，例如 `v0.4.0`）：

```sh
git push origin main
git tag v<version>
git push origin v<version>
```

[Release workflow](.github/workflows/release.yml) 会校验 tag 与 `package.json` 一致、运行测试、打包 `dsh-conversation-actions-<版本>.tgz`、生成 `SHA256SUMS.txt`，并把两个文件发布到 GitHub Release；随后会把新版本（固定 commit）写入 `main` 分支的 [`index.json`](index.json)（`engines.dsh` 与插件文案取自 tag 指向的提交），并刷新 jsDelivr 缓存，因此 Discover 会在发布后不久列出该版本。全程不需要 npm 账号。

## 兼容性

面向 DSH `0.4.0-rc.1` 并声明 `engines.dsh: ^0.4.0-rc.1`：DSH 会在 0.4 系列之外的版本拒绝加载，而不是盲目运行。DSH `0.4.0-rc.1` 的 bundle 校验器接受本包、单元测试通过，并已对照 0.3.0-rc.1 → 0.4.0-rc.1 的升级指南与 0.4 源码。升级指南没有改动本插件使用的表面：Chat 的 DOM 锚点（`data-conversation-session`、`data-chat-flow`、`data-chat-node-key`）、上下文菜单服务、本插件调用的 Client `ctx.sessions.fork` 选项（`sessionId`、`atSeq`、`increaseTitle`、`onCreated`；`session.fork` Remote 自身接受 `sessionId`、`atSeq` 与可选的 `allowMigration`）、locale 服务、`uiWorkspace.openSession`、`remoteAccess.source` 以及 Conversation/Chat 快照均未变化。`ChatSnapshot.legacy` 被移除但本插件从未使用；`session.fork` 去掉了 `origin` 选项但本插件从未发送；新的“只按已存储事件剪切”规则与内置 Chat 分支按钮一致（本插件会把 `session/fork-unavailable` 显示为本地化提示）。因此 DSH 0.4 除版本范围外不需要其他兼容性改动；工作区挂载提示修复只是让失败反馈与 0.4 Client 封装的行为一致。真实的浏览器/分支验证仍需将 DSH 重启到 0.4.0-rc.1 后（本地 link 包在启动时加载）才能完成，建议重启后右键实测一次；浏览器半侧仍依赖这些 Chat DOM 锚点与公开客户端服务，升级风险见[限制](#限制)。

## 许可证

MIT，见 [LICENSE](LICENSE)。
