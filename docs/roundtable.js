import { discussionMessage, excerptText, quotable } from "./discussion.js";
import { canCheck, receiptSummary } from "./receipts.js";

// Object identity prevents another pin with the same name from inheriting a discussion.
const rooms = new WeakMap();
export const roundCount = (team) => rooms.get(team)?.rounds.length || 0;

// One per room. Never keep a quote selection or send the text to the pin.
export function questionDraft(onChange, { autoSave = true } = {}) {
  let text = "";
  return {
    // A demo edit can update a saved question but cannot start a draft on its own.
    edit(next) {
      if (autoSave || text) this.value = next;
    },
    get value() {
      return text;
    },
    set value(next) {
      const hadDraft = !!text;
      text = typeof next === "string" && next.trim() ? next : "";
      if (!!text !== hadDraft) onChange?.(!!text);
    },
  };
}

// Dispatch and history share the same checked string. Never reconstruct it from later replies.
export function submittedRound(options, shown) {
  const { text, error } = discussionMessage(options);
  if (error || text !== shown) return null;
  const { team, previous, selected, excerpts = new Map(), question } = options;
  const shared = [...selected, ...excerpts.keys()].sort((a, b) => a - b);
  return {
    message: text,
    question: question.trim(),
    shared,
    // Only remember seats. A later receipt check must never change this round's message.
    awaiting: previous.flatMap((note, i) => canCheck(note) ? [i] : []),
    passages: shared.filter((i) => excerpts.has(i)).map((i) => [i, excerptText(previous[i], excerpts.get(i))]),
    notes: team.members.map(({ id }) => ({ id, status: "sending" })),
  };
}

function matchesRound(team, round) {
  return round?.notes.length === team.members.length &&
    team.members.every(({ id }, seat) => id && id === round.notes[seat]?.id);
}

// The submitted selection is fixed. Only the destination round's receipts can change.
// Keep questions, excerpts, replies, IDs and tickets out of the comparison.
export function quoteHistory(team, rounds, number) {
  if (!Number.isSafeInteger(number) || number < 2 || number > rounds.length) return null;
  const source = rounds[number - 2];
  const target = rounds[number - 1];
  if (!matchesRound(team, source) || !matchesRound(team, target)) return null;
  return target.notes.map(({ status, checking, manual }, seat) => ({
    quote: !target.shared.includes(seat) ? "none"
      : target.passages.some(([i]) => i === seat) ? "excerpt" : "full",
    status,
    checking: checking === true,
    manual: manual === true,
  }));
}

// A reply can only be quoted in the immediately following submission. Its
// inclusion says nothing about the recipients' delivery or reply status.
export function replyQuotes(team, rounds, number) {
  if (!Number.isSafeInteger(number)) return null;
  const rows = quoteHistory(team, rounds, number + 1);
  if (!rows) return null;
  return rows.map(({ quote }, seat) => {
    const source = rounds[number - 1].notes[seat];
    return !source.checking && quotable(source) ? quote : null;
  });
}

function replyAction(note) {
  if (note.status === "answered") return null;
  if (note.checking || note.status === "sending") return "wait";
  return canCheck(note) ? "check" : "review";
}

// A manual review belongs to one original delivery in this tab. It never
// mutates the delivery, provides a reply or authorizes a retry.
const reviewed = new WeakMap();
function hasReview(round, seat, note) {
  const mark = reviewed.get(note);
  return !!mark && mark.round === round && mark.seat === seat && mark.status === note.status;
}

// Keep unresolved rows in place during checks. Only an explicit review moves a
// delivery behind them. Both groups retain round/seat order and the original note.
export function openReplies(rounds) {
  const rows = [], marked = [];
  for (let number = rounds.length; number > 0; number--) {
    for (const [seat, note] of rounds[number - 1].notes.entries()) {
      const action = replyAction(note);
      if (!action) continue;
      const gap = { number, seat, note, action };
      if (action === "review" && hasReview(rounds[number - 1], seat, note)) {
        gap.reviewed = true;
        marked.push(gap);
      } else rows.push(gap);
    }
  }
  return rows.concat(marked);
}

// Show only this submission's missing seats. Reviewing a failure never counts as a reply.
export function roundProgress(team, rounds, number) {
  if (!Number.isSafeInteger(number) || number < 1 || number > rounds.length) return null;
  const round = rounds[number - 1];
  if (!matchesRound(team, round)) return null;
  const missing = openReplies([round]).map(({ seat, action, reviewed }) => ({
    seat, state: reviewed ? "reviewed" : action,
  }));
  const total = round.notes.length;
  return { total, answered: total - missing.length, missing };
}

// Resolve against the current round and seat each time. A late reply or an
// expired link can change the next action while a review card is open.
export function followupTarget(team, rounds, { expired = false } = {}) {
  for (const { number, seat, note, action, reviewed } of openReplies(rounds)) {
    if (!note.id || team.members[seat]?.id !== note.id || reviewed) continue;
    if (action === "review" || (action === "check" && !expired)) return number + "-" + seat;
  }
  return null;
}

// Late refers to confirmation in this tab, not when the sender wrote the reply.
export function lateReplies(rounds) {
  const rows = [];
  for (let number = rounds.length - 1; number > 0; number--) {
    const next = rounds[number];
    for (const seat of next.awaiting || []) {
      const note = rounds[number - 1].notes[seat];
      if (
        note?.status === "answered" && !note.checking && note.id === next.notes[seat]?.id &&
        typeof note.receipt === "string" && note.receipt.trim() &&
        typeof note.reply === "string" && note.reply.trim() && !next.shared.includes(seat)
      ) rows.push({ number, seat });
    }
  }
  return rows;
}

// Show each join terminal once, even if multiple rounds still have open receipts.
// A stale roster, a name match or an uncertain send without a ticket is insufficient.
export function pendingManualSeats(team, rows) {
  if (!team.manualIds?.size) return [];
  const seats = new Set();
  for (const { seat, note } of rows) {
    const member = team.members[seat];
    if (
      member?.provider === "worker" && member.id === note.id && team.manualIds.has(note.id) &&
      note.manual === true && ["queued", "unconfirmed"].includes(note.status) &&
      typeof note.receipt === "string" && /^[a-f0-9]{32}$/.test(note.receipt)
    ) seats.add(seat);
  }
  return [...seats].sort((a, b) => a - b);
}

// A queue receipt can't tell us whether the target is loaded. Once the question
// is visible in that thread, opening it is no longer the relevant suggestion.
export function mayNeedCodexThread(member, note) {
  return member?.provider === "codex" && !!member.id && member.id === note.id &&
    !note.manual && note.status === "unconfirmed" && canCheck(note) &&
    /^[a-f0-9]{16}$/.test(note.receipt);
}

function countActions(rows) {
  const counts = { check: 0, review: 0, wait: 0 };
  for (const { action, reviewed } of rows) {
    if (action === "review" && reviewed) counts.reviewed = (counts.reviewed || 0) + 1;
    else counts[action]++;
  }
  return counts;
}

// Only aggregate counts leave the discussion. A later round never clears an older ticket.
export function replyCounts(rounds) {
  if (!rounds.length) return null;
  const counts = countActions(openReplies(rounds));
  const late = lateReplies(rounds).length;
  if (late) counts.late = late;
  return counts;
}

// Sum the current snapshot of each discussion with sent rounds. Missing counts
// are not confirmation, and rounds from different teams must never be joined.
export function totalReplyCounts(snapshots) {
  if (!snapshots.length) return null;
  const totals = { check: 0, review: 0, wait: 0, late: 0, reviewed: 0 };
  for (const counts of snapshots) {
    if (!counts) return null;
    for (const key of Object.keys(totals)) {
      const value = key === "late" || key === "reviewed" ? counts[key] ?? 0 : counts[key];
      if (!Number.isSafeInteger(value) || value < 0) return null;
      totals[key] += value;
    }
  }
  if (!totals.reviewed) delete totals.reviewed;
  return totals;
}

// Keep pin order within each priority. A team with several open replies
// gets one row and at most one place in the mailbox badge.
export function followupQueue(snapshots) {
  const review = [], pending = [], waiting = [];
  snapshots.forEach((snapshot, index) => {
    const counts = totalReplyCounts([snapshot]);
    if (!counts) return;
    if (counts.review) review.push(index);
    else if (counts.check) pending.push(index);
    else if (counts.wait) waiting.push(index);
  });
  const order = [...review, ...pending, ...waiting];
  const totals = totalReplyCounts(order.map((index) => snapshots[index]));
  return { order, actionable: review.length + pending.length, totals };
}

// Keep the live status concise, even when the newest round already says everyone replied.
export function gapSummary(rows, latest, t) {
  const { check, review, wait, reviewed } = countActions(rows);
  const single = rows.length === 1;
  if (!rows.length || (single && rows[0].number === latest)) return { pending: check, parts: [] };
  const { number, seat } = rows[0];
  const title = single
    ? t("Round " + number, "第 " + number + " 轮") + " · #" + (seat + 1)
    : t(rows.length + " missing across rounds", "各轮合计缺 " + rows.length + " 份回信");
  const parts = [
    title,
    check && t(check + " pending", check + " 份待查"),
    review && t(review + " to review", review + " 份需核对"),
    reviewed && t(reviewed + " reviewed", reviewed + " 份已核对"),
    wait && t(wait + " in progress", wait + " 份处理中"),
  ];
  return { pending: check, parts: parts.filter(Boolean) };
}

// Resolve only the original pinned identity and host question. No lookup, quotes or receipts.
export function reviewDetails(team, rounds, { number, seat, note, action }) {
  const round = rounds[number - 1];
  const id = team.members[seat]?.id;
  if (
    action !== "review" || !id || !note || note.id !== id || round?.notes[seat] !== note ||
    replyAction(note) !== "review"
  ) return null;
  return { id, question: round.question };
}

