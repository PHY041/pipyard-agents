# Bring a command-line agent to Pipyard

A worker is a foreground process that listens for one question at a time. For each new question, it starts a fresh instance of the command **you** registered. Conversation history is up to that command. The worker does not attach to an existing interactive terminal.

Run these examples from the repository root. On Windows use `py -3` if `python3` is unavailable.

## First try a local echo

In one terminal, run this offline test. The quoted Python code is fixed. Only the input text comes from Pipyard.

```sh
python3 pipyard.py worker Echo -- python3 -c "import sys; print(sys.stdin.read())"
```

Keep that terminal open. In another terminal, find the Echo UUID, send a message and check the receipt. Substitute the real UUID and receipt below.

```sh
python3 pipyard.py list
echo "hello village" | python3 pipyard.py send WORKER_UUID
python3 pipyard.py wait WORKER_UUID RECEIPT
```

The reply should contain `hello village`. Stop the worker with Ctrl+C in the first terminal. Each launch creates a new UUID. An unclean exit can leave an entry visible for up to 15 seconds.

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
