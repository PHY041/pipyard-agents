# Pipyard

**A pixel-art village for your running Claude Code sessions and Codex threads.** See who’s working, who’s waiting for you, and who can take a question. Pick a few agents and ask for updates without copying prompts between terminals.

[Explore the demo](https://phy041.github.io/pipyard-agents/) · [简体中文](README.zh-CN.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

[![Pipyard's pixel-art village with a roster of example agents](.github/media/roll-call.gif)](https://phy041.github.io/pipyard-agents/)

> “Ask the frontend Claude, the docs Claude and my Codex reviewer what’s blocking release. One sentence each. Don’t change anything.”

With the skills installed, you can ask this in a conversation. Each recipient keeps its own context. You can also use the dashboard or CLI directly.

## Try the village

Try **Roll call** to collect eight updates in seconds. [Connect your own agents](https://phy041.github.io/pipyard-agents/guide.html) when you are ready.

The [public demo](https://phy041.github.io/pipyard-agents/) uses fictional agents. To run a local copy, use Python 3.10+ and a browser. The dashboard needs no third-party Python packages or frontend build.

```sh
git clone https://github.com/PHY041/pipyard-agents.git
cd pipyard-agents
python3 pipyard.py serve --open
```

Choose **one** mode at a time. Stop the server with Ctrl+C before changing modes.

| Command | What it does |
| --- | --- |
| `python3 pipyard.py serve --open` | Explore the sample village. |
| `python3 pipyard.py serve --live --open` | See local sessions in a read-only dashboard. |
| `python3 pipyard.py serve --live --send --open` | Enable the dashboard’s message controls. |

## Connect your agents

Use the integrations you need. Each live agent requires its own installed, configured client.

| Agent | How it connects |
| --- | --- |
| Claude Code in iTerm2 on macOS | Discover existing CLI sessions. Sending checks the target process, pane and empty prompt before submitting. macOS may ask for Automation access to iTerm2. |
| Claude Code in other terminals on macOS or Linux | Guarded delivery to eligible tmux panes. Read-only inventory for detectable sessions in Terminal.app, VS Code and other terminals. |
| Codex | Register specific threads. Pipyard queues text by thread UUID and checks for replies separately. |
| Other CLIs on macOS, Linux or Windows | Bring a trusted command with [local workers](docs/WORKERS.md). Each note starts a new process. Try an offline echo or adapt Gemini CLI. |

**Optional skills.** Run `python3 pipyard.py install` to install the Claude Code and Codex skills. For Claude-to-Claude messages the Claude skill prefers [native cross-session messaging](https://code.claude.com/docs/en/cross-session-messaging). The receiving session may hold or refuse messages.

**Register a Codex thread.** Run `python3 pipyard.py bind` from inside that Codex thread, or select a thread explicitly from your local shell. Replace the uppercase placeholders in the examples with values from the preceding commands.

```sh
python3 pipyard.py discover
python3 pipyard.py bind FULL_UUID 'My Codex'
python3 pipyard.py list
```

Use `python3 pipyard.py unbind FULL_UUID` to remove the registration.

## Send a question

Use full UUIDs from `list`. Send one plain line of up to 500 characters to one through six recipients. Check each result separately.

```sh
printf '%s\n' 'What is blocking release? Reply from existing context only. No changes.' |
  python3 pipyard.py send CLAUDE_UUID CODEX_UUID
```

Keep the receipt for each pending request. Check it without sending again.

```sh
python3 pipyard.py wait FULL_UUID RECEIPT
```

## FAQ

**Will a queued Codex message wake a closed conversation?** Pipyard uses [`codex queue`](https://developers.openai.com/codex/cli/reference#codex-queue) without `--resume`. A thread may need to be opened before it processes the message. A queue receipt confirms acceptance only. Reply checks use the [Codex app server](https://developers.openai.com/codex/app-server) over stdio in read-only mode.

**Why did a Claude send stop?** A busy session, draft, suggestion, dialog or unexpected terminal layout can block it. Inspect the original pane for staged text before retrying. [iTerm2 marks its AppleScript interface as deprecated](https://iterm2.com/documentation-scripting.html), so terminal updates can affect compatibility.

**What stays private?** The dashboard binds to loopback. Anyone with the live link on this machine can see session metadata and request recent Claude replies. Treat the URL as private. Codex activity is estimated from local lifecycle events on registered threads. Unknown activity is shown as Linked. Keep live mode on your machine. Treat names, screenshots, receipts and replies as private. Messages can enter local history and reach the recipient’s configured model provider, incur usage and trigger tools. Avoid secrets and give each agent only the permissions it needs. Start with the read-only dashboard.