export function setReviewMark(team, rounds, gap, marked) {
  if (typeof marked !== "boolean" || !reviewDetails(team, rounds, gap)) return false;
  const { note, number, seat } = gap;
  const round = rounds[number - 1];
  if (marked) reviewed.set(note, { round, seat, status: note.status });
  else if (hasReview(round, seat, note)) reviewed.delete(note);
  return true;
}

function element(parent, tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  parent.append(item);
  return item;
}

// Both the history table and individual replies open the saved submission.
// A receipt update may rebuild replies, so find the return target by round and seat.
function openRoundMessage(panel, number, from) {
  const active = () => panel.isConnected && panel.closest("dialog")?.open && !panel.querySelector("dialog[open]");
  if (!active()) return;
  const log = panel.querySelector("#round-log");
  const original = log.querySelectorAll(".round-message")[number - 1];
  if (!original) return;
  log.querySelector(".trace-back")?.remove();
  const summary = original.querySelector("summary");
  if (from) {
    const back = element(original, "button", "trace-back", from.label);
    back.type = "button";
    back.dataset.key = from.key;
    summary.after(back);
    back.onclick = () => {
      if (!active() || !back.isConnected || !original.open) return;
      const link = log.querySelector('button.round-trace[data-key="' + from.key + '"]');
      if (!link) return;
      back.remove();
      link.focus({ preventScroll: true });
      link.scrollIntoView({ block: "center" });
    };
  }
  original.open = true;
  summary.focus({ preventScroll: true });
  log.scrollTop += original.getBoundingClientRect().top - log.getBoundingClientRect().top - 10;
  log.scrollIntoView({ block: "center" });
}

function bindQuoteHistory(panel, rounds, team, { t, demo, mailStatus, seatName, platform, label }) {
  const history = panel.querySelector("#round-history");
  const summary = element(history, "summary");
  const controls = element(history, "div", "history-controls");
  const select = element(controls, "select");
  select.id = "history-round";
  select.setAttribute("aria-label", t("Compare rounds", "选择对比轮次"));
  const message = element(controls, "button");
  message.type = "button";
  message.id = "history-message";
  const table = element(history, "table");
  table.setAttribute("aria-label", t("Selected quotes and reply status", "选中的引用与回信状态"));
  const header = element(element(table, "thead"), "tr");
  element(header, "th", "", t("Member", "成员")).scope = "col";
  const source = element(header, "th");
  const target = element(header, "th");
  source.scope = target.scope = "col";
  const body = element(table, "tbody");
  element(history, "p", "", demo
    ? t("Scripted demo. Nothing was sent.", "预设演示，未对外发送。")
    : t(
        "A quote shows what you included. Check each reply before assuming agreement.",
        "引用表示写进了消息。请核对各成员的回复，再判断是否达成共识。",
      ));
  const kinds = { full: t("Full reply", "整条"), excerpt: t("Excerpt", "节选"), none: t("Not quoted", "未引用") };

  function update() {
    // Append options only on submission. Late replies must not move the selection.
    while (select.options.length < rounds.length - 1) {
      const n = select.options.length + 2;
      element(select, "option", "", label(n - 1) + " → " + label(n)).value = String(n);
      select.value = String(n);
    }
    const n = Number(select.value);
    const rows = quoteHistory(team, rounds, n);
    history.hidden = !rows;
    if (!rows) return;
    const count = rows.filter(({ quote }) => quote !== "none").length;
    summary.textContent = t(
      "Quote history · R" + n + " · " + count + (count === 1 ? " quote" : " quotes"),
      "引用记录 · " + label(n) + " · " + count + " 条",
    );
    if (!history.open) return;
    source.textContent = t("From R" + (n - 1), label(n - 1) + "回信");
    target.textContent = t("R" + n + " status", label(n) + "状态");
    message.textContent = t("View round " + n + " message", "查看" + label(n) + "原文");
    body.replaceChildren();
    rows.forEach((row, seat) => {
      const tr = element(body, "tr");
      const name = element(tr, "th");
      name.scope = "row";
      const title = element(name, "span", "", seatName(seat));
      title.title = title.textContent;
      if (!demo) element(name, "small", "", platform(team.members[seat]));
      element(tr, "td", row.quote === "none" ? "" : "history-cited", kinds[row.quote]);
      element(tr, "td", "", demo ? t("Scripted", "预设回复") : mailStatus(row));
    });
  }
  select.onchange = update;
  history.ontoggle = () => {
    update();
    if (history.open && panel.isConnected) history.scrollIntoView({ block: "nearest" });
  };
  message.onclick = () => {
    if (history.open) openRoundMessage(panel, Number(select.value));
  };
  return update;
}

// Receipts may redraw a row while its picker is open. Keep the original seat and selection.
export function isCurrentExcerpt({ team, previous, selected, excerpts }, seat, note, original) {
  return previous[seat] === note && team.members[seat]?.id === note?.id &&
    !selected.has(seat) && excerpts.get(seat) === original &&
    (original ? !!excerptText(note, original) : quotable(note));
}

function pickExcerpt(panel, note, seat, t, original, finish) {
  const picker = element(panel, "dialog", "round-picker");
  const action = original ? t("Edit excerpt", "重选片段") : t("Quote part", "只引用一段");
  const title = element(picker, "strong", "", action + " · " + seat);
  title.id = "picker-title";
  picker.setAttribute("aria-labelledby", title.id);
  const label = element(
    picker,
    "label",
    "",
    original ? t(
      "Choose a passage for the group. Cancel to keep your current excerpt.",
      "重新选择要发给全组的文字。取消会保留原片段。",
    ) : t(
      "Select the words to share with everyone. The rest stays out of the message.",
      "在原文里选中要发给全组的文字。其余内容不会带入消息。",
    ),
  );
  const field = element(label, "textarea");
  const source = note.reply;
  field.readOnly = true;
  field.autofocus = true;
  field.dir = "auto";
  field.value = source;
  const preview = element(picker, "p", "round-passage");
  preview.dir = "auto";
  const actions = element(picker, "div", "row");
  const cancel = element(actions, "button", "secondary", t("Cancel", "取消"));
  const use = element(actions, "button", "primary");
  const range = () => ({ source, start: field.selectionStart, end: field.selectionEnd });
  const update = () => {
    const text = excerptText(note, range());
    preview.textContent =
      text || t("Select part of the reply to preview it here.", "选中一段原文后，在这里核对引用。");
    const size = Array.from(text).length;
    use.disabled = !size;
    use.textContent = size
      ? t("Quote " + size + (size === 1 ? " char" : " chars"), "引用 " + size + " 字")
      : t("Use selection", "引用片段");
  };
  field.onselect = field.onselectionchange = field.onkeyup = field.onpointerup = update;
  const close = (clip) => {
    if (!picker.open || !picker.isConnected) return;
    picker.close();
    picker.remove();
    finish(clip);
  };
  cancel.onclick = () => close();
  picker.oncancel = (event) => {
    event.preventDefault();
    close();
  };
  use.onclick = () => {
    const clip = range();
    const text = excerptText(note, clip);
    if (!text || text !== preview.textContent) return update();
    close(clip);
  };
  picker.showModal();
  if (original) field.setSelectionRange(original.start, original.end);
  else field.setSelectionRange(0, 0);
  update();
}

function exampleQuestion(first, t) {
  return first
    ? t("Can we launch tonight? What's still missing?", "今晚能发布吗？还差什么？")
    : t("Given these updates, what should we check next?", "结合大家的进展，下一步先核对什么？");
}

// A reopened draft has an empty textarea until the host explicitly restores it.
export function checkInQuestion({ demo, ready, rounds, question, saved, zh, recap = false }) {
  if (demo || !ready || rounds !== 0 || question !== "" || saved) return "";
  if (recap) return zh
    ? "上次定了什么？排除了哪个方案，为什么？不确定就写「未知」。"
    : "Last time, what was decided or ruled out, and why? Say “unknown” if unsure.";
  return zh
    ? "你已完成什么？还在等谁提供什么？没有就写「无」，不确定就写「未知」。"
    : "What’s done? Who or what are you waiting for? Say “none” or “unknown” if applicable.";
}

// Check the proposed follow-up against the same quote and length rules as a typed question.
// The selection summary needs only seat numbers and quote kinds, never the reply text.
export function quoteFollowUp(options, { demo, ready, saved }) {
  if (demo || options.number < 2 || options.question !== "") return null;
  if (!options.selected?.size && !options.excerpts?.size) return null;
  const question = options.zh
    ? "谁能帮忙推进下一步？还需要什么？不确定就写「未知」。"
    : "Who can help with the next step? What would you need first? Say if unsure.";
  const { sources, error } = discussionMessage({ ...options, question });
  if (!sources.length) return null;
  return { sources, question: ready && !saved && !error ? question : "", tooLong: !!error };
}

// Recheck the source against the current preview. An oversized draft still needs review.
export function quoteTarget(options, round, { seat, kind }) {
  if (round !== options.number - 1) return null;
  const { sources } = discussionMessage(options);
  return sources.some((item) => item.seat === seat && item.kind === kind) ? round + "-" + seat : null;
}

// The sample changes after round one. Never offer a stock prompt as a personal draft.
export function editedDemoQuestion(value, first, t) {
  if (typeof value !== "string" || !value.trim() || value === exampleQuestion(first, t)) return "";
  return value;
}

function quotePrefix(shared, t) {
  const source = shared.map((seat) => "#" + (seat + 1)).join(", ");
  return source ? t("On ", "回应 ") + source + " · " : "";
}

const completeCrew = (round) =>
  round?.notes.length === 3 &&
  ["sample-1", "sample-3", "sample-5"].every(
    (id, i) => round.notes[i]?.id === id && quotable(round.notes[i]),
  );
