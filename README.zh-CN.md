# Pipyard

**把正在运行的 Claude Code 会话和 Codex 对话放进一个像素小村庄。** 看一眼谁在忙，谁在等你拍板。想问进度时，点名几位小伙伴就行。

[逛逛演示村庄](https://phy041.github.io/pipyard-agents/) · [English](README.md) · [参与开发](CONTRIBUTING.md) · [MIT 许可](LICENSE)

[![Pipyard 的像素村庄与示例成员名单](.github/media/roll-call.gif)](https://phy041.github.io/pipyard-agents/)

> 帮我问问负责前端和文案的两个 Claude，还有做审核的 Codex。离发布还差什么？每人回一句就好，先别改东西。

装好技能后，可以在对话里直接这么说。每个小伙伴都在自己的上下文里回答。也可以直接从看板或命令行发送问题。

## 先逛一圈

点击“全村点名”，看八位村民送来进度纸条。[打开接入指南](https://phy041.github.io/pipyard-agents/guide.html#zh)。

[在线演示](https://phy041.github.io/pipyard-agents/)使用虚构数据。想在本机运行，准备好 Python 3.10 或更高版本和浏览器即可。看板无需安装第三方 Python 包，也无需前端构建。

```sh
git clone https://github.com/PHY041/pipyard-agents.git
cd pipyard-agents
python3 pipyard.py serve --open
```

一次选一种模式。切换前用 Ctrl+C 停止当前服务。

| 命令 | 用途 |
| --- | --- |
| `python3 pipyard.py serve --open` | 体验示例村庄 |
| `python3 pipyard.py serve --live --open` | 只读查看本机的真实会话 |
| `python3 pipyard.py serve --live --send --open` | 在真实看板里开启消息发送 |

## 接入自己的小伙伴

按需选择，先安装并配置好相应的客户端。

| 会话 | 支持范围 |
| --- | --- |
| macOS 上 iTerm2 里的 Claude Code | 识别已运行的 CLI 会话。发送前检查进程、终端窗格和输入框。macOS 可能会提示允许自动化控制 iTerm2。 |
| macOS 或 Linux 上其他终端里的 Claude Code | 支持向符合条件的 tmux 窗格发消息。苹果终端、VS Code 等可识别会话支持只读查看。 |
| Codex | 手动登记希望接收消息的对话。按完整 UUID 投递，再单独核对回复。 |
| macOS、Linux 或 Windows 上的其他 CLI | 通过[本地 worker](docs/WORKERS.md) 注册受信任的命令，例如 Gemini CLI。每条消息启动一个新进程。 |

**按需安装技能。** 运行 `python3 pipyard.py install`，同时为 Claude Code 和 Codex 安装技能。Claude 联系其他 Claude 时优先使用[原生跨会话消息](https://code.claude.com/docs/en/cross-session-messaging)。对方的权限设置可能会暂缓或拒收消息。

**登记 Codex 对话。** 可以让目标 Codex 对话自己执行 `python3 pipyard.py bind`，也可以在本机终端按下面的方式逐条操作。请把示例中大写的占位符换成上一条命令返回的实际值。

```sh
python3 pipyard.py discover
python3 pipyard.py bind FULL_UUID '我的 Codex'
python3 pipyard.py list
```

要取消登记，运行 `python3 pipyard.py unbind FULL_UUID`。

## 一次问几位小伙伴

从 `list` 结果中复制完整 UUID。每次可以选 1 到 6 个收件人，正文限单行，最多 500 个字符。每位收件人的结果单独核对。

```sh
printf '%s\n' '请根据已有信息说说目前最大的发布障碍。只回复，不执行任何操作。' |
  python3 pipyard.py send CLAUDE_UUID CODEX_UUID
```

还没收到回复时，保留对应的回执，用下面的命令续查，避免重复发送。

```sh
python3 pipyard.py wait FULL_UUID RECEIPT
```

## 常见问题

**Codex 对话关闭了，消息会自动唤醒它吗？** Pipyard 调用 [`codex queue`](https://developers.openai.com/codex/cli/reference#codex-queue) 时不带 `--resume`。回执只说明消息已入队，有时需要打开原对话才会处理。查询回复时，Pipyard 通过标准输入输出只读访问 [Codex app server](https://developers.openai.com/codex/app-server)。

**为什么有时没法发给 Claude？** 对方正在忙、输入框里有草稿或建议、出现弹窗，或者终端布局无法识别，都可能使发送暂停。重试前请先看看原窗格里是否已有待发送文字。[iTerm2 已把 AppleScript 接口标为弃用](https://iterm2.com/documentation-scripting.html)，升级终端后可能出现兼容性变化。

**哪些内容需要保密？** 真实看板请留在本机使用。会话名、截图、回执和回复可能包含隐私。消息可能进入本地历史记录，发送给对方配置的模型服务商，消耗额度或触发工具。不要发送密钥，只给每个助手必要的权限。建议从只读模式开始。

本机链接含访问凭证，请勿分享。持有链接的本机用户可以查看会话信息，点击读取最近的 Claude 回复。Codex 工作状态按已登记线程的本地事件估算，无法判断时显示“已连接”。
