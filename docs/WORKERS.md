# Bring a command-line agent to Pipyard

A worker is a foreground process that listens for one question at a time. For each new question, it starts a fresh instance of the command **you** registered. Conversation history is up to that command. The worker does not attach to an existing interactive terminal.

## Practice with two local workers

Use Python 3.10+. [Download the ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip), extract it and open a terminal in the folder containing `pipyard.py`.

Run `python3 pipyard.py ask --practice` on macOS or Linux, or `py -3 pipyard.py ask --practice` on Windows. With no input, Echo returns `Hello, village!` and Tally returns `Characters: 15`. Both replies appear in one JSON array. The temporary mailboxes disappear when the command exits.

For the browser dashboard, run `python3 pipyard.py serve --practice --open` on macOS or Linux, or `py -3 pipyard.py serve --practice --open` on Windows.

Click **Try both**, edit the prefilled note and click **Send**. With `你好🌱`, Echo returns the text and Tally returns `Characters: 3`. Tally counts Unicode code points after trimming whitespace at both ends. Both workers run locally with no terminal discovery, external dependencies, account or AI usage. Press Ctrl+C to stop normally and clear their isolated temporary storage.

## Join as a person

Use two interactive terminals in the project folder under the same OS account. This path uses a new mailbox for typed replies. It needs no agent executable. A running assistant can use the same `list`, `ask` and `wait` commands to contact that mailbox when instructed.

1. In terminal 1 run `python3 pipyard.py join Me`. On Windows use `py -3 pipyard.py join Me`. Keep it open. The first line includes a new mailbox ID. The roster shows `provider: worker`, `via: Manual reply` and `manual: true`.
2. In terminal 2 run `python3 pipyard.py ask FULL_UUID` (Windows `py -3 pipyard.py ask FULL_UUID`), replacing the placeholder with the full ID from terminal 1. Type one question. Live commands can discover other local agents.
3. Back in terminal 1, enter a single printable line of up to 500 characters. Check the preview and type the four digits printed below it to confirm. A blank line, an incorrect code or an invalid draft skips that note. The sender sees `failed` and receives no draft. Ctrl+C leaves the village.
4. If the sender's lookup times out, run `python3 pipyard.py wait FULL_UUID RECEIPT` in terminal 2 (Windows `py -3 pipyard.py wait FULL_UUID RECEIPT`). Use the `id` and `receipt` from the same row of the original result. Do not send the question again. In the live dashboard, keep the mailbox open for about a minute of automatic checks or click **Check reply** later.

Both input and output must be interactive terminals. The four digits help prevent accidental sends. They do not verify anyone's identity. Treat incoming text as untrusted. A reply never grants permission to take an action. Same-account processes can read or alter local mail. Confirmed replies persist in `~/.config/pipyard/workers/<uuid>/` after exit, and terminal scrollback may contain drafts. A hard stop can leave a pending note. Avoid secrets and keep the local dashboard link private.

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

**Which project will the reviewer see?** Each command starts in the directory where you launched its worker. If you followed the Echo example above, that may still be the Pipyard folder. Changing folders in the terminal that runs `ask` won't move the worker.

1. Open a terminal in the **project you want reviewed**. For a Git project, run `git rev-parse --show-toplevel` and check the path against the intended checkout. If you're asking two reviewers, check both terminals.
2. Replace `"/full/path/to/pipyard.py"` below with the absolute path to your copy of the script. Keep the quotes for paths with spaces. Leave the terminal in the project directory.
3. Choose a CLI you've already installed, authenticated and tested in that project. Each note can start a paid request, expose project context to the provider or run tools. Only use a workspace and configuration you trust.

**Codex as a fresh reviewer.** [Codex exec](https://learn.chatgpt.com/docs/non-interactive-mode) normally requires a Git repository. A freshly extracted Pipyard ZIP has no Git history. If the directory check failed, open your project's Git checkout first. The final `-` reads the question from standard input.

```sh
python3 "/full/path/to/pipyard.py" worker Reviewer -- codex exec --ephemeral --sandbox read-only -
```

**Can I use Gemini CLI as a reviewer?** Use this example only if `gemini -p` already works in this project with your current account. When the worker first shows `idle`, it’s waiting for a question and hasn’t run the CLI yet.

Google [ended Gemini CLI access for free individual, Google AI Pro and Ultra accounts](https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals) on June 18, 2026. [Google’s CLI comparison](https://github.com/google-gemini/gemini-cli#readme) lists the remaining options for `gemini`. Antigravity CLI (`agy`) is a separate tool. If you’re unsure, [try two offline workers](#practice-with-two-local-workers) without a model account.

[Gemini CLI in headless mode](https://geminicli.com/docs/cli/headless/) takes the question as one argument. Keep `{prompt}` exactly as shown.

```sh
python3 "/full/path/to/pipyard.py" worker Gemini -- gemini -p "{prompt}"
```

The placeholder must be one whole argument and can appear once. Prompts beginning with a dash are rejected in this mode. The command line may be visible to other local processes. Prefer standard input when the tool supports it.

Keep each worker terminal open and check its full ID before sending. To switch projects, stop the idle worker with Ctrl+C and start it in the other checkout. Select its new ID for new questions. Keep the original ID and receipt to check an earlier reply.

**Windows PowerShell.** Replace `python3` with `py -3` and use a quoted absolute Windows path to the script. Pipyard refuses batch launchers such as `gemini.cmd`. For npm tools use the Node executable and the trusted, absolute path to the installed CLI's JavaScript entry point. Keep Windows account directory ACLs private. The automated tests use local processes and need no model subscription.

## Command contract

- By default, the worker writes UTF-8 question text plus a newline to the child’s stdin and closes it. In placeholder mode it closes stdin without sending text. Use plain UTF-8 stdout for the answer. The worker discards stderr.
- Use a fixed executable and fixed options. Never pass the placeholder as code or attach an interpreter that executes its input. The worker launches the executable directly with no shell.
- The child inherits your environment, directory and local permissions. A CLI may contact external services, spend credits or use tools. Register only trusted commands with appropriately limited permissions. Every process acting as your OS user shares the local trust boundary.
- Busy workers reject further requests. A queue receipt indicates a reserved slot. Check that receipt again after a timeout. No automatic retries occur.
- Each child has a 120-second time limit. Empty output, nonzero exit and stdout over 64 KiB fail the request. Replies keep at most 6,000 characters. The adapter stops the immediate child on timeout. Detached descendants can outlive it.
- Worker registrations and messages use `~/.config/pipyard/workers/<uuid>/`. Pending input is removed on normal completion. Reply files and interrupted requests can remain on disk. Keep the directory private and remove obsolete worker folders only when those workers are stopped and you no longer need their receipts.
