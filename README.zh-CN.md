# Pipyard

**把正在运行的 Claude Code 会话和 Codex 对话放进像素村庄或牛马农场。** 看一眼谁在忙，谁在等你拍板。想问进度时，点名几位小伙伴就行。

[逛逛演示村庄](https://phy041.github.io/pipyard-agents/) · [看看牛马农场](https://phy041.github.io/pipyard-agents/#farm-zh) · [在本机试试](https://phy041.github.io/pipyard-agents/#practice-zh) · [制作明信片](https://phy041.github.io/pipyard-agents/#card/zh/8/night) · [English](README.md) · [参与开发](CONTRIBUTING.md) · [MIT 许可](LICENSE)

[![Pipyard 的像素村庄与示例成员名单](.github/media/roll-call.gif)](https://phy041.github.io/pipyard-agents/)

> 帮我问问负责前端和文案的两个 Claude，还有做审核的 Codex。离发布还差什么？每人回一句就好，先别改东西。

装好技能后，可以在对话里直接这么说。每个小伙伴都在自己的上下文里回答。也可以直接从看板或命令行发送问题。

[让 Claude Code 和 Codex 开两轮小组讨论](https://phy041.github.io/pipyard-agents/#discuss/zh)。发出第一轮问题，点 **引用 Nori**，核对预览后再发第二轮。分工就清楚了，Nori 补指南，Pico 测快捷键，Peach 等测试结果再发通知。演示使用预设回复，无需账号，不调用模型。

在分工下方点 **用两个本机助手练习收发**，可以查看操作步骤，试着在自己电脑上的两个 Python 程序之间传递回信。

[怎么同时问 Claude Code 和 Codex 的进度？](https://phy041.github.io/pipyard-agents/roll-call.html#zh) 看看只有一位助手回信时，怎么查收另一份答复。

## 离线寄出第一张纸条

[帮 Bean 给小桥选色](https://phy041.github.io/pipyard-agents/#bridge/zh)。选珊瑚色或薄荷绿，看纸条飞过小岛、小桥换色，Bean 从“等你”变回“空闲”。点 **换色或分享**，还能[带一张明信片回家](#带一张村庄明信片回家)。手机上也能玩，无需安装或登录。

想实际收发消息，就用**练习模式**，给本机的两个 Python 小助手寄一张纸条。只需 Python 3.10 或更高版本。练习全程离线，不扫描终端会话，无需账号或第三方依赖，也不消耗 AI 额度。

[下载 ZIP 压缩包](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip)，解压后在包含 `pipyard.py` 的文件夹打开终端。也可以用 Git，依次运行 `git clone https://github.com/PHY041/pipyard-agents.git` 和 `cd pipyard-agents`。

**只用终端。** 运行 `python3 pipyard.py ask --practice`（Windows 用 `py -3 pipyard.py ask --practice`）。Echo 会回复 `Hello, village!`，Tally 会回复 `Characters: 15`。命令以 JSON 输出两份结果，退出时清理临时信箱。也可以通过管道传入自己写的一行文字。

**在 macOS 或 Linux 打开像素看板**

```sh
python3 pipyard.py serve --practice --open
```

**在 Windows 打开像素看板**

```powershell
py -3 pipyard.py serve --practice --open
```

点击**一起试试**，把预填的示例改成 `你好🌱`，再点**发送**。**Echo** 会回信 `你好🌱`，**Tally** 会回信 `Characters: 3`。Tally 去掉首尾空白后，按 Unicode 码点计数。

**把 Tally 的回信传给 Echo。** 收到两份回信后，在信箱核对计数，点**把字数发给 Echo**。这一步只发 `Characters: 3`。Pipyard 收到 Echo 的新回信后，会和 Tally 的原始计数核对。换一句更长的话再试，就能看见数字变化。两位助手都是本机 Python 程序，每次转发都由你点击。

**接下来看自己的助手。** 在练习信箱里展开**只读查看我的助手**。想看到还没登记的 Codex 对话，可以勾选**查找活跃的 Codex 会话**。复制命令后，在原终端按 Ctrl+C 停止练习、清理临时信箱，再粘贴运行。复制本身不会启动看板。

### 选择模式

一次运行一种模式。Windows 用户可把下面的 `python3` 换成 `py -3`。接入真实会话前，可以先看[接入指南](https://phy041.github.io/pipyard-agents/guide.html#zh)。

| 命令 | 用途 |
| --- | --- |
| `python3 pipyard.py serve --open` | 在本机逛逛虚构的演示村庄 |
| `python3 pipyard.py serve --practice --open` | 与 Echo 和 Tally 离线收发纸条 |
| `python3 pipyard.py serve --live --open` | 只读查看本机的真实会话 |
| `python3 pipyard.py serve --live --active-codex --open` | 只读启动，Codex 只显示工作中和近期活跃的会话，保留其他平台 |
| `python3 pipyard.py serve --live --recent-codex --open` | 查看最近的 Codex 对话，包括未登记的会话 |
| `python3 pipyard.py serve --live --send --open` | 给自己的助手发消息 |

### 今天谁在敲键盘，谁在吃草？

在地图右上角切换**村庄**和**农场**。小牛小马忙时敲键盘，空闲时嚼草，等你拍板时顶着感叹号。点角色查看任务，点路中间的红邮筒查信。切换时保留当前选择、筛选、小队和信箱，切换本身不会发信。浏览器可以记住场景偏好，刷新后纸条和小队仍会清空。

[逛牛马农场](https://phy041.github.io/pipyard-agents/#farm-zh) · [看晚霞下的农场明信片](https://phy041.github.io/pipyard-agents/#farm-card/zh/1/sunset/mint)

[![农场中的示例助手，忙着打字的小牛和悠闲吃草的小马](.github/media/farm-zh.png)](https://phy041.github.io/pipyard-agents/#farm-zh)

### 置顶常用小队

在[演示村庄](https://phy041.github.io/pipyard-agents/)点 **发布小队** 旁的 **小组讨论**，就能体验预设对话。发出第一轮后，点 **继续讨论** 回到原来的对话。点小队名称可以核对成员或另写纸条。

想自己组队，点 **多选**，选 2–6 位成员，点 **置顶这支小队**，起名后点 **置顶小队**。下次点开小队，核对成员，再点 **写张纸条**。每次都从空白纸条开始，点 **发送** 才会寄出。

**同时跟进几个小组？** 真实看板会分开显示每队当前可投递人数和各轮回信进度。即使显示「2/2 可投递」，仍可能有「1 份待查」。点 **继续讨论** 就能看还差谁的回信。打开讨论不会自动发信或查收。

**问题写到一半要切换小队？** 真实看板会在当前标签页为每组暂存一个未发问题。点 **草稿 → 恢复问题** 只取回你写的文字。引用需要重新选择，发送前请核对预览。重新输入会覆盖草稿。点 **丢弃草稿**、提交本轮、取消置顶或刷新页面都会清除草稿。

**为什么有些成员没有勾选框？** 在真实看板多选时，点成员旁的状态就能看原因。点 **未登记** 可查看 Codex 会话的完整编号。扫描成功后，核对编号再手动运行登记命令。查看提示会保留已选成员，不会发信。已登记的 Codex 工作时仍可接收排队消息，Claude Code 则需要在支持的窗格内空闲待命。

置顶只保留在当前页面，取消置顶或刷新页面就会清除。真实看板需用 `--live --send` 启动。投递前会逐一核对完整 ID、来源、名称和可用状态。成员缺失、ID 冲突、身份变化或不可用时会拦下整队，不会改投同名成员。投递开始后仍可能只有部分成员收到。

### 主持 Claude Code 和 Codex 的小组讨论

**正在用只读看板？** 点 **本机只读 → 准备小组讨论 → 查看候选成员**，预计可选的成员排在最前面。可以按名称、平台或编号搜索。展开未登记的 Codex 会话可查看登记命令。查看名单不会登记会话或发信。

点 **返回组队设置** 查看重启命令。命令会保留 Codex 的查找范围和精简开关，新页面会清空搜索、平台和状态筛选。复制命令不会启用发信。确定要发信时，再在 Pipyard 目录运行。请保管好新链接，消息可能触发工具或产生费用。

点开置顶小队，选 **小组讨论**，核对成员和问题预览后发送第一轮。回信会显示在该队的讨论里。下一轮由你决定把上轮哪些内容发给全组。

- **引用整条** 会带上该成员的整条回信。
- **只引用一段** 可以从回信中选一段连续原文。比如只选「指南里还少两个快捷键」，跳过后面的内部链接，确认后再问谁能帮忙测试。打开选段窗口就会取消该条回信的全文勾选，退出也不会自动恢复。

引用用席位编号标记，节选另标为 `excerpt`。换行和连续空白会合并成一个空格。发送前请核对全文，检查是否遗漏关键语境或带上了隐私信息。

**那一轮分享了什么？** 问题下方会标明引用了谁的整条回信、谁的节选。展开 **查看本轮原文**，可以核对当时提交的全文和提示语。后来才收到的回信不会补进之前的消息。是否送达要看各成员的状态。

**还差谁的回信？** 即使第二轮全员回复，第一轮缺的回信也会按轮次、席位和平台列在讨论下方。点 **查收回复** 可以单独查一份，有两份以上可查时点 **查收未回信** 一起查。两种操作都只查原回执，不会重发。看到 **核对原会话** 时，先回原对话查看，避免重复发送。

每轮由你点击发送，成员分别回复，不自动互传。问题、引用和提示语合计最多 500 个字符。关闭讨论后点同一个置顶小队可以继续，取消置顶或刷新页面会清空本页讨论，已送达的内容仍可能留在对方记录里。

### 大家手上的计划一致吗？

在演示村庄依次点 **发布小队 → 写张纸条 → 核对计划有没有冲突 → 发送**。三位成员都回了信，其中一位指出还有工作没完成。在信箱里看谁有异议、依据是什么。演示使用固定计划，关闭核对可恢复草稿。

真实多人会话可以填写自己的计划，发送前能预览包含提示语的完整纸条，总计最多 500 个字符。成员收到相同计划，彼此看不到其他人的回复。只有用 `[ALIGNED]`、`[CONFLICT]` 或 `[UNKNOWN]` 开头并在同一行给出理由的回信才会归类。格式不清楚的请看原文，未回复的单列。即使全员表态一致，也不会自动批准或执行。

## 自己也当个村民

想让 Claude Code、Codex 和你一起回答同一个问题？用同一系统账号在项目文件夹打开两个交互式终端。可以试试 macOS 自带终端、Linux 终端、Windows Terminal 或 VS Code 集成终端。`join` 会新建一个手动回信的信箱，不接管已有会话。

| 终端 | macOS 或 Linux | Windows |
| --- | --- | --- |
| 1 · 以 Me 的名字加入 | `python3 pipyard.py join Me` | `py -3 pipyard.py join Me` |
| 2 · 打开真实看板 | `python3 pipyard.py serve --live --send --open` | `py -3 pipyard.py serve --live --send --open` |

点开怀抱信封、标有 **手动回信** 的 **Me**，核对完整 ID 和第一个终端显示的一致，再问一句“这次发布用什么颜色？”回到第一个终端，写好回复，核对预览后输入本条四位确认码。直接按回车可以跳过，按 Ctrl+C 离开村庄。

手动回信无需 AI 账号。真实看板也会发现其他助手，试用时请只选自己的信箱。使用同一系统账号的人都能读取本地信件，回复会保存在磁盘上。请勿填写密钥。[纯终端操作与存储说明](docs/WORKERS.md#join-as-a-person)。

## 接入自己的小伙伴

**检查本机连接。** 真实看板还没有成员时，会按来源显示接入提示。点击**刷新**立即检查，或等约 12 秒自动复查。已有成员时，打开村庄菜单查看连接检查结果。

运行 `python3 pipyard.py doctor`（Windows 使用 `py -3 pipyard.py doctor`），即可获取 JSON 格式的汇总数量和各来源状态码。报告不含会话标题、UUID 或原始错误信息。此命令只检查能否发现成员，不登记成员，也不发送消息或验证收发。匹配 Claude 进程和 iTerm2 窗格时，macOS 可能提示授予 Apple Events 自动化权限。

按需选择，先安装并配置好相应的客户端。

| 会话 | 支持范围 |
| --- | --- |
| macOS 上 iTerm2 里的 Claude Code | 识别已运行的 CLI 会话。发送前检查进程、终端窗格和输入框。macOS 可能会提示允许自动化控制 iTerm2。 |
| macOS 或 Linux 上其他终端里的 Claude Code | 支持向符合条件的 tmux 窗格发消息。苹果终端、VS Code 等可识别会话支持只读查看。 |
| Codex | 手动登记希望接收消息的对话。按完整 UUID 投递，再单独核对回复。 |
| macOS、Linux 或 Windows 上的其他 CLI | 通过[本地 worker](docs/WORKERS.md) 注册受信任的命令，例如 Gemini CLI。每条消息启动一个新进程。 |

**按需安装技能。** 运行 `python3 pipyard.py install`，同时为 Claude Code 和 Codex 安装技能。Claude 联系其他 Claude 时优先使用[原生跨会话消息](https://code.claude.com/docs/en/cross-session-messaging)。对方的权限设置可能会暂缓或拒收消息。

**找不到其他 Codex 对话？** 默认看板只列出已登记的 Codex 会话。启动真实看板时加上 `--recent-codex`，再点 **只看 Codex**。Pipyard 通过本机 Codex CLI 查询当前账号最近更新的最多 50 个未归档会话，已登记的对话始终保留。看板可见时约每 30 秒更新，显示标题和编号，不展示对话预览。活跃会话排在前面。点 **工作中** 查看明确报告正在执行的会话，点 **近期活跃** 查看近 3 分钟有执行记录的会话。独立运行的命令行可能看不到桌面端的实时状态。

**Codex 会话太多？** 用 `--active-codex` 启动，自动开启 **Codex 只留工作中和近期活跃**。它和 `--recent-codex` 查找相同范围的会话，再收起等你、空闲和状态未知的 Codex，保留 Claude Code 和其他本机助手。右侧数字显示匹配数和总数。关掉开关可查看所有已发现的会话。刷新页面恢复启动时的设置。切换筛选不影响置顶小队或投递权限。

**精简后，谁还在等我？** 当 Codex 明确报告有会话等你审批或输入时，开关下方会显示数量。点橙色提示，只看这些会话的标题和编号，再回到 Codex 原对话处理。查看名单不会改变地图筛选或已选收件人。

**「只看 Codex」怎么空了？** 如果精简开关收起了所有会话，名单会显示收起的数量。有会话在等你处理时，也会标出数量。符合条件的会话会自动出现。如果扫描失败或没找到 Codex 会话，点 **查看所有平台** 即可看到其他平台的可用成员，精简开关保持原样。

**任务完成后，什么时候从地图上消失？** 两次命令行扫描之间，看板刷新名单时也会核对本机执行记录。发现任务已完成或中止，就会清除「近期活跃」标记，让该会话退出精简视图。取不到实时状态时，等待审批的会话仍可能短暂显示为近期活跃。

**哪些助手还在忙？** 关闭精简开关后，点真实看板地图下方的 **动态跟踪**，一起看 **工作中**、**等你** 和 **近期活跃** 的成员。再点 **只看 Codex** 可以排除其他平台。最后一位成员离开后，地图保留筛选，下一位符合条件的成员会自动出现。点 **全部** 解除状态筛选。切换筛选不会发信。

**登记 Codex 对话。** 即使启动时用了 `--send`，新发现的会话也仅可查看。点开会话，核对完整编号，就能看到单独登记它的命令。也可以让目标 Codex 对话自己执行 `python3 pipyard.py bind`，或在本机终端按下面的方式逐条操作。请把示例中大写的占位符换成上一条命令返回的实际值。

```sh
python3 pipyard.py discover
python3 pipyard.py bind FULL_UUID '我的 Codex'
python3 pipyard.py list
```

要取消登记，运行 `python3 pipyard.py unbind FULL_UUID`。

## 一次问几位小伙伴

**在看板里**，群发后打开当前标签页的 **信箱**。比如问了 5 位，已收到 2 份回复，点 **一键查收** 就能凭原回执查剩下的回复，不会重发。已拦截、失败或没有回执的纸条会跳过。更早的纸条可逐条点 **查收回复**。刷新页面会清空信箱。

**原会话关了，还想收回信？** [Agent-to-Agent Messaging](https://github.com/PHY041/agent-to-agent-messaging/blob/main/README.zh-CN.md) 给每个角色一个可持久保存的本机信箱，可以从命令行、MCP 工具或文件收发。它使用独立数据库，Pipyard 不会自动把对话复制进去。

把下面的占位符换成 `list` 中 1 到 6 个不同的完整 UUID。`ask` 把同一条问题发送一次，再并行查收回复。正文限单行，最多 500 个字符。真实会话可能调用工具或消耗额度。

```sh
printf '%s\n' '请根据已有信息说说目前最大的发布障碍。只回复，不执行任何操作。' |
  python3 pipyard.py ask CLAUDE_UUID CODEX_UUID --timeout 60
```

JSON 结果按收件人顺序排列，每条保留初始投递状态 `delivery`、最新状态 `status` 和已有的回执 `receipt`。只有 `answered` 代表已收到回复。`observed` 表示看到了问题，尚未找到匹配的回答。个别成员被拦截、失败或未确认时，其他人的回复仍会返回。

`--timeout` 设置发送结束后每位成员的轮询秒数，范围 0 到 600，默认 60，设为 0 只查一次。初始化和单次查询可能额外耗时。只想投递就用 `send` 并去掉 `--timeout`。稍后用原来的 ID 和回执续查，避免重复发送。

```sh
python3 pipyard.py wait FULL_UUID RECEIPT
```

## 带一张村庄明信片回家

去[看看 Yuzu 的星夜小岛](https://phy041.github.io/pipyard-agents/#card/zh/8/night)，或[欣赏晚霞下 Bean 的薄荷绿小桥](https://phy041.github.io/pipyard-agents/#card/zh/3/sunset/mint)。挑一位村民，选好时段和桥色，保存 1200 × 630 的 PNG，或点 **复制链接**。朋友打开后可以带着同款小桥进村，再给它换个颜色。

明信片只使用八位虚构村民。链接只含语言、村民编号、时段和可选的桥色。进村不会发送纸条。练习模式和真实看板都没有明信片入口。

[![Yuzu 的像素明信片，月光下的村庄亮起路灯](.github/media/postcard-zh.png)](https://phy041.github.io/pipyard-agents/#card/zh/8/night)

## 常见问题

**Codex 对话关闭了，消息会自动唤醒它吗？** Pipyard 调用 [`codex queue`](https://developers.openai.com/codex/cli/reference#codex-queue) 时不带 `--resume`。回执只说明消息已入队，有时需要打开原对话才会处理。查询回复时，Pipyard 通过标准输入输出只读访问 [Codex app server](https://developers.openai.com/codex/app-server)。

**为什么有时没法发给 Claude？** 对方正在忙、输入框里有草稿或建议、出现弹窗，或者终端布局无法识别，都可能使发送暂停。重试前请先看看原窗格里是否已有待发送文字。[iTerm2 已把 AppleScript 接口标为弃用](https://iterm2.com/documentation-scripting.html)，升级终端后可能出现兼容性变化。

**哪些内容需要保密？** 真实看板请留在本机使用。会话名、截图、回执和回复可能包含隐私。消息可能进入本地历史记录，发送给对方配置的模型服务商，消耗额度或触发工具。不要发送密钥，只给每个助手必要的权限。建议从只读模式开始。

本机链接含访问凭证，请勿分享。持有链接的本机用户可以查看会话信息，点击读取最近的 Claude 回复。Pipyard 会检查已登记 Codex 会话的本地任务时间。启用 `--recent-codex` 或 `--active-codex` 后，还会在近期更新的会话文件末尾最多 256 KiB 内匹配执行标记，不展示这些文件中的对话正文。怀表表示近期活跃，未确认此刻还在运行。
