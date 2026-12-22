# Bring a command-line agent to Pipyard

A worker is a foreground process that listens for one question at a time. For each new question, it starts a fresh instance of the command **you** registered. Conversation history is up to that command. The worker does not attach to an existing interactive terminal.

## Practice with two local workers

Use Python 3.10+. [Download the ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip), extract it and open a terminal in the folder containing `pipyard.py`.

Run `python3 pipyard.py ask --practice` on macOS or Linux, or `py -3 pipyard.py ask --practice` on Windows. With no input, Echo returns `Hello, village!` and Tally returns `Characters: 15`. Both replies appear in one JSON array. The temporary mailboxes disappear when the command exits.

For the browser dashboard, run `python3 pipyard.py serve --practice --open` on macOS or Linux, or `py -3 pipyard.py serve --practice --open` on Windows.

Click **Try both**, edit the prefilled note and click **Send**. With `你好🌱`, Echo returns the text and Tally returns `Characters: 3`. Tally counts Unicode code points after trimming whitespace at both ends. Both workers run locally with no terminal discovery, external dependencies, account or AI usage. Press Ctrl+C to stop normally and clear their isolated temporary storage.

## Register Echo manually

To try the regular worker mailbox, open two terminals in the repository root. The following commands pass the message through as bytes to preserve UTF-8. Each launch gets a new UUID. Leave the first terminal running. In the second terminal, replace `WORKER_UUID` with Echo’s full ID.

**macOS or Linux · first terminal**

```sh
python3 pipyard.py worker Echo -- python3 -I -S -c "import sys; sys.stdout.buffer.write(sys.stdin.buffer.read())"
```

**macOS or Linux · second terminal**

```sh
python3 pipyard.py list
echo "hello village" | python3 pipyard.py ask WORKER_UUID
```

**Windows PowerShell · first terminal**

```powershell
py -3 pipyard.py worker Echo -- py -3 -I -S -c "import sys; sys.stdout.buffer.write(sys.stdin.buffer.read())"
```

**Windows PowerShell · second terminal**

```powershell
py -3 pipyard.py list
"hello village" | py -3 pipyard.py ask WORKER_UUID
```

The reply should contain `hello village`. If you need to check again, run `python3 pipyard.py wait WORKER_UUID RECEIPT` with the original receipt (Windows uses `py -3`). Stop the worker with Ctrl+C in the first terminal. An unclean exit can leave an entry visible for up to 15 seconds. Regular workers use the persistent storage described below.

## Register an agent you trust

To pass the question as a single argument to [Gemini CLI in headless mode](https://geminicli.com/docs/cli/headless/), first install, authenticate and test Gemini separately. Try this example in a suitable workspace.

```sh
python3 pipyard.py worker Gemini -- gemini -p "{prompt}"
```

The placeholder must be one whole argument and can appear once. Prompts beginning with a dash are rejected in this mode. The command line may be visible to other local processes. Prefer standard input when the tool supports it, as in this example for [Codex exec](https://learn.chatgpt.com/docs/developer-commands#codex-exec).

```sh
python3 pipyard.py worker Reviewer -- codex exec --ephemeral --sandbox read-only -
```

Windows batch launchers such as `gemini.cmd` are refused. For npm tools use the Node executable and the trusted, absolute path to the installed CLI's JavaScript entry point. Keep Windows account directory ACLs private. These are integration examples. The automated tests use local echo processes and need no model subscription.

## Command contract

- By default, the worker writes UTF-8 question text plus a newline to the child’s stdin and closes it. In placeholder mode it closes stdin without sending text. Use plain UTF-8 stdout for the answer. The worker discards stderr.
- Use a fixed executable and fixed options. Never pass the placeholder as code or attach an interpreter that executes its input. The worker launches the executable directly with no shell.
- The child inherits your environment, directory and local permissions. A CLI may contact external services, spend credits or use tools. Register only trusted commands with appropriately limited permissions. Every process acting as your OS user shares the local trust boundary.
- Busy workers reject further requests. A queue receipt indicates a reserved slot. Check that receipt again after a timeout. No automatic retries occur.
- Each child has a 120-second time limit. Empty output, nonzero exit and stdout over 64 KiB fail the request. Replies keep at most 6,000 characters. The adapter stops the immediate child on timeout. Detached descendants can outlive it.
- Worker registrations and messages use `~/.config/pipyard/workers/<uuid>/`. Pending input is removed on normal completion. Reply files and interrupted requests can remain on disk. Keep the directory private and remove obsolete worker folders only when those workers are stopped and you no longer need their receipts.
