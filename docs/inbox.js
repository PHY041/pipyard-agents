// A single send can have different prompts for different roles. Its random
// batch identifies saved deliveries, not a team roster or a complete round.
const validKey = (value) => typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
const sameDelivery = (a, b) => a.key === b.key && a.id === b.id && a.name === b.name &&
  a.provider === b.provider && a.batch === b.batch && a.created === b.created &&
  a.sender === b.sender && a.source === b.source;

export function retainedDelivery(entries, original) {
  if (!validKey(original?.key)) return null;
  const matches = entries.filter((row) => row.key === original.key);
  return matches.length === 1 && sameDelivery(matches[0], original) ? matches[0] : null;
}

// Build one formatter per open list. Include the zone for repeated local hours.
export function noteClock(locale, timeZone) {
  const clock = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium", timeStyle: "long", hourCycle: "h23", timeZone,
  });
  return (ms) => Number.isSafeInteger(ms) && Number.isFinite(new Date(ms).getTime()) ? clock.format(ms) : "—";
}

export function relatedDeliveries(entries, anchor) {
  if (!validKey(anchor.batch) || !Number.isSafeInteger(anchor.created) ||
      !["cli", "dashboard"].includes(anchor.source)) return [];
  const batch = entries.filter((row) => row.batch === anchor.batch && row.created === anchor.created &&
    row.source === anchor.source && row.sender === anchor.sender);
  if (!batch.some((row) => sameDelivery(row, anchor)) || batch.length > 6 ||
      new Set(batch.map((row) => row.id)).size !== batch.length) return [];
  const keys = new Set(batch.map((row) => row.key));
  if (keys.size !== batch.length || !batch.every((row) => validKey(row.key)) ||
      entries.filter((row) => keys.has(row.key)).length !== batch.length) return [];
  return batch.filter((row) => row.key !== anchor.key);
}

