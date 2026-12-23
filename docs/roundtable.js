import { discussionMessage, quotable } from "./discussion.js";
import { canCheck, receiptSummary } from "./receipts.js";

// Object identity prevents another pin with the same name from inheriting a discussion.
const rooms = new WeakMap();
export const roundCount = (team) => rooms.get(team)?.rounds.length || 0;

function element(parent, tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  parent.append(item);
  return item;
}

function exampleQuestion(first, t) {
  return first
    ? t("Can we launch tonight? What's still missing?", "今晚能发布吗？还差什么？")
    : t("Given these updates, what should we check next?", "结合大家的进展，下一步先核对什么？");
}

function sampleReply(index, shared, t, answer) {
  const source = shared.map((seat) => "#" + (seat + 1)).join(", ");
  const prefix = source ? t("On ", "回应 ") + source + " · " : "";
  if (answer) return prefix + answer;
  if (shared.includes(1)) {
    return (
      prefix +
      [
        t("I can test both shortcuts once Nori adds them.", "Nori 补好说明后，我来试这两个快捷键。"),
        t("I'll add the two shortcuts and ask Pico to check them.", "我补齐两个快捷键的说明，请 Pico 核对。"),
        t("I'll wait for Pico's check before posting the announcement.", "我等 Pico 核对完再发通知。"),
      ][index]
    );
  }
  if (shared.length) {
    return (
      prefix +
      [
        t("I'll check the last review before we set a time.", "我先核对最后一次评审，再定时间。"),
        t("Let's verify the guide before we announce anything.", "先核对指南，再发通知。"),
        t("I'll hold the announcement until the guide is ready.", "我等指南就绪，再安排通知。"),
      ][index]
    );
  }
  return [
    t("Both reviews are done. Is the guide ready?", "两份评审都完成了。指南准备好了吗？"),
    t("The guide still needs two shortcuts.", "指南里还少两个快捷键。"),
    t("I need a launch time for the announcement.", "我的通知还缺具体发布时间。"),
  ][index];
}