const hasGuideUpdate = (round) => !round.shared.length || round.notes[1].guideUpdate === true;

// The scripted replies and the plan must agree on what the host actually quoted.
function quotedUpdate(source, round) {
  return completeCrew(source) && hasGuideUpdate(source) &&
    round.shared.includes(1) && !round.passages.some(([i]) => i === 1);
}

export function launchReplies(source, round, t) {
  const prefix = quotePrefix(round.shared, t);
  if (quotedUpdate(source, round)) {
    return [
      t("I can test both shortcuts once Nori adds them.", "Nori 补好说明后，我来试这两个快捷键。"),
      t("I'll add the two shortcuts and ask Pico to check them.", "我补齐两个快捷键的说明，请 Pico 核对。"),
      t("I'll wait for Pico's check before posting the announcement.", "我等 Pico 核对完再发通知。"),
    ].map((reply) => ({ reply: prefix + reply }));
  }
  // Give the host a fresh private update to quote. Never expand a passage in the sent message.
  const pico = prefix
    ? prefix + t("What should I test in the guide?", "指南里需要我测试哪一项？")
    : t("Both reviews are done. Is the guide ready?", "两份评审都完成了。指南准备好了吗？");
  return [
    { reply: pico },
    { reply: t("The guide still needs two shortcuts.", "指南里还少两个快捷键。"), guideUpdate: true },
    { reply: t("I need a launch time for the announcement.", "我的通知还缺具体发布时间。") },
  ];
}

export function launchStep(rounds) {
  const last = rounds.at(-1);
  if (!completeCrew(last)) return null;
  if (hasGuideUpdate(last)) return "quote";
  return quotedUpdate(rounds.at(-2), last) ? "plan" : null;
}

// Compare only the two scripted rounds that produced the plan. Use the saved
// passages from that submission, never the next draft or the rest of an excerpt.
export function launchComparison(rounds) {
  if (launchStep(rounds) !== "plan") return null;
  const source = rounds.at(-2);
  const target = rounds.at(-1);
  const parts = new Map(target.passages);
  const quotes = [];
  for (const seat of target.shared) {
    if (!Number.isInteger(seat) || !source.notes[seat]) return null;
    const excerpt = parts.has(seat);
    const text = excerpt ? parts.get(seat) : source.notes[seat].reply;
    if (typeof text !== "string" || !text.trim()) return null;
    quotes.push({ seat, excerpt, text });
  }
  return { number: rounds.length, before: source.notes[0].reply, quotes, after: target.notes[0].reply };
}

function launchHint(rounds, full, excerpt, t) {
  if (excerpt)
    return t(
      "Nori · Excerpt only. For the full reply, choose Remove, then Quote Nori.",
      "只选了 Nori 的片段。想改为全文，先点「取消引用」，再点「引用 Nori」。",
    );
  if (full)
    return t("Nori’s full reply is selected. Check the preview before sending.", "已选 Nori 全文。核对预览，再发给全组。");
  if (rounds.at(-1).passages.some(([i]) => i === 1))
    return t("You shared an excerpt. Try Nori’s new reply in full.", "上轮只引用了片段。试试 Nori 的新回信全文。");
  if (rounds.length === 1)
    return t("Only you see the replies. Share Nori’s update with the whole team?",
      "目前只有你能看到回信。要把 Nori 的进展分享给全组吗？");
  return t("Pico needs the guide update. Quote this reply.", "Pico 还需要指南进展。试试引用这条新回信。");
}

// Only the language can travel. Never copy the current location, team or conversation.
export function discussionDemoURL(zh) {
  return "https://pipyard.dev/#discuss/" + (zh === true ? "zh" : "en");
}

// A shared link always promises round one. Never reuse a room with a conversation
// or replace an edited question, another open activity or an unpinned team.
export function discussionTarget(hash, { rounds, edited, busy, unpinned } = {}) {
  if (hash !== "#discuss/en" && hash !== "#discuss/zh") return null;
  return { lang: hash.slice(-2), newTab: !!(rounds || edited || busy || unpinned) };
}

function offerDemoLink(box, { t, zh }) {
  const url = discussionDemoURL(zh);
  const row = element(box, "div", "round-share");
  const copy = element(row, "button", "", t("Copy demo link", "复制演示链接"));
  copy.id = "round-copy-demo";
  const status = element(row, "span", "", t("Starts at round 1. No chat history.", "从第一轮开始，不含对话。"));
  status.id = "round-copy-status";
  copy.setAttribute("aria-describedby", status.id);
  const link = element(row, "code", "", url);
  link.id = "round-copy-link";
  link.hidden = true;
  let attempt = 0;
  copy.onclick = async () => {
    status.setAttribute("role", "status");
    const id = ++attempt;
    const current = () => id === attempt && copy.isConnected && copy.closest("dialog")?.open;
    if (!current()) return;
    try {
      await navigator.clipboard.writeText(url);
      if (!current()) return;
      link.hidden = true;
      status.textContent = t("Link copied. It opens a fresh demo.", "已复制。打开链接会从第一轮开始。");
    } catch {
      if (!current()) return;
      status.textContent = t("Copy this link manually. It opens a fresh demo.", "请手动复制下方链接，从第一轮开始。");
      link.hidden = false;
      if (document.activeElement === copy) {
        window.getSelection()?.selectAllChildren(link);
        link.scrollIntoView({ block: "nearest" });
      }
    }
  };
}

function showLaunchComparison(box, comparison, team, t) {
  const { number, before, quotes, after } = comparison;
  const round = (n) => t("Round " + n, "第 " + n + " 轮");
  const source = ({ seat, excerpt }) => team.members[seat].name +
    (excerpt ? t(" (excerpt)", "（节选）") : t(" (full)", "（整条）"));
  const details = element(box, "details");
  details.id = "round-compare";
  const summary = element(details, "summary", "", t("Compare Pico’s replies", "对比 Pico 的两次回信") + " ");
  element(summary, "span", "", round(number) + " · " + quotes.map(source).join(" · ") + t(" → all 3", " → 全组 3 人"));
  function line(kind, title, text) {
    const row = element(details, "div", kind);
    element(row, "strong", "", title);
    element(row, "p", "", text);
  }
  line("compare-before", round(number - 1) + " · Pico → " + t("you", "你"), before);
  for (const quote of quotes) {
    const from = "#" + (quote.seat + 1) + " " + source(quote);
    line("compare-quote", t("Quoted for all 3", "发给全组的引用") + " · " + from, quote.text);
  }
  line("compare-after", round(number) + " · Pico → " + t("you", "你"), after);
  details.ontoggle = () => {
    if (details.open && details.isConnected) details.scrollIntoView({ block: "nearest" });
  };
}

function showLaunchStep(box, rounds, team, ui, quote) {
  const { t, drawPortrait } = ui;
  box.replaceChildren();
  const step = launchStep(rounds);
  if (!step) return;
  function member(parent, i, task) {
    const row = element(parent, "div", "round-seat");
    const agent = team.members[i];
    drawPortrait(element(row, "canvas"), agent);
    const text = element(row, "div");
    element(text, "strong", "", agent.name + " · " + (agent.provider === "codex" ? "Codex" : "Claude Code"));
    element(text, "p", "", task);
  }
  if (step === "quote") {
    element(box, "strong").id = "round-quote-hint";
    member(box, 1, rounds.at(-1).notes[1].reply);
    const toggle = element(box, "button", "", t("Quote Nori", "引用 Nori"));
    toggle.id = "round-nori";
    toggle.setAttribute("aria-describedby", "round-quote-hint");
    toggle.onclick = quote;
    return;
  }
  element(box, "strong", "", t("Demo · Launch plan", "演示 · 发布分工"));
  const comparison = launchComparison(rounds);
  if (comparison) showLaunchComparison(box, comparison, team, t);
  const plan = element(box, "div");
  plan.id = "round-plan";
  member(plan, 1, t("Document both shortcuts", "补齐两个快捷键说明"));
  member(plan, 0, t("Test both shortcuts", "测试这两个快捷键"));
  member(plan, 2, t("Wait for Pico before posting", "等 Pico 核对完再发通知"));
  if (ui.launchView) {
    const view = element(box, "button", "", t("View my agents · read only →", "只读查看我的助手 →"));
    view.id = "round-view";
    view.setAttribute("aria-haspopup", "dialog");
    view.onclick = ui.launchView;
  }
  const practice = element(box, "button", "", t("Send notes offline →", "离线练习收发纸条 →"));
  practice.id = "round-offline";
  practice.setAttribute("aria-haspopup", "dialog");
  practice.onclick = ui.launchPractice;
  offerDemoLink(box, ui);
}

