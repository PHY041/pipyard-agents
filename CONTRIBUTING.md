# Contributing to Pipyard

A useful first contribution is a reproducible report about a terminal layout, a clearer status label or a small adapter example.

## Run locally

Use Python 3.10+ from the repository root.

```sh
python3 pipyard.py --help
python3 pipyard.py serve --open
```

The demo uses fictional data. Start there for UI changes. Check the village at a narrow width and a desktop width. Make sure users can identify a waiting agent without relying on color alone.

## Test the boundaries you change

- For routing, test duplicate names, a missing target and a group where only some recipients answer.
- Write a direct note to a synthetic worker. Temporarily mark it unavailable and restore it. The text should stay editable and **Send** should recover. Next, duplicate its ID for one refresh. Removing the duplicate must leave **Send** disabled. Choose **Keep text and choose again**, verify the selection is empty, select a recipient and explicitly restore the text. No message should leave the draft until you press **Send**.
- For Claude input, test an existing draft, a dialog and a pane whose foreground process changed. Stop on uncertainty. Never clear someone’s text or approve a prompt.
- For Codex, distinguish queue acceptance from a completed reply. Checking a receipt must never send the question again.
- For Codex filters, use a synthetic roster with one idle thread, one recent activity hint and one Claude Code session. **Working only** should show just Claude. Select the same filter again with a search in progress and check that the query and results stay put. Clear the search, choose **Working + recent** for two rows and **All** for three.
- For mailbox changes, run `node --test tests/receipts.test.mjs` with Node.js 22.7+. Simulate two batches with partial replies. Verify that **Check pending** calls only `/api/wait` for outstanding receipts in the latest batch, even on a double click. Check earlier notes individually.
- In offline practice, click **Try both**. Paste 499 letters followed by 🌱. Add one letter. Verify that the full draft stays editable and **Send** is disabled. Replace the extra letter with a line break in the middle and check again. Remove the break and send the original 500 characters once. Echo should keep the final 🌱 and Tally should report `Characters: 500`.
- Start `python3 pipyard.py serve --practice --open`. After Echo and Tally appear, open the same address without its fragment in a fresh tab. The new tab should show practice recovery steps and make no API requests. Check that the original tab can still send a practice note and receive both replies.
- For plan checks, run `node --test tests/plan.test.mjs`. Check that ambiguous answers, missing replies and conflicts never produce an all-aligned result. Preview the exact note and check that a demo plan restores the draft when switched off.
- For workers, document the platforms you actually tested. Use synthetic requests and avoid interpolating message text into shell commands.
- Open `#practice` and `#practice-zh` at 320 × 640. Switch between **Offline notes** and **Group setup** with the keyboard. Keep the chosen operating system and draft. Check that changing modes clears copy feedback, resets discovery and never copies, opens a terminal or sends a message.
- Open `#discuss/zh` in an English browser and `#discuss/en` in a Chinese browser. After the two scripted rounds, check both setup paths. On a simulated local dashboard in the other language, follow the language hint and verify that the controls match step 3. Check that no language setting travels in the command.
- In both the demo and the practice mailbox, open **What will appear on the map?** with discovery off, then with each Codex filter. Match the guide’s visible command to the original on each platform. Check that Back restores the selected scope and the guide link contains no dashboard key.
- For pinned teams, run `node --test tests/teams.test.mjs` with Node.js 22.7+ and run `python3 -m unittest discover -s tests`. Use synthetic IDs to check missing, unavailable, renamed and duplicate members. Opening a team must never send a note.
- Pin a synthetic team with Enter. Focus should stay on its name across a roster refresh. Tab to **Discuss**, press Enter and verify the original IDs, a blank question, disabled send and no receipt requests. Close without typing. Hide one Codex seat with **Working only** and verify the shortcut disappears while the team name still opens member review.
- In a synthetic pen with **Working only** enabled, open **+ Add**. Before picking anyone, try the full ID of an idle Codex thread, a missing ID and a duplicate ID. Each should show the same filter hint. Close the picker and select **All** in the Codex filter. Reopen **+ Add** and verify that only the unique idle ID now matches. No messages should be sent.
- Simulate a live team member replying after 11 seconds. Keep the original discussion visible, select another reply and type a draft. Verify that the late answer appears without another send, the draft and quote survive, and each pending receipt gets at most one extra ordinary lookup. Repeat with the discussion closed, a mismatched receipt or a fast error. None should trigger another lookup.
- At 320 × 568 in both languages, open **Add members** in a synthetic farm pen and select two people. Search for a third by full ID. The match should appear first. Use Tab and Space to select it and keep focus in view. Try missing, filtered and duplicate IDs. All three searches should show the same empty result and keep your picks in order. Confirm the team and verify that no message was sent.
- Try **Insert check-in** at 320 × 640 in both languages. Edit the question, close and reopen the discussion. The draft should restore your edits without a send or receipt check. Verify the shortcut stays hidden with a saved question or a previous round. Discarding an unsent first question should bring it back.
- In the next round, quote part of a synthetic reply before typing. Verify the seat, quote type and audience count. **Insert follow-up** should focus an editable question and send nothing. Check that the preview excludes the rest of the reply. Reopen a saved draft and confirm that restoring it clears any new quotes.
- With six synthetic seats, quote a full reply and an excerpt from a long reply by a namesake. Select each name in **Quote sources** at 320 × 640. Verify that the original reply receives focus, Tab reaches the visible controls and the preview stays unchanged.
- Tab to **Quote part** while another synthetic reply is pending. Let that reply arrive, then press Enter. The picker should open on the original reply. Repeat with the picker already open when the reply arrives. Esc and **Cancel** should return focus to the same button and leave the draft unquoted. Press Enter again to verify the target. None of these actions should send a message.
- Quote the second occurrence of a phrase. Choose **Edit** and check the highlighted range. Change the selection, then press Esc. The original excerpt should remain. Confirm a replacement and check that focus returns to **Edit**, the question and other quotes survive, and no message or receipt request goes out.
- On an empty read-only dashboard with local mailboxes available, choose **Try a team in two terminals**. At 320 × 640 both copy buttons should be visible without scrolling. Simulate the first and second arrivals. Only the missing mailbox should be offered, then focus should return to **Back to setup**. Opening the panel must never copy, launch or send anything.
- In **Who can join?**, open a synthetic Codex thread with the keyboard and select its registration command. At 320 × 640, add two eligible workers, reorder the threads and remove the workers. Check the count, focus and visible selection after each poll, with and without a search. Renaming the thread, duplicating its ID or losing the connection must clear the command.
- Give two eligible candidates the same name and shortened ID. Press Enter on **Select full ID**. Only that ID should be selected, with no clipboard write. Reorder the rows and check that focus and selection follow the same member. Rename the member or duplicate its ID outside the filter and verify the selection disappears.
- Pair a registered Codex thread with a synthetic idle Claude Code session that cannot receive notes. Check the terminal guidance in **Who can join?** and in the member details. Simulate working, waiting and eligible states. The hint should change with the roster and disappear when eligible. Verify that only the roster was requested.
- Search for a full ID under **Working only**. Let the thread go idle, then choose **All** under Codex. The original ID should stay in the search box and find only that thread, without selecting it. Check status and platform filters too. An absent, duplicate or filtered ID should give the same guidance under the same filters.
- For discussion navigation, simulate a pending and a blocked message in round one, then a complete second round. At 320 × 640, reopen with **Continue** and check that both actions are visible. Type a draft, close and reopen with **Draft**. Verify the team name, focus on **Restore question**, a blank input and no new send or receipt requests.
- For Bean’s bridge, run `node --test tests/bridge.test.mjs` with Node.js 22.7+. Check both colors with reduced motion enabled. The activity belongs only in the fictional demo and must make no API requests.
- For postcards, run `node --test tests/postcard.test.mjs` with Node.js 22.7+ and open a copied link in a fresh tab. Check that the card and village show the chosen bridge color without creating a note. Old links should show a wooden bridge. Use only the fictional catalog. Live and practice dashboards must not offer postcard export.
- Edit the guest, sky and bridge on a shared farm or village postcard. Reload the tab and check that the preview matches the edited card. Back should skip the individual edits. Making a new postcard from the map should leave the map address alone.

Use throwaway sessions for live checks. A live send can consume model quota or trigger actions. Avoid running live checks against someone else's workspace.

## Open an issue or pull request

Stuck on your first local group chat? [Check the setup steps](https://pipyard.dev/guide.html#first-help).
You can [report just the first step that blocked you](https://github.com/PHY041/pipyard-agents/issues/new?template=first-run.yml).
This publishes your choices under your GitHub username when you submit. Keep the default title and skip the technical details below.

### Bug reports and pull requests

Include the OS, Python version, relevant terminal and agent versions, the steps you tried, and what you expected and observed. Use fictional names and sanitized fixtures. Do not attach raw transcripts, private paths, identifiers, tokens, message receipts or live dashboard captures.

Keep changes focused. Describe how you tested them and what remains unverified. When a command or platform changes, update both [English](README.md) and [Chinese](README.zh-CN.md) instructions. Use synthetic data for screenshots and preserve the read-only defaults.

Run the offline suite with `python3 -m unittest discover -s tests`. It uses synthetic terminals, a simulated local API, and disposable workers.

### Security

For a security-sensitive finding, use GitHub private vulnerability reporting if enabled. Otherwise contact the maintainers privately before posting sensitive details.
