# Pipyard

**Host a local group chat with Claude Code and Codex.** Ask 2–6 agents what’s blocking release. Each replies to you. See who’s missing in your pixel village or farm and choose which replies to quote back to the team.

**[Try the scripted demo](https://pipyard.dev/#discuss/en)** · **[View my sessions (read-only setup)](https://pipyard.dev/guide.html#view)** · [Find a missing reply](https://pipyard.dev/roll-call.html) · [简体中文](README.zh-CN.md)

Send the first question and choose **Quote Nori**. Expand **All recipients (3)** above the preview. Nori’s reply is quoted, and Pico, Nori and Peach are all on the list. Send round two to see who picks up the work. The scripted demo needs no install, account or model calls.

[![Animated example of a Pipyard discussion. Quote Nori’s Claude Code update so Pico in Codex can offer to test both shortcuts.](.github/media/discussion-en.gif)](https://pipyard.dev/#discuss/en)

All three agents reply to you. Nori spots two missing shortcuts. Quote Nori’s full update, then open **Compare Pico’s replies** in the launch plan. You’ll see Pico’s original question, the quote you included for all three and Pico’s offer to test both shortcuts. You can also try quoting just one word and open **Quote history** to see what you shared.

**[How to use Claude Code and Codex together for code review](https://pipyard.dev/claude-code-codex.html)** · Ask Claude Code and Codex to review a six-seat limit. Quote the bug and check whether the test catches it. Includes two prompts and the expected results.

Choose **Copy demo link** under the launch plan to let a teammate try it. They start at round one in your language. Your messages stay on your page.

**Want to switch languages?** Choose **中文** beside Launch crew. If you’ve edited the question or started a round, you can open a fresh Chinese demo in a new tab and keep your work here.

Stop any practice dashboard with Ctrl+C. [Download the latest main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip), extract it separately and open a terminal in `pipyard-agents-main`. Keep v0.2.0 for offline practice only. Its `inbox` command can accept abbreviations that change or clear history. Use main for session discovery, teams, skills, receipts and history.

Alternatively, in a fresh folder run `git clone --branch main --depth 1 https://github.com/PHY041/pipyard-agents.git pipyard-agents-main` then `cd pipyard-agents-main`. [Check the main folder and Python version](https://pipyard.dev/guide.html#folder).

**Ready to try your own team?** Under the launch plan, choose **View my agents · read only** and pick your operating system. To skip idle Codex threads and recent activity hints, check **Find active Codex threads** and choose [**Working only**](https://pipyard.dev/guide.html#view-working). Run the command in `pipyard-agents-main`, then open **View only → Set up a group discussion → Who can join?** to check the roster without sending anything. You can skip offline practice.

> “Ask the frontend Claude, the docs Claude and my Codex reviewer what’s blocking release. One sentence each. Don’t change anything.”

With the skills installed, you can ask this in a conversation. Each recipient keeps its own context. You can also use the dashboard or CLI directly.

[Explore the village](https://pipyard.dev/#village/en) · [Practice offline](https://pipyard.dev/#practice) · [Visit the farm](https://pipyard.dev/#farm) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

## Send your first note offline

[Help Bean paint the bridge](https://pipyard.dev/#bridge/en) in the public demo. Choose coral or mint, follow your reply across the island and watch Bean return to idle. Pick **Repaint or share** to [take a postcard home](#take-a-postcard-home). No install or account needed.

To send a real note to two local Python workers, start **practice mode** with Python 3.10+. Practice runs offline, skips terminal discovery and uses no accounts, AI credits or third-party packages.

**Want a group discussion?** In the demo’s setup window, switch from **Offline notes** to **Group setup**. This keeps your operating system selected and shows a read-only command. If you already copied a command, copy the new one and run it in `pipyard-agents-main`. On an empty local dashboard, look for **Try a team in two terminals** to play both roles yourself.

**Offline practice only.** [Download the stable v0.2.0 ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/tags/v0.2.0.zip). Extract it and open a terminal in `pipyard-agents-0.2.0`, beside `pipyard.py` and `docs`.

For the same release with Git, run `git clone --branch v0.2.0 --depth 1 https://github.com/PHY041/pipyard-agents.git pipyard-agents-0.2.0` and then `cd pipyard-agents-0.2.0`.

No skills are needed for practice. Ignore the old practice page’s suggestion to switch to live sessions in the same terminal.

**Terminal only.** Run `python3 pipyard.py ask --practice` (Windows `py -3 pipyard.py ask --practice`). Echo replies `Hello, village!` and Tally replies `Characters: 15`. You’ll also see this example if your pipe sends no data. The command prints both results as JSON and clears its temporary mailboxes on exit.

**Check your own input.** Pipe one nonblank line of up to 500 characters. Try `printf 'Review seat 6\n' | python3 pipyard.py ask --practice` or, in PowerShell, `'Review seat 6' | py -3 pipyard.py ask --practice`. Look for `Review seat 6` and `Characters: 13`. Both replies come from local Python workers.

**Checking a script?** On `main` (after v0.2.0), append `--require-input` to either practice command above. An empty pipe now exits with an error and no JSON. With input, compare Echo’s reply to the intended line. Two replies alone can’t tell you whether the right text arrived.

**Pixel dashboard on macOS or Linux**

```sh
python3 pipyard.py serve --practice --open
```

**Pixel dashboard on Windows**

```powershell
py -3 pipyard.py serve --practice --open
```

Click **Try both**, edit the prefilled note and click **Send**. Try `你好🌱`. **Echo** returns `你好🌱` and **Tally** replies `Characters: 3`. Tally counts Unicode code points after trimming whitespace at both ends.

**Pass a reply from Tally to Echo.** After both replies arrive, check the count in the mailbox and click **Send count to Echo**. Only `Characters: 3` goes to Echo in this step. Pipyard checks Echo’s new reply against Tally’s original count. Try a longer note to see the result change. Both workers are local Python programs. Each handoff takes a click.

**See your own agents next.** In the practice mailbox, open **View your own agents · read only**. To include unregistered Codex threads, check **Find active Codex threads** and choose **Working only** or **Working + recent**. Copy the read-only command. Stop any practice dashboard with Ctrl+C. [Download the latest main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip), extract it separately and open a terminal in `pipyard-agents-main`. Run the copied command there.

### Choose a mode

Pick one mode per server. On Windows, replace `python3` with `py -3`. See the [setup guide](https://pipyard.dev/guide.html) for live connections.

| Command | What it does |
| --- | --- |
| `python3 pipyard.py serve --open` | Try the scripted Launch crew discussion locally. |
| `python3 pipyard.py serve --practice --open` | Pass notes between Echo and Tally offline. No team discussions. |
| `python3 pipyard.py serve --live --open` | See local sessions in a read-only dashboard. For Codex, show [registered threads only](https://pipyard.dev/guide.html#view-registered). |
| `python3 pipyard.py serve --live --working-codex --open` | Only show Codex threads reported as working. Keep other providers visible. Read only. |
| `python3 pipyard.py serve --live --active-codex --open` | Start with working and recently active Codex threads alongside other providers. Read only. |
| `python3 pipyard.py serve --live --recent-codex --open` | Find recent Codex threads, including ones you haven't registered. |
| `python3 pipyard.py serve --live --send --open` | Pin 2–6 eligible agents, host a discussion and track replies across teams. |

**Local link expired?** Keep the old tab open. If it had already connected, you can still read its teams, drafts and replies. It stops updating and sending. Use **View text** for a note you set aside while changing recipients. Copy anything you need before reloading or closing. Open the new local link in another tab and check the original sessions. Do not repeat a pending request.

### Who’s typing and who’s grazing?

Switch between **Village** and **Farm** at the top of the map. Cows and ponies type when busy, graze when idle and show an amber exclamation mark when they need you. Pick an animal to see its task or open the red mailbox on the path. Switching keeps your selection, filters, teams and mail intact and sends nothing. Your browser can remember the scene. Reloading still clears teams and notes.

[Visit the farm](https://pipyard.dev/#farm) · [Open a sunset farm postcard](https://pipyard.dev/#farm-card/en/1/sunset/mint)

[![Demo agents on the farm, with a typing cow and a grazing pony](.github/media/farm-en.png)](https://pipyard.dev/#farm)

### Pin a team for repeat questions

In the [demo](https://pipyard.dev/#village/en), click **Discuss** beside **Launch crew** to open the scripted discussion. After the first round, **Continue** brings you back. Click the team name to check the members or write a separate note.

**Try saving a question.** Edit the Launch crew example and choose **Save question & close**. Click **Draft → Restore question** to get your words back in this tab. Pick any quotes again. **Discard draft** brings back the example. Closing with × or Esc skips the initial save.

Click **Select**, pick 2–6 villagers and click **Pin this team**. Name the team and check its members. On a live dashboard with messaging enabled, **Pin and discuss** opens a blank question. Nothing is sent. Choose **Just pin** or press Enter in the name field to save the team for later in this tab. In the demo, choose **Pin team**.

**A teammate is busy?** You can pin a known busy session or a registered Codex thread and start a draft. Delivery still checks availability and identity. In the farm, pick a team pen to open its discussion. Choose **Roles** to give it a goal, assign seats or switch to sheep. These notes stay in this tab.

**Want another reviewer?** On the live farm, choose **+ Add** on the team’s pen. Check the full IDs and confirm up to six members total. If there’s a draft or an earlier round, start a new team. The original keeps its history. Adding someone sends nothing and lasts only in this tab. [Can’t find the pen or reviewer?](https://pipyard.dev/guide.html#add-reviewer)

**Looking for Claude Code and Codex sessions on the same project?** If both session names include `Orbit`, search the live roster for `orbit claude`. Click **Select** and pick the right session. Change the search to `codex orbit` and pick the second one. Word order doesn’t matter. The count shows how many matches are eligible. **Review picks** shows both full IDs, even when the search hides your first pick.

**Who gets a message when the map is filtered?** A pinned team keeps all its recipients. For example, **Working only** can hide an idle Codex thread that still belongs to the team. The pin shows how many are hidden. Before sending a note or discussion round, check their names and seat numbers above **Send**. To leave someone out, close the draft and select a smaller group.

**Which team needs me?** Open **Mailbox → Team follow-ups** on the live dashboard. The yellow number counts pinned teams with replies to review or check across every round in this tab, including teams hidden by filters. A team with three pending replies counts once. Teams with only checks in progress appear last and don’t increase the badge.

Choose **Open** to jump to the first reply you can check or review. Reviewed items appear last. The back arrow returns to the mailbox. To pick up a draft first, open the discussion from its pin. Opening a discussion never sends a message or checks a receipt. Sending another round addresses the whole team.

**Why can’t I send the next round?** If someone drops out, look above **Send** for their seat, platform and status. Expand **Check original IDs** to tell namesakes apart. Keep the discussion open to preserve your question and selected quotes. When the original team is available again, check the preview and click **Send**. Reconnecting never sends a round automatically.

**Lost a team after filtering?** Look for **Hidden discussions** above the roster. The counts cover every round in those teams. For example, **2 pending** could mean two replies in one team or one in each of two teams. Expand the list or search by team name to see which team needs you. **Draft** and **Continue** keep your filters in place. The next round still goes to the whole pinned team.

**Remember the agent but forgot the team name?** Exit multi-select, click the agent on the map or roster and expand **Related discussions**. You’ll see their pinned teams with a draft or earlier round in this tab. Open a team to check who still owes a reply. If two agents look alike, paste the full session ID into the roster search to find a unique visible match. Opening a discussion sends nothing. The next round goes to the whole team when you send it.

**Need to switch teams mid-question?** This tab keeps one unsent question per live discussion. Click **Draft** to jump to **Restore question**. Check the team name at the top, then click the button or press Enter to restore just your words. Select any quotes again and check the preview before sending. Typing a new question replaces the draft. **Discard draft**, sending the round, unpinning the team or reloading the page clears it.

**Missing a checkbox?** In a live team picker, click the status next to an unavailable agent to see why. **Not registered** shows a Codex thread’s full ID and, after a successful scan, a command you can run to register it. Check the ID first. Opening these instructions keeps your other picks and sends nothing. A registered Codex thread can accept a queued note while working. Claude Code needs an idle, supported pane.

Pins live in the current tab until you unpin them or reload. In a live dashboard with `--live --send`, Pipyard checks each full ID, provider, name and availability before dispatch. If a member is missing, ambiguous, changed or unavailable, the team is blocked. A namesake never takes their place. Delivery can still be partial after it starts.

### Host a group discussion with Claude Code and Codex

Stop any practice dashboard with Ctrl+C. [Download the latest main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip), extract it separately and open a terminal in `pipyard-agents-main`.

[Stuck on your first chat? Check the setup and track a missing reply without resending.](https://pipyard.dev/guide.html#first-help)

**Starting from a read-only dashboard?** Click **View only → Set up a group discussion → Who can join?** Eligible agents appear first. Search by name, platform or ID. Expand an unregistered Codex thread and check its full ID. Select the `bind` command to copy it. New arrivals won’t clear your selection. If the command disappears, discard the copy and check the thread again. Reviewing the list never registers a thread or sends a message.

**No match for an idle thread?** If the map filters Codex by activity, choose **Include all Codex for this search** after the scan completes. This retries your query against the scanned threads. The map and restart command keep their filters. Choose **All** under Codex in the new tab to see idle threads.

**Two agents look alike?** Choose **Select full ID** beside an eligible candidate to highlight just its ID. Nothing is copied. If you need it after restarting, save it privately before copying the restart command. Paste the ID into the new roster search and verify the name and platform.

**Empty dashboard?** If local mailboxes are available, choose **Try a team in two terminals**. You play both roles. With one eligible agent, clear the candidate search and choose **Add a manual mailbox** to answer alongside it.

Run each suggested `join` command in a new terminal in `pipyard-agents-main` under the same OS account. Keep the terminals open. The list refreshes automatically. [Manual replies](#join-the-village-yourself) stay on disk.

Choose **Back to setup** for the restart command. It keeps Codex discovery and resets search, platform and status filters. Copying it leaves this dashboard read only. Run it in `pipyard-agents-main` only if you want to enable messaging. Keep the new link private. Messages can trigger tools and incur charges.

**Already able to send?** Keep the dashboard open. If fewer than two members are eligible, choose **Add a manual mailbox** or **Add two manual mailboxes** above the roster. Clear your search, status filter and **Codex only** to see this option. Each `join` runs in its own terminal. Once enough members are eligible, click **Choose members**. You can keep your first pick while someone joins.

**Which mailbox is mine?** Paste the full ID printed by `join` into the roster search. Click **Select** if needed and check the match. Replace the search with the next ID and check that member too. The first pick stays selected.

**No match for a full ID?** The roster keeps your full ID when you change filters. If a Codex task has finished, choose **All** under Codex to include idle threads on the map. The search still requires a unique ID. Check the name and platform before selecting a match.

Before pinning a team or writing a note, click **Review picks** to compare platforms and full IDs, including anyone hidden by your search. Click **Remove** to drop one recipient without clearing the search. Changing platform or status filters can remove members from an unpinned selection.

When you write to selected agents, the draft shows each recipient’s platform and full ID. A search can hide someone without removing them. Check the highlighted names before sending.

**A recipient left while you were typing?** The old draft stays blocked. Choose **Keep text and choose again**, select fresh recipients and open a new note. Check their IDs, then click **Restore draft text** in the empty editor. Only the text carries over. Check plan mode again if needed. Restoring never sends. One draft can be held in this tab until you restore it, discard it or reload the page.

**Ready for round one?** Click **Pin this team**, check the IDs and choose **Pin and discuss**. Already pinned the team? Click **Discuss** beside its name. If the shortcut is missing, click the name to check for unavailable or hidden members and choose **Group discussion**. For a one-off message, choose **Write a note** instead.

**Lost a pick while naming the team?** Keep the review open. A Codex task can drop out of **Working only** while Claude Code stays selected. When all original members are eligible again, check the IDs and click **Restore selection**. This keeps the team name and original order. You still choose whether to pin or start a discussion.

**Who’s waiting on whom?** Click **Insert check-in** to ask each agent what’s done and what they still need. This fills an editable draft without sending. It appears only for an available team in an empty first round with no saved draft. Check the recipients and preview before clicking **Send round 1 to all**.

**Picking up yesterday’s work in a new tab?** Select the same sessions again, check their IDs and pin the team. In the empty first round, choose **Insert recap** to ask what was decided or ruled out and why. Add a topic, review the draft and send when ready. Each agent answers from its own context. Pipyard doesn’t restore the old tab or import previous replies.

**Who can help next?** Replies come to you first. If one agent needs mobile test results, quote just that request. With the question still blank, check the seat numbers, quote types and recipient count. Click **Insert follow-up** to draft a question about who can help and what they need. Edit it and review the preview before sending to the whole team.

- **Quote full reply** includes one complete reply from the last round.
- **Quote part** lets you select one passage from that reply. For example, highlight “The guide still needs two shortcuts” and leave a private link out. Confirm the selection, then ask who can test the shortcuts. Opening the picker clears any full quote for that seat, even if you cancel.

If you have a draft, restore it before choosing quotes. Restoring clears the current selection. If the suggested follow-up won’t fit, shorten the quotes or write your own question within the 500-character message limit.

**Who gets the quote?** Expand **All recipients** above the preview to check each member’s seat, name and platform. A **Full quote** or **Excerpt** badge identifies whose words appear in the preview. Everyone on the pinned team is a recipient, including members hidden by filters.

**Two agents with the same name?** On a live dashboard, check **Quote sources** below the message preview. Match each seat number to its name, platform and **Full reply** or **Excerpt** label. Select an underlined name to jump to the original reply. Your question and quotes stay intact. Press Tab to reach the quote controls.

**Need a different passage?** Choose **Edit** beside an excerpt. The original passage is highlighted. Select a new one and confirm to replace just that excerpt. **Cancel** or Esc keeps the original. **Remove** drops that quote.

The next round goes to the whole pinned team when you send it. Pipyard keeps the source labels local.

Check the full message for private details and missing context before sending. Each quote carries a seat number. Selected passages are labeled `excerpt` and whitespace is collapsed to keep the message on one line.

**Where did this reply go?** Once you submit the next round, look below the original reply. Click **Full quote** or **Excerpt** to see the exact message you submitted. The back button returns to that reply without changing your draft. **Not quoted** means you didn’t use the quote controls for that reply. You might still have typed the same words yourself.

**Did the team get the update?** Open **Quote history** and pick two consecutive rounds. Compare the quotes you selected with each member’s reply status in the next round. For example, Nori’s update can be in the message while Pico’s reply is still unconfirmed. A reply alone doesn’t establish agreement.

**Who hasn’t replied to this message?** In a live discussion, open the message above the table or expand **View full message** under a question. If you see **1/2 replied** and **#2 · Pending ↓**, click seat #2 to find the missing reply for that round. The jump won’t check a receipt or resend anything. A reviewed failure still counts as a missing reply.

**Everyone replied in round two. What about round one?** Look below the latest reply count. A single earlier gap shows its round and seat. For several missing replies, the summary counts how many are pending, need review or are already being checked.

- Use **Check reply** for one pending receipt or **Check pending** for two or more. Both check the original receipts without resending.
- For a blocked, failed or untraceable message, click **Review session** to see the original question and the member’s full ID. Match both in the original session. Do not resend while delivery is uncertain. Opening this card uses only this tab’s history.
- After checking the original session, choose **Mark reviewed** to clear just that reminder in this tab. The original status and missing reply stay visible. To restore the reminder, choose **Reviewed → Undo review** on that round and seat.
- If the same team has more to check, choose **Next follow-up** to jump to the first remaining item. Your draft and selected quotes stay in place. Nothing is sent or checked automatically. **Back** or **Esc** returns to the item you just reviewed.

**A pin shows “1 late”?** Pipyard first confirmed an earlier reply after the next round had started. Open the team’s discussion, expand **Late replies** and choose the round and member to jump to the answer. It was left out of that next round’s quotes. The count stays with this discussion, even after you read the reply. Following a link keeps your draft and sends nothing.

**Which terminal needs my reply?** For a pending **Manual reply**, expand **Match terminal IDs** and match the full ID to the one printed when you ran `join`. Check the round, type one line and enter the 4-digit code in that terminal. If the reply is still missing, choose **Check reply**.

Each round requires a click. Members receive the same note and reply individually. There is no automatic relay. The 500-character limit includes the question, quotes and instructions. Close and reopen the same pin to continue. Unpinning or reloading clears the discussion from this tab. Recipients can retain delivered messages.

### Does everyone have the same plan?

Open **Launch crew → Write a note → Check a plan for conflicts → Send** in the demo. Three replies come back. One teammate still has work left before launch. See who disagrees and read their reason in the mailbox. The demo uses a fixed example and keeps your draft.

In a live group, enter your proposal and preview the full note before sending. The 500-character limit includes the instructions. Each recipient sees the same proposal, never another recipient’s answer. Only an explicit `[ALIGNED]`, `[CONFLICT]` or `[UNKNOWN]` followed by a reason on one line counts as a position. Check other wording yourself. Missing replies stay separate. Even unanimous agreement grants no approval and triggers no follow-up.

## Join the village yourself

Stop any practice dashboard with Ctrl+C. [Download the latest main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip), extract it separately and open a terminal in `pipyard-agents-main`.

Want to answer a question alongside Claude Code or Codex? Open two interactive terminals in `pipyard-agents-main` under the same OS account. Try a fresh tab in macOS Terminal, a Linux terminal, Windows Terminal or the VS Code integrated terminal. **Join** opens a new manual mailbox. It leaves existing terminal sessions alone.

| Terminal | macOS or Linux | Windows |
| --- | --- | --- |
| 1 · Join as Me | `python3 pipyard.py join Me` | `py -3 pipyard.py join Me` |
| 2 · Open the live dashboard | `python3 pipyard.py serve --live --send --open` | `py -3 pipyard.py serve --live --send --open` |

Select **Me** with the envelope and **Manual reply** label. Match its full ID to terminal 1, then ask “Which color should we ship?” In terminal 1, type a reply and check the preview. Enter the four digits shown there to send, or press Enter to skip. Ctrl+C leaves the village.

The manual mailbox runs locally without an AI account. The live dashboard also discovers other agents. Select only your own mailbox for this test. Anyone using the same OS account can access local mail, and replies remain on disk. Keep secrets out of notes. [Terminal-only instructions and privacy details](docs/WORKERS.md#join-as-a-person).

## Connect your agents

Use `pipyard-agents-main` from the separately extracted [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip).

**Check live connections.** An empty village shows setup tips for each source. Click **Refresh** to check now or wait about 12 seconds for the next automatic check. Once agents appear, open the village menu to see these checks.

Run `python3 pipyard.py doctor` (on Windows, `py -3 pipyard.py doctor`) for JSON counts and per-source status codes. The report omits titles, UUIDs and raw errors. It checks discovery only, sends no messages and registers no agents. When matching Claude processes to iTerm2, macOS may request Apple Events permission.

Use the integrations you need. Each live agent requires its own installed, configured client.

| Agent | How it connects |
| --- | --- |
| Claude Code in iTerm2 on macOS | Discover existing CLI sessions. Sending checks the target process, pane and empty prompt before submitting. macOS may ask for Automation access to iTerm2. |
| Claude Code in other terminals on macOS or Linux | Guarded delivery to eligible tmux panes. Read-only inventory for detectable sessions in Terminal.app, VS Code and other terminals. |
| Codex | Register specific threads. Pipyard queues text by thread UUID and checks for replies separately. |
| Other CLIs on macOS, Linux or Windows | Try an [offline echo](docs/WORKERS.md#practice-with-two-local-workers). For Gemini CLI or another trusted command, [start the worker in the project you want reviewed](docs/WORKERS.md#register-an-agent-you-trust). Each note starts a new process. |

### Install the Pipyard skills

Stop any practice dashboard with Ctrl+C. [Download the latest main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip), extract it separately and open a terminal in `pipyard-agents-main`. If already installed, compare both copies first with `python3 pipyard.py doctor --skills` (Windows `py -3 pipyard.py doctor --skills`).

**Only have `SKILL.md`?** Use the full main folder with `pipyard.py`, `docs/` and `skills/`. Use Python 3.10 or later. On Windows, replace `python3` with `py -3`.

1. Try `python3 pipyard.py ask --practice` offline. Echo and Tally should both report `answered`. This works without installing skills.
2. To add both skills, run `python3 pipyard.py install` (Windows `py -3 pipyard.py install`) in `pipyard-agents-main`. It copies the scripts and instructions into `~/.claude/skills/pipyard` and `~/.codex/skills/pipyard`. It also updates previous Pipyard installs.

**Reading the skills check.** It compares the installed files offline without discovering sessions or changing either copy.

- `match` means the expected files match this download. Check the client menu separately.
- `different` lists changed, missing or linked files. Local edits can be intentional. Review and back them up before updating.
- `missing` means the install folder is absent. For `unmanaged`, `shared_instructions` or `unreadable`, leave the folders in place and use the downloaded project directly.

**Existing unrecognized skill?** Neither skill changed. If you recognize a listed folder as your own manual copy of `SKILL.md`, back it up, move it outside the skills directory and retry step 2. If unsure, leave the folder alone and use the project commands directly.

For Claude-to-Claude messages the Claude skill prefers [native cross-session messaging](https://code.claude.com/docs/en/cross-session-messaging). The receiving session may hold or refuse messages.

<details>
<summary>Installed Pipyard but can’t find it in Claude Code or Codex?</summary>

Check each installed copy offline from any folder. Run one line at a time. In Windows PowerShell, replace `python3` with `py -3`.

```sh
python3 "$HOME/.claude/skills/pipyard/pipyard.py" ask --practice
python3 "$HOME/.codex/skills/pipyard/pipyard.py" ask --practice
```

In Windows Command Prompt (`cmd`), use these two lines instead.

```bat
py -3 "%USERPROFILE%\.claude\skills\pipyard\pipyard.py" ask --practice
py -3 "%USERPROFILE%\.codex\skills\pipyard\pipyard.py" ask --practice
```

Each command should show two `answered` results. Echo returns `Hello, village!` and Tally returns `Characters: 15`. Both are local Python workers. This check never contacts your agents or registers a thread.

- **One command fails** — Check that its folder contains both `pipyard.py` and `practice.py`.
- **Both pass** — Look for `/pipyard` in [Claude Code](https://code.claude.com/docs/en/skills) and type `$` in Codex CLI to look for `pipyard`. No need to submit a prompt. Pipyard installs its Codex copy under `~/.codex/skills`. The [Codex guide](https://learn.chatgpt.com/docs/build-skills) lists `~/.agents/skills` for personal skills. If the skill is missing from the menu, you can still [open the read-only dashboard](https://pipyard.dev/guide.html#view-registered) from the downloaded project folder.

</details>

### Find and register Codex threads

Use `pipyard-agents-main` from the separately extracted [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip).

**Does my Codex CLI list the options Pipyard needs?** Before registering a thread, run `python3 pipyard.py doctor --codex-cli`. On Windows, use `py -3 pipyard.py doctor --codex-cli`. This optional check runs two help commands. It skips session discovery and sends no messages.

| Result | What to check |
| --- | --- |
| `queue` | Look for `--thread` and `--message` in `codex queue --help`. Pipyard uses these to address the question. |
| `app-server` | Look for `--stdio` in `codex app-server --help`. Pipyard uses it to read replies. |

Two `flags_listed` results mean the help text lists all three options. You still need a configured client and a registered thread. For `cli_missing`, check your PATH. For `check_help` or `help_unavailable`, inspect the matching help command above before sending a real question. You can always [practice offline](#send-your-first-note-offline). The regular `doctor` command checks discovery and can show an eligible thread even if a command is unavailable.

**Missing Codex sessions?** The default dashboard shows registered threads. Add `--recent-codex` to a live dashboard, then choose **Codex only**. Pipyard asks the local Codex CLI for up to 50 recently updated, unarchived threads on the current account. Registered threads stay visible, even outside that window. The list refreshes about every 30 seconds while the dashboard is visible. It shows titles and IDs, without conversation previews. Threads with activity appear first. Choose **Working** for reported execution or **Recent activity** for local signals in the last three minutes. A separate CLI process can miss Desktop runtime state.

**Too many Codex threads?** Choose **Working only** under Codex, or launch with `--working-codex`. Only Codex threads reported as working in the last scan stay on the map. Claude Code and local workers remain visible. Selecting the same Codex filter again keeps your search and results. Choose **All** (`--recent-codex`) for the full list. Reloading restores the launch setting. Filters leave pinned teams and delivery permissions intact.

**Working only shows zero?** The CLI can miss Desktop tasks. If other agents are visible, look below the Codex filters for a count of threads with activity in the last three minutes. Choose **Working + recent** (`--active-codex`) to include them. Some may have finished already.

**Who needs my input?** When Codex reports a thread waiting for approval or input, an amber count appears below the Codex filters in either focused view. Select it to see just those titles and IDs, then review the requests in the original threads. Opening the list keeps your map filters and selected recipients intact.

**Why is the “Codex only” list empty?** New matches appear automatically. When the scan finds activity hints but no reported work, choose **Include recent activity** to see just those threads. If the scan fails or finds no Codex threads, choose **Show all platforms** to see agents elsewhere without changing the activity filter.

**When does a finished task leave the map?** Between CLI scans, the dashboard rechecks local activity hints when the roster refreshes. A recorded completion or cancellation clears the hint, so that thread leaves the filtered view. Without a reported status, a thread waiting for approval may still look recently active.

**Which agents still need attention?** Select **All** under Codex, then choose **Watch** below the live map to follow **Working**, **Needs you** and **Recent activity** together. Combine it with **Codex only** to hide other providers. When the last match disappears, the map stays quiet until another session matches. Choose **All** to clear the status filter. Switching filters never sends a message.

**Register a Codex thread.** Newly discovered threads are view-only even with `--send`. Select one to check the full ID and see its registration command. Inside Codex, `python3 pipyard.py bind` uses `CODEX_THREAD_ID`. Only use that shortcut if the variable identifies the thread you want.

**Got “Full UUID required” or working in another terminal?** Match the full ID from `discover` to the intended Codex thread and replace `FULL_UUID` with it. If you can’t confirm the ID, stop before registration. A matching title alone isn’t enough.

**Missing an older Codex thread?** `discover` requests up to 20 recently updated, unarchived threads on the current account. On `main`, try `python3 pipyard.py discover --limit 50` (Windows `py -3 pipyard.py discover --limit 50`). Choose 1–100 for one page. Keep names and IDs private. This lookup never registers a thread, changes dashboard filters or sends a message.

Keep the double quotes around the display name. Run the first three steps in your column, one at a time.

| Step | macOS / Linux | Windows (cmd or PowerShell) |
| --- | --- | --- |
| Find threads | `python3 pipyard.py discover` | `py -3 pipyard.py discover` |
| Register the verified ID | `python3 pipyard.py bind FULL_UUID "My Codex"` | `py -3 pipyard.py bind FULL_UUID "My Codex"` |
| Check the roster | `python3 pipyard.py list` | `py -3 pipyard.py list` |
| Optional · remove registration | `python3 pipyard.py unbind FULL_UUID` | `py -3 pipyard.py unbind FULL_UUID` |

## Ask several agents at once

Use `pipyard-agents-main` from a separately extracted [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip).

**In the dashboard**, open **Mailbox** in the tab you sent from. If two of five agents have replied, **Check pending** looks up the remaining eligible receipts without sending another message. It skips blocked or failed deliveries and notes without receipts. For earlier notes, use **Check reply** on each one. Reloading clears the mailbox.

**Mailbox empty after a reload?** If you had [local chats enabled](#keep-replies-after-a-command-exits) when you sent the question, check **Chats**. On `main`, choose **Open saved chats** if it appears in the empty Mailbox. This opens the list without reading any replies. Enabling chats now won’t recover unsaved notes. Check the original session or use `wait` with the original ID and receipt before asking again.

**Need a separate inbox for each role in a new workflow?** [Agent-to-Agent Messaging](https://github.com/PHY041/agent-to-agent-messaging) offers local inboxes through a CLI, MCP tools or a file exchange. It uses a separate database. Pipyard does not copy your conversations into it.

Replace the placeholders below with one to six distinct full UUIDs from `list`. The live `ask` command sends one plain line of up to 500 characters, then checks accepted deliveries in parallel. Live agents can use tools and paid quota.

**macOS / Linux**

```sh
printf '%s\n' 'What is blocking release? Reply from existing context only. No changes.' |
  python3 pipyard.py ask CLAUDE_UUID CODEX_UUID --timeout 60
```

**Windows (cmd or PowerShell)** · Pipyard can’t discover Claude Code sessions on native Windows. Replace `UUID_ONE` and `UUID_TWO` with the full IDs of two reachable Codex threads or local workers from `list`. At the `Question` prompt, type one line such as “What is blocking release? Reply from existing context only. No changes.”

```bat
py -3 pipyard.py ask UUID_ONE UUID_TWO --timeout 60
```

Results follow the input order. Each JSON row keeps the initial `delivery`, the latest `status` and any `receipt`. Only `answered` confirms a reply. An `observed` note has no matching answer yet. A `blocked`, `failed` or `unconfirmed` result does not hide other replies.

`--timeout` sets the polling window per recipient after the send phase (0–600 seconds, default 60). Zero checks once. Setup and individual lookups can take additional time.

**Send without waiting for replies.** Replace `ask` with `send` and remove `--timeout 60`. On `main`, type one line at the `Note` prompt. **Enter sends it immediately.** If you pipe the note, send one line and close the pipe.

To check a pending reply later, replace `FULL_UUID` and `RECEIPT` with the `id` and `receipt` from the same row. This checks the original delivery without sending again.

**macOS / Linux**

```sh
python3 pipyard.py wait FULL_UUID RECEIPT
```

**Windows (cmd or PowerShell)**

```bat
py -3 pipyard.py wait FULL_UUID RECEIPT
```

**Terminal stopped after you sent the question?** Use `wait` above with each recipient’s original `id` and `receipt`, even if the inbox is off. If you lost the output, check the original sessions and any previously enabled inbox. Don’t run the send again to recover a receipt.

**Calling Pipyard from a script?** On `main`, pressing Ctrl+C during `send`, `ask`, `coordinate` or `wait` gives exit code `130` when the command exits. An in-progress check can take time to finish. Stop the script’s next step and turn off automatic retries. A message may already have arrived. Even with exit code `0`, check for `answered` for each recipient before counting replies.

**Before a new question**, check the copy you’ll use with `python3 pipyard.py ask --help` or `python3 pipyard.py coordinate --help`. If it lists `--early-receipts`, add that flag to the original command. After each round finishes sending, Pipyard prints one JSON line to standard error before waiting. It includes only accepted deliveries with usable receipts. Standard output is unchanged. Keep terminal logs private. The flag doesn’t enable history or save a file.

**Already sent?** Check the original receipt in `pipyard-agents-main` from the [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip). For Claude Code, `ask` and `wait` can show `unconfirmed` with `logged: true`. The question is in the conversation, but no reply is confirmed. Saved history calls this `observed`. Only `answered` confirms a reply. Do not resend.

## Keep replies after a command exits

Use `pipyard-agents-main` from a separately extracted [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip). Spell out history flags. `--enable` starts recording, `--disable` pauses it and `--clear` deletes saved entries. Checking an original receipt needs none of these. Do not resend pending questions.

For installed skills, check `python3 pipyard.py doctor --skills` (Windows `py -3 pipyard.py doctor --skills`) from main first. Use the main CLI if the files differ.

On a writable live dashboard choose **Chats**, or run `python3 pipyard.py inbox --enable`. This is optional. Starting then, the CLI, installed skills and dashboard can share the latest 200 accepted recipient deliveries on this computer. Questions, replies, participant IDs and receipts are stored locally in plaintext in `~/.config/pipyard/inbox.sqlite3`. Update both installed skills to share it. The inbox does not import older conversations or messages exchanged outside Pipyard.

Keep a connected dashboard visible to check recent pending receipts. In a terminal, `python3 pipyard.py inbox --refresh` checks **up to four pending receipts** across the inbox. A six-person round may need another check. Use `python3 pipyard.py inbox --recheck KEY` for one missing reply or `python3 pipyard.py inbox --detail KEY` to read a saved exchange. Checking never resends.

**What happens if I pause during a check?** `inbox --disable` pauses recording and hides saved items. On `main`, an ongoing `wait` can still show you the reply, but checks started before a pause or clear can no longer save their results to the inbox. After `inbox --enable`, a fresh check may find a reply to a saved question. `inbox --clear` removes inbox entries and leaves the original client transcripts alone.

**Looking for an older note?** On `main`, open **Chats**. For conversations with multiple saved notes, click **Choose by time** to see local send times without opening the questions or marking replies as read. Select the note you want. If two notes went out in the same second, use the phrase search below to narrow it down.

**Which replies belong to yesterday’s question?** Open one saved message in **Chats**. Under **Sent together**, choose another recipient to open their copy and reply, even if you asked them a different question later. A follow-up round has a new batch.

**Remember a phrase but not the round?** On `main`, run `python3 pipyard.py inbox --find-question` (Windows `py -3 pipyard.py inbox --find-question`). At the prompt, enter a phrase like `seat limit` on one line. It searches saved outgoing text locally, ignoring case. It never searches replies or native chat history. The `matches` list shows matching deliveries newest first, without message bodies. Keep the IDs private.

If several rounds match, try a longer phrase. Check the time and recipient IDs before opening one `key` with `inbox --detail KEY`. A `batch` can include other recipients whose questions didn't match.

**Collect one round in the terminal.** On `main`, run `python3 pipyard.py inbox` and copy the `batch` value for that question. Replace BATCH in `python3 pipyard.py inbox --batch-replies BATCH`. It checks only pending receipts from that send, once each, and prints private replies in recipient order. It never sends or starts a new round. Each pending Codex check can look back up to 1,024 items.

If `saved` is 6 and `answered` is 4, inspect the two remaining entries. A lookup of `unavailable` means the check couldn't verify that reply. Use its `key` with `inbox --recheck KEY`.

**Does 2/2 mean everyone replied?** It means both saved deliveries have replies. Blocked sends never count. The inbox keeps the last 200 deliveries. If `historyWarning` appears, this round touches that limit and earlier entries may be missing. To check a missing entry, run `python3 pipyard.py wait FULL_UUID RECEIPT` (Windows `py -3 pipyard.py wait FULL_UUID RECEIPT`) with the ID and receipt from the same original row. If you lost the receipt, mark the result unknown and avoid resending.

**Did the recipient leave the roster while you were reading?** On `main`, choose **Show all and reopen last note** in the same **Chats** window, or **Reopen last note** if the recipient has returned. This opens the exact saved question.

**Closed the original tab?** Open **Chats** and select the pending message. Choose **Check this reply** to check just its original receipt, even after 24 hours. If the recipient is outside the current roster, choose **Include … outside this view** first. In a terminal, find the saved message's `key` in `python3 pipyard.py inbox`, then run `python3 pipyard.py inbox --recheck KEY`. For Codex, this checks up to 1,024 recent items once. It never resends or starts another round. If the message wasn't saved, use `wait` with the original ID and receipt.

### Give two reviewers one goal

Use `pipyard-agents-main` from the separately extracted [main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip).

Use full registered or reachable IDs. This example sends real messages and may use model credits. Replace both placeholders before running.

**macOS / Linux**

```sh
printf '%s\n' 'What still blocks the six-seat release?' | python3 pipyard.py coordinate CLAUDE_UUID CODEX_UUID --role reviewer --role tester --review --timeout 120
```

**Windows (cmd or PowerShell)** · Choose two reachable Codex threads or local workers. At the `Goal` prompt, type one line such as “What still blocks the six-seat release?”

```bat
py -3 pipyard.py coordinate UUID_ONE UUID_TWO --role reviewer --role tester --review --timeout 120
```

Each member receives the goal and their own role. Without `--review`, there is one round. With it, one valid REVIEW among a full set of READY or REVIEW answers allows **one final round**. Only vote totals travel between members. An unclear answer, unavailable recipient, changed identity or missed deadline stops follow-up. Check the original receipts for missing replies. The timeout covers both rounds, though an adapter call in progress may run longer. The requested review is read-only. Client permissions still apply. You decide what to execute.

**Got `team_unavailable`?** On main, check `hint` for the round that did not send. “Recipient 2” means the second ID in your command. Run `python3 pipyard.py list` (Windows `py -3 pipyard.py list`) to verify the full IDs and who can receive messages. If round 2 stopped, keep the answers in `rounds`. Don’t resend round 1.

## Take a postcard home

[Visit Yuzu after dark](https://pipyard.dev/#card/en/8/night) or [see Bean’s mint bridge at sunset](https://pipyard.dev/#card/en/3/sunset/mint). Pick a villager, time of day and bridge color. Save a 1200 × 630 PNG or choose **Copy link**. Friends can step into the village with the same bridge, then paint it their own color.

Postcards use eight fictional villagers. A link contains only the language, villager number, time of day and optional bridge color. Visiting sends no notes. Postcards are available only in the demo.

[![Yuzu’s pixel postcard with a moonlit village and glowing lanterns](.github/media/postcard-en.png)](https://pipyard.dev/#card/en/8/night)

## FAQ

**Will a queued Codex message wake a closed conversation?** Pipyard uses [`codex queue`](https://developers.openai.com/codex/cli/reference#codex-queue) without `--resume`. A thread may need to be opened before it processes the message. A queue receipt confirms acceptance only. Reply checks use the [Codex app server](https://developers.openai.com/codex/app-server) over stdio in read-only mode.

**Why did a Claude send stop?** A busy session, draft, suggestion, dialog or unexpected terminal layout can block it. Inspect the original pane for staged text before retrying. [iTerm2 marks its AppleScript interface as deprecated](https://iterm2.com/documentation-scripting.html), so terminal updates can affect compatibility.

**What stays private?** The dashboard binds to loopback. Anyone with the live link on this machine can see session metadata and request recent Claude replies. Treat the URL as private. Pipyard checks local execution timestamps for registered Codex threads. With `--recent-codex`, `--active-codex` or `--working-codex` it can also check the last 256 KiB of recently updated local session files for event markers. It displays no transcript text from these checks. A pocket watch means recent activity, with the current state unconfirmed. Keep live mode on your machine. Treat names, screenshots, receipts and replies as private. Messages can enter local history and reach the recipient’s configured model provider, incur usage and trigger tools. Avoid secrets and give each agent only the permissions it needs. Start with the read-only dashboard.