// Only the live host can advertise this inbox. No local storage, background
// message bodies, automatic replies or inferred authorizations.
export function mountInbox({ t, request, popup, icon, state, live, roster, visible, composeTo, canCompose, showSaved }) {
  const mail = document.querySelector("#mail");
  const opener = document.createElement("button");
  opener.type = "button";
  opener.id = "inbox-open";
  opener.className = "secondary";
  opener.setAttribute("aria-haspopup", "dialog");
  opener.hidden = true;
  mail.before(opener);

  const viewed = new Set();
  const pending = (row) => ["queued", "submitted", "observed", "unconfirmed"].includes(row.status);
  let supportsRecheck = false, rechecking = null;
  let supported = false, enabled = null, checking = false, loading = false, failed = false;
  let entries = [], timer, generation = 0, readVersion = 0;
  let panel, thread, detail, interrupted, showAll = false, painted;
  const focusTargets = new Map();
  const online = () => supported && live() && !document.hidden;
  const hasSaved = () => online() && enabled === true && !failed && entries.length > 0;
  const open = () => panel?.isConnected && panel.closest("dialog")?.open;
  const unread = (row) => row.status === "answered" && !viewed.has(row.key);
  const platform = (row) => ({ codex: "Codex", claude: "Claude Code", worker: t("Worker", "本机助手") })[row.provider];
  const formatTime = (ms) => new Date(ms).toLocaleString(t("en-US", "zh-CN"), {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
  const short = (id) => id.slice(0, 8) + "…" + id.slice(-4);
  // A reported sender is for grouping only. Never use it as a reply address.
  const pair = (row) => row.sender ? [row.id, row.sender].sort().join("/")
    : [row.source, row.provider, row.id].join("/");
  const matches = (row, other) => row.id === other.id && row.provider === other.provider && row.name === other.name;
  function current(row) {
    const found = roster().filter((other) => other.id === row.id);
    return found.length === 1 && matches(row, found[0]) && visible().includes(found[0]) ? found[0] : null;
  }
  function canWrite(row) {
    const member = current(row);
    return online() && enabled && composeTo && (!canCompose || canCompose()) &&
      member?.canSend === true && !member.recent && member.status !== "offline";
  }
  function clearDetail() {
    readVersion++;
    detail = null;
  }
  function reset() {
    clearDetail();
    interrupted = null;
    painted = null;
    thread = null;
    showAll = false;
    focusTargets.clear();
  }
  function badge() {
    opener.hidden = !supported || !live();
    const n = entries.filter(unread).length;
    const label = t("Chats", "对话");
    const title = label + (n ? t(" · Unopened replies in this tab ", " · 本页未读回复 ") + n : "");
    opener.setAttribute("aria-label", title);
    opener.title = title;
    if (n) opener.dataset.replies = String(n);
    else delete opener.dataset.replies;
    if (opener.textContent !== label) opener.innerHTML = icon("talk", 17) + label;
  }

  function element(parent, tag, name, text) {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text != null) node.textContent = text;
    parent.append(node);
    return node;
  }
  function button(parent, name, text, key, action) {
    const node = element(parent, "button", name, text);
    node.type = "button";
    node.onclick = () => {
      if (online() && open() && node.isConnected && !node.disabled) action();
    };
    focusTargets.set(key, node);
    return node;
  }
  function origin(row) {
    if (!row.sender) return row.source === "cli" ? t("Terminal", "终端") : t("Dashboard", "看板");
    const found = roster().filter((a) => a.id === row.sender);
    const name = found.length === 1 && visible().includes(found[0]) ? found[0].name : short(row.sender);
    return name + t(" (reported)", "（自报）");
  }
  function showBatch(card, row) {
    const others = relatedDeliveries(entries, row);
    if (!others.length) return;
    const section = element(card, "section", "inbox-batch");
    const count = others.length + 1;
    element(section, "small", "", t("Sent together · " + count + " saved", "同次发送 · 已保存 " + count + " 条"));
    let hidden = 0;
    for (const peer of others) {
      if (!showAll && !current(peer)) {
        hidden++;
        continue;
      }
      const openPeer = button(section, "inbox-peer", "", "peer-" + peer.key, () => {
        if (detail?.key !== row.key || !relatedDeliveries(entries, row).some((e) => sameDelivery(e, peer))) return;
        read(peer);
      });
      const who = element(openPeer, "span");
      element(who, "bdi", "", peer.name);
      element(who, "small", "", platform(peer) + " · " + short(peer.id));
      const status = unread(peer) ? t("Unread reply", "回复未读") : state(peer.status);
      element(openPeer, "strong", unread(peer) ? "inbox-new" : "", status + " →");
    }
    if (hidden) element(section, "p", "inbox-hint", t(
      hidden + " outside this view. Include them above to see more.",
      "另有 " + hidden + " 条不在当前名单，可在上方展开。",
    ));
  }
  function showBody(card, row) {
    if (detail.error) {
      element(card, "p", "inbox-hint", t("Couldn’t read this entry. Try opening it again.", "读取失败，请重新点开这条记录。"));
      return;
    }
    if (!detail.body) {
      element(card, "p", "inbox-hint", t("Opening…", "正在读取…"));
      return;
    }
    const { text, reply } = detail.body;
    const question = element(card, "div", "inbox-question");
    element(question, "small", "", origin(row)).dir = "auto";
    element(question, "p", "", text).dir = "auto";
    const answer = element(card, "div", "inbox-answer");
    element(answer, "small", "", row.name + (row.answeredAt ? " · " + formatTime(row.answeredAt) : "")).dir = "auto";
    if (reply != null) element(answer, "p", "", reply).dir = "auto";
    else if (row.status === "answered")
      button(answer, "inbox-link", t("Read new reply", "查看新回复"), "read", () => read(row));
    else if (supportsRecheck && pending(row)) {
      const hint = rechecking === row.key ? t("Checking the original receipt…", "正在核对原回执…")
        : rechecking ? t("Checking another reply…", "正在查收另一条回复…")
        : detail.checkFailed ? t("Couldn’t check this reply. Nothing resent.", "暂时无法查收，未重发。")
        : detail.checked ? t("No confirmed reply yet. Nothing resent.", "仍未确认收到回复，未重发。")
        : t("Use the original receipt without resending.", "按原回执核对，不会重发。");
      element(answer, "p", "inbox-hint", hint).setAttribute("role", "status");
      const check = button(answer, "inbox-link", t("Check this reply", "单独查收"), "recheck", () => read(row, true));
      // Keep keyboard focus during the lookup. The in-flight guard also covers reopening this entry.
      check.setAttribute("aria-disabled", String(!!rechecking));
    } else element(answer, "p", "inbox-hint", t(
      "No confirmed reply yet. Check the original session before sending again.",
      "尚未确认收到回复，再次发送前请先核对原会话。",
    ));
    showBatch(card, row);
    const route = element(card, "details", "inbox-route");
    element(route, "summary", "", t("Session IDs", "核对会话编号"));
    if (row.sender) element(route, "code", "", t("Reported sender · ", "自报来源 · ") + row.sender);
    element(route, "code", "", t("Recipient · ", "收件人 · ") + row.id);
    if (!canWrite(row)) {
      element(card, "p", "inbox-hint", t(
        "To follow up, check that the original recipient is visible and available.",
        "如需追问，请先核对原收件人是否在当前名单且可投递。",
      ));
      return;
    }
    button(card, "inbox-write", t("New note to ", "写新消息给 ") + row.name, "compose", () => {
      if (!canWrite(row)) return render();
      panel.closest("dialog").close();
      clearDetail();
      composeTo({ id: row.id, name: row.name, provider: row.provider });
    });
    element(card, "p", "inbox-hint", t("Opens a blank draft. Nothing is forwarded.", "打开空白草稿，不自动转发。"));
  }

  function showThreads(groups) {
    if (thread && !groups.has(thread)) {
      thread = null;
      clearDetail();
    }
    if (thread) {
      const rows = groups.get(thread);
      const sentAt = noteClock(t("en-US", "zh-CN"));
      button(panel, "inbox-link", t("← Conversations", "← 全部对话"), "back", () => {
        const previous = !detail && rows.length > 1 ? "pick-" + thread : thread;
        thread = null;
        clearDetail();
        render(previous);
      });
      for (const row of rows) {
        const card = element(panel, "article", "inbox-turn");
        const item = button(card, "inbox-item", "", row.key, () => {
          if (row.key !== detail?.key || detail.error || unread(row)) return read(row);
          clearDetail();
          render(row.key);
        });
        item.setAttribute("aria-expanded", String(row.key === detail?.key));
        const who = element(item, "span");
        element(who, "bdi", "", origin(row) + " → " + row.name);
        element(who, "small", "", platform(row) + " · " + sentAt(row.created));
        element(item, "strong", unread(row) ? "inbox-new" : "", unread(row) ? t("Unread", "未读") : state(row.status));
        if (row.key === detail?.key) showBody(card, row);
      }
      return;
    }
    for (const [key, rows] of groups) {
      const row = rows.find(unread) || rows[0];
      const count = rows.filter(unread).length;
      const stack = rows.length > 1 ? element(panel, "div", "inbox-stack") : null;
      const item = button(stack || panel, "inbox-item inbox-thread", "", key, () => read(row));
      const who = element(item, "span");
      element(who, "bdi", "", row.name).dir = "auto";
      element(who, "small", "", platform(row) + " · " + short(row.id));
      element(who, "small", "", origin(row) + " · " + formatTime(row.created)).dir = "auto";
      const tally = element(item, "span", "inbox-tally");
      element(tally, "strong", count ? "inbox-new" : "", count ? count + t(" unread", " 未读") : state(row.status));
      element(tally, "small", "", rows.length + t(rows.length === 1 ? " note" : " notes", " 条纸条"));
      if (stack) {
        const label = t("Choose by time", "按时间选择");
        const pick = button(stack, "inbox-pick", label + " →", "pick-" + key, () => {
          // Browse the current summaries without opening or marking any reply as read.
          thread = key;
          clearDetail();
          render(rows[0].key);
        });
        pick.setAttribute("aria-label", label + " · " + origin(row) + " → " + row.name + " · " + short(row.id));
      }
    }
  }

  function render(focusKey) {
    badge();
    showSaved?.(hasSaved());
    if (!open()) return;
    // Roster polling must not reset a reader's selection or scroll position.
    // Keys identify immutable deliveries. Never copy message bodies into this comparison.
    const signature = JSON.stringify([
      online(), t("en", "zh"), enabled, checking, failed, showAll, thread, readVersion,
      !!detail?.body, !!detail?.error, !!canCompose?.(), supportsRecheck, rechecking,
      entries.map(({ key, status, batch, id, provider, name, source, sender, created }) =>
        [key, status, batch, id, provider, name, source, sender, created]),
      visible().map((row) => [row.id, row.provider, row.name, row.canSend, row.recent, row.status]),
      roster().map((row) => row.id),
    ]);
    if (!focusKey && signature === painted) return;
    painted = signature;
    const focused = [...focusTargets].find(([, el]) => el === document.activeElement)?.[0];
    const expanded = panel.querySelector(".inbox-route[open]") && !focusKey;
    focusTargets.clear();
    panel.replaceChildren();
    if (!online()) {
      element(panel, "p", "inbox-hint", t("Chats paused. Return to a live dashboard to continue.", "对话已暂停。请回到已连接的真实看板。"));
      return;
    }
    if (enabled === null) {
      if (failed) element(panel, "p", "inbox-hint", t(
        "Couldn’t confirm chat settings or unread replies. Refresh to check again.",
        "暂时无法确认对话记录是否开启，也无法统计未读回复。请刷新重试。",
      )).setAttribute("role", "status");
      button(panel, "inbox-link", t("Refresh", "刷新"), "refresh", () => sync({})).disabled = loading;
      return;
    }
    const header = element(panel, "div", "inbox-actions");
    if (enabled) {
      const count = entries.filter(unread).length;
      element(header, "strong", "", count + t(" unread here", " 份本页未读回复")).setAttribute("role", "status");
      const refresh = button(header, "inbox-link", checking ? t("Checking…", "查收中…") : t("Check", "查收"),
        "refresh", () => sync({ refresh: true }));
      refresh.disabled = loading;
    }
    button(header, enabled ? "inbox-link" : "primary", enabled ? t("Pause", "暂停记录") : t("Enable local chats", "开启本机对话记录"),
      "toggle", () => sync({ enabled: !enabled })).disabled = loading;
    if (!enabled) {
      element(panel, "p", "inbox-hint", t(
        "Save up to 200 new Pipyard deliveries and replies on this computer, including terminal messages. This won’t import earlier chats. Pausing hides saved records without deleting them.",
        "开启后在这台电脑保存最近 200 份新投递及回复，包含终端里的 Pipyard 纸条。不导入以往聊天。暂停后隐藏记录，已保存的内容仍留在本机。",
      ));
      return;
    }
    const groups = new Map();
    let hidden = 0;
    for (const row of entries) {
      if (!current(row)) {
        hidden++;
        if (!showAll) continue;
      }
      const key = pair(row);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    // A recipient can finish work while the reader is looking at an older note.
    // Drop its body immediately. Only an explicit click may read it again.
    interrupted = retainedDelivery(entries, interrupted);
    if (detail) {
      const row = retainedDelivery(entries, detail.original);
      if (!row || (!showAll && !current(row))) {
        interrupted = row;
        clearDetail();
      }
    }
    element(panel, "p", "inbox-hint", groups.has(thread) && !detail ? t(
      "Sent times are local. Select a note to read the question and reply.",
      "按本机时间显示发送时刻。选中一条后才读取问题和回复。",
    ) : t(
      "Only Pipyard messages are saved here, on this computer. Open a conversation to read its contents.",
      "本机只记录 Pipyard 消息，点开对话才读取正文。",
    ));
    if (interrupted) {
      const reveal = !showAll && !current(interrupted);
      const caption = reveal ? t("Show all and reopen last note", "显示全部并回到刚才的纸条")
        : t("Reopen last note", "回到刚才的纸条");
      button(panel, "inbox-link inbox-resume", caption, "resume", () => {
        const row = retainedDelivery(entries, interrupted);
        if (!row || (!reveal && !showAll && !current(row))) return render();
        if (reveal) showAll = true;
        read(row);
      });
    }
    if (hidden || showAll) {
      const caption = showAll ? t("Only current roster", "只看当前名单")
        : t("Include ", "另有 ") + hidden + t(" outside this view", " 条不在当前名单，点此查看");
      button(panel, "inbox-link", caption, "scope", () => {
        showAll = !showAll;
        // Keep the open delivery in view while revealing its other recipients.
        if (!detail || (!showAll && !current(detail.original))) {
          clearDetail();
          thread = null;
        }
        render("scope");
      }).setAttribute("aria-pressed", String(showAll));
    }
    if (!entries.length) element(panel, "p", "inbox-empty", t(
      "No messages yet. New Pipyard notes and replies will appear here.",
      "还没有纸条。下一次通过 Pipyard 发问后，可在这里查收回信。",
    ));
    showThreads(groups);
    if (expanded) panel.querySelector(".inbox-route")?.setAttribute("open", "");
    const target = focusTargets.get(focusKey ?? focused) ||
      (focused && focusTargets.get("resume")) ||
      (focused === "recheck" && focusTargets.get(detail?.key));
    if (target && !target.disabled) target.focus({ preventScroll: !focusKey });
  }

  async function read(original, recheck = false) {
    // Identical metadata polls retain the DOM. Resolve the clicked delivery
    // against the latest response before requesting its body.
    const row = retainedDelivery(entries, original);
    if (!enabled || !row || (!showAll && !current(row))) return;
    if (recheck && (!supportsRecheck || detail?.key !== row.key || !detail.body ||
        !pending(row) || rechecking)) return;
    interrupted = null;
    thread = pair(row);
    const version = ++readVersion;
    if (recheck) rechecking = row.key;
    else detail = { key: row.key, original: row };
    render(recheck ? undefined : row.key);
    try {
      const body = await request("inbox", recheck ? { recheck: row.key } : { key: row.key });
      if (version !== readVersion || !open() || !online()) return;
      if (!sameDelivery(body, row) ||
          typeof body.text !== "string" || (body.reply != null && typeof body.reply !== "string")) throw Error();
      const latest = retainedDelivery(entries, row);
      if (!latest || (recheck && body.text !== detail.body.text)) throw Error();
      const reply = body.status === "answered" && body.reply ? body.reply : null;
      detail.body = { text: body.text, reply };
      detail.checked = recheck;
      detail.checkFailed = false;
      if (reply) {
        // The answer may have arrived since the last metadata poll.
        latest.status = "answered";
        latest.answeredAt = body.answeredAt;
        viewed.add(row.key);
      } else if (pending(latest) && (body.status === "observed" || body.status === "failed")) {
        latest.status = body.status;
      }
    } catch {
      if (version !== readVersion || !open() || !online()) return;
      if (recheck) detail.checkFailed = true;
      else detail.error = true;
    } finally {
      if (recheck) rechecking = null;
      render();
    }
  }

  // Only one metadata refresh at a time. A short, read-only check picks up
  // results from the background worker, without starting another receipt scan.
  async function sync(payload) {
    if (!online() || loading) return;
    clearTimeout(timer);
    const version = generation;
    loading = true;
    for (const key of ["refresh", "toggle"]) {
      const action = focusTargets.get(key);
      if (action) action.disabled = true;
    }
    try {
      const data = await request("inbox", payload);
      if (generation !== version || !online()) return;
      if (typeof data.enabled !== "boolean" || !Array.isArray(data.entries)) throw Error();
      enabled = data.enabled;
      checking = data.checking === true;
      // A metadata request started before a successful check can still be in flight.
      // Preserve confirmed statuses only for immutable deliveries the server retained.
      const answered = new Map(entries.filter((row) => row.status === "answered").map((row) => [row.key, row]));
      entries = enabled ? data.entries : [];
      for (const row of entries) {
        const prior = answered.get(row.key);
        if (prior && pending(row) && sameDelivery(prior, row)) {
          row.status = "answered";
          row.answeredAt = prior.answeredAt;
        }
      }
      const retained = new Set(entries.map((row) => row.key));
      for (const key of viewed) if (!retained.has(key)) viewed.delete(key);
      if (!enabled) reset();
      failed = false;
    } catch {
      if (generation !== version || !online()) return;
      // A lost response can include a successful pause or enable. Re-read the
      // summary before offering controls or scheduling another receipt scan.
      enabled = null;
      checking = false;
      failed = true;
      entries = [];
      reset();
    } finally {
      if (generation === version) {
        loading = false;
        for (const key of ["refresh", "toggle"]) {
          const action = focusTargets.get(key);
          if (action) action.disabled = false;
        }
        render();
        const follow = checking && payload.refresh;
        if (online() && enabled)
          timer = setTimeout(() => sync(follow ? {} : { refresh: true }), follow ? 1800 : 18000);
      }
    }
  }
  function showList() {
    reset();
    popup(t("Agent chats", "助手对话"), '<section id="inbox-panel"></section>');
    panel = document.querySelector("#inbox-panel");
    const previous = panel;
    panel.closest("dialog").addEventListener("close", () => {
      if (panel !== previous) return;
      reset();
      panel.replaceChildren();
      panel = null;
    }, { once: true });
    render();
    sync({});
  }
  opener.onclick = () => {
    if (online() && !document.querySelector("dialog[open]")) showList();
  };
  function openSaved() {
    if (!hasSaved()) return false;
    showList();
    return true;
  }
  function update(capable, recheckCapable = false) {
    const was = supported;
    supported = capable === true && live();
    supportsRecheck = supported && recheckCapable === true;
    if (!supportsRecheck && detail?.body && rechecking === detail.key) readVersion++;
    if (!online()) {
      clearTimeout(timer);
      generation++;
      loading = checking = failed = false;
      enabled = null;
      entries = [];
      reset();
    }
    render();
    if (online() && (!was || enabled === null)) sync({});
  }
  document.addEventListener("visibilitychange", () => update(supported, supportsRecheck));
  return { update, render, openSaved };
}