export function openDiscussion(team, ui) {
  const { t, zh, demo, drawPortrait, available, mailStatus, mailHint } = ui;
  const room = rooms.get(team) || { rounds: [], sending: false };
  rooms.set(team, room);
  const { rounds } = room;
  const selected = new Set();
  const label = (number) => t("Round " + number, "第 " + number + " 轮");
  const seatName = (i) => "#" + (i + 1) + " " + team.members[i].name;
  const previous = () => rounds.at(-1)?.notes || [];

  ui.popup(
    t("Group discussion", "小组讨论"),
    '<section id="discussion"><div class="round-seats"></div><p class="round-guide"></p>' +
      '<div id="round-log"></div><div class="round-status"><strong role="status"></strong>' +
      '<button id="round-check" type="button" hidden></button></div>' +
      '<label for="round-question"></label><textarea id="round-question" rows="2" autocomplete="off"></textarea>' +
      '<div class="round-caption"><strong></strong><span></span></div><p id="round-preview" dir="auto"></p>' +
      '<p id="round-error" class="team-error" role="status"></p><button class="primary" id="round-send"></button>' +
      '<p class="note round-privacy"></p></section>',
  );
  const panel = document.querySelector("#discussion");
  const find = (s) => panel.querySelector(s);
  const input = find("#round-question");
  const send = find("#round-send");
  const log = find("#round-log");
  const checkPending = find("#round-check");
  const seats = find(".round-seats");
  element(seats, "strong", "", ui.name);
  const identities = demo ? null : element(seats, "details", "round-ids");
  if (identities) element(identities, "summary", "", t("Check member IDs", "核对成员编号"));
  for (const [i, member] of team.members.entries()) {
    const seat = element(seats, "div", "round-seat");
    drawPortrait(element(seat, "canvas"), member);
    element(seat, "span", "", seatName(i));
    if (identities)
      element(identities, "code", "", seatName(i) + " · " + member.provider + " · " + member.id);
  }
  find(".round-guide").textContent = demo
    ? t(
        "Demo · Scripted replies. Select a reply to share it in the next round.",
        "演示 · 回复为预设内容。勾选一条回信，带到下一轮。",
      )
    : t(
        "Only you see incoming replies. Tick a reply to include it in the next question for everyone.",
        "回信先由你查看。勾选的回信会随下一轮问题发给全组。",
      );
  find(".round-privacy").textContent = demo
    ? t("Nothing leaves this page. Reloading clears the discussion.", "演示不会对外发信，刷新页面清空讨论。")
    : t(
        "Check the preview for private details. Agents may use tools or credits. Delivery can be partial. Reloading clears this view. Recipients may keep copies.",
        "请检查预览中有无隐私。可能部分送达，成员可能调用工具或消耗额度。刷新会清空本页讨论，已送达的内容仍可留在对方记录里。",
      );
  find(".round-caption strong").textContent = t("Message to everyone", "发给全组的内容");
  input.placeholder = t("Ask about progress, blockers or next steps", "问问大家的进展、阻碍或下一步");
  if (demo) input.value = exampleQuestion(!rounds.length, t);
  const isOpen = () => panel.isConnected && panel.closest("dialog").open;
  const draft = () =>
    discussionMessage({
      team,
      previous: previous(),
      selected,
      question: input.value,
      zh,
      number: rounds.length + 1,
    });
  const allNotes = () => rounds.flatMap((round) => round.notes);

  function refresh() {
    if (!isOpen()) return;
    const { text, size, error } = draft();
    const { total, answered, checking } = receiptSummary(previous());
    const pending = allNotes().filter(canCheck).length;
    find(".round-status strong").textContent = total
      ? label(rounds.length) +
        " · " +
        t(answered + " of " + total + " replied", "已回复 " + answered + " / " + total)
      : t("Start a round", "发起第一轮");
    checkPending.hidden = !pending;
    checkPending.textContent = t("Check pending", "查收未回信") + " (" + pending + ")";
    find('label[for="round-question"]').textContent = t("Your question", "你的问题");
    find("#round-preview").textContent =
      text || t("Your full message will appear here.", "在这里预览整条消息。");
    find(".round-caption span").textContent = size + " / 500";
    const blocked = !available();
    find("#round-error").textContent = blocked
      ? t(
          "A member changed or is unavailable. Check the team before sending.",
          "成员已变更或暂不可用，请先核对小队。",
        )
      : input.value || selected.size
        ? error
        : "";
    send.disabled = room.sending || !!checking || blocked || !!error;
    send.textContent =
      room.sending || checking
        ? t("Collecting replies…", "正在收信…")
        : t("Send round " + (rounds.length + 1) + " to all", "向全组发送第 " + (rounds.length + 1) + " 轮");
  }

  function paint() {
    if (!isOpen()) return;
    const active = document.activeElement?.dataset.seat;
    const wasAtEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 12;
    const offset = log.scrollTop;
    log.replaceChildren();
    for (const [index, round] of rounds.entries()) {
      const entry = element(log, "article", "round-entry");
      const question = element(entry, "div", "round-host");
      element(question, "strong", "", label(index + 1) + " · " + t("You", "你"));
      element(question, "p", "", round.question);
      if (round.shared.length)
        element(
          question,
          "small",
          "",
          t("Quoted ", "已引用 ") + round.shared.map((i) => "#" + (i + 1)).join(" · "),
        );
      for (const [i, note] of round.notes.entries()) {
        const reply = element(entry, "div", "round-reply");
        drawPortrait(element(reply, "canvas"), team.members[i]);
        const bubble = element(reply, "div");
        element(bubble, "strong", "", seatName(i));
        element(bubble, "small", "", mailStatus(note));
        const body = mailHint(note);
        if (body) element(bubble, "p", "", body).dir = "auto";
        if (round === rounds.at(-1) && quotable(note)) {
          const share = element(bubble, "label");
          const box = element(share, "input", "round-quote");
          box.type = "checkbox";
          box.dataset.seat = i;
          box.checked = selected.has(i);
          element(share, "span", "", t("Quote next round", "下一轮引用"));
          box.onchange = () => {
            if (box.checked) selected.add(i);
            else selected.delete(i);
            refresh();
          };
          if (active === String(i)) box.focus({ preventScroll: true });
        }
      }
    }
    log.scrollTop = wasAtEnd ? log.scrollHeight : offset;
    refresh();
  }

  // A wait started in a previous view may finish after the same team is reopened.
  room.paint = paint;
  room.isOpen = isOpen;
  const notify = () => room.paint();
  const visible = () => room.isOpen();
  checkPending.onclick = () => {
    for (const note of allNotes().filter(canCheck)) ui.check(note, notify, visible);
  };
  input.oninput = refresh;
  send.onclick = async () => {
    if (send.disabled || !isOpen()) return;
    const shown = find("#round-preview").textContent;
    refresh();
    if (send.disabled) return;
    const message = draft();
    if (message.error || message.text !== shown) return;
    const round = {
      question: input.value.trim(),
      shared: [...selected].sort((a, b) => a - b),
      notes: team.members.map(({ id }) => ({ id, status: "sending" })),
    };
    room.sending = true;
    rounds.push(round);
    selected.clear();
    input.value = demo ? exampleQuestion(false, t) : "";
    paint();
    log.scrollTop = log.scrollHeight;
    ui.updateRoster();
    try {
      if (demo) {
        await new Promise((resolve) => setTimeout(resolve, 420));
        round.notes.forEach((note, index) => {
          note.reply = sampleReply(index, round.shared, t, ui.sampleAnswer?.(note.id));
          note.status = "answered";
        });
      } else {
        await ui.dispatch(round.notes, message.text, team, notify, visible);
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
  return refresh;
}