export function openDiscussion(team, ui) {
  const { t, zh, demo, drawPortrait, available, mailStatus, mailHint } = ui;
  const room = rooms.get(team) || {
    rounds: [],
    sending: false,
    unsent: demo && !ui.closeSavedDemo ? null : questionDraft(ui.updateDraft, { autoSave: !demo }),
  };
  rooms.set(team, room);
  const { rounds, unsent } = room;
  const selected = new Set();
  const excerpts = new Map();
  const label = (number) => t("Round " + number, "第 " + number + " 轮");
  const seatName = (i) => "#" + (i + 1) + " " + team.members[i].name;
  const manual = (member) => !demo && member.provider === "worker" && team.manualIds?.has(member.id);
  const manualLabel = t("Manual reply", "手动回信");
  const platform = (member) => manual(member)
    ? manualLabel
    : { codex: "Codex", claude: "Claude Code", worker: t("CLI worker", "本机助手") }[member.provider];
  const previous = () => rounds.at(-1)?.notes || [];
  const scriptedCrew = demo && !!ui.launchPractice;

  ui.popup(
    scriptedCrew
      ? t("Ask once. <span>See three answers.</span>", "问一次，看三份回答。")
      : t("Group discussion", "小组讨论"),
    '<section id="discussion"><div class="round-seats"></div><p class="round-guide"></p>' +
      '<div id="round-log"></div><div class="round-status">' +
      '<div role="status"><strong tabindex="-1"></strong><span id="round-open" hidden></span></div>' +
      '<button id="round-check" type="button" hidden></button></div>' +
      (demo ? "" : '<div id="round-follow-up" hidden><span id="round-chosen" role="status"></span>' +
        '<button id="round-insert-follow" aria-describedby="round-chosen"></button></div>') +
      '<div id="round-manual" hidden></div>' +
      '<p id="round-codex-hint" hidden></p>' +
      '<ul id="round-gaps" hidden></ul>' +
      '<details id="round-late" hidden><summary aria-live="polite"></summary><p></p><div></div></details>' +
      '<details id="round-history" hidden></details>' +
      '<label for="round-question"></label><textarea id="round-question" rows="2" autocomplete="off"></textarea>' +
      '<div id="round-draft" hidden><span id="round-draft-hint"></span>' +
      '<button type="button" id="round-restore"></button><button type="button" id="round-discard"></button></div>' +
      '<details id="round-audience"><summary class="round-caption"><strong></strong><span></span></summary>' +
      '<div><p></p><ul></ul></div></details><p id="round-preview" dir="auto"></p>' +
      (demo ? "" : '<div id="round-sources" hidden><strong id="sources-title"></strong><ul aria-labelledby="sources-title"></ul></div>') +
      '<p id="round-error" class="team-error" role="status"></p>' +
      (demo ? "" : '<div id="round-blockers" hidden><ul aria-live="polite" aria-atomic="true"></ul>' +
        '<details><summary></summary></details></div>') +
      '<button class="primary" id="round-send"></button>' +
      '<p class="note round-privacy"></p></section>',
  );
  const panel = document.querySelector("#discussion");
  const find = (s) => panel.querySelector(s);
  const input = find("#round-question");
  const notice = find("#round-draft");
  const restore = find("#round-restore");
  const discard = find("#round-discard");
  restore.textContent = t("Restore question", "恢复问题");
  discard.textContent = t("Discard draft", "丢弃草稿");
  const send = find("#round-send");
  const log = find("#round-log");
  const updateHistory = bindQuoteHistory(panel, rounds, team, { t, demo, mailStatus, seatName, platform, label });
  const checkPending = find("#round-check");
  const gaps = find("#round-gaps");
  const codexHint = find("#round-codex-hint");
  const late = find("#round-late");
  const guide = find("#round-manual");
  gaps.setAttribute("aria-label", t("Missing replies across rounds", "各轮尚未收到的回信"));
  const seats = find(".round-seats");
  const blockers = find("#round-blockers");
  if (blockers) blockers.querySelector("summary").textContent = t("Check original IDs", "核对原成员编号");
  const handoff = scriptedCrew ? document.createElement("div") : null;
  const paper = panel.closest("#paper");
  const progress = find(".round-status strong");
  const sampleRows = [];
  let pending, result, handoffRound;
  if (handoff) {
    panel.classList.add("demo-crew");
    const modal = panel.closest("dialog");
    paper.querySelector("h2").id = "crew-title";
    find(".round-guide").id = "crew-description";
    modal.setAttribute("aria-labelledby", "crew-title");
    modal.setAttribute("aria-describedby", "crew-description");
    modal.addEventListener("close", () => {
      if (modal.open && modal.querySelector("#crew-title")) return;
      modal.removeAttribute("aria-labelledby");
      modal.removeAttribute("aria-describedby");
    }, { once: true });
    handoff.id = "round-handoff";
    find(".round-status").after(handoff);
    // Announce just the outcome, never the quoted conversation or the plan.
    progress.parentElement.removeAttribute("role");
    progress.setAttribute("role", "group");
    pending = element(progress, "span");
    result = element(progress, "span");
    result.setAttribute("role", "status");
  }
  const heading = element(seats, "strong", "", ui.name);
  if (handoff && ui.switchLanguage) {
    const language = element(heading, "button", "", t("中文", "English"));
    language.id = "round-language";
    language.type = "button";
    language.lang = t("zh-CN", "en");
    language.onclick = () => {
      if (isOpen() && !find("dialog[open]")) ui.switchLanguage();
    };
  }
  const identities = demo ? null : element(seats, "details", "round-ids");
  if (identities) element(identities, "summary", "", t("Check member IDs", "核对成员编号"));
  for (const [i, member] of team.members.entries()) {
    const seat = element(seats, "div", "round-seat");
    drawPortrait(element(seat, "canvas"), member);
    const name = element(seat, "span", "", seatName(i));
    if (manual(member)) element(name, "small", "", manualLabel);
    if (identities)
      element(identities, "code", "", seatName(i) + " · " + platform(member) + " · " + member.id);
  }
  find(".round-guide").textContent = handoff
    ? t(
        "Simulated replies · No live models",
        "模拟回信 · 不调用真实模型",
      )
    : demo
      ? t(
          "Demo · Scripted replies. Quote a reply or just part of it in the next round.",
          "演示 · 回复为预设内容。下一轮可以引用整条回信，也可以只选一段。",
        )
      : t(
          "Only you see incoming replies. Quote a reply or a passage to share it with everyone next round.",
          "回信先由你查看。你可以引用整条或只选一段，随下一轮问题发给全组。",
        );
  find(".round-privacy").textContent = demo
    ? t("Nothing leaves this page. Reloading clears the discussion.", "演示不会对外发信，刷新页面清空讨论。")
    : t(
        "Check the preview for private details. Agents may use tools or credits. Delivery can be partial. Reloading clears this view. Recipients may keep copies.",
        "请检查预览中有无隐私。可能部分送达，成员可能调用工具或消耗额度。刷新会清空本页讨论，已送达的内容仍可留在对方记录里。",
      );
  // The pin determines who receives the message. A quote changes only the
  // shared text. Keep these labels separate from the exact preview and payload.
  const audience = team.members.length;
  const recipientLabel = t("All recipients (" + audience + ")", "全组收件人（" + audience + "）");
  find(".round-caption strong").textContent = recipientLabel;
  const audienceHint = find("#round-audience p");
  const everyone = demo
    ? t("Demo only. Everyone below would get the same message, including any quotes.",
        "预设演示。下面每位成员都会看到相同的模拟消息，包括引用的内容。")
    : t("One message for everyone below. Quoting a reply keeps this list unchanged.",
        "同一条消息发给以下全体成员。引用回信不会改变收件人。");
  const recipients = find("#round-audience ul");
  // Only collapse the first scripted preview. Keep message text outside
  // the recipient list and always show the exact follow-up inline.
  if (handoff && !rounds.length) {
    find(".round-caption strong").textContent = t("Preview · " + audience + " recipients", "预览 · 全组 " + audience + " 人");
    find(".round-caption").setAttribute("aria-controls", "round-preview");
    find("#round-preview").classList.add("example-preview");
  }
  const quoteLabels = team.members.map((member, seat) => {
    const row = element(recipients, "li");
    const portrait = element(row, "canvas");
    portrait.setAttribute("aria-hidden", "true");
    drawPortrait(portrait, member);
    const who = element(row, "div");
    element(who, "bdi", "", seatName(seat));
    element(who, "small", "", platform(member));
    return element(row, "small");
  });
  function showAudience(sources) {
    const hint = !sources.length && (selected.size || excerpts.size)
      ? t("Check the question and quotes to see a preview for everyone below.",
          "请补全问题并核对引用，生成发给以下全体成员的预览。")
      : everyone;
    if (audienceHint.textContent !== hint) audienceHint.textContent = hint;
    for (const [seat, badge] of quoteLabels.entries()) {
      const kind = sources.find((source) => source.seat === seat)?.kind || "";
      if (badge.className === kind) continue;
      badge.className = kind;
      badge.textContent = kind === "full" ? t("Full quote", "整条引用")
        : kind === "excerpt" ? t("Excerpt", "节选引用") : "";
    }
  }
  input.placeholder = t("Ask about progress, blockers or next steps", "问问大家的进展、阻碍或下一步");
  if (demo) {
    input.defaultValue = exampleQuestion(!rounds.length, t);
    if (unsent?.value) input.value = "";
  }
  const isOpen = () => panel.isConnected && panel.closest("dialog").open;
  const starters = !demo && !rounds.length
    ? element(find(".round-status"), "div", "round-starters")
    : null;
  const suggestion = (ready, recap = false) => checkInQuestion({
    demo, ready, rounds: rounds.length, question: input.value, saved: unsent?.value, zh, recap,
  });
  function bindSuggestion(button, current) {
    button.type = "button";
    button.setAttribute("aria-controls", input.id);
    button.onclick = () => {
      if (!isOpen() || !button.isConnected || button.closest("[hidden]") || find("dialog[open]")) return;
      const question = current(available());
      if (!question) return;
      input.value = question;
      input.focus();
      updateQuestion();
    };
  }
  if (starters) {
    const checkIn = element(starters, "button", "", t("Insert check-in", "插入进度问题"));
    checkIn.id = "round-check-in";
    bindSuggestion(checkIn, suggestion);
    const recap = element(starters, "button", "", t("Insert recap", "插入回顾问题"));
    recap.id = "round-recap";
    recap.title = t("Ask what was decided or ruled out, and why.", "问问上次的决定和排除其他方案的理由。");
    bindSuggestion(recap, (ready) => suggestion(ready, true));
  }
  const customQuestion = () => editedDemoQuestion(input.value, !rounds.length, t);
  const saveOffer = handoff && unsent ? document.createElement("div") : null;
  if (saveOffer) {
    saveOffer.className = "round-keep";
    const hint = element(saveOffer, "span", "", t(
      "× or Esc discards edits. Save just the question in this tab.",
      "直接关闭会丢失修改。可在本页暂存问题，引用需重选。",
    ));
    hint.id = "round-keep-hint";
    const button = element(saveOffer, "button", "", t("Save question & close", "暂存问题并关闭"));
    button.id = "round-keep";
    button.type = "button";
    button.setAttribute("aria-describedby", hint.id);
    button.onclick = () => {
      if (!isOpen() || saveOffer.hidden || unsent.value || find("dialog[open]")) return;
      const question = customQuestion();
      if (!question) return;
      unsent.value = question;
      ui.closeSavedDemo();
    };
    input.after(saveOffer);
  }
  late.ontoggle = () => {
    if (late.open && isOpen()) late.scrollIntoView({ block: "nearest" });
  };
  const draft = () => ({
    team,
    previous: previous(),
    selected,
    excerpts,
    question: input.value,
    zh,
    number: rounds.length + 1,
  });

  const follow = find("#round-follow-up");
  const insert = find("#round-insert-follow");
  const followUp = (ready) => quoteFollowUp(draft(), { demo, ready, saved: unsent?.value });
  if (insert) {
    insert.textContent = t("Insert follow-up", "插入追问");
    bindSuggestion(insert, (ready) => followUp(ready)?.question);
  }

  function showFollowUp(offer) {
    const focused = document.activeElement === insert;
    follow.hidden = !offer;
    insert.hidden = !offer?.question;
    if (focused && insert.hidden) find(".round-status strong").focus({ preventScroll: true });
    const chosen = find("#round-chosen");
    if (!offer) {
      if (chosen.textContent) chosen.textContent = "";
      return;
    }
    const marks = offer.sources.map(({ seat, kind }) =>
      "#" + (seat + 1) + " " + (kind === "full" ? t("full reply", "整条") : t("excerpt", "节选")),
    );
    let text = marks.join(" · ") + " · " + t(audience + " recipients", "全组 " + audience + " 人");
    if (unsent.value) text += t(". Restoring a draft clears these quotes.", "。恢复草稿会清空这些引用。");
    else if (offer.tooLong) text += t(
      ". The suggested question won’t fit. Try a shorter excerpt.",
      "。引用太长，放不下建议的追问。请缩短引用。",
    );
    if (chosen.textContent !== text) chosen.textContent = text;
  }

  // Leave the question, quotes and receipts in place while the roster changes.
  // Names and IDs always come from the pin, even if a different agent appears.
  let lastPause = "";
  let lastSeats = "";
  function showPause(rows) {
    if (!blockers) return;
    const key = rows.map(({ seat, reason }) => seat + "-" + reason).join(",");
    if (key === lastPause) return;
    lastPause = key;
    const list = blockers.querySelector("ul");
    const details = blockers.querySelector("details");
    list.replaceChildren();
    const seatKey = rows.map(({ seat }) => seat).join(",");
    if (seatKey !== lastSeats) {
      // Don't replace a visible ID with another seat's ID during a poll.
      details.open = false;
      details.querySelectorAll("code").forEach((node) => node.remove());
      for (const { seat } of rows)
        element(details, "code", "", "#" + (seat + 1) + " · " + team.members[seat].id);
      lastSeats = seatKey;
    }
    blockers.hidden = !rows.length;
    if (blockers.hidden) return;
    const reasons = {
      missing: t("Not found", "未找到"),
      ambiguous: t("Duplicate ID", "编号冲突"),
      changed: t("Identity changed", "身份已变"),
      mailbox: t("Mailbox busy", "信箱忙"),
      busy: t("Busy", "正忙"),
      waiting: t("Needs attention", "等待处理"),
      offline: t("Offline", "已离线"),
      unbound: t("View only", "仅可查看"),
    };
    for (const { seat, reason } of rows) {
      const member = team.members[seat];
      const item = element(list, "li");
      const who = element(item, "span", "", "#" + (seat + 1) + " ");
      element(who, "bdi", "", member.name);
      who.append(" · " + platform(member));
      element(item, "strong", "", reasons[reason] || t("Unavailable", "不可投递"));
    }
  }

  function showManualHelp(rows) {
    const pending = pendingManualSeats(team, rows);
    if (!pending.length) {
      if (guide.contains(document.activeElement)) find(".round-status strong").focus({ preventScroll: true });
      guide.hidden = true;
      guide.replaceChildren();
      return;
    }
    if (guide.hidden) {
      guide.hidden = false;
      element(guide, "p", "", t(
        "Check the round in the matching join terminal. If prompted, reply on one line and enter its 4-digit code there.",
        "在对应的 join 终端核对轮次。按提示回复一行，再输入该终端显示的 4 位确认码。",
      ));
      element(guide, "span", "", t(
        "Already confirmed? Use Check reply without resending.",
        "已在终端确认过？点「查收回复」即可，不会重发。",
      ));
      const details = element(guide, "details");
      element(details, "summary");
      element(details, "div");
    }
    const details = guide.querySelector("details");
    const summary = details.querySelector("summary");
    guide.querySelector("span").hidden = !rows.some(({ seat, action }) => pending.includes(seat) && action === "check");
    const title = t("Match terminal IDs", "核对终端编号") + " · " + pending.map((i) => "#" + (i + 1)).join(", ");
    if (summary.textContent === title) return;
    summary.textContent = title;
    const ids = details.querySelector("div");
    ids.replaceChildren();
    for (const seat of pending)
      element(ids, "code", "", seatName(seat) + " · " + team.members[seat].id);
  }

  // Another receipt can insert a row or expand a long answer above the reader.
  // Keep the focused row in place while the user is reading it.
  function rememberFocus(container, selector, fallback) {
    const focused = document.activeElement;
    if (!focused?.matches(selector) || !container.contains(focused)) return;
    const frame = container.getBoundingClientRect();
    const box = focused.getBoundingClientRect();
    const view = panel.closest("dialog").getBoundingClientRect();
    const visible = box.bottom > frame.top && box.top < frame.bottom;
    const inView = visible && box.bottom > view.top && box.top < view.bottom;
    const offset = box.top - frame.top;
    return () => {
      const row = container.querySelector(selector + '[data-key="' + focused.dataset.key + '"]') || fallback;
      if (!row) return;
      if (row !== fallback) row.tabIndex = focused.tabIndex;
      row.focus({ preventScroll: true });
      if (visible)
        container.scrollTop += row.getBoundingClientRect().top - container.getBoundingClientRect().top - offset;
      if (inView && selector === ".late-reply") row.scrollIntoView({ block: "nearest" });
    };
  }

  function focusReply(key, { showActions = false } = {}) {
    const reply = log.querySelector('.round-reply[data-key="' + key + '"]');
    if (!reply) return;
    reply.tabIndex = -1;
    reply.focus({ preventScroll: true });
    const row = reply.getBoundingClientRect();
    const frame = log.getBoundingClientRect();
    const top = row.top - frame.top - 9;
    // For long quotes, reveal the controls at the bottom. Tab moves to the first control.
    log.scrollTop += showActions ? Math.max(top, row.bottom - frame.bottom + 9) : top;
    log.scrollIntoView({ block: "center" });
  }

  function paintLate(rows) {
    const list = late.querySelector("div");
    // Confirmed replies only accumulate. Leave the list and keyboard focus alone on unrelated updates.
    if (list.childElementCount === rows.length) return;
    const restoreFocus = rememberFocus(list, ".late-reply");
    const offset = list.scrollTop;
    late.hidden = !rows.length;
    late.querySelector("summary").textContent = t("Late replies · " + rows.length, "补收回信 · " + rows.length + " 份");
    late.querySelector("p").textContent = t(
      "Each reply was confirmed too late to quote in the next round.",
      "下一轮开始后才查收到，未被该轮引用。",
    );
    list.replaceChildren();
    for (const { number, seat } of rows) {
      const key = number + "-" + seat;
      const button = element(list, "button", "late-reply");
      button.type = "button";
      button.dataset.key = key;
      const info = element(button, "span");
      const title = element(info, "strong", "", label(number) + " · " + seatName(seat));
      title.title = title.textContent;
      element(info, "small", "", platform(team.members[seat]));
      element(button, "span", "", t("View →", "查看 →"));
      button.onclick = () => {
        if (late.open && button.isConnected && isOpen()) focusReply(key);
      };
    }
    list.scrollTop = offset;
    restoreFocus?.();
  }

  function nextGap() {
    const key = followupTarget(team, rounds, { expired: ui.expired?.() });
    return key && gaps.querySelector('.round-gap[data-key="' + key + '"]');
  }

  // Focus the row itself. Enter must not run a check when navigating.
  function focusFollowup(row = nextGap()) {
    if (!row) return false;
    row.tabIndex = -1;
    row.setAttribute("aria-describedby", heading.id ? "round-team-name round-open" : "round-open");
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center" });
    return true;
  }

  function syncReviewNext() {
    const next = find(".round-review-card[open] #review-next");
    if (!next) return;
    const hide = !nextGap();
    // Do not redirect a pending Enter keypress to Undo when a ticket expires.
    if (hide && document.activeElement === next) find("#review-effect").focus();
    next.hidden = hide;
  }

  function reviewSession(gap, button) {
    if (!isOpen() || !button.isConnected || find("dialog[open]")) return;
    const details = reviewDetails(team, rounds, gap);
    if (!details) return;
    const { number, seat, note } = gap;
    const card = element(panel, "dialog", "round-review-card");
    const header = element(card, "div", "row");
    const title = element(header, "strong", "", t("Review session", "核对原会话"));
    title.id = "review-title";
    card.setAttribute("aria-labelledby", title.id);
    const close = element(header, "button", "secondary", t("Back", "返回"));
    close.type = "button";
    close.onclick = () => card.close();
    element(card, "strong", "", label(number) + " · " + seatName(seat));
    element(card, "p", "", platform(team.members[seat]) + " · " + mailStatus(note));
    element(card, "code", "", details.id);
    element(card, "strong", "", t("Your question", "你的问题"));
    element(card, "p", "review-question", details.question).dir = "auto";
    element(card, "p", "note", t(
      "Match this ID and question in the original session before asking again. This view only reads this tab.",
      "请先去原会话核对编号和问题，避免重复发送。这里只查看本页记录。",
    ));
    // Older app scripts cannot distinguish a reviewed gap from a received reply.
    if (ui.reviewMarks && !demo) {
      const toggle = element(card, "button");
      toggle.id = "review-toggle";
      toggle.type = "button";
      toggle.setAttribute("aria-describedby", "review-effect");
      const effect = element(card, "p", "note");
      effect.id = "review-effect";
      effect.tabIndex = -1;
      effect.setAttribute("role", "status");
      const next = document.createElement("button");
      next.id = "review-next";
      next.type = "button";
      next.className = "primary";
      next.textContent = t("Next follow-up →", "下一条待处理 →");
      next.setAttribute("aria-controls", "round-gaps");
      next.onclick = () => {
        if (!isOpen() || !card.open || !next.isConnected || next.hidden || !ui.reviewMarks()) return;
        if (hasReview(rounds[number - 1], seat, note) && nextGap()) card.close("next");
      };
      function showMark() {
        const marked = hasReview(rounds[number - 1], seat, note);
        if (marked) card.append(next);
        else next.remove();
        toggle.textContent = marked ? t("Undo review", "撤销核对标记") : t("Mark reviewed", "标记已核对");
        effect.textContent = marked
          ? t("Reviewed in this tab. No reply confirmed. Undo to restore the reminder.",
              "本页已核对，仍未确认回信。撤销可恢复提醒。")
          : t("After checking the session, clear this reminder in this tab. Delivery status stays unchanged.",
              "核对后可移除本页这条提醒。原投递状态保持不变。");
      }
      toggle.onclick = () => {
        if (!isOpen() || !card.open || !toggle.isConnected || !ui.reviewMarks()) return;
        if (!setReviewMark(team, rounds, gap, !hasReview(rounds[number - 1], seat, note))) return;
        showMark();
        notify();
        if (next.isConnected && !next.hidden) next.scrollIntoView({ block: "nearest" });
      };
      showMark();
    }
    card.onclose = () => {
      // A different receipt may have replaced the button while the card was open.
      const focused = document.activeElement;
      card.remove();
      if (!isOpen() || find("dialog[open]") ||
          (focused !== document.body && focused !== button && !card.contains(focused))) return;
      if (card.returnValue === "next" && focusFollowup()) return;
      gaps.querySelector('.round-gap[data-key="' + number + "-" + seat + '"] .round-review')?.focus();
    };
    card.showModal();
    syncReviewNext();
  }

  function paintGaps() {
    if (demo) return;
    const active = document.activeElement?.closest(".round-gap")?.dataset.key;
    const reading = document.activeElement?.matches(".round-gap") &&
      document.activeElement.getAttribute("aria-describedby");
    const bulkFocused = document.activeElement === checkPending;
    const offset = gaps.scrollTop;
    const rows = openReplies(rounds);
    showManualHelp(rows);
    gaps.replaceChildren();
    gaps.hidden = !rows.length;
    const codexSeats = new Set();
    let target;
    for (const gap of rows) {
      const { number, seat, note, action } = gap;
      const row = element(gaps, "li", "round-gap");
      row.dataset.key = number + "-" + seat;
      const info = element(row, "div");
      const title = label(number) + " · " + seatName(seat);
      element(info, "strong", "", title);
      const member = team.members[seat];
      element(info, "span", "", platform(member) + " · " + mailStatus(note));
      let button;
      if (action === "check") {
        button = element(row, "button", "round-recheck", t("Check reply", "查收回复"));
        button.setAttribute("aria-label", button.textContent + " · " + title);
        if (mayNeedCodexThread(member, note)) {
          codexSeats.add(seat);
          button.setAttribute("aria-describedby", codexHint.id);
        }
        button.onclick = () => {
          if (!isOpen() || !row.isConnected || !canCheck(note) || find("dialog[open]")) return;
          button.focus({ preventScroll: true });
          ui.check(note, notify, visible);
        };
      } else if (action === "review") {
        button = element(row, "button", "round-review", gap.reviewed ? t("Reviewed", "已核对") : t("Review session", "核对原会话"));
        if (gap.reviewed) button.classList.add("reviewed");
        button.type = "button";
        button.setAttribute("aria-label", button.textContent + " · " + title);
        button.setAttribute("aria-haspopup", "dialog");
        button.onclick = () => reviewSession(gap, button);
      }
      if (active === row.dataset.key) {
        row.tabIndex = -1;
        // Keep the reader on the row when another reply arrives.
        if (reading) row.setAttribute("aria-describedby", reading);
        target = reading ? row : button || row;
      }
    }
    const numbers = [...codexSeats].sort((a, b) => a - b).map((i) => "#" + (i + 1));
    codexHint.hidden = !numbers.length;
    codexHint.textContent = numbers.length ? "Codex " + numbers.join(", ") + " · " + t(
      "Opening the original thread may start queued work. Check for a reply here without resending.",
      "打开原对话可能会启动排队的任务。回到这里查收回复，不用重发。",
    ) : "";
    const count = find("#round-open");
    const { parts, pending } = gapSummary(rows, rounds.length, t);
    count.hidden = !parts.length;
    if (count.textContent !== parts.join(" · ")) {
      count.replaceChildren();
      for (const part of parts) {
        if (count.childElementCount) count.append(" · ");
        element(count, "span", "", part);
      }
    }
    checkPending.hidden = pending < 2;
    checkPending.textContent = t("Check pending", "查收未回信") + " (" + pending + ")";
    gaps.scrollTop = offset;
    if (bulkFocused && checkPending.hidden) find(".round-status strong").focus({ preventScroll: true });
    // Follow a single check to its answer only while focus remains on that row.
    if (target) target.focus({ preventScroll: true });
    else if (active) focusReply(active);
  }

  // Use only the pinned identities. These labels stay outside the exact message and its size budget.
  const sourcesBox = find("#round-sources");
  let lastSources = "";
  function showSources(sources) {
    if (!sourcesBox) return;
    const key = sources.length ? rounds.length + JSON.stringify(sources) : "";
    if (key === lastSources) return;
    lastSources = key;
    const list = sourcesBox.querySelector("ul");
    list.replaceChildren();
    sourcesBox.hidden = !sources.length;
    if (sourcesBox.hidden) return;
    const round = rounds.length;
    find("#sources-title").textContent = t("Quote sources", "引用来源") + " · " + label(round);
    for (const source of sources) {
      const { seat, kind } = source;
      const jump = element(element(list, "li"), "button");
      jump.type = "button";
      jump.title = t("Go to reply", "定位回信");
      jump.setAttribute("aria-controls", log.id);
      const who = element(jump, "span");
      element(who, "bdi", "", seatName(seat));
      who.append(" · " + platform(team.members[seat]));
      const badge = element(jump, "small", kind, kind === "excerpt" ? t("Excerpt", "节选") : t("Full reply", "整条"));
      jump.setAttribute("aria-label", [jump.title, label(round), who.textContent, badge.textContent].join(" · "));
      jump.onclick = () => {
        if (!isOpen() || !sourcesBox.contains(jump) || find("dialog[open]")) return;
        const target = quoteTarget(draft(), round, source);
        if (target) focusReply(target, { showActions: true });
      };
    }
  }

  function refresh() {
    if (!isOpen()) return;
    notice.hidden = !unsent?.value;
    if (saveOffer) saveOffer.hidden = !notice.hidden || !customQuestion();
    if (!notice.hidden) {
      restore.hidden = !!input.value;
      find("#round-draft-hint").textContent = input.value
        ? t("This tab keeps your question. Quotes reset on close.", "本页暂存问题，关闭讨论后清空引用。")
        : t("Restore the question only, or type to replace it.", "只恢复问题。重新输入会覆盖草稿。");
      input.setAttribute("aria-describedby", "round-draft-hint");
    } else if (saveOffer && !saveOffer.hidden) input.setAttribute("aria-describedby", "round-keep-hint");
    else input.removeAttribute("aria-describedby");
    const toggle = handoff?.querySelector("#round-nori");
    if (toggle) {
      const hint = find("#round-quote-hint");
      const message = launchHint(rounds, selected.has(1), excerpts.has(1), t);
      if (hint.textContent !== message) hint.textContent = message;
      toggle.hidden = handoff.querySelector(".round-seat").hidden = excerpts.has(1);
      toggle.setAttribute("aria-pressed", String(selected.has(1)));
    }
    const { text, size, error, sources = [] } = discussionMessage(draft());
    showAudience(sources);
    showSources(sources);
    const { total, answered, checking } = receiptSummary(previous());
    const status = handoff && rounds.length === 1 && completeCrew(rounds[0])
      ? answered + "/" + total + t(" replied · Choose a reply to share", " 已回复 · 选择要分享的回信")
      : total ? label(rounds.length) +
        " · " +
        t(answered + " of " + total + " replied", "已回复 " + answered + " / " + total)
      : t("Start a round", "发起第一轮");
    if (handoff) {
      const waiting = room.sending || !total;
      const current = waiting ? pending : result;
      if (current.textContent !== status) {
        (waiting ? result : pending).textContent = "";
        current.textContent = status;
      }
    } else if (progress.textContent !== status) progress.textContent = status;
    find('label[for="round-question"]').textContent = handoff && rounds.length
      ? t("Next question", "下一轮问题") : t("Your question", "你的问题");
    find("#round-preview").textContent =
      text || t("Your full message will appear here.", "在这里预览整条消息。");
    find(".round-caption span").textContent = size + " / 500";
    const ready = available();
    const offer = follow && followUp(ready);
    if (follow) showFollowUp(offer);
    if (starters) {
      const focused = starters.contains(document.activeElement);
      starters.hidden = !suggestion(ready);
      if (focused && starters.hidden) progress.focus({ preventScroll: true });
    }
    const blocked = !ready;
    const pause = blocked && !demo ? ui.pause?.() : null;
    const manualWait = blocked && (pause ? pause.kind === "manual" : ui.waitingOnManual?.());
    showPause(pause?.seats || []);
    let message = input.value || (!offer && (selected.size || excerpts.size)) ? error : "";
    if (ui.expired?.()) {
      message = t(
        "Link expired. This tab keeps your question and replies. Save what you need before closing.",
        "链接已失效。问题和已有回信仍在本页，请先保留需要的内容再关闭。",
      );
      checkPending.disabled = true;
      codexHint.hidden = true;
      for (const button of gaps.querySelectorAll(".round-recheck")) {
        button.disabled = true;
        button.removeAttribute("aria-describedby");
      }
      if (!guide.hidden) {
        guide.querySelector("span").hidden = true;
        guide.querySelector("p").textContent = t(
          "Check the matching join terminal for missing replies before sending again.",
          "请到对应的 join 终端核对未收齐的回信，避免重复发送。",
        );
      }
    } else if (pause?.kind === "disconnected")
      message = t("Disconnected. Keep this discussion open while the dashboard reconnects.", "连接中断。请保持讨论打开，等待看板重新连接。");
    else if (pause?.kind === "readonly")
      message = t("This dashboard is read-only. You can still review replies here.", "看板当前只读，仍可在这里查看已有回信。");
    else if (pause?.seats.some(({ reason }) => ["missing", "ambiguous", "changed"].includes(reason)))
      message = t("Check the original IDs for these members. No one has been replaced.", "请核对下方成员的原编号。小队名单保持不变。");
    else if (blocked && !manualWait)
      message = pause
        ? t("Wait for the original members, then check the preview before sending.", "等原成员恢复后，请核对预览再发送。")
        : t("A member changed or is unavailable. Check the team before sending.", "成员已变更或暂不可用，请先核对小队。");
    syncReviewNext();
    const warning = find("#round-error");
    if (warning.textContent !== message) warning.textContent = message;
    send.disabled = room.sending || !!checking || blocked || !!error;
    send.textContent =
      room.sending || checking
        ? t("Collecting replies…", "正在收信…")
        : manualWait
          ? t("Waiting for manual mailboxes…", "等待手动信箱就绪…")
          : t("Send round " + (rounds.length + 1) + " to all", "向全组发送第 " + (rounds.length + 1) + " 轮");
  }

  function chooseExcerpt(i, note, original) {
    pickExcerpt(panel, note, seatName(i), t, original, (clip) => {
      if (!isOpen() || !isCurrentExcerpt(draft(), i, note, original)) return;
      if (clip) {
        excerpts.set(i, clip);
        paint();
      }
      if (original) {
        // A much longer or shorter passage can push the already focused button out of the log.
        const edit = find(`[data-edit-seat="${i}"]`);
        edit.focus({ preventScroll: true });
        edit.scrollIntoView({ block: "nearest" });
      } else if (clip) {
        find(`.round-remove[data-seat="${i}"]`)?.focus();
      } else {
        // A receipt may have replaced the button that opened the dialog.
        find(`.round-part[data-key="${rounds.length}-${i}"]`)?.focus();
      }
    });
  }

  function showQuestion(entry, round, index) {
    const host = element(entry, "div", "round-host");
    element(host, "strong", "", label(index + 1) + " · " + t("You", "你"));
    element(host, "p", "", round.question);
    if (round.shared.length) {
      const sources = round.shared.map((i) => {
        const part = round.passages.some(([seat]) => i === seat);
        return "#" + (i + 1) + (part ? t(" excerpt", " 节选") : t(" full reply", " 整条"));
      });
      const from = t("From round " + index, "引用第 " + index + " 轮");
      element(host, "small", "", [from, ...sources].join(" · "));
    } else if (index) {
      element(host, "small", "", t("No replies quoted", "未引用上轮回信"));
    }
    for (const [i, text] of round.passages)
      element(host, "p", "round-passage", "#" + (i + 1) + t(" excerpt · ", " 节选 · ") + text);
    const details = element(host, "details", "round-message");
    const summary = element(details, "summary", "", t("View full message", "查看本轮原文"));
    summary.setAttribute("aria-label", summary.textContent + " · " + label(index + 1));
    element(
      details,
      "small",
      "",
      demo
        ? t("Scripted demo. Nothing was sent.", "预设演示，未对外发送。")
        : t("Check delivery for each member below.", "送达情况请看下方各成员的状态。"),
    );
    element(details, "p", "round-text", round.message).dir = "auto";
    if (!demo) {
      const progress = element(details, "div", "round-progress");
      progress.setAttribute("role", "group");
      progress.dataset.key = String(index + 1);
      progress.tabIndex = -1;
    }
    // Reveal the message without scrolling the whole dialog or losing the collapse control.
    details.ontoggle = () => {
      if (!details.open) details.querySelector(".trace-back")?.remove();
      if (!details.open || !isOpen()) return;
      const box = details.getBoundingClientRect();
      const view = log.getBoundingClientRect();
      const overflow = box.bottom - view.bottom + 8;
      if (overflow > 0) log.scrollTop += Math.min(overflow, box.top - view.top - 8);
    };
  }

  function showRoundProgress(entry, number) {
    const box = entry.querySelector(".round-progress");
    const status = roundProgress(team, rounds, number);
    box.replaceChildren();
    box.hidden = !status;
    if (!status) return;
    const count = status.answered + "/" + status.total;
    const title = label(number) + " · " + t(count + " replied", "已回复 " + count);
    box.setAttribute("aria-label", title);
    element(box, "strong", "", title);
    const states = {
      check: t("Pending", "待查"), review: t("Needs review", "需核对"),
      reviewed: t("Reviewed", "已核对"), wait: t("In progress", "处理中"),
    };
    for (const { seat, state } of status.missing) {
      const key = number + "-" + seat;
      const jump = element(box, "button", "round-jump", "#" + (seat + 1) + " · " + states[state]);
      jump.type = "button";
      jump.dataset.key = key;
      jump.title = t("Go to missing reply", "定位未回信的席位");
      jump.setAttribute("aria-label", [jump.title, label(number), jump.textContent].join(" · "));
      jump.setAttribute("aria-controls", gaps.id);
      jump.onclick = () => {
        if (!isOpen() || !jump.isConnected || !jump.closest("details").open || find("dialog[open]")) return;
        if (!roundProgress(team, rounds, number)?.missing.some((item) => item.seat === seat)) return;
        focusFollowup(gaps.querySelector('.round-gap[data-key="' + key + '"]'));
      };
    }
  }

  function showReplyQuote(bubble, kind, number, seat) {
    const next = number + 1;
    if (kind === "none") {
      element(bubble, "span", "round-trace", t("Not quoted in R" + next, label(next) + "未引用")).dataset.quote = kind;
      return;
    }
    const text = kind === "full"
      ? t("R" + next + " · Full quote", label(next) + " · 整条引用")
      : t("R" + next + " · Excerpt", label(next) + " · 节选引用");
    const link = element(bubble, "button", "round-trace", text);
    link.type = "button";
    link.dataset.quote = kind;
    link.dataset.key = number + "-" + seat;
    link.setAttribute("aria-label", text + " · " + t("View message", "查看原文") + " · #" + (seat + 1));
    link.onclick = () => {
      if (!link.isConnected) return;
      openRoundMessage(panel, next, {
        key: number + "-" + seat,
        label: t("← Back to R" + number, "← 返回" + label(number)) + " · #" + (seat + 1),
      });
    };
  }

  // The outer paper is the only scroller for the first three scripted replies.
  // Follow its end only if the reader actually had room to scroll there.
  function rememberDemoView(focused) {
    const top = paper.scrollTop;
    const bottom = top > 0 && paper.scrollHeight - top - paper.clientHeight < 2;
    const anchor = focused === input || focused === find(".round-caption") ? focused : null;
    const box = anchor?.getBoundingClientRect();
    const visible = box && box.top >= paper.firstElementChild.getBoundingClientRect().bottom &&
      box.bottom <= paper.getBoundingClientRect().bottom;
    return () => {
      if (bottom) paper.scrollTop = paper.scrollHeight;
      else if (visible) paper.scrollTop += anchor.getBoundingClientRect().top - box.top;
      else paper.scrollTop = top;
    };
  }

  function paint() {
    if (!isOpen()) return;
    const focused = document.activeElement;
    // Switch layouts on submit, never when the reader is partway through a reply.
    const first = !!handoff && rounds.length === 1;
    const sameRound = scriptedCrew && rounds.length > 0 && log.childElementCount === rounds.length;
    const restoreView = sameRound && rememberDemoView(focused);
    const roles = first && [t("Code review", "代码评审"), t("Guide", "使用指南"), t("Announcement", "发布通知")];
    if (handoff) {
      const row = find(".round-status");
      row.hidden = !rounds.length;
      if (panel.classList.contains("first-answers") !== first) {
        panel.classList.toggle("first-answers", first);
        if (first) log.before(row);
        else log.after(row);
      }
    }
    const active = focused?.dataset.seat;
    // A reply can arrive while its shortcut has focus. Keep the reader on that round's count.
    const restoreFocus = rememberFocus(log, ".round-part") ||
      rememberFocus(log, ".round-reply") || rememberFocus(log, ".round-trace") ||
      rememberFocus(log, ".trace-back") || rememberFocus(log, ".round-progress") ||
      rememberFocus(log, ".round-jump", focused?.closest(".round-progress"));
    const later = demo ? [] : lateReplies(rounds);
    const lateKeys = new Set(later.map(({ number, seat }) => number + "-" + seat));
    // Reuse the host bubbles so a receipt update leaves open messages open.
    const hosts = log.querySelectorAll(".round-host");
    const wasAtEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 12;
    const offset = log.scrollTop;
    if (!sameRound) log.replaceChildren();
    for (const [index, round] of rounds.entries()) {
      if (sameRound && round !== rounds.at(-1)) continue;
      const entry = sameRound ? log.lastElementChild : element(log, "article", "round-entry");
      if (!sameRound) {
        if (hosts[index]) entry.append(hosts[index]);
        else showQuestion(entry, round, index);
      }
      if (!demo) showRoundProgress(entry, index + 1);
      const quotes = replyQuotes(team, rounds, index + 1);
      for (const [i, note] of round.notes.entries()) {
        // A scripted answer is immutable once received. Avoid detaching a
        // reader's selection or tab stop when a different seat changes.
        const saved = sameRound && sampleRows[i];
        if (saved && saved.status === note.status && saved.excerpt === excerpts.get(i)) {
          const box = saved.node.querySelector(".round-quote");
          if (box) box.checked = selected.has(i);
          continue;
        }
        const reply = element(entry, "div", "round-reply");
        if (saved) saved.node.replaceWith(reply);
        if (handoff && round === rounds.at(-1))
          sampleRows[i] = { node: reply, status: note.status, excerpt: excerpts.get(i) };
        reply.dataset.key = index + 1 + "-" + i;
        drawPortrait(element(reply, "canvas"), team.members[i]);
        const bubble = element(reply, "div");
        element(bubble, "strong", "", seatName(i));
        const detail = lateKeys.has(reply.dataset.key)
          ? label(index + 1) + " · " + t("Late reply", "补收回信")
          : mailStatus(note);
        element(bubble, "small", "", first && quotable(note) ? roles[i] + " · " + platform(team.members[i]) : detail);
        const body = mailHint(note);
        if (body) element(bubble, "p", "", body).dir = "auto";
        if (quotes?.[i]) showReplyQuote(bubble, quotes[i], index + 1, i);
        if (round === rounds.at(-1) && quotable(note)) {
          const actions = element(bubble, "div", "round-actions");
          const canChoose = () => isOpen() && actions.isConnected && !find("dialog[open]") && previous()[i] === note;
          if (first) {
            reply.setAttribute("role", "group");
            reply.setAttribute("aria-label", seatName(i) + " · " + roles[i]);
          } else if (!demo) {
            reply.setAttribute("role", "group");
            reply.setAttribute("aria-label", label(index + 1) + " · " + seatName(i));
            element(actions, "span", "round-seat-mark", "#" + (i + 1)).setAttribute("aria-hidden", "true");
          }
          const original = excerpts.get(i);
          if (original) {
            element(actions, "p", "round-passage", excerptText(note, original)).dir = "auto";
            element(actions, "strong", "", t("Excerpt", "已选片段"));
            const edit = element(actions, "button", "round-edit", t("Edit", "重选"));
            edit.type = "button";
            edit.dataset.editSeat = i;
            edit.setAttribute("aria-haspopup", "dialog");
            edit.onclick = () => {
              if (canChoose() && isCurrentExcerpt(draft(), i, note, original)) chooseExcerpt(i, note, original);
            };
            const remove = element(actions, "button", "round-remove", t("Remove", "取消引用"));
            remove.dataset.seat = i;
            remove.onclick = () => {
              if (!canChoose() || excerpts.get(i) !== original) return;
              excerpts.delete(i);
              paint();
              find(`.round-quote[data-seat="${i}"]`)?.focus();
            };
            if (focused?.dataset.editSeat === String(i)) edit.focus({ preventScroll: true });
            if (active === String(i)) remove.focus({ preventScroll: true });
            continue;
          }
          const share = element(actions, "label");
          const box = element(share, "input", "round-quote");
          box.type = "checkbox";
          box.dataset.seat = i;
          box.checked = selected.has(i);
          element(share, "span", "", t("Quote full reply", "引用整条"));
          box.onchange = () => {
            if (box.checked) selected.add(i);
            else selected.delete(i);
            refresh();
          };
          const part = element(actions, "button", "round-part", t("Quote part", "只引用一段"));
          part.dataset.key = reply.dataset.key;
          part.setAttribute("aria-haspopup", "dialog");
          part.onclick = () => {
            if (!canChoose()) return;
            // Cancelling a narrower selection must never restore a full quote.
            selected.delete(i);
            box.checked = false;
            refresh();
            chooseExcerpt(i, note);
          };
          if (active === String(i)) box.focus({ preventScroll: true });
        }
      }
    }
    // Keep focused actions, the comparison disclosure and copy feedback on repaint.
    const completed = !room.sending && rounds.at(-1);
    if (handoff && handoffRound !== completed) {
      handoffRound = completed;
      showLaunchStep(handoff, rounds, team, ui, () => {
        find('.round-quote[data-seat="1"]')?.click();
        if (selected.has(1) && !send.disabled) {
          const summary = find("#round-audience summary");
          summary.focus({ preventScroll: true });
          summary.scrollIntoView({ block: "center" });
        }
      });
    }
    if (focused?.matches(".round-message summary") && log.contains(focused)) focused.focus({ preventScroll: true });
    if (!first) log.scrollTop = wasAtEnd ? log.scrollHeight : offset;
    restoreFocus?.();
    updateHistory();
    paintLate(later);
    paintGaps();
    refresh();
    // A demo reply can expand the log after the next draft has already been reopened.
    if (restoreView) restoreView();
    else if (demo && !notice.hidden && notice.contains(document.activeElement))
      notice.scrollIntoView({ block: "center" });
  }

  // A wait started in a previous view may finish after the same team is reopened.
  room.paint = paint;
  room.isOpen = isOpen;
  const notify = () => {
    room.paint();
    if (!demo) ui.updateReplies?.(replyCounts(rounds));
  };
  const visible = () => room.isOpen();
  checkPending.onclick = () => {
    if (!isOpen() || checkPending.hidden || find("dialog[open]")) return;
    for (const { note, action } of openReplies(rounds)) {
      if (action === "check") ui.check(note, notify, visible);
    }
  };
  function updateQuestion() {
    if (!isOpen()) return;
    unsent?.edit(demo ? customQuestion() : input.value);
    refresh();
  }
  input.oninput = updateQuestion;
  function useDraft(keep) {
    if (!isOpen() || !unsent?.value || (keep && input.value) || find("dialog[open]")) return;
    if (!keep) unsent.value = "";
    input.value = demo && !keep ? exampleQuestion(!rounds.length, t) : unsent.value;
    selected.clear();
    excerpts.clear();
    paint();
    input.focus();
  }
  restore.onclick = () => useDraft(true);
  discard.onclick = () => useDraft(false);
  send.onclick = async () => {
    if (send.disabled || !isOpen() || find("dialog[open]")) return;
    const shown = find("#round-preview").textContent;
    refresh();
    if (send.disabled) return;
    const round = submittedRound(draft(), shown);
    if (!round) return;
    if (handoff && !rounds.length) {
      find("#round-preview").classList.remove("example-preview");
      find(".round-caption").removeAttribute("aria-controls");
      find(".round-caption strong").textContent = recipientLabel;
    }
    const fromSend = document.activeElement === send || document.activeElement === document.body ||
      document.activeElement === panel.closest("dialog");
    room.sending = true;
    rounds.push(round);
    starters?.remove();
    selected.clear();
    excerpts.clear();
    // A submission with an uncertain outcome must not be offered for another send.
    if (unsent) unsent.value = "";
    input.value = demo ? exampleQuestion(false, t) : "";
    gaps.scrollTop = 0;
    notify();
    if (handoff && fromSend) {
      // A deliberate send establishes the reading position once, before any wait.
      progress.setAttribute("aria-label", label(rounds.length));
      progress.focus({ preventScroll: true });
      if (rounds.length === 1) paper.scrollTop = 0;
      else progress.scrollIntoView({ block: "nearest" });
    }
    if (!handoff || rounds.length > 1) log.scrollTop = log.scrollHeight;
    ui.updateRoster();
    try {
      if (demo) {
        await new Promise((resolve) => setTimeout(resolve, 420));
        const replies = handoff && launchReplies(rounds.at(-2), round, t);
        round.notes.forEach((note, index) => {
          if (replies) Object.assign(note, replies[index]);
          else note.reply = quotePrefix(round.shared, t) + ui.sampleAnswer(note.id);
          note.status = "answered";
        });
      } else {
        await ui.dispatch(round.notes, round.message, team, notify, visible);
      }
    } catch {
      for (const note of round.notes) {
        if (note.status === "sending") note.status = "unconfirmed";
      }
    } finally {
      room.sending = false;
      notify();
    }
  };
  paint();
  log.scrollTop = log.scrollHeight;
  if (demo && unsent?.value) restore.focus();
  // Position a live discussion once. A poll or a late answer must never move the reader back here.
  if (!demo && (!notice.hidden || !gaps.hidden)) {
    const fromMailbox = ui.fromMailbox && !gaps.hidden;
    const draftReady = !fromMailbox && !notice.hidden;
    // The roster can be several screens above the draft. Keep the original team name in view.
    heading.id = "round-team-name";
    heading.dir = "auto";
    panel.closest("#paper").querySelector("h2").append(heading);
    if (!fromMailbox || !focusFollowup()) {
      const focus = draftReady ? restore : find(".round-status strong");
      focus.setAttribute("aria-describedby", "round-team-name " + (draftReady ? "round-draft-hint" : "round-open"));
      focus.focus({ preventScroll: true });
      (draftReady ? notice : gaps).scrollIntoView({ block: "nearest" });
    }
  }
  return refresh;
}
