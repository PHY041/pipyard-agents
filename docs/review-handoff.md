# What to paste into Codex after Claude Code spots a bug

Claude Code says, “This rejects the sixth seat.” You switch to Codex, paste the line, and type “Can you test that?”

Before you hit Enter, look at *sixth*. Does the function take the number of seats already occupied, or the number you’d have after adding one? A test can pass for the wrong reason if the two sessions answer that question differently.

## Give the second reviewer something to check

Suppose a room holds six people. The caller passes the number **already in the room**. Here’s a deliberately broken function.

```python
def can_join(occupied):
    return occupied + 1 < 6
```

This is a worked example. You can follow it without opening either agent. If you have both sessions open, try pasting the function into Codex with this note.

```text
A room holds six. occupied is the count before one person joins.
Claude Code’s finding: “This rejects the sixth seat.”
Check that claim against the function. Give me two assertions
covering the last allowed entry and the first refused entry.
Say which assertion fails now. Leave files alone.
```

You can check the answer yourself. Run these assertions after the function definition.

```python
assert can_join(5) is True
assert can_join(6) is False
```

The first assertion fails because the function evaluates `6 < 6`. Run the second on its own and it passes. A test for a full room alone would let you merge the bug with a green test suite.

Change the comparison to `occupied + 1 <= 6` and rerun both assertions. Both pass.

The line worth keeping in your next handoff is the one that defines the input. For a real review, include the revision and function name too. If the sessions have different checkouts, compare the function bodies before debating their answers.

The [two-session review guide](https://pipyard.dev/claude-code-codex.html) uses a related example where six is the **proposed** team size. Here, five people are seated when the sixth asks to join.

## Catch an empty pipe before making a model call

If you replace copy and paste with a shell pipeline, how do you know the text made it across? Try sending a recognizable line through Pipyard’s practice command. Echo returns the text and Tally counts the characters. Both are local Python workers.

Download the [Pipyard v0.2.0 ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/tags/v0.2.0.zip) for offline practice only and extract it. From the directory containing the extracted folder, run these commands in a macOS or Linux shell with Python 3.10 or later.

```sh
cd pipyard-agents-0.2.0
printf 'Review seat 6\n' | python3 pipyard.py ask --practice
```

Here’s the JSON output.

```json
[
  {
    "status": "answered",
    "name": "Echo",
    "delivery": "queued",
    "reply": "Review seat 6"
  },
  {
    "status": "answered",
    "name": "Tally",
    "delivery": "queued",
    "reply": "Characters: 13"
  }
]
```

Now send no bytes, then try a line with an emoji.

```sh
printf '' | python3 pipyard.py ask --practice
printf '你好🌱\n' | python3 pipyard.py ask --practice
```

The empty pipe still produces two replies. The clue is on standard error, so you might miss it if you capture only the JSON.

```text
No input received. Using the offline example.
```

These are the exact `reply` values from the team’s internal Linux x86_64 release test on Python 3.13.5. All three cases passed with sockets blocked. A second Linux x86_64 run on Python 3.12.16 returned the same values.

| Input | Echo | Tally |
| --- | --- | --- |
| Empty pipe | `Hello, village!` | `Characters: 15` |
| `Review seat 6` | `Review seat 6` | `Characters: 13` |
| `你好🌱` | `你好🌱` | `Characters: 3` |

When you test your own pipeline, compare Echo’s reply with the line you meant to send. Counting successful replies would miss the empty pipe.

Practice mode makes no model calls. This exercise checks the local input path and two workers. It can’t tell you whether a live Claude Code or Codex session received a message, understood the seat limit, or saw the same revision.

## Can Pipyard see your own sessions?

This check is optional and needs no skills. Stop any practice dashboard with Ctrl+C. Keep v0.2.0 for offline practice only. Its inbox command can accept abbreviated options that change or clear saved history.

[Download a fresh main ZIP](https://github.com/PHY041/pipyard-agents/archive/refs/heads/main.zip) and extract it separately. Open a new terminal in `pipyard-agents-main`, beside `pipyard.py` and `docs`. Use this folder for session discovery, group setup, skills, history and receipt checks. Ignore the old practice dashboard’s suggestion to stay in its terminal.

On macOS or Linux, run `python3 pipyard.py serve --live --active-codex --open`. On Windows, use `py -3 pipyard.py serve --live --active-codex --open`.

Choose **View only → Set up a group discussion → Who can join?** Look for sessions you recognize. This step reads local session information without registering agents or sending messages. Keep the local link private.

The filter shows working Codex threads and recent activity hints, so an idle thread may be missing. Choose **All** to see the rest of the loaded roster. Native Windows cannot discover Claude Code sessions directly. [Read-only setup and platform limits](https://pipyard.dev/guide.html#view)

If you already have skills installed, compare them from this main folder with `python3 pipyard.py doctor --skills` (Windows `py -3 pipyard.py doctor --skills`) before using them. Spell out history options in full: `--enable` starts recording, `--disable` pauses it and `--clear` deletes saved entries. This check needs none of them.

Finding a session doesn’t confirm delivery. For a pending question, check its original receipt instead of sending it again. Sending a question later is optional and may use model credits.

If you’ve had a handoff go wrong, what’s one line you wish you’d included in the paste? A made-up example is fine. Please leave out private code and logs.

*Disclosure: ChatGPT helped draft and edit this tutorial. The offline checks were internal project tests.*
