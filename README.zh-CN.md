# Pipyard

**在本机拉个群聊，一起问 Claude Code 和 Codex，离发布还差什么？** 选 2–6 位助手，每位都单独回复你。在像素村庄或牛马农场里看看谁还没回，再选哪些回复带到下一轮，分享给全组。

**[试试预设群聊](https://pipyard.dev/#discuss/zh)** · **[查看自己的会话（只读接入指南）](https://pipyard.dev/guide.html#view-zh)** · [哪支小队还差一份回信？](https://pipyard.dev/roll-call.html#zh) · [English](README.md)

发出第一轮问题，点 **引用 Nori**，展开预览上方的 **全组收件人（3）**。引用的是 Nori 的回信，收件人有 Pico、Nori 和 Peach 三位。核对预览再发第二轮，看看谁来接手。演示使用预设回复，无需安装或登录，不调用模型。

[![Pipyard 小组讨论动画示例。引用 Claude Code 成员 Nori 的进展，看看 Codex 成员 Pico 怎么接手测试两个快捷键。](.github/media/discussion-zh.gif)](https://pipyard.dev/#discuss/zh)

三份回复先到你手里。Nori 发现指南还缺两个快捷键。引用 Nori 的完整回信后，在发布分工里展开 **对比 Pico 的两次回信**。你会看到 Pico 最初的问题、你给全组引用的原话，以及 Pico 主动接手测试的回复。也可以试试只引用一个词，展开 **引用记录** 核对你分享了什么。

**[让 Claude Code 和 Codex 一起评审代码（英文）](https://pipyard.dev/claude-code-codex.html)** · 明明允许 6 人组队，第 6 个人却进不来。让 Claude Code 找出原因，把关键一句引用给全组，再看 Codex 能否给出复现用例。附两轮提问和预期结果。

想让同事也试试？点发布分工下的 **复制演示链接**。对方会从同一语言的第一轮开始，链接里没有你的问题和回信。

**想切换语言？** 点发布小队旁的 **English**。如果已修改问题或发过一轮，可以在新标签页从头体验英文演示，原来的草稿和讨论都留在当前页。

若在练习，请先按 Ctrl+C 停止。[下载最新 main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip)，单独解压，在 `pipyard-agents-main` 目录打开终端。v0.2.0 仅限离线练习。旧版 `inbox` 可能把缩写当作更改或清空历史的命令。查看会话、组队、安装技能、查回执和管理历史都请用 main。

也可以在新目录运行 `git clone --branch main --depth 1 https://github.com/PHY041/pipyard-agents.git pipyard-agents-main`，再运行 `cd pipyard-agents-main`。[核对 main 目录和 Python 版本](https://pipyard.dev/guide.html#folder-zh)。

**想看看自己的助手能不能组队？** 在发布分工下点 **只读查看我的助手**，选操作系统。只想看正在干活的 Codex，就勾选 **查找活跃的 Codex 会话**，再选 [**仅工作中**](https://pipyard.dev/guide.html#view-working-zh)。在 `pipyard-agents-main` 目录运行命令，再点 **本机只读 → 准备小组讨论 → 查看候选成员**。这一步不会发信，也不用先做离线练习。

> 帮我问问负责前端和文案的两个 Claude，还有做审核的 Codex。离发布还差什么？每人回一句就好，先别改东西。

装好技能后，可以在对话里直接这么说。每个小伙伴都在自己的上下文里回答。也可以直接从看板或命令行发送问题。

[逛逛演示村庄](https://pipyard.dev/#village/zh) · [在本机离线练习](https://pipyard.dev/#practice-zh) · [看看牛马农场](https://pipyard.dev/#farm-zh) · [参与开发](CONTRIBUTING.md) · [MIT 许可](LICENSE)

## 离线寄出第一张纸条

[帮 Bean 给小桥选色](https://pipyard.dev/#bridge/zh)。选珊瑚色或薄荷绿，看纸条飞过小岛、小桥换色，Bean 从“等你”变回“空闲”。点 **换色或分享**，还能[带一张明信片回家](#带一张村庄明信片回家)。手机上也能玩，无需安装或登录。

想实际收发消息，就用**练习模式**，给本机的两个 Python 小助手寄一张纸条。只需 Python 3.10 或更高版本。练习全程离线，不扫描终端会话，无需账号或第三方依赖，也不消耗 AI 额度。

**想拉群讨论？** 在演示页的启动窗口里，从 **离线纸条** 切到 **准备组队**。窗口会保留你选的操作系统，显示一条只读命令。之前复制过命令的话，记得重新复制并在 `pipyard-agents-main` 运行。本机看板为空时，找找 **用两个终端组队**，可以自己扮演两位成员。

**仅离线练习。** 使用稳定版请[下载 v0.2.0 ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/tags/v0.2.0.zip)。解压后，在同时包含 `pipyard.py` 和 `docs` 的 `pipyard-agents-0.2.0` 目录打开终端。

用 Git 获取同一版本，依次运行 `git clone --branch v0.2.0 --depth 1 https://github.com/PHY041/pipyard-agents.git pipyard-agents-0.2.0` 和 `cd pipyard-agents-0.2.0`。

离线练习无需安装技能。请忽略旧版练习页中要求在原终端切换到真实会话的提示。

**只用终端。** 运行 `python3 pipyard.py ask --practice`（Windows 用 `py -3 pipyard.py ask --practice`）。Echo 会回复 `Hello, village!`，Tally 会回复 `Characters: 15`。管道没有传来任何数据时也会显示这组示例。命令以 JSON 输出两份结果，退出时清理临时信箱。

**核对自己的输入。** 用管道传入一行非空文字，最多 500 个字符。试试 `printf 'Review seat 6\n' | python3 pipyard.py ask --practice`，PowerShell 用 `'Review seat 6' | py -3 pipyard.py ask --practice`。确认两份回信分别是 `Review seat 6` 和 `Characters: 13`。两位回信者都是本地 Python 程序。

**想检查脚本有没有传入文字？** 在 `main` 版（v0.2.0 之后），给上面任一练习命令末尾加上 `--require-input`。空管道会报错退出，不输出 JSON。有回信时仍要核对 Echo 的原文，只数回信份数看不出传错了内容。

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

**接下来看自己的助手。** 在练习信箱里展开**只读查看我的助手**。想看到还没登记的 Codex 对话，勾选**查找活跃的 Codex 会话**，再选**仅工作中**或**工作中和近期活跃**。复制命令后，若在练习，请先按 Ctrl+C 停止。[下载最新 main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip)，单独解压，在 `pipyard-agents-main` 目录打开终端。再运行复制的只读命令。

### 选择模式

每次启动看板选一种模式。Windows 用户可把下面的 `python3` 换成 `py -3`。接入真实会话前，可以先看[接入指南](https://pipyard.dev/guide.html#zh)。

| 命令 | 用途 |
| --- | --- |
| `python3 pipyard.py serve --open` | 在本机体验发布小队的预设讨论 |
| `python3 pipyard.py serve --practice --open` | 只和 Echo、Tally 离线收发纸条，没有小组讨论 |
| `python3 pipyard.py serve --live --open` | 只读查看本机会话，Codex [仅显示已登记的会话](https://pipyard.dev/guide.html#view-registered-zh) |
| `python3 pipyard.py serve --live --working-codex --open` | 只读启动，只显示明确报告正在工作的 Codex 会话，保留其他平台 |
| `python3 pipyard.py serve --live --active-codex --open` | 只读启动，Codex 只显示工作中和近期活跃的会话，保留其他平台 |
| `python3 pipyard.py serve --live --recent-codex --open` | 查看最近的 Codex 对话，包括未登记的会话 |
| `python3 pipyard.py serve --live --send --open` | 选 2–6 位可投递的助手置顶成队，主持讨论，跟进各队回信 |

**本机链接失效了？** 先保留旧标签页。只要之前连接成功过，仍可查看原小队、草稿和已有回信。看板会停止更新和收发。重新选人时暂存的纸条可以点 **查看正文** 找回。刷新或关闭前请先复制需要的内容。在新标签页打开新的本机链接，先核对原会话，不要重发在途问题。

### 今天谁在敲键盘，谁在吃草？

在地图右上角切换**村庄**和**农场**。小牛小马忙时敲键盘，空闲时嚼草，等你拍板时顶着感叹号。点角色查看任务，点路中间的红邮筒查信。切换时保留当前选择、筛选、小队和信箱，切换本身不会发信。浏览器可以记住场景偏好，刷新后纸条和小队仍会清空。

[逛牛马农场](https://pipyard.dev/#farm-zh) · [看晚霞下的农场明信片](https://pipyard.dev/#farm-card/zh/1/sunset/mint)

[![农场中的示例助手，忙着打字的小牛和悠闲吃草的小马](.github/media/farm-zh.png)](https://pipyard.dev/#farm-zh)

### 置顶常用小队

在[演示村庄](https://pipyard.dev/#village/zh)点 **发布小队** 旁的 **小组讨论**，就能体验预设对话。发出第一轮后，点 **继续讨论** 回到原来的对话。点小队名称可以核对成员或另写纸条。

**试试暂存问题。** 改写发布小队的示例问题，点 **暂存问题并关闭**，再点 **草稿 → 恢复问题**。本页只保留问题，引用需要重新选择。点 **丢弃草稿** 可回到示例问题。首次编辑时直接点 × 或按 Esc 会丢失修改。

点 **多选**，选 2–6 位成员，点 **置顶这支小队**，起名并核对成员。在已开启发信的真实看板上，点 **建群并开始讨论** 会直接打开空白问题框，不会自动发信。想稍后再问，选 **仅置顶** 或在队名框按回车。演示版里点 **置顶小队**。

**成员正忙？** 已识别的忙碌会话或已登记的 Codex 仍可先建群、写草稿，发送时再检查身份与可达性。农场中点围栏进入对应讨论，点 **分工** 标明任务和每位成员的职责，还能换上小羊装。分工保留在当前标签页。

**还想请谁一起看？** 在本机农场点围栏上的 **＋加人**，勾选并核对完整会话编号，每队最多 6 人。已有讨论或草稿时，确认新队名后另开小队，原记录留在原队。加人仅在当前标签页生效，不会发消息。[找不到围栏或成员？](https://pipyard.dev/guide.html#add-reviewer-zh)

**同一个项目的 Claude Code 和 Codex 会话怎么找？** 假设会话名都带「星环」，在真实名单里搜 `星环 Claude`，点 **多选**，勾选目标会话。再搜 `Codex 星环`，勾选第二位。关键词顺序不限，名单上方会显示匹配人数和可选人数。点 **核对已选** 能看到两位的完整编号，即使第一位已经被搜索隐藏。

**地图筛选后，群消息发给谁？** 置顶小队仍会发给原来的全体成员。例如，选 **仅工作中** 会隐藏空闲的 Codex，但它还在小队里。置顶卡片会显示隐藏人数。写纸条或发起讨论时，发送按钮上方会列出这些成员的名称和组内序号。想跳过某位成员，关掉编辑窗口，用 **多选** 重新选人。

**哪几个小组需要我跟进？** 在真实看板打开 **信箱 → 小队跟进**。黄色数字统计本页各轮中有「需核对」或「待查」回信的置顶小队，包括被筛选隐藏的小队。同一队有三份待查也只算一队。只有「处理中」的小队排在最后，不计入角标。

点 **查看**，直接定位到第一条「待查」或「需核对」的回信。已核对的记录排在最后。左上角箭头返回信箱。想先接着写草稿，从置顶小队打开讨论。打开讨论不会自动查收或发信，确认发送下一轮仍会发给整支小队。

**下一轮为什么发不出去？** 有成员掉线时，发送按钮上方会列出受影响的席位、平台和原因。遇到同名成员，展开 **核对原成员编号** 就能确认。保持讨论窗口打开，问题和已选引用都会保留。原班人马恢复后，核对预览再点发送。恢复连接不会自动发信。

**筛选后找不到小队？** 名单上方的 **隐藏的讨论** 汇总了这些小队各轮的回信进度。例如，**2 份待查** 可能来自同一队，也可能是两队各一份。展开列表或直接搜队名，就能看出该跟进哪队。点 **草稿** 或 **继续讨论** 会保留搜索和地图筛选。下一轮仍会发给置顶小队的全体成员。

**记得成员，忘了队名？** 退出多选，在地图或名单里点这位成员，展开 **关联讨论**，就能找回本页有草稿或讨论记录的相关置顶小队。回信数按小队汇总，点进去能看还差谁。同名时也可以在名单里搜完整会话编号，核对唯一可见的匹配。打开讨论不会发信，确认发送后下一轮会发给整支小队。

**问题写到一半要切换小队？** 真实看板会在当前标签页为每组暂存一个未发问题。点 **草稿** 会直接定位到 **恢复问题**。核对顶部队名后，点击按钮或按回车，只取回你写的文字。引用需要重新选择，发送前请核对预览。重新输入会覆盖草稿。点 **丢弃草稿**、提交本轮、取消置顶或刷新页面都会清除草稿。

**为什么有些成员没有勾选框？** 在真实看板多选时，点成员旁的状态就能看原因。点 **未登记** 可查看 Codex 会话的完整编号。扫描成功后，核对编号再手动运行登记命令。查看提示会保留已选成员，不会发信。已登记的 Codex 工作时仍可接收排队消息，Claude Code 则需要在支持的窗格内空闲待命。

置顶只保留在当前页面，取消置顶或刷新页面就会清除。真实看板需用 `--live --send` 启动。投递前会逐一核对完整 ID、来源、名称和可用状态。成员缺失、ID 冲突、身份变化或不可用时会拦下整队，不会改投同名成员。投递开始后仍可能只有部分成员收到。

### 主持 Claude Code 和 Codex 的小组讨论

若在练习，请先按 Ctrl+C 停止。[下载最新 main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip)，单独解压，在 `pipyard-agents-main` 目录打开终端。

[第一次群聊卡住了？检查组队设置，找出还差谁的回信，避免重复发信。](https://pipyard.dev/guide.html#first-help-zh)

**正在用只读看板？** 点 **本机只读 → 准备小组讨论 → 查看候选成员**，预计可选的成员排在最前面。可以按名称、平台或编号搜索。展开未登记的 Codex 会话，核对完整编号。选中 `bind` 命令后，其他成员加入也不会打断复制。如果命令消失，请丢弃已复制的命令，重新核对会话。查看名单不会登记会话或发信。

**没搜到空闲会话？** 如果地图按活跃状态筛选 Codex，扫描完成后点 **仅本次搜索全部 Codex**，就能用原关键词或完整编号查找已扫描的会话。地图和重启命令保持不变。重启后如需查看空闲会话，请在 Codex 下选 **全部**。

**两个成员看起来一样？** 点可选成员旁的 **选中完整编号**，只高亮该成员的编号，不会自动复制。重启后还要找它的话，在复制重启命令前先私下记好编号。把编号粘贴到新看板的搜索框，再核对名称和平台。

**看板上还没有成员？** 本机信箱可用时，点 **用两个终端组队**，你可以一人分饰两角。已有一位可选助手时，清空候选名单的搜索框，点 **再加一个手动信箱**，就能和它一起回答。

用同一系统账号，在 `pipyard-agents-main` 目录为每条 `join` 命令另开一个终端，运行后保持开启。名单会自动刷新，[手动回信](#自己也当个村民)会保存在本机。

点 **返回组队设置** 查看重启命令。命令会保留 Codex 的查找范围和活动筛选，新页面会清空搜索、平台和状态筛选。复制命令不会启用发信。确定要发信时，再在 `pipyard-agents-main` 目录运行。请保管好新链接，消息可能触发工具或产生费用。

**看板已经能发信了？** 可选成员不足两位时，点名单上方的 **添加手动信箱**，无需重启。找不到入口时，清空搜索和状态筛选，关闭 **只看 Codex**。每条 `join` 命令单独开一个终端运行。凑齐两位后点 **选择成员**，之前勾选的第一位会保留。

**哪个是我的信箱？** 在名单搜索框粘贴 `join` 终端显示的完整编号，进入 **多选**，勾选匹配的成员。换成第二个编号继续勾选，第一位仍会保留。

**粘贴完整编号后找不到成员？** 切换筛选时，名单搜索框会保留完整编号。如果 Codex 任务已经结束，可以在 Codex 下选 **全部**，让地图也显示空闲会话。搜索结果仍只显示编号唯一匹配的成员。勾选前请核对名称和平台。

点 **核对已选**，置顶前核对两个编号和各自的平台。当前搜索没搜到的已选成员也会列出来。选错了就点 **移除**，搜索词会保留。写信前也可以这样核对。切换平台或状态筛选可能会移除尚未置顶的已选成员。

多选写信时，草稿会列出每位收件人的平台和完整编号。搜索不到的人仍可能是收件人，发送前请核对高亮的名字。

**写到一半，有人离开了？** 看板会锁定原草稿的发送按钮。点 **保留正文，重新选人**，重新勾选成员并打开写信窗口。核对新名单的完整编号，再在空白输入框上方点 **恢复正文**。收件人和计划模式要重新选，恢复时不会发信。当前页面只能暂存一份正文，恢复、丢弃或刷新页面后清空暂存。

**准备好问第一轮了？** 点 **置顶这支小队**，核对编号后选 **建群并开始讨论**。已经置顶的小队，点队名旁的 **小组讨论**。没看到按钮时，点队名核对暂不可用或被筛选隐藏的成员，再进入 **小组讨论**。只想发一次消息可以选 **写张纸条**。

**起队名时有人掉出名单？** 可以先留在核对窗口。比如 Codex 任务结束后被「仅工作中」隐藏，Claude Code 仍被勾选。等原成员都恢复可选，核对编号后点 **恢复原选择**，队名和原顺序都会保留。恢复勾选不会自动建群或发信。

**谁还在等谁？** 点 **插入进度问题**，问问每位成员完成了什么、还在等谁提供什么。点击只会填入一份可编辑的草稿。全员可投递、首轮问题为空且没有已存草稿时，才会显示这个按钮。核对收件人和预览，点 **向全组发送第 1 轮** 才会发出。

**新开看板，怎么接着昨天的工作？** 重新选择原会话，核对编号后组队。首轮问题框为空时，点 **插入回顾问题**，问上次定了什么、排除了哪个方案及原因。可以补上具体话题，核对预览后再发送。每位助手只根据自己的上下文回答，Pipyard 不会恢复旧标签页或导入之前的回信。

**谁能接着做？** 回信先给你看。比如一位成员在等移动端测试结果，你可以只引用这句需求。问题框还空着时，先核对席位编号、引用类型和收件人数，再点 **插入追问**，问谁能帮忙、还需要什么。问题可以修改，核对预览后再发给全组。

- **引用整条** 会带上该成员的整条回信。
- **只引用一段** 可以从回信中选一段连续原文。比如只选「指南里还少两个快捷键」，跳过后面的内部链接，确认后再问谁能帮忙测试。打开选段窗口就会取消该条回信的全文勾选，退出也不会自动恢复。

有草稿时先恢复问题，再选引用。恢复会清空当前引用。如果建议的追问放不下，可以缩短引用或自己写问题，整条消息最多 500 个字符。

**引用的内容发给谁？** 展开预览上方的 **全组收件人**，核对每位成员的席位、名称和平台。**整条引用** 和 **节选引用** 标出预览里引用了谁的回信。收件人仍是置顶小队全体成员，包括被筛选隐藏的成员。

**有两位助手同名？** 在真实看板的消息预览下方，查看 **引用来源**。按席位编号核对名称、平台和 **整条** 或 **节选** 标记。点击带下划线的名字可跳回原回信，已写的问题和引用都会保留。按 Tab 可移到引用控件。

**想换一段？** 点已选片段旁的 **重选**，原片段会在回信中高亮。选好新片段并确认，只会替换这一处引用。点 **取消** 或按 Esc 保留原片段。点 **取消引用** 才会移除它。

点发送后，下一轮消息会发给置顶小队全体成员。来源标签只在本机显示。

引用用席位编号标记，节选另标为 `excerpt`。换行和连续空白会合并成一个空格。发送前请核对全文，检查是否遗漏关键语境或带上了隐私信息。

**这条回信带到下一轮了吗？** 提交下一轮后，回到原回信下方，点 **整条引用** 或 **节选引用** 就能查看当时提交的原文。点 **返回** 回到这条回信，草稿和勾选都保留。**未引用** 表示没有通过引用按钮带上这条回信，手动粘贴的内容要查原文。

**大家都跟上进度了吗？** 展开 **引用记录**，选两轮相邻的讨论。对照上一轮的引用和下一轮每位成员的回信状态。比如，Nori 的进展已经写入消息，Pico 那边可能仍是「未确认」。即使全员回复，也要核对内容才能判断是否达成共识。

**这条消息还差谁的回复？** 在真实讨论中，点表格上方的原文按钮，或在问题下方展开 **查看本轮原文**。原文下方显示 **已回复 1/2** 和 **#2 · 待查 ↓**，就说明这一轮还缺 2 号的回信。点席位只会跳到对应记录，不会自动查收或重发。标记已核对的失败记录仍算缺一份回信。

**第二轮全员回复了，第一轮还差谁？** 看最新回复人数下方。早先只缺一份回信时，这里会标出轮次和席位。缺多份时，分别显示待查、需核对和处理中的数量。

- 点 **查收回复** 可以单独查一份，有两份以上待查时点 **查收未回信** 一起查。两种操作都只查原回执，不会重发。
- 对已拦截、失败或没有可查回执的消息，点 **核对原会话** 查看当时的问题和成员的完整编号。先去原会话核对这两项，避免重复发送。打开卡片只读取本页记录。
- 核对完可以点 **标记已核对**，只移除本页这一轮、这一位成员的提醒。原投递状态和缺少的回信仍会显示，不会重发，也不会计为已回复。要恢复提醒，回到置顶小队的原讨论，在对应席位点 **已核对 → 撤销核对标记**。
- 这支小队还有回信需要跟进时，点 **下一条待处理**，就能跳到剩下的第一条。草稿和已选引用都会保留，不会自动查收或发送。点 **返回** 或按 **Esc** 回到刚核对的那一条。

**小队显示「补收 1 份」？** 说明有一份回信在下一轮开始后才查收到，当时的引用里没有它。打开小组讨论，展开 **补收回信**，按轮次和成员点 **查看**，就能跳到原回复。这个数字统计本次讨论累计补收的回信，读完仍会保留。查看不会改动草稿或发送消息。

**该在哪个终端回复？** 如果还有 **手动回信** 没收到，展开 **核对终端编号**，对照运行 `join` 时显示的完整编号。先核对轮次，再在对应的终端回复一行，输入该终端显示的 4 位确认码。确认后仍没看到回信，点 **查收回复** 即可。

每轮由你点击发送，成员分别回复，不自动互传。问题、引用和提示语合计最多 500 个字符。关闭讨论后点同一个置顶小队可以继续，取消置顶或刷新页面会清空本页讨论，已送达的内容仍可能留在对方记录里。

### 大家手上的计划一致吗？

在演示村庄依次点 **发布小队 → 写张纸条 → 核对计划有没有冲突 → 发送**。三位成员都回了信，其中一位指出还有工作没完成。在信箱里看谁有异议、依据是什么。演示使用固定计划，关闭核对可恢复草稿。

真实多人会话可以填写自己的计划，发送前能预览包含提示语的完整纸条，总计最多 500 个字符。成员收到相同计划，彼此看不到其他人的回复。只有用 `[ALIGNED]`、`[CONFLICT]` 或 `[UNKNOWN]` 开头并在同一行给出理由的回信才会归类。格式不清楚的请看原文，未回复的单列。即使全员表态一致，也不会自动批准或执行。

## 自己也当个村民

若在练习，请先按 Ctrl+C 停止。[下载最新 main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip)，单独解压，在 `pipyard-agents-main` 目录打开终端。

想让 Claude Code、Codex 和你一起回答同一个问题？用同一系统账号在项目文件夹打开两个交互式终端。可以试试 macOS 自带终端、Linux 终端、Windows Terminal 或 VS Code 集成终端。`join` 会新建一个手动回信的信箱，不接管已有会话。

| 终端 | macOS 或 Linux | Windows |
| --- | --- | --- |
| 1 · 以 Me 的名字加入 | `python3 pipyard.py join Me` | `py -3 pipyard.py join Me` |
| 2 · 打开真实看板 | `python3 pipyard.py serve --live --send --open` | `py -3 pipyard.py serve --live --send --open` |

点开怀抱信封、标有 **手动回信** 的 **Me**，核对完整 ID 和第一个终端显示的一致，再问一句“这次发布用什么颜色？”回到第一个终端，写好回复，核对预览后输入本条四位确认码。直接按回车可以跳过，按 Ctrl+C 离开村庄。

手动回信无需 AI 账号。真实看板也会发现其他助手，试用时请只选自己的信箱。使用同一系统账号的人都能读取本地信件，回复会保存在磁盘上。请勿填写密钥。[纯终端操作与存储说明](docs/WORKERS.md#join-as-a-person)。

## 接入自己的小伙伴

请在 [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip) 单独解压出的 `pipyard-agents-main` 目录操作。

**检查本机连接。** 真实看板还没有成员时，会按来源显示接入提示。点击**刷新**立即检查，或等约 12 秒自动复查。已有成员时，打开村庄菜单查看连接检查结果。

运行 `python3 pipyard.py doctor`（Windows 使用 `py -3 pipyard.py doctor`），即可获取 JSON 格式的汇总数量和各来源状态码。报告不含会话标题、UUID 或原始错误信息。此命令只检查能否发现成员，不登记成员，也不发送消息或验证收发。匹配 Claude 进程和 iTerm2 窗格时，macOS 可能提示授予 Apple Events 自动化权限。

按需选择，先安装并配置好相应的客户端。

| 会话 | 支持范围 |
| --- | --- |
| macOS 上 iTerm2 里的 Claude Code | 识别已运行的 CLI 会话。发送前检查进程、终端窗格和输入框。macOS 可能会提示允许自动化控制 iTerm2。 |
| macOS 或 Linux 上其他终端里的 Claude Code | 支持向符合条件的 tmux 窗格发消息。苹果终端、VS Code 等可识别会话支持只读查看。 |
| Codex | 手动登记希望接收消息的对话。按完整 UUID 投递，再单独核对回复。 |
| macOS、Linux 或 Windows 上的其他 CLI | 可先[离线练习](docs/WORKERS.md#practice-with-two-local-workers)。接入 Gemini CLI 等受信任的命令时，请在待评审项目目录[用 pipyard.py 的绝对路径启动 worker](docs/WORKERS.md#register-an-agent-you-trust)。每条消息启动一个新进程。 |

### 安装 Pipyard 技能

若在练习，请先按 Ctrl+C 停止。[下载最新 main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip)，单独解压，在 `pipyard-agents-main` 目录打开终端。已有技能先运行 `python3 pipyard.py doctor --skills`（Windows 用 `py -3 pipyard.py doctor --skills`）核对两个客户端的副本。

**手里只有 `SKILL.md`？** 请使用同时包含 `pipyard.py`、`docs/` 和 `skills/` 的完整 main 目录。请使用 Python 3.10 或以上版本。Windows 下把 `python3` 换成 `py -3`。

1. 运行 `python3 pipyard.py ask --practice` 离线试用。Echo 和 Tally 应各返回一条 `answered`。这一步无需安装技能。
2. 为避免两端共用同一份技能说明，请用 `main` 的安装检查。如需安装，在 `pipyard-agents-main` 目录运行 `python3 pipyard.py install`（Windows 用 `py -3 pipyard.py install`）。脚本会把程序和说明分别复制到 `~/.claude/skills/pipyard` 与 `~/.codex/skills/pipyard`，也会更新已有的 Pipyard 安装。

**查看技能检查结果。** 这项检查只在本机比对文件，不扫描会话，也不修改安装。

- `match` 表示应有文件和这份下载一致。技能是否出现在菜单里还需单独检查。
- `different` 会列出内容不同、缺失或使用符号链接的文件。差异可能是本机定制，更新前先核对并备份。
- `missing` 表示没有安装目录。遇到 `unmanaged`、`shared_instructions` 或 `unreadable` 时，保留原目录，直接使用下载的项目。

**遇到 Existing unrecognized skill？** 两端都没有改动。只有确认提示中的目录是你自己手动复制的 `SKILL.md` 副本时，才先备份该目录，把它移到技能目录之外，再重试第 2 步。拿不准就保留原目录，直接用完整项目里的命令。

Claude 联系其他 Claude 时优先使用[原生跨会话消息](https://code.claude.com/docs/en/cross-session-messaging)。对方的权限设置可能会暂缓或拒收消息。

<details>
<summary>装好了，为什么在 Claude Code 或 Codex 里找不到 Pipyard？</summary>

在任意目录逐行运行，分别离线检查两端安装的脚本。Windows PowerShell 用户将 `python3` 换成 `py -3`。

```sh
python3 "$HOME/.claude/skills/pipyard/pipyard.py" ask --practice
python3 "$HOME/.codex/skills/pipyard/pipyard.py" ask --practice
```

Windows 命令提示符（`cmd`）请改用下面两行。

```bat
py -3 "%USERPROFILE%\.claude\skills\pipyard\pipyard.py" ask --practice
py -3 "%USERPROFILE%\.codex\skills\pipyard\pipyard.py" ask --practice
```

每条命令都应返回两条 `answered`。Echo 回复 `Hello, village!`，Tally 回复 `Characters: 15`。两位成员都是本地 Python 程序。检查不会联系真实助手或登记会话。

- **某一行报错**　先检查对应目录里是否有 `pipyard.py` 和 `practice.py`。
- **两行都通过**　在 [Claude Code](https://code.claude.com/docs/en/skills) 里找 `/pipyard`，在 Codex CLI 输入 `$` 查找 `pipyard`，不用提交。Pipyard 把 Codex 端的脚本装在 `~/.codex/skills` 下。[Codex 指南](https://learn.chatgpt.com/docs/build-skills)列出的个人技能目录是 `~/.agents/skills`。若菜单里没有该技能，仍可从下载的项目目录[启动只读看板](https://pipyard.dev/guide.html#view-registered-zh)。

</details>

### 查找和登记 Codex 会话

请在 [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip) 单独解压出的 `pipyard-agents-main` 目录操作。

**我的 Codex CLI 列出了收发消息所需的选项吗？** 登记前可先运行 `python3 pipyard.py doctor --codex-cli`。Windows 使用 `py -3 pipyard.py doctor --codex-cli`。这项自查只调用下面两条帮助命令，跳过会话扫描，不发消息。

| 检查项 | 需要哪些选项 |
| --- | --- |
| `queue` | 在 `codex queue --help` 里找 `--thread` 和 `--message`，用来指定收件会话和问题。 |
| `app-server` | 在 `codex app-server --help` 里找 `--stdio`，用来查收回信。 |

两项都显示 `flags_listed` 说明帮助中列出了所需选项。实际收发仍需要配置好客户端并登记目标会话。出现 `cli_missing` 时检查 PATH。出现 `check_help` 或 `help_unavailable` 时，先核对上表对应的帮助命令，确认前可以[离线试用](#离线寄出第一张纸条)。普通 `doctor` 检查的是会话发现情况，即便缺少某条命令，已登记的会话也可能显示为初步可投递。

**找不到其他 Codex 对话？** 默认看板只列出已登记的 Codex 会话。启动真实看板时加上 `--recent-codex`，再点 **只看 Codex**。Pipyard 通过本机 Codex CLI 查询当前账号最近更新的最多 50 个未归档会话，已登记的对话始终保留。看板可见时约每 30 秒更新，显示标题和编号，不展示对话预览。活跃会话排在前面。点 **工作中** 查看明确报告正在执行的会话，点 **近期活跃** 查看近 3 分钟有执行记录的会话。独立运行的命令行可能看不到桌面端的实时状态。

**Codex 会话太多？** 在 Codex 下选 **仅工作中**，或启动时加 `--working-codex`。地图只保留最近一次扫描明确报告正在工作的 Codex 会话，Claude Code 和其他本机助手照常显示。再点一次当前的 Codex 筛选会保留搜索词和结果。选 **全部**（`--recent-codex`）可查看完整名单。刷新页面恢复启动设置。筛选不影响置顶小队或投递权限。

**「仅工作中」显示 0？** 命令行可能看不到桌面端正在跑的任务。如果地图上还有其他平台的成员，留意 Codex 筛选栏下方的近期活动提示。选 **工作中和近期活跃**（`--active-codex`）可补看近三分钟有过活动的会话，其中有些任务可能已经结束。

**精简后，谁还在等我？** 当 Codex 明确报告有会话等你审批或输入时，筛选栏下方会显示数量。点橙色提示，只看这些会话的标题和编号，再回到 Codex 原对话处理。查看名单不会改变地图筛选或已选收件人。

**「只看 Codex」怎么空了？** 符合条件的会话会自动出现。没有确认正在工作的会话，但有近期信号时，点 **也看近期活跃** 就能补看这几条。如果扫描失败或没找到 Codex 会话，点 **查看所有平台** 即可看到其他平台的成员，Codex 活动筛选保持原样。

**任务完成后，什么时候从地图上消失？** 两次命令行扫描之间，看板刷新名单时也会核对本机执行记录。发现任务已完成或中止，就会清除「近期活跃」标记，让该会话退出精简视图。取不到实时状态时，等待审批的会话仍可能短暂显示为近期活跃。

**哪些助手还在忙？** 在 Codex 下选 **全部**，再点真实看板地图下方的 **动态跟踪**，一起看 **工作中**、**等你** 和 **近期活跃** 的成员。再点 **只看 Codex** 可以排除其他平台。最后一位成员离开后，地图保留筛选，下一位符合条件的成员会自动出现。点 **全部** 解除状态筛选。切换筛选不会发信。

**登记 Codex 对话。** 即使启动时用了 `--send`，新发现的会话也仅可查看。点开会话，核对完整编号，就能看到单独登记它的命令。在 Codex 里直接运行 `python3 pipyard.py bind` 会使用 `CODEX_THREAD_ID`，只在确认它指向目标对话时使用。

**提示「Full UUID required」，或正在另一个终端操作？** 把 `discover` 列出的完整编号与目标对话核对，再用它替换 `FULL_UUID`。仅凭标题相同无法确认，核对不了编号就先别登记。

**找不到较早的 Codex 会话？** `discover` 默认查当前账号下最近更新的最多 20 个未归档会话。在主分支试试 `python3 pipyard.py discover --limit 50`，Windows 用 `py -3 pipyard.py discover --limit 50`。可指定 1–100，只查一页。请保管好名称和编号。查找不会登记会话、改变看板筛选或发信。

名称含空格时保留双引号。选你系统对应的一列，逐条运行前三步。

| 步骤 | macOS / Linux | Windows（cmd 或 PowerShell） |
| --- | --- | --- |
| 查找对话 | `python3 pipyard.py discover` | `py -3 pipyard.py discover` |
| 登记已核对的编号 | `python3 pipyard.py bind FULL_UUID "我的 Codex"` | `py -3 pipyard.py bind FULL_UUID "我的 Codex"` |
| 核对名单 | `python3 pipyard.py list` | `py -3 pipyard.py list` |
| 仅在需要时取消登记 | `python3 pipyard.py unbind FULL_UUID` | `py -3 pipyard.py unbind FULL_UUID` |

## 一次问几位小伙伴

请使用单独解压的 [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip) 中的 `pipyard-agents-main` 目录。

**在看板里**，群发后打开当前标签页的 **信箱**。比如问了 5 位，已收到 2 份回复，点 **一键查收** 就能凭原回执查剩下的回复，不会重发。已拦截、失败或没有回执的纸条会跳过。更早的纸条可逐条点 **查收回复**。刷新页面会清空信箱。

**刷新后信箱空了，怎么找回信？** 如果发问时已[开启本机对话记录](#命令退出后继续收回信)，先看 **对话**。主分支上，有已保存的消息时，也可以从空信箱点 **查看已保存的对话**。这只会打开列表，不会读取回信正文。事后开启记录无法补录旧纸条。没找到时，先核对原会话，或凭原编号和回执用 `wait` 查收，避免重复提问。

**新流程需要给每个角色单独设一个信箱？** [Agent-to-Agent Messaging](https://github.com/PHY041/agent-to-agent-messaging/blob/main/README.zh-CN.md) 支持通过命令行、MCP 工具或文件收发。它使用独立数据库，Pipyard 不会自动把对话复制进去。

把下面的占位符换成 `list` 中 1 到 6 个不同的完整 UUID。`ask` 把同一条问题发送一次，再并行查收回复。正文限单行，最多 500 个字符。真实会话可能调用工具或消耗额度。

**macOS / Linux**

```sh
printf '%s\n' '请根据已有信息说说目前最大的发布障碍。只回复，不执行任何操作。' |
  python3 pipyard.py ask CLAUDE_UUID CODEX_UUID --timeout 60
```

**Windows（cmd 或 PowerShell）**　原生 Windows 无法发现 Claude Code 会话。请从 `list` 中选两个可收信的 Codex 对话或本机助手，用完整编号替换 `UUID_ONE` 和 `UUID_TWO`。运行后，等 `Question` 提示出现，再输入一行问题，例如「只根据现有信息，发布还差什么？请勿执行操作。」

```bat
py -3 pipyard.py ask UUID_ONE UUID_TWO --timeout 60
```

JSON 结果按收件人顺序排列，每条保留初始投递状态 `delivery`、最新状态 `status` 和已有的回执 `receipt`。只有 `answered` 代表已收到回复。`observed` 表示看到了问题，尚未找到匹配的回答。个别成员被拦截、失败或未确认时，其他人的回复仍会返回。

`--timeout` 设置发送结束后每位成员的轮询秒数，范围 0 到 600，默认 60，设为 0 只查一次。初始化和单次查询可能额外耗时。

**只投递，不等回复。** 把 `ask` 换成 `send`，去掉 `--timeout 60`。在主分支的终端里，等 `Note` 提示出现后输入一行，**按回车就发送**。用管道时只传一行，写完关闭管道。

稍后查收时，把 `FULL_UUID` 和 `RECEIPT` 分别换成原始结果中同一行的 `id` 和 `receipt`。查收不会重发。

**macOS / Linux**

```sh
python3 pipyard.py wait FULL_UUID RECEIPT
```

**Windows（cmd 或 PowerShell）**

```bat
py -3 pipyard.py wait FULL_UUID RECEIPT
```

**发问后终端中断了怎么办？** 用每位成员原来的 `id` 和 `receipt` 运行上面的 `wait`，即使没启用收件箱也能查。丢了输出时，先核对原会话和此前启用的收件箱。不要为了补拿回执再次发问。

**脚本里怎么判断中断？** 主分支的 `send`、`ask`、`coordinate` 或 `wait` 收到 Ctrl+C 后，退出时返回 `130`。正在进行的查收可能还要等一段时间。此时应停下后续步骤，别自动重试，消息可能已经送达。即使退出码为 `0`，也要逐个核对收件人的状态，只有 `answered` 才算收到回复。

**准备发新问题时**，先用实际要运行的那份脚本执行 `python3 pipyard.py ask --help` 或 `python3 pipyard.py coordinate --help`。如果帮助里列出 `--early-receipts`，可以在首次发问时加上它。每轮投递结束后，Pipyard 会先向标准错误输出一行 JSON，再等回信。只列已接受投递且回执有效的成员，标准输出不变。终端日志可能保留编号和回执，请妥善保管。该选项不会开启历史或另存文件。

**问题已发出？** 在单独解压的 [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip) 目录 `pipyard-agents-main` 中用原回执查收。查收 Claude Code 回信时，`ask` 和 `wait` 同时显示 `unconfirmed` 和 `logged: true`，表示原题已进入会话，回复仍待确认。已开启的历史会把这一状态记为 `observed`。只有 `answered` 表示收到回复。不要重发。

## 命令退出后继续收回信

请使用单独解压的 [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip) 中的 `pipyard-agents-main` 目录。历史选项必须写全。`--enable` 开启记录，`--disable` 暂停，`--clear` 删除已保存记录。查原回执无需这些选项。不要重发在途问题。

已有技能请在 main 目录先运行 `python3 pipyard.py doctor --skills`（Windows 用 `py -3 pipyard.py doctor --skills`）。若文件不同，先用 main 目录里的命令行。

在能发信的真实看板点 **对话**，或运行 `python3 pipyard.py inbox --enable`。这项功能自愿开启。开启后，命令行、已更新的两端技能和看板共享本机最近 200 条已受理的投递，按收件人计。问题、回复、成员编号和回执以明文保存在 `~/.config/pipyard/inbox.sqlite3`。旧会话和通过其他途径收发的消息不会自动导入。

保持看板连接且在前台，可自动查收近期未回复的消息。终端运行 `python3 pipyard.py inbox --refresh`，每次从整个收件箱**最多查四份待确认的回执**。六人讨论可能需要再查一次。用 `python3 pipyard.py inbox --recheck KEY` 单独查收缺的那一份，或用 `python3 pipyard.py inbox --detail KEY` 查看已保存的对话。查收不会重发。

**正在查收时点了暂停，会怎样？** `inbox --disable` 会暂停记录并隐藏已有内容。主分支上，正在运行的 `wait` 仍可能显示回信，但暂停或清空前已开始的查收不会再把结果写进收件箱。用 `inbox --enable` 恢复后，新的查收仍可能找到已保存问题的回信。`inbox --clear` 清除收件箱条目，原客户端的历史不变。

**想先看时间再打开旧纸条？** 在主分支的 **对话** 里，同一对话保存了多条纸条时，点 **按时间选择**。先看本机时间显示的发送时刻，再点想读的那条。浏览列表不会打开正文或把回复标为已读。若两条恰好在同一秒发出，可用下面的片段查找缩小范围。

**昨天群发的那道题，其他人怎么回的？** 在 **对话** 里打开一条已保存的消息，点 **同次发送** 下的另一位收件人，就能看到当时发给他的问题和回复，即使后来又找他聊过别的事。下一轮会使用新的批次编号。

**只记得昨天问过「人数上限」，怎么找回那一轮？** 在主分支运行 `python3 pipyard.py inbox --find-question`（Windows 用 `py -3 pipyard.py inbox --find-question`）。等提示出现后，单独输入一行 `人数上限`。只在本机保存的发出内容中查找，忽略大小写，跳过回复和原生会话历史。`matches` 从新到旧列出匹配的投递，不显示正文。请保管好编号。

多轮命中时，换更长的片段再查。核对时间和收件人完整编号后，用 `inbox --detail KEY` 打开选中的一条。同一 `batch` 里可能还有问题内容不同、未出现在结果里的收件人。

**在终端一次查回同一轮的回复。** 在主分支运行 `python3 pipyard.py inbox`，复制那道题的 `batch` 值，替换 `python3 pipyard.py inbox --batch-replies BATCH` 里的 BATCH。命令只查这次发送中仍待确认的回执，每份查一次，按收件人顺序在终端显示私人回复。不会重发或开启新一轮。每份待查的 Codex 回执最多回查 1,024 条记录。

如果 `saved` 为 6、`answered` 为 4，就看看剩下两条。某条的 `lookup` 为 `unavailable` 表示这次未能核实，可用它的 `key` 运行 `inbox --recheck KEY`。

**看到 2/2 就是全员回复了吗？** 这只能确认现存的两份投递都有回复。被拦截的发送不计入，收件箱只保留最近 200 份投递。如果出现 `historyWarning`，这一轮正好碰到保存上限，较早的记录可能已被移出。查收缺少的那份时，用原始结果中同一行的编号和回执运行 `python3 pipyard.py wait FULL_UUID RECEIPT`（Windows 用 `py -3 pipyard.py wait FULL_UUID RECEIPT`）。没有回执就标为未知，避免重复发送。

**看到一半，收件人从名单消失了？** 主分支 `main` 可在同一个 **对话** 窗口点 **显示全部并回到刚才的纸条**。收件人已回到名单时，点 **回到刚才的纸条**，就能回到原题。

**关了原来的标签页，怎么查迟到的回复？** 打开 **对话**，选中待确认的消息，点 **单独查收**。即使超过 24 小时，也能按原回执查这一条。看不到收件人时先点 **另有 … 条不在当前名单，点此查看**。终端里先运行 `python3 pipyard.py inbox` 找到这条消息的 `key`，再运行 `python3 pipyard.py inbox --recheck KEY`。Codex 单次最多回查最近 1,024 条记录。查收不会重发或开启新一轮。没有保存的消息仍需用原会话编号和回执运行 `wait`。

### 给两位评审一个目标

请在 [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip) 单独解压出的 `pipyard-agents-main` 目录操作。

将两个占位符换成可接收消息的完整会话编号。以下命令会实际发信，可能消耗模型额度。

**macOS / Linux**

```sh
printf '%s\n' '六人组队上线还差什么？' | python3 pipyard.py coordinate CLAUDE_UUID CODEX_UUID --role 评审 --role 测试 --review --timeout 120
```

**Windows（cmd 或 PowerShell）**　选两个可收信的 Codex 对话或本机助手。看到 `Goal` 提示后输入一行目标，例如「六人组队上线还差什么？」

```bat
py -3 pipyard.py coordinate UUID_ONE UUID_TWO --role reviewer --role tester --review --timeout 120
```

成员收到共同目标和各自分工。默认只问一轮。加上 `--review` 后，只有全部收到格式有效的 READY 或 REVIEW，且至少一人要求 REVIEW，才进入最后一轮。成员间只传递票数。最多两轮，回信不明确、成员不可达、身份改变或超时都会停止跟进。缺回信用原回执查收。两轮共用时间预算，已开始的客户端调用可能更久。问题要求只读评审，实际权限由各客户端控制。最终执行由你决定。

**遇到 `team_unavailable`？** 主分支的 `hint` 会说明哪一轮没有发出。`Recipient 2` 指命令里的第二个收件人。运行 `python3 pipyard.py list`（Windows 用 `py -3 pipyard.py list`），核对完整编号和收信状态。若第二轮停止，第一轮的答复仍在 `rounds`，请勿重发第一轮。

## 带一张村庄明信片回家

去[看看 Yuzu 的星夜小岛](https://pipyard.dev/#card/zh/8/night)，或[欣赏晚霞下 Bean 的薄荷绿小桥](https://pipyard.dev/#card/zh/3/sunset/mint)。挑一位村民，选好时段和桥色，保存 1200 × 630 的 PNG，或点 **复制链接**。朋友打开后可以带着同款小桥进村，再给它换个颜色。

明信片只使用八位虚构村民。链接只含语言、村民编号、时段和可选的桥色。进村不会发送纸条。练习模式和真实看板都没有明信片入口。

[![Yuzu 的像素明信片，月光下的村庄亮起路灯](.github/media/postcard-zh.png)](https://pipyard.dev/#card/zh/8/night)

## 常见问题

**Codex 对话关闭了，消息会自动唤醒它吗？** Pipyard 调用 [`codex queue`](https://developers.openai.com/codex/cli/reference#codex-queue) 时不带 `--resume`。回执只说明消息已入队，有时需要打开原对话才会处理。查询回复时，Pipyard 通过标准输入输出只读访问 [Codex app server](https://developers.openai.com/codex/app-server)。

**为什么有时没法发给 Claude？** 对方正在忙、输入框里有草稿或建议、出现弹窗，或者终端布局无法识别，都可能使发送暂停。重试前请先看看原窗格里是否已有待发送文字。[iTerm2 已把 AppleScript 接口标为弃用](https://iterm2.com/documentation-scripting.html)，升级终端后可能出现兼容性变化。

**哪些内容需要保密？** 真实看板请留在本机使用。会话名、截图、回执和回复可能包含隐私。消息可能进入本地历史记录，发送给对方配置的模型服务商，消耗额度或触发工具。不要发送密钥，只给每个助手必要的权限。建议从只读模式开始。

本机链接含访问凭证，请勿分享。持有链接的本机用户可以查看会话信息，点击读取最近的 Claude 回复。Pipyard 会检查已登记 Codex 会话的本地任务时间。启用 `--recent-codex`、`--active-codex` 或 `--working-codex` 后，还会在近期更新的会话文件末尾最多 256 KiB 内匹配执行标记，不展示这些文件中的对话正文。怀表表示近期活跃，未确认此刻还在运行。
