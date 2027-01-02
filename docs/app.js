import { mountInbox } from "./inbox.js";
import * as sceneTools from "./scene.js";
import * as penTools from "./farm.js";
import { demoVillagers, bridgeId, readBridge, samplePlan, samplePosition } from "./demo.js";
import { readCard, showCard } from "./postcard.js";
import * as teamTools from "./teams.js";
import * as roundtable from "./roundtable.js";
import * as receiptTools from "./receipts.js";
import { planMessage, planSummary, stance } from "./plan.js";
const { canCheck, practiceRelay, practiceTicket, receiptSummary, readReply } = receiptTools;
const { mountScene, drawPortrait: renderPortrait, drawBridgePreview } = sceneTools;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const icons = {
  talk: "M4 4h13v10H9l-5 4V4zm16 4h1v13l-4-4h-5",
  pulse: "M2 12h5l3-8 4 16 3-8h5",
  pin: "M6 3h12M8 3v6l-3 4v2h14v-2l-3-4V3M12 15v7",
  next: "m9 5 7 7-7 7",
  postcard: "M2 4h20v16H2zM3 17l5-5 4 4 3-3 6 6M16 8h2v2h-2z",
  terminal: "M3 4h18v16H3zM6 9l3 3-3 3m6 0h5",
  copy: "M8 8h12v13H8zM4 16V3h11",
  refresh: "M20 5v6h-6M4 19v-6h6M4 9a8 8 0 0 1 14-3l2 4M4 14l2 4a8 8 0 0 0 14-3",
  back: "M20 12H4m7-7-7 7 7 7",
  close: "m6 6 12 12M18 6 6 18",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 .4-1 2m0 3v.1",
  down: "m6 9 6 6 6-6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  send: "M21 3 2 10l8 3 4 8 7-18ZM10 13 21 3",
  mail: "M2 5h20v14H2zM3 6l9 7 9-7",
  sound: "M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q6 7 0 14",
  mute: "M3 9h4l5-4v14l-5-4H3zM16 9l6 6m-6 0 6-6",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  shrink: "M9 3v6H3m12-6v6h6m0 6h-6v6M3 15h6v6",
  check: "m4 12 5 5L20 6",
  select: "M4 3h16v17H3V3zm3 9 3 3 7-7",
  git: "M9 22v-4q-5 2-6-2M15 22v-4q0-2-1-2 7-1 7-7 0-2-2-4 1-1 0-4l-5 2h-4L5 1Q4 4 5 5 3 7 3 9q0 6 7 7-1 0-1 2",
};
const icon = (name, n = 19) =>
  '<svg width="' +
  n +
  '" height="' +
  n +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  icons[name] +
  '"/></svg>';
const localHost = location.hostname === "127.0.0.1";
const liveOnly = document.body.hasAttribute("data-live-only");
const practiceOnly = document.body.hasAttribute("data-practice-only");
const localOnly = liveOnly || practiceOnly;
function localToken() {
  if (!localHost) return null;
  const token = location.hash.match(/^#local=([\w-]{43})$/)?.[1];
  try {
    if (token) sessionStorage.setItem("village", token);
    else return sessionStorage.getItem("village")?.match(/^[\w-]{43}$/)?.[0];
  } catch {
    // Private browsing may deny storage. A valid fragment still works for this page.
  }
  return token;
}
// The local server chooses the mode. Losing the tab's credential must never
// turn a real or practice mailbox into a scripted demo.
let credential = localToken();
const secret = !!credential;
let linkExpired = false;
let receivedRoster = false;
const locked = localOnly && !secret;
const demo = !localOnly && !secret;
if (secret || localOnly) history.replaceState(null, "", location.pathname);
// Use the same allowlist on first load and when a visitor pastes another link.
const villageRoute = /^#village\/(en|zh)$/;
function sceneLink(hash) {
  const village = villageRoute.exec(hash);
  if (village) return { farm: false, lang: village[1] };
  const card = readCard(hash);
  if (card) return { card, lang: card.lang, farm: !!card.farm };
  const lang = readBridge(hash);
  if (lang) return { bridge: true, lang, farm: false };
  if (hash === "#farm" || hash === "#farm-zh") return { farm: true, lang: hash === "#farm-zh" ? "zh" : null };
  if (hash === "#practice" || hash === "#practice-zh")
    return { practice: true, lang: hash === "#practice-zh" ? "zh" : null };
  return null;
}
const sharedScene = demo ? sceneLink(location.hash) : null;
const {
  bindCommand, canStartFromPin, category, emptyRosterRecovery, inspectTeam, matchesStatus, partitionPins,
  pickReason, pinTeam, readOnlyCommand, reviewPicks, sessionLookup, teamCandidates, teamLaunch, visibleRoster, waitingCodex,
} = teamTools;
const { openDiscussion, roundCount, discussionTarget } = roundtable;
const heldNote = liveOnly && secret ? teamTools.noteDraft?.() : null;
// A cached room script can still open the original links on page load.
const discussionLang = demo && (discussionTarget
  ? discussionTarget(location.hash)?.lang
  : location.hash.match(/^#discuss\/(en|zh)$/)?.[1]);
function initialFarm() {
  if (discussionLang) return true;
  if (sharedScene?.farm !== undefined) return sharedScene.farm;
  try {
    return localStorage.getItem("pipyard-theme") === "farm";
  } catch {
    return false;
  }
}
let farm = initialFarm();
const drawPortrait = (canvas, agent) => renderPortrait(canvas, agent, farm);
function preferredLanguage() {
  try {
    return localStorage.getItem("language") || navigator.language;
  } catch {
    return navigator.language;
  }
}
let bridgeColor = null;
let zh = (discussionLang || sharedScene?.lang || preferredLanguage()).startsWith("zh");
const t = (en, cn) => (zh ? cn : en);
const crew = () => (farm ? t("Farm crew", "牛马小队") : t("Villagers", "村民"));
function setFarm(next) {
  farm = next;
  try {
    localStorage.setItem("pipyard-theme", farm ? "farm" : "village");
  } catch {
    // Storage can be disabled. The in-memory scene still works.
  }
  if (demo && (sceneLink(location.hash) || discussionTarget?.(location.hash)))
    history.replaceState(null, "", location.pathname + location.search);
  render();
}
// #farm is a shared route. Accept the old button ID while cached pages refresh.
const farmToggle = $("#theme-farm, #farm");
farmToggle.onclick = () => setFarm(true);
$("#village").onclick = () => setFarm(false);
let checks = null,
  receiptHistory = false,
  windows = false,
  pollTimer,
  clockTimer,
  refreshing = false;
const vacant = () => secret && !practice && !agents.length;
const needsCheck = () =>
  Object.values(checks || {}).some((r) => r.code === "unavailable" || (r.count && r.code === "cli_missing"));
let practice = false,
  agents = demo ? demoVillagers(zh) : [],
  writable = demo,
  selected = null,
  detailOwner = null,
  savedRoster = null,
  codexOnly = false,
  // A live launch sets the initial view. Polling must respect later manual changes.
  activeCodex = liveOnly && !!secret && document.body.hasAttribute("data-active-codex"),
  workingCodex = activeCodex && document.body.hasAttribute("data-working-codex"),
  filter = "",
  multi = false,
  page = 0,
  audio = false,
  offline = false,
  active = false;
const picks = new Set(),
  notes = [];
const starter = demo ? pinTeam("Launch crew", ["sample-1", "sample-3", "sample-5"], agents) : null;
const teams = starter ? [starter] : [];
const teamName = (team) => (team === starter ? t("Launch crew", "发布小队") : team.label);
const teamNameTaken = (name) =>
  teams.some((other) =>
    (other === starter ? ["Launch crew", "发布小队"] : [other.label]).some(
      (label) => label.toLowerCase() === name.toLowerCase(),
    ),
  );
let refreshTeam = null;
const scene = locked ? null : mountScene($("#scene"), (id, event) => choose(id, event));
const dialog = $("#paper").closest("dialog"),
  search = $("#find input"),
  side = $("aside");
const get = (id) => agents.find((a) => a.id === id);
const isCodex = (a) => a.provider === "codex";
const shown = () => visibleRoster(agents, { codexOnly, activeCodex, workingCodex });
const pendingCodex = () =>
  waitingCodex(agents, { activeCodex, recentState: checks?.codex?.recentState, offline });
const matching = () => shown().filter((a) => matchesStatus(a, filter));
const onPage = () => matching().slice(page * 24, page * 24 + 24);
const state = (k) =>
  ({
    watch: t("Watch", "动态跟踪"),
    busy: t("Working", "工作中"),
    active_hint: t("Recent activity", "近期活跃"),
    waiting: t("Needs you", "等你"),
    idle: t("Idle", "空闲"),
    shell: t("Shell", "终端"),
    unknown: t("Linked", "已连接"),
    recent: t("View only", "仅查看"),
    registered: t("Registered", "已登记"),
    offline: t("Offline", "离线"),
    answered: t("Replied", "已回复"),
    queued: t("Queued", "已排队"),
    observed: t("In thread", "已进入对话"),
    submitted: t("Submitted", "已提交"),
    blocked: t("Blocked", "已拦截"),
    failed: t("Failed", "失败"),
    unconfirmed: t("Unconfirmed", "未确认"),
    sending: t("Sending…", "发送中…"),
  })[k] || t("Unknown", "未知");
const provider = (a) =>
  a.manual
    ? t("Manual reply", "手动回信")
    : { claude: "Claude Code", codex: "Codex", worker: a.via }[a.provider];
const status = (a) =>
  '<span class="state ' + esc(category(a)) + '"><i class="dot"></i>' + state(category(a)) + "</span>";
const can = (a) => a?.canSend === true && !a.recent && a.status !== "offline" && writable && !offline;
// A paused pick can only create a room. Keep can(), availableTeam() and
// the delivery API as separate checks for every actual send.
const canPick = (a, pool) => can(a) || (liveOnly && secret && !practice && writable && !offline &&
  !!(pool || teamTools.pinnableMembers?.(agents))?.has(a));
const hasPausedPicks = () => multi && writable && !offline && [...picks].some((id) => !can(get(id)));
let ctx;
function chime() {
  if (!audio) return;
  ctx ??= new AudioContext();
  [659, 988].forEach((f, i) => {
    const o = ctx.createOscillator(),
      g = ctx.createGain(),
      s = ctx.currentTime + i * 0.08;
    o.frequency.value = f;
    o.type = "triangle";
    g.gain.setValueAtTime(0.065, s);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.25);
    o.connect(g).connect(ctx.destination);
    o.start(s);
    o.stop(s + 0.26);
  });
}
function clock() {
  $("time").textContent = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
let hide;
function toast(msg) {
  clearTimeout(hide);
  $("#toast").textContent = msg;
  $("#toast").hidden = false;
  hide = setTimeout(() => ($("#toast").hidden = true), 3800);
}
function key(id, name, label) {
  const el = $(id);
  el.innerHTML = icon(name);
  el.title = label;
  el.setAttribute("aria-label", label);
}
function expiredMessage() {
  if (practiceOnly)
    return t(
      "Practice link expired. Keep this tab to read earlier replies. A new exercise starts with empty mailboxes.",
      "练习链接已失效。保留本页可以查看已有回信。新练习会使用空信箱。",
    );
  return t(
    "Link expired. Updates and messaging stopped. Keep this tab for reference and open a fresh link in a new tab.",
    "链接已失效，已停止更新和收发。请保留本页，在新标签页打开新链接。",
  );
}
function header() {
  inbox?.render();
  if (linkExpired) {
    let banner = $("#link-expired");
    if (!banner) {
      banner = document.createElement("p");
      banner.id = "link-expired";
      banner.setAttribute("role", "status");
      $("header").after(banner);
    }
    if (banner.textContent !== expiredMessage()) banner.textContent = expiredMessage();
  }
  document.body.dataset.theme = farm ? "farm" : "village";
  $("#themes").setAttribute("aria-label", t("Scene", "场景"));
  farmToggle.querySelector("span").textContent = t("Farm", "农场");
  $("#village span").textContent = t("Village", "村庄");
  farmToggle.setAttribute("aria-pressed", String(farm));
  $("#village").setAttribute("aria-pressed", String(!farm));
  $("#island").setAttribute(
    "aria-label",
    farm ? t("Agent farm", "牛马农场") : t("Agent village", "像素村庄"),
  );
  $("#farm-mail").hidden = !farm;
  $("#local").hidden = !!secret;
  $("#local").innerHTML = icon("terminal", 17) + t("Run locally", "在本机运行");
  $("#roll").hidden = !!secret;
  bridgePrompt();
  $("#roll").innerHTML = icon("mail", 16) + t("Try roll call", farm ? "农场点名" : "全村点名");
  document.documentElement.lang = zh ? "zh-CN" : "en";
  $("#lang").textContent = t("中文", "EN");
  $("#mode").classList.toggle("live", !!secret && !offline);
  $("#mode").innerHTML =
    '<i class="dot"></i>' +
    (offline
      ? linkExpired ? t("Expired", "已失效") : t("Disconnected", "连接中断")
      : practice
        ? t("Offline practice", "离线练习")
        : secret
          ? writable
            ? farm
              ? t("Local farm", "本机农场")
              : t("Local village", "本机村庄")
            : t("View only", "本机只读")
          : farm
            ? t("Demo farm", "演示农场")
            : t("Demo village", "演示村庄")) +
    icon("down", 15);
  key("#help", "help", t("How to play", "玩法说明"));
  key("#sound", audio ? "sound" : "mute", t("Toggle sound", "开关音效"));
  key(
    "#expand",
    document.body.classList.contains("wide") ? "shrink" : "expand",
    t("Toggle map view", "切换地图视图"),
  );
  key("#mail", "mail", t("Mailbox", "信箱"));
  updateMailboxBadge();
  $("#code").innerHTML = icon("git", 18) + "<span>GitHub</span>";
  $("#code").setAttribute("aria-label", "GitHub");
  $("#heading").textContent = practice
    ? t("Your first delivery", "寄出第一张纸条")
    : multi
      ? t("Pick a team", "选择成员")
      : crew();
  const withTeams = !multi && teams.length;
  if (liveOnly && !practice) {
    search.placeholder = withTeams
      ? t("Keywords, team or full ID", "搜关键词、小队或完整编号")
      : t("Keywords, platform or full ID", "搜关键词、平台或完整编号");
  } else {
    search.placeholder = withTeams
      ? t("Search agents, tasks or teams", "搜索成员、任务或小队")
      : t("Search agents or tasks", "搜索成员或任务");
  }
  search.setAttribute("aria-label", search.placeholder);
  $("#multi").innerHTML = multi ? t("Cancel", "取消") : icon("select", 16) + t("Select", "多选");
  // Keep Cancel reachable on touchscreens if the connection drops mid-selection.
  $("#multi").hidden = practice || (!multi && (!writable || !agents.length));
  heldNoteStatus();
  const pin = $("#pin-team");
  pin.hidden = !multi || practice || !writable || (heldNote?.pending && picks.size < 2);
  pin.disabled = offline || picks.size < 2;
  const pinLabel = picks.size >= 2 ? t("Pin this team", "置顶这支小队")
    : liveOnly && picks.size ? t("Pick 2 to pin", "至少选 2 位")
    : t("Select 2–6 to pin a team", "选择 2 到 6 位成员，可置顶小队");
  pin.innerHTML = icon("pin", 16) + pinLabel;
  $("#count").hidden = !!vacant();
  if (vacant()) $("#heading").textContent = t("Connect your agents", "接入你的伙伴");
  const pair = $("#start-pair");
  if (pair) {
    pair.hidden = !canStartPair();
    if (!pair.hidden)
      pair.innerHTML = icon("terminal", 18) + t("Try a team in two terminals", "用两个终端组队") + icon("next", 16);
  }
  $("#find").hidden = practice || (!agents.length && !search.value);
  const toggle = $("#recent-filter");
  const focus = $("#active-codex");
  const scope = $("#codex-scope");
  const discovery = checks?.codex?.recentState;
  const requests = $("#waiting-codex");
  const pending = pendingCodex().length;
  requests.hidden = !pending;
  if (pending)
    requests.querySelector(".waiting-label").textContent = t(
      "Codex · " + pending + " waiting for you",
      "Codex · " + pending + " 个会话等你处理",
    );
  focus.hidden = toggle.hidden = !secret || practice || !discovery;
  if (scope) {
    scope.hidden = focus.hidden;
    scope.setAttribute("aria-label", t("Codex activity", "Codex 活动范围"));
  }
  if (!toggle.hidden) {
    const codex = agents.filter(isCodex);
    const busy = codex.filter((a) => a.status === "busy").length;
    const waiting = !activeCodex && codex.filter((a) => a.status === "waiting").length;
    const hints = codex.filter((a) => a.status === "active_hint").length;
    const count = workingCodex ? busy : activeCodex ? busy + hints : codex.length;
    if (scope) {
      const all = $("#all-codex");
      const working = $("#working-codex");
      all.hidden = working.hidden = false;
      all.setAttribute("aria-pressed", String(!activeCodex));
      all.textContent = t("All ", "全部 ") + codex.length;
      working.setAttribute("aria-pressed", String(workingCodex));
      working.textContent = t("Working only ", "仅工作中 ") + busy;
      working.title = t(
        "Only Codex threads reported working in the last scan. Other platforms stay visible.",
        "Codex 只留上次扫描明确报告正在工作的会话。其他平台照常显示。",
      );
    }
    focus.setAttribute("aria-pressed", String(activeCodex && !workingCodex));
    focus.querySelector(".focus-label").textContent = t("Working + recent", "工作中和近期活跃");
    focus.querySelector(".focus-count").textContent = busy + hints;
    focus.title = t(
      "Hide waiting, idle and unknown Codex threads. Other platforms stay visible.",
      "隐藏等你、空闲和状态不明的 Codex。其他平台保持原样。",
    );
    toggle.disabled = !codex.length && !codexOnly;
    toggle.setAttribute("aria-pressed", String(codexOnly));
    const action = t("Codex only", "只看 Codex") + " (" + count + ")";
    const summary =
      discovery === "loading"
        ? t("Scanning…", "查找中…")
        : discovery === "unavailable"
          ? t("History unavailable", "近期列表不可用")
          : [
              busy && t(busy + " working", busy + " 个工作中"),
              workingCodex && !busy && t("None marked running", "暂未确认有任务在跑"),
              waiting && t(waiting + " waiting", waiting + " 个等你"),
              !workingCodex && hints && t(hints + " active recently", hints + " 个近期活跃"),
            ]
              .filter(Boolean)
              .join(" · ") || t("No confirmed activity", "暂未确认有任务在跑");
    toggle.title = summary;
    let detail = summary;
    if (codexOnly && discovery === "ready") {
      detail = !codex.length && agents.length
        ? t(agents.length + " on other platforms", "其他平台有 " + agents.length + " 位")
        : t("Show all platforms", "查看所有平台");
    }
    toggle.textContent = (count || codexOnly || activeCodex ? action : "Codex") + " · " + detail;
  }
  // Once pens are in view, the roster needs room for people. The two
  // original filters stay available, with their current scope visible.
  if (scope && liveOnly) {
    let reveal = $("#roster-filters");
    if (!reveal) {
      reveal = document.createElement("button");
      reveal.type = "button";
      reveal.id = "roster-filters";
      reveal.setAttribute("aria-controls", "recent-filter codex-scope");
      reveal.setAttribute("aria-expanded", "false");
      toggle.before(reveal);
      reveal.onclick = () => {
        reveal.setAttribute("aria-expanded", String(reveal.getAttribute("aria-expanded") !== "true"));
        header();
      };
    }
    const compact = !toggle.hidden && farm && withTeams && !filter && !search.value.trim();
    reveal.hidden = !compact;
    reveal.textContent = (codexOnly ? t("Only Codex", "只看 Codex") : t("Filter · Codex", "筛选 · Codex")) +
      (workingCodex ? t(" working only", " 仅工作中") :
        activeCodex ? t(" working + recent", " 工作中和近期活跃") : t(" all", " 全部"));
    if (compact && reveal.getAttribute("aria-expanded") === "false") toggle.hidden = scope.hidden = true;
  }
}
function trimPicks() {
  if (!multi || !picks.size || !secret || practice) return;
  const visible = new Set(matching().map((a) => a.id));
  const before = picks.size;
  for (const id of picks) if (!visible.has(id)) picks.delete(id);
  if (before !== picks.size)
    toast(t("Removed recipients outside this filter.", "已移除不在筛选范围内的收件人。"));
}
// An empty result is still an exact ID search. Keep it even if the current filter hides the match.
const searchingById = () => liveOnly && !practice && sessionLookup(search.value, agents) !== null;

function setFilter(next) {
  filter = next;
  savedRoster = null;
  $("#hidden-discussions")?.removeAttribute("open");
  trimPicks();
  selected = null;
  page = 0;
  if (!searchingById()) search.value = "";
  $("#people").scrollTop = 0;
  document.body.classList.remove("wide");
  render();
}
$("#recent-filter").onclick = () => {
  codexOnly = !codexOnly;
  updateScope();
};
function setCodexScope(mode) {
  // A repeated click must not reveal history, clear a search or drop selected recipients.
  const current = workingCodex ? "working" : activeCodex ? "active" : "all";
  if (mode === current) return;
  activeCodex = mode !== "all";
  workingCodex = mode === "working";
  updateScope();
}
if ($("#codex-scope")) {
  $("#all-codex").onclick = () => setCodexScope("all");
  $("#active-codex").onclick = () => setCodexScope("active");
  $("#working-codex").onclick = () => setCodexScope("working");
} else {
  // Older cached pages only have a single toggle, with no All button.
  $("#active-codex").onclick = () => setCodexScope(activeCodex ? "all" : "active");
}
function requestHint(count) {
  if (offline) return t("Disconnected. Waiting for a fresh scan.", "连接中断，等待重新扫描。");
  const check = checks?.codex;
  if (!check?.recentState) return t("Codex discovery is off.", "已关闭 Codex 近期会话查找。");
  if (check.recentState !== "ready") return codexScanHint(check);
  if (!count) return t("No Codex threads are waiting for you.", "目前没有等你处理的 Codex 会话。");
  return t(
    "These threads are hidden from the map. Check the title and ID, then review each request in Codex.",
    "这些会话已从地图收起。核对标题和编号后，请在 Codex 原对话中处理。",
  );
}
$("#waiting-codex").onclick = () => {
  if (!pendingCodex().length) return;
  popup(
    t("Codex requests", "Codex 等你处理"),
    '<p id="request-status" class="note" role="status"></p><ul id="codex-requests"></ul>',
  );
  const list = $("#codex-requests");
  const hint = $("#request-status");
  let previous;
  refreshTeam = () => {
    const rows = pendingCodex();
    const message = requestHint(rows.length);
    if (hint.textContent !== message) hint.textContent = message;
    // Preserve text selection and scroll position when a poll returns the same threads.
    const snapshot = JSON.stringify(rows);
    if (previous === snapshot) return;
    previous = snapshot;
    const items = rows.map(({ name, id }) => {
      const item = document.createElement("li");
      const title = document.createElement("strong");
      const code = document.createElement("code");
      title.textContent = name;
      code.textContent = id;
      item.append(title, code);
      return item;
    });
    list.replaceChildren(...items);
  };
  refreshTeam();
};
function updateScope() {
  // Don't strand the user in an impossible combination like focused Codex + idle.
  const incompatible = (workingCodex && filter === "active_hint") ||
    (activeCodex && codexOnly && !["watch", "busy", "active_hint"].includes(filter));
  setFilter(incompatible ? "" : filter);
}
$("#find").insertAdjacentHTML("afterbegin", icon("search", 17));
function makeCard(number = bridgeColor ? agents.findIndex((a) => a.id === bridgeId) + 1 : 1) {
  if (secret || $("#postcard")) return;
  showCard({ number, theme: "sunset", lang: zh ? "zh" : "en", bridge: bridgeColor, farm });
}
function map() {
  const members = shown();
  const pages = Math.max(1, Math.ceil(matching().length / 24));
  page = Math.min(pages - 1, page);
  scene.update(onPage(), multi ? picks : selected, farm);
  const nav = $("#pager");
  nav.hidden = pages < 2;
  nav.innerHTML =
    '<button aria-label="Previous">‹</button>' +
    (page + 1) +
    " / " +
    pages +
    '<button aria-label="Next">›</button>';
  nav.firstChild.onclick = () => {
    page = (page + pages - 1) % pages;
    map();
  };
  nav.lastChild.onclick = () => {
    page = (page + 1) % pages;
    map();
  };
  const bar = $("#bar");
  const focused = bar.contains(document.activeElement) ? document.activeElement.dataset.filter : null;
  bar.replaceChildren();
  for (const s of [
    "",
    "watch",
    "busy",
    "waiting",
    "active_hint",
    "idle",
    "shell",
    "unknown",
    "registered",
    "recent",
  ]) {
    if (s === "watch" && (!secret || practice || (!agents.length && !filter))) continue;
    const n = members.filter((a) => matchesStatus(a, s)).length;
    if (!n && s && s !== "watch" && s !== filter) continue;
    const b = document.createElement("button");
    b.dataset.filter = s;
    b.setAttribute("aria-pressed", String(filter === s));
    b.className = (filter === s ? "on " : "") + s;
    const label = s === "recent" ? t("History", "近期记录") : state(s);
    const mark = s === "watch" ? icon("pulse", 16) : '<i class="dot"></i>';
    if (s === "watch") b.title = watchHint();
    b.innerHTML = (s ? mark + label : t("All", "全部")) + " <b>" + n + "</b>";
    b.onclick = () => setFilter(filter === s ? "" : s);
    bar.append(b);
    if (focused === s) b.focus({ preventScroll: true });
  }
  if (!secret) {
    const card = document.createElement("button");
    card.id = "make-card";
    card.innerHTML = icon("postcard", 18) + t("Make a postcard", "制作明信片");
    card.onclick = () => makeCard();
    bar.append(card);
  } else if (bar.children.length < 6) {
    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = practice
      ? t("Local Python only", "仅运行本机 Python")
      : t("Local sessions", "本机会话");
    bar.append(hint);
  }
}
const hues = ["#ffe5be", "#dbefe4", "#f5e0ec", "#dbeafa", "#e8e3fa", "#ffdfcc"];
function avatar(parent, a) {
  const wrap = parent.querySelector(".portrait");
  wrap.style.setProperty("--tint", hues[agents.indexOf(a) % 6]);
  drawPortrait(wrap.querySelector("canvas"), a);
}
const face = '<span class="portrait"><canvas></canvas></span>';
const job = (a) =>
  a.name === "Echo" ? t("Repeats your note", "原样回信") : t("Counts characters", "统计字数");
const practiceTip = () =>
  t(
    "Two local Python workers. No AI accounts, credits or terminal access needed.",
    "两位伙伴都在本机运行，无需 AI 账号，不消耗额度，也不读取终端会话。",
  );

function viewSetup(expanded = false) {
  if (!practice || !secret || liveOnly) return "";
  return (
    '<details id="view-start"' + (expanded ? " open" : "") + "><summary>" +
    t("View your own agents · read only", "只读查看我的助手") +
    "</summary><p>" +
    t(
      "Copy the command, stop practice with Ctrl+C, then run it in the same terminal. Keep the new link private.",
      "复制命令，在练习终端按 Ctrl+C 停止练习，再粘贴运行。请保管好新链接。",
    ) +
    '</p><label><input type="checkbox" id="view-active" aria-describedby="view-scope">' +
    t("Find active Codex threads", "查找活跃的 Codex 会话") +
    '</label><p id="view-scope"></p><div class="launch-command">' +
    '<code id="view-command"></code><button id="view-copy" type="button"></button></div>' +
    '<p class="note" id="view-status" role="status"></p><a id="view-guide" target="_blank" rel="noreferrer">' +
    t("What will appear on the map? →", "地图上会出现哪些助手？→") +
    "</a></details>"
  );
}

// Keep flags intact on narrow screens and preserve the spaces when copied.
function commandMarkup(text) {
  return text
    .split(" ")
    .map((word) => "<span>" + esc(word) + "</span>")
    .join(" ");
}

function viewScope({ activeCodex, workingCodex }) {
  if (!activeCodex)
    return t(
      "Shows registered Codex threads and local workers. Claude Code discovery is available on macOS and Linux.",
      "显示已登记的 Codex 和本机助手。macOS 和 Linux 还可发现 Claude Code。",
    );
  const scan = t(
    "On launch, the Codex CLI loads titles and IDs for up to 50 recent threads. ",
    "启动时用 Codex CLI 读取最多 50 个近期会话的标题和编号。",
  );
  const filterHint = workingCodex
    ? t(
        "Only Codex threads marked as running appear. The CLI may miss Desktop tasks.",
        "只显示确认在运行的 Codex，可能漏掉桌面端任务。",
      )
    : t(
        "The map shows running threads and activity hints from the last 3 minutes.",
        "显示工作中和近 3 分钟有活动记录的 Codex。",
      );
  return scan + filterHint + t(" Other providers stay visible.", "其他平台照常显示。");
}

// Keep discovery opt-in on every visit, including after switching back from practice.
function bindReadOnlyScope(prefix, refresh) {
  const option = $("#" + prefix + "-active");
  const hint = $("#" + prefix + "-scope");
  const guide = $("#" + prefix + "-guide");
  option.checked = false;
  hint.setAttribute("aria-live", "polite");
  const group = document.createElement("div");
  group.className = "launch-filter";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", t("Codex threads to show", "显示哪些 Codex 会话"));
  // A cached command builder may only support the original checkbox.
  if (readOnlyCommand({ activeCodex: true, workingCodex: true }).includes(" --working-codex ")) hint.before(group);
  function choice(id, label, working) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = prefix + "-" + id;
    button.textContent = label;
    button.onclick = () => {
      if (button.isConnected && option.checked) update(working);
    };
    group.append(button);
    return button;
  }
  const recent = choice("recent", t("Working + recent", "工作中和近期活跃"), false);
  const only = choice("working", t("Working only", "仅工作中"), true);
  function update(working) {
    const scope = { activeCodex: option.checked, workingCodex: option.checked && working };
    group.hidden = !scope.activeCodex;
    recent.setAttribute("aria-pressed", String(!scope.workingCodex));
    only.setAttribute("aria-pressed", String(scope.workingCodex));
    // The group setup dialog already explains Claude Code for the selected platform.
    hint.textContent = prefix === "launch" && !scope.activeCodex
      ? t("Registered Codex and local workers.", "显示已登记的 Codex 会话和本机助手。")
      : viewScope(scope);
    // Only a fixed guide fragment crosses tabs. Never forward the dashboard URL.
    const anchor = scope.workingCodex ? "view-working" : scope.activeCodex ? "view" : "view-registered";
    guide.href = "./guide.html#" + anchor + (zh ? "-zh" : "");
    refresh(scope);
  }
  option.onchange = () => update(false);
  update(false);
}

function bindViewSetup() {
  const panel = $("#view-start");
  if (!panel) return;
  const code = $("#view-command");
  bindReadOnlyScope("view", (scope) => {
    const command = () => readOnlyCommand({ windows, ...scope });
    code.innerHTML = commandMarkup(command());
    bindLaunchCopy(
      "view",
      () => practice ? command() : "",
      t("Copied. Nothing has started yet.", "命令已复制，尚未启动看板。"),
    );
  });
}

function bindLaunchCopy(prefix, command, success, panel = $("#" + prefix + "-start")) {
  bindCommandCopy({
    code: $("#" + prefix + "-command"),
    button: $("#" + prefix + "-copy"),
    status: $("#" + prefix + "-status"),
    available: () => panel.open && dialog.open,
    command,
    success,
    manual: t("Copy the command manually.", "请手动复制上方命令。"),
  });
}

function bindCommandCopy({ code, button, status, available, command, success, manual }) {
  const label = icon("copy", 16) + t("Copy", "复制");
  button.innerHTML = label;
  status.textContent = "";
  // A permission prompt can finish after a retry, a scope change or a new dialog.
  let attempt = 0;
  button.onclick = async function copy() {
    const id = ++attempt;
    const text = command();
    const current = () =>
      id === attempt && button.onclick === copy && button.isConnected && available() &&
      text === code.textContent && text === command();
    if (!text || !current()) return;
    button.innerHTML = label;
    status.textContent = "";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (!current()) return;
      status.textContent = manual;
      if (document.activeElement === button) window.getSelection()?.selectAllChildren(code);
      return;
    }
    if (!current()) return;
    button.innerHTML = icon("check", 16) + t("Copied", "已复制");
    status.textContent = success;
  };
}

function teamPreview() {
  if (!liveOnly || !secret || practice || offline || !checks || writable !== false) return null;
  return teamLaunch(agents, {
    windows, recentState: checks.codex?.recentState, activeCodex, workingCodex, workerState: checks.worker?.code,
  });
}

function canStartPair() {
  return vacant() && teamPreview()?.joins?.length === 2;
}

function teamReadiness({ ready, hidden, joins }) {
  const count = t(
    ready === 1 ? "1 member could join after restart." : ready + " members could join after restart.",
    "重启后预计有 " + ready + " 位成员可选。",
  );
  if (ready >= 2) return count + t(" Check full IDs before sending.", "发送前请核对完整编号。");
  if (hidden)
    return count + t(
      " A team needs 2. Choose All under Codex to see " + hidden + " more.",
      "组队至少需要 2 位。在 Codex 下选「全部」，可再看到 " + hidden + " 位。",
    );
  if (joins?.length)
    return count + t(
      " A team needs 2. Review each member’s status in the list or add a manual mailbox.",
      "组队至少需要 2 位。请在候选名单里查看每位成员的状态，也可添加手动信箱。",
    );
  return count + t(
    " A team needs 2. Register a Codex thread or connect another idle agent first.",
    "组队至少需要 2 位。可先登记 Codex 会话，或接入空闲的助手。",
  );
}

const noSessionMatch = () => t(
  "No unique match in this view. Check the full ID and filters.",
  "当前范围内没有唯一匹配的成员。请核对完整编号和筛选条件。",
);

// Offer the same guidance for hidden, absent and ambiguous IDs. Only the user changes filters.
function rosterIdHint() {
  if (!agents.length) return noSessionMatch();
  if (filter) return t(
    "No unique match. Clear the status filter below the map to retry this ID.",
    "没有唯一匹配。清除地图下的状态筛选，可用原编号重试。",
  );
  if (codexOnly) return t(
    "No unique match. Turn off “Codex only” to check this ID on all platforms.",
    "没有唯一匹配。关闭「只看 Codex」，可用原编号查找所有平台。",
  );
  if (activeCodex && $("#all-codex")) return t(
    "No unique ID match. Choose “All” under Codex to include idle threads.",
    "没有唯一匹配。要查空闲会话，点 Codex 下的「全部」，编号会保留。",
  );
  return noSessionMatch();
}

// The roster reports readiness, but doesn't say which terminal check failed.
function claudeHint(reason) {
  if (reason === "busy")
    return t("Wait for Claude Code to finish before sending.", "等 Claude Code 空闲后再发信。");
  if (reason === "waiting")
    return t("Check the pending request in Claude Code’s terminal.", "请回到 Claude Code 终端查看待处理的请求。");
  if (reason === "offline") return t("Wait for this agent to reconnect.", "请等待这位成员重新连接。");
  return t(
    "Check that Claude Code is idle in the foreground of an iTerm2 or tmux pane. Check terminal permissions too.",
    "请确认 Claude Code 在 iTerm2 或 tmux 窗格的前台运行且已空闲，并检查终端权限。",
  );
}

function codexAdvice(row, reason) {
  if (!liveOnly || !secret || practice || offline) return "";
  const advice = teamTools.codexReadiness?.(row, { code: checks?.codex?.code, writable, reason });
  if (advice === "cli_missing") return missingCodexCli();
  if (advice === "readonly") return t(
    "Registered. This dashboard is read-only. Enable messaging to select this thread for a team.",
    "已登记。当前看板只读，开启发信后可选入小队。",
  );
  if (advice === "queue") return t(
    "You can add this working thread to a team now. A queue receipt confirms submission. Check for a separate reply.",
    "工作中也能加入小队。「已排队」表示已提交，请继续查看是否收到回信。",
  );
  return "";
}

function candidateItem(member, source, exact, advice) {
  const item = document.createElement("li");
  const ready = member.reason === "ready";
  const reason = ready ? t("Eligible", "可选") : pickLabel(member.reason);
  item.className = ready ? "eligible" : "";
  item.innerHTML = "<strong>" + esc(member.name) + "</strong><small>" + esc(source) + " · <span></span></small>";
  const number = item.querySelector("small span");
  const short = member.id.slice(0, 8) + "…" + member.id.slice(-4);
  number.textContent = exact ? member.id : short;
  if (exact) number.className = "full-id";
  if (member.reason !== "unbound") {
    const label = document.createElement("span");
    label.textContent = reason;
    item.append(label);
    if (advice || (!ready && member.provider === "claude")) {
      const hint = document.createElement("p");
      hint.className = "note";
      hint.textContent = advice || claudeHint(member.reason);
      item.append(hint);
    }
    if (ready && !exact) {
      const button = document.createElement("button");
      button.className = "candidate-id";
      button.type = "button";
      function reveal(open) {
        button.textContent = open ? t("Hide ID", "收起编号") : t("Select full ID", "选中完整编号");
        button.setAttribute("aria-label", button.textContent + " · " + member.name + " · " + source);
        button.setAttribute("aria-expanded", String(open));
        number.textContent = open ? member.id : short;
        number.classList.toggle("full-id", open);
      }
      reveal(false);
      button.onclick = () => {
        if (!item.isConnected || !dialog.open || !teamPreview()) return;
        const open = button.getAttribute("aria-expanded") !== "true";
        reveal(open);
        if (open) {
          window.getSelection()?.selectAllChildren(number);
          number.scrollIntoView({ block: "nearest" });
          button.scrollIntoView({ block: "nearest" });
        }
      };
      item.append(button);
    }
    return item;
  }
  const details = document.createElement("details");
  details.innerHTML = "<summary>" + reason + t(" · How to register", " · 查看登记方法") + "</summary>";
  details.ontoggle = () => {
    details.querySelector("p")?.remove();
    details.querySelector(".registration-check")?.remove();
    details.querySelector("code")?.remove();
    if (!details.open || !details.isConnected || !teamPreview()) return;
    const command = registrationFor(member);
    const hint = document.createElement("p");
    hint.className = "note";
    hint.textContent = registrationHint(command);
    details.append(hint);
    if (command) appendRegistration(details, command);
  };
  item.append(details);
  return item;
}

// Both setup paths show local commands only after an explicit request.
function showJoinCommands(body, panel, commands, current) {
  body.innerHTML =
    "<p>" + t(
      "Run each command in a new terminal in the Pipyard folder under your account. Leave it open to reply by hand.",
      "用同一系统账号，在 Pipyard 目录为每条命令另开一个终端。保持终端开启，由你手动回信。",
    ) + "</p>";
  for (const [index, command] of commands.entries()) {
    const prefix = "seat-" + index;
    const row = document.createElement("div");
    row.innerHTML =
      '<div class="launch-command"><code id="' + prefix + '-command">' + commandMarkup(command) +
      '</code><button type="button" id="' + prefix + '-copy" aria-describedby="' + prefix + '-command">' +
      icon("copy", 16) + t("Copy", "复制") + '</button></div><p class="note" role="status" id="' + prefix + '-status"></p>';
    body.append(row);
    bindLaunchCopy(
      prefix,
      () => current()?.[index],
      t("Copied. Run it in a new terminal.", "已复制，请在新终端运行。"),
      panel,
    );
  }
}

function manualSeats(box, commands) {
  const old = box.querySelector("#team-join");
  const focused = old?.contains(document.activeElement);
  old?.remove();
  if (!commands.length) {
    if (focused) $("#team-review").focus();
    return;
  }
  const details = document.createElement("details");
  details.id = "team-join";
  const summary = document.createElement("summary");
  summary.textContent = commands.length === 1
    ? t("Add a manual mailbox", "再加一个手动信箱")
    : t("Two manual mailboxes", "用两个手动信箱组队");
  const body = document.createElement("div");
  details.append(summary, body);
  box.append(details);
  details.ontoggle = () => {
    body.replaceChildren();
    if (!details.open || !details.isConnected) return;
    showJoinCommands(body, details, commands, () =>
      $("#team-start")?.open && !$("#team-search")?.value.trim() ? teamPreview()?.joins : null,
    );
    const hint = document.createElement("p");
    hint.className = "note";
    hint.textContent = t(
      "The list refreshes automatically. Once 2 are eligible, choose Back to setup. Replies stay on disk. Ctrl+C to leave.",
      "名单会自动刷新。凑齐 2 位可选成员后，点「返回组队设置」。回复保存在本机，按 Ctrl+C 退出。",
    );
    body.append(hint);
  };
  if (old?.open) details.open = true;
  if (focused) summary.focus();
}

// Don't offer new mailboxes just because a search, status or platform filter hides members.
function liveJoins() {
  if (!liveOnly || !secret || practice || offline || linkExpired || writable !== true ||
      codexOnly || filter || search.value.trim()) return null;
  return teamTools.liveMailboxCommands?.(agents, {
    windows, workerState: checks?.worker?.code, activeCodex, workingCodex,
  });
}

function updateMailboxInvite() {
  const button = $("#add-mailboxes");
  if (!button) return;
  const needed = liveJoins()?.length;
  button.hidden = !needed;
  if (needed) button.innerHTML = icon("terminal", 18) +
    (needed === 1 ? t("Add a manual mailbox", "还差 1 位 · 添加手动信箱")
      : t("Add two manual mailboxes", "还差 2 位 · 添加手动信箱")) + icon("next", 16);
}

function openMailboxInvite() {
  if (dialog.open || !liveJoins()?.length) return;
  popup(t("Join by hand", "手动信箱"),
    '<p id="live-progress" role="status"></p><div id="live-joins"></div>' +
    '<p class="note">' + t(
      "The roster updates automatically. Replies stay on disk. Ctrl+C exits a mailbox.",
      "名单会自动更新，无需重启。回复保存在本机。在信箱终端按 Ctrl+C 退出。",
    ) + "</p>",
  );
  const body = $("#live-joins");
  const progress = $("#live-progress");
  let previous;
  refreshTeam = () => {
    const commands = liveJoins();
    // Preserve focus, text selection and copy feedback across unchanged roster checks.
    const key = JSON.stringify(commands);
    if (key === previous) return;
    previous = key;
    const focused = body.contains(document.activeElement);
    body.replaceChildren();
    if (!commands) {
      progress.textContent = t("Mailboxes unavailable. Check connections.", "手动信箱暂不可用，请检查连接。");
    } else if (commands.length) {
      progress.textContent = commands.length === 1
        ? t("One more member needed. You can join in person.", "还差 1 位就能组队，你可以亲自加入。")
        : t("A team needs two members. You can play both roles.", "组队需要 2 位成员，你可以一人分饰两角。");
      showJoinCommands(body, dialog, commands, liveJoins);
    } else {
      progress.textContent = t(
        "Ready to team up. Check the full mailbox IDs in your terminals.",
        "可选成员已够组队。请对照终端里的完整信箱编号，再勾选成员。",
      );
      const choose = document.createElement("button");
      choose.className = "secondary";
      choose.textContent = t("Choose members", "选择成员");
      choose.onclick = () => {
        if (!choose.isConnected || !dialog.open || liveJoins()?.length !== 0) return;
        dialog.close();
        if (!multi) selectMany();
        search.focus();
      };
      body.append(choose);
    }
    if (focused) (body.querySelector("button") || $("#close")).focus();
  };
  refreshTeam();
}

// Moving even the same node can clear the browser's selection. Reorder its neighbors instead.
function syncCandidates(list, previous, next) {
  const items = [...next.values()];
  if (items.length === list.childElementCount && items.every((item, i) => item === list.children[i])) return;
  const selection = window.getSelection();
  const selected = selection && !selection.isCollapsed && items.find((item) => item.contains(selection.anchorNode));
  const anchor = selected || items.find((item) => item.contains(document.activeElement));
  const offset = () => anchor.getBoundingClientRect().top - list.getBoundingClientRect().top;
  const top = anchor && offset();
  const visible = anchor && top < list.clientHeight && top + anchor.offsetHeight > 0;
  for (const [key, item] of previous) {
    if (next.get(key) !== item) item.remove();
  }
  let cursor = list.firstElementChild;
  for (const item of items) {
    if (item !== anchor && item !== cursor) list.insertBefore(item, cursor);
    cursor = item.nextElementSibling;
  }
  // Eligible members sort above unregistered threads. Keep the command in view on small screens.
  if (visible) list.scrollTop += offset() - top;
}

function bindTeamReview(panel) {
  const toggle = $("#team-review");
  const box = $("#team-candidates");
  const restart = $("#team-restart");
  let rendered = new Map();
  let joinKey = "";
  let retryFor = null;
  function refresh() {
    if (!dialog.open || !panel.isConnected || !panel.open || box.hidden) return;
    const input = $("#team-search");
    const query = input.value.trim().toLowerCase();
    const commands = query ? [] : teamPreview()?.joins || [];
    const key = JSON.stringify(commands);
    if (joinKey !== key) {
      manualSeats(box, commands);
      joinKey = key;
    }
    const scope = { activeCodex, workingCodex, recentState: checks.codex?.recentState };
    const { view, expanded, canRetry } = teamTools.candidateScope?.(scope, input.value, retryFor) ?? { view: scope };
    if (!expanded) retryFor = null;
    const rows = teamCandidates(agents, view);
    const exact = sessionLookup(query, agents, rows);
    const match = teamTools.memberKeywords?.(query) ?? ((member, source) =>
      [member.name, member.id, member.provider, source].some((s) => s.toLowerCase().includes(query)));
    const next = new Map();
    for (const member of exact ?? rows) {
      const source = provider(member) || t("Local worker", "本机助手");
      if (!exact && !match(member, source)) continue;
      // Only reuse a current, unique candidate with the same full identity and eligibility.
      const advice = member.reason === "ready" ? "" : codexAdvice(member, member.reason);
      const key = JSON.stringify([member, !!exact, advice]);
      const old = rendered.get(key);
      const code = old?.querySelector("code");
      const reuse = old && (!code || code.textContent === registrationFor(member));
      const item = reuse ? old : candidateItem(member, source, exact, advice);
      next.set(key, item);
    }
    syncCandidates(box.querySelector("ul"), rendered, next);
    rendered = next;
    const note = box.querySelector("p");
    const retry = box.querySelector("#team-retry-codex");
    const message = expanded && next.size
      ? t("All scanned Codex threads included here only. In the new tab, choose All under Codex to see idle threads.",
          "仅本次查询包含所有已扫描的 Codex。重启后如需查看空闲会话，请在 Codex 下选「全部」。")
      : next.size ? "" : exact ? noSessionMatch() : query
      ? t("No matches. Try a different name or ID.", "没有匹配项，请尝试其他名称或编号。")
      : t("No candidates in this view. Check filters and connections.", "当前范围内没有候选成员，请检查筛选和连接。");
    const guide = box.querySelector("#team-codex-guide");
    const suggest = teamTools.suggestCodexLookup?.(checks.codex, query, next.size);
    const hint = suggest
      ? message + t(" Only registered Codex threads are listed.", "当前只列出已登记的 Codex 会话。")
      : message;
    if (note.textContent !== hint) note.textContent = hint;
    if (!suggest && guide === document.activeElement) input.focus();
    guide.hidden = !suggest;
    retry.hidden = !canRetry || (!expanded && next.size > 0);
    if (retry.hidden) {
      if (retry === document.activeElement) input.focus();
      retry.onclick = null;
      return;
    }
    const label = expanded
      ? t("Use the map’s Codex filter", "恢复地图上的 Codex 筛选")
      : t("Include all Codex for this search", "仅本次搜索全部 Codex");
    if (retry.textContent !== label) retry.textContent = label;
    const value = input.value;
    retry.onclick = () => {
      if (!retry.isConnected || retry.hidden || !dialog.open || !panel.open || box.hidden ||
          !teamPreview() || checks.codex?.recentState !== "ready" || input.value !== value) return;
      retryFor = expanded ? null : value;
      refresh();
    };
  }
  function show(open) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? t("← Back to setup", "← 返回组队设置") : t("Who can join?", "查看候选成员");
    restart.hidden = open;
    box.hidden = !open;
    rendered.clear();
    joinKey = "";
    retryFor = null;
    box.replaceChildren();
    if (!open) return;
    const label = t("Keywords, platform or ID", "搜关键词、平台或编号");
    box.innerHTML =
      '<input id="team-search" type="search" autocomplete="off" placeholder="' + label +
      '" aria-label="' + label + '"><p class="note" role="status"></p>' +
      '<a id="team-codex-guide" class="tourlink" hidden target="_blank" rel="noreferrer" href="./guide.html#view-working' +
      (zh ? "-zh" : "") + '">' +
      t("How to find recent Codex threads in read-only mode ↗", "如何只读查找近期 Codex 会话 ↗") + '</a>' +
      '<button type="button" id="team-retry-codex" hidden></button><ul></ul>';
    $("#team-search").oninput = () => {
      retryFor = null;
      refresh();
    };
    refresh();
  }
  show(false);
  toggle.onclick = () => show(box.hidden && panel.open);
  panel.ontoggle = () => {
    if (!panel.open) show(false);
  };
  function openPair() {
    panel.open = true;
    show(true);
    const join = box.querySelector("#team-join");
    if (!join) return;
    join.addEventListener("toggle", () => {
      if (!join.isConnected || !join.open || !panel.open || !dialog.open) return;
      join.querySelector("summary").focus({ preventScroll: true });
      join.scrollIntoView({ block: "start" });
    }, { once: true });
    join.open = true;
  }
  return { refresh, openPair };
}

function updateTeamSetup() {
  const slot = $("#team-setup");
  const mode = $("#connection-mode");
  const label = writable
    ? t("Messaging enabled. Keep your local link private.", "已开启发信，请保管好本机链接。")
    : t("View only. Keep your local link private.", "当前只读，请保管好本机链接。");
  if (mode.textContent !== label) mode.textContent = label;
  const preview = teamPreview();
  if (!preview) {
    slot.replaceChildren();
    return;
  }
  // Keep the disclosure and text selection intact across ordinary roster polls.
  if ($("#team-command")?.textContent !== preview.command) {
    slot.innerHTML =
      '<details id="team-start"><summary>' +
      t("Set up a group discussion", "准备小组讨论") +
      '</summary><p id="team-ready" role="status"></p>' +
      '<button type="button" id="team-review" aria-controls="team-candidates"></button>' +
      '<div id="team-candidates" hidden></div><div id="team-restart"><p>' +
      t(
        "To enable messaging, copy this command, stop the dashboard with Ctrl+C and run it in the same terminal. Leave any mailbox terminals open.",
        "如需开启发信，复制命令，在看板终端按 Ctrl+C 停止看板，再粘贴运行。手动信箱的终端请保持开启。",
      ) +
      '</p><p class="note">' +
      t(
        "Keep the new link private. Anyone with access can send notes that may run tools or incur charges.",
        "请保管好新链接。持有链接的人可以发信，可能触发工具或产生费用。",
      ) +
      '</p><div class="launch-command"><code id="team-command">' +
      commandMarkup(preview.command) +
      '</code><button id="team-copy" type="button">' +
      icon("copy", 16) +
      t("Copy", "复制") +
      '</button></div><p class="note" id="team-status" role="status"></p><p>' +
      t(
        "In the new tab, select 2–6 agents. Click Pin this team, check the IDs and choose Pin and discuss.",
        "在新页面点「多选」，勾选 2–6 位成员。点「置顶这支小队」，核对编号后选「建群并开始讨论」。",
      ) +
      "</p></div></details>";
    bindLaunchCopy(
      "team",
      () => $("#team-restart")?.hidden ? "" : teamPreview()?.command,
      t("Copied. This dashboard is still view only.", "已复制。当前看板仍为只读。"),
    );
  }
  const status = $("#team-ready");
  const message = teamReadiness(preview);
  if (status.textContent !== message) status.textContent = message;
}

const missingCodexCli = () =>
  t(
    "Pipyard cannot find codex on PATH. Check the CLI, then restart the dashboard.",
    "看板找不到 codex 命令。请检查命令行工具和 PATH，再重启看板。",
  );
function codexScanHint(check) {
  if (check.code === "cli_missing") return missingCodexCli();
  if (check.recentState === "loading")
    return t("Checking recent Codex threads.", "正在查找近期 Codex 会话。");
  if (check.recentState === "unavailable")
    return t(
      "Codex history is unavailable. Check your Codex CLI access.",
      "近期列表不可用，请检查 Codex CLI 能否正常使用。",
    );
  return t(
    "No recent threads on this account. Open a Codex thread and wait for the next scan.",
    "当前账号未找到近期会话。打开一个 Codex 对话，等待下次扫描。",
  );
}
function connectionList() {
  if (linkExpired) return "<p>" + esc(expiredMessage()) + "</p>";
  if (offline)
    return (
      "<p>" + t("Connection lost. Retry or restart the dashboard.", "连接中断，请重试或重启看板。") + "</p>"
    );
  if (!checks) return "<p>" + t("Looking for agents…", "正在查找本机成员…") + "</p>";
  const entries = [
    [
      "claude",
      "Claude Code",
      t("Start a Claude Code session in iTerm2 or tmux.", "在 iTerm2 或 tmux 中启动一个 Claude Code 会话。"),
      t(
        "Check permission to list local processes and read Claude metadata.",
        "检查是否允许查看本机进程和读取 Claude 会话信息。",
      ),
    ],
    [
      "codex",
      "Codex",
      t(
        "Run discover, then bind the thread you want to reach.",
        "用 discover 查看可选对话，再用 bind 登记目标对话。",
      ),
      t(
        "Check the format and read permissions of the thread registry.",
        "检查对话登记文件的格式和读取权限。",
      ),
    ],
    [
      "worker",
      t("Local workers", "本机助手"),
      t(
        "Start a worker in another terminal. To practice offline, restart the dashboard with this command.",
        "在另一终端启动 worker。想先离线练习？用下面的命令重启看板。",
      ),
      t("Check ownership and permissions of your worker folders.", "检查 worker 文件夹的所有者和权限。"),
    ],
  ];
  const codeLabels = {
    empty: t("None found", "未发现"),
    unavailable: t("Check access", "检查权限"),
    cli_missing: t("CLI missing", "缺少命令行工具"),
    unsupported: t("Unsupported", "暂不支持"),
    view_only: t("View only", "仅查看"),
  };
  const command = windows ? "py -3 pipyard.py" : "python3 pipyard.py";
  const invite = agents.some((a) => a.manual)
    ? ""
    : '<div class="join-tip"><strong>' +
      icon("mail", 17) +
      (farm ? t("Join the farm", "加入农场") : t("Join as a villager", "自己也当个村民")) +
      "</strong><p>" +
      t("In a second terminal, run this to reply by hand.", "在另一个终端运行这条命令，亲自收信、回信。") +
      "</p><code>" +
      command +
      " join Me</code><p>" +
      (!writable ? t("This dashboard is view only. ", "当前看板只读。") : "") +
      t("Replies stay on disk. Ctrl+C to leave.", "回复会保存在本机。按 Ctrl+C 离开。") +
      '</p><a href="./guide.html#' +
      (zh ? "join-zh" : "join") +
      '" target="_blank" rel="noreferrer">' +
      t("How it works →", "查看步骤 →") +
      "</a></div>";
  const lines = entries
    .map(([key, title, empty, error]) => {
      const row = checks[key];
      if (!row) return "";
      const { code, count, eligible } = row;
      const found = t(count + " found", "发现 " + count + " 个");
      let label = codeLabels[code] || found;
      let detail = {
        empty,
        unavailable: error,
        unsupported: t(
          "Claude terminal discovery needs macOS or Linux. Try a worker on Windows.",
          "Claude 终端发现支持 macOS 和 Linux。Windows 可接入本机助手。",
        ),
        cli_missing: missingCodexCli(),
        view_only: t(
          "No eligible iTerm2 or tmux pane. Check terminal permissions and pane mode.",
          "没有可投递的 iTerm2 或 tmux 窗格。请检查终端权限和窗格模式。",
        ),
        found: t(
          eligible + " eligible before final delivery checks.",
          "初步可投递 " + eligible + " 个，发送时会再次核对。",
        ),
      }[code];
      const hint =
        code === "empty" && { codex: "discover", worker: "serve <span>--practice --open</span>" }[key];
      let commandHint = hint ? "<code>" + command + " " + hint + "</code>" : "";
      if (key === "codex" && code === "empty" && !writable) {
        commandHint = "";
        if (row.recentState) {
          if (row.recentState === "loading") label = t("Scanning…", "查找中…");
          if (row.recentState === "unavailable") label = t("History unavailable", "近期列表不可用");
          detail = codexScanHint(row);
        } else {
          detail = t(
            "No registered threads. To find active Codex threads without registering, restart with this read-only command.",
            "还没有登记会话。要直接查找活跃的 Codex，可用这条只读命令重启看板。",
          );
          commandHint = "<code>" + commandMarkup(readOnlyCommand({ windows, activeCodex: true })) + "</code>";
        }
      }
      const style =
        code === "unavailable" || (code === "cli_missing" && count)
          ? "attention"
          : code === "found"
            ? "connected"
            : "";
      return (
        '<div class="source ' +
        style +
        '"><div><strong>' +
        title +
        "</strong><small>" +
        esc(label) +
        "</small></div><p>" +
        esc(detail) +
        "</p>" +
        commandHint +
        "</div>"
      );
    })
    .join("");
  return (
    '<div class="checks">' +
    invite +
    lines +
    '<p class="note">' +
    t("Checks run every 12 seconds. No messages sent.", "每 12 秒自动检查，不会发送消息。") +
    '</p><a class="tourlink" href="./guide.html' +
    (zh ? "#zh" : "") +
    '" target="_blank" rel="noreferrer">' +
    t("Setup guide →", "查看接入指南 →") +
    "</a></div>"
  );
}
// A team lives only for this page. Never persist names, UUIDs or note contents.
const availableTeam = (team) => writable && !offline && !practice && inspectTeam(team, agents).ready;

function inspectPin(team) {
  const scope = secret && writable && !offline && !practice && (activeCodex || codexOnly || filter) &&
    { activeCodex, workingCodex, codexOnly, filter };
  const inspection = inspectTeam(team, agents, scope);
  if (!inspection.ready && liveOnly && secret && writable && !offline && !practice && !linkExpired)
    inspection.draftOnly = teamTools.canPinTeam?.(team, agents, scope);
  return inspection;
}

// Keep this local to the send controls. Never put the notice in the outgoing text or team snapshot.
function withTeamScope(team, id, send, refresh) {
  if (!secret || practice || !(activeCodex || codexOnly || filter)) return refresh;
  const notice = document.createElement("div");
  notice.id = id;
  notice.className = "team-scope";
  notice.setAttribute("role", "status");
  notice.hidden = true;
  (send.closest(".actions") || send).before(notice);
  let previous = "";
  function update() {
    const { filteredSeats = [] } = inspectPin(team);
    const key = filteredSeats.length ? [filter, codexOnly, ...filteredSeats].join(",") : "";
    if (key === previous) return;
    previous = key;
    notice.replaceChildren();
    notice.hidden = !filteredSeats.length;
    if (notice.hidden) {
      send.removeAttribute("aria-describedby");
      return;
    }
    const total = team.members.length;
    const title = document.createElement("strong");
    title.textContent = t(
      total + " recipients, including " + filteredSeats.length +
        (filter || codexOnly ? " hidden by map filters." : " hidden by the Codex filter."),
      "共 " + total + " 位收件人，含地图上隐藏的 " + filteredSeats.length + " 位。",
    );
    notice.append(title);
    for (const seat of filteredSeats) {
      const name = document.createElement("bdi");
      name.textContent = "#" + (seat + 1) + " " + team.members[seat].name;
      notice.append(name);
    }
    send.setAttribute("aria-describedby", id);
  }
  update();
  return () => {
    refresh();
    update();
  };
}

// A pin can disappear during a filter or poll. Bind its counters to the original team object.
const pinViews = new WeakMap();
let refreshHiddenReplies = null;
function pinView(team) {
  if (!pinViews.has(team)) pinViews.set(team, {});
  return pinViews.get(team);
}

function openReplyText({ check, review, wait }) {
  return [
    check && t(check + " pending", check + " 份待查"),
    review && t(review + " to review", review + " 份需核对"),
    wait && t(wait + " in progress", wait + " 份处理中"),
  ].filter(Boolean).join(" · ");
}

function showPinReplies({ badge, counts }) {
  if (!badge || !counts) return;
  const { check, review, late, reviewed } = counts;
  const marked = reviewed && t(reviewed + " reviewed without reply", reviewed + " 份已核对，未收到回信");
  badge.textContent = [openReplyText(counts), marked].filter(Boolean).join(" · ") ||
    t("All replies received", "回信已收齐");
  if (late) badge.textContent += " · " + t(late + " late", "补收 " + late + " 份");
  badge.classList.toggle("needs-review", !!(check || review));
}

const pinMode = () => ({ live: liveOnly && secret && !linkExpired, writable, offline, practice });
const canStartHere = (inspection) => inspection.draftOnly || canStartFromPin?.(inspection, pinMode());

function focusDiscussion(action) {
  const next = action?.isConnected ? action : $("#hidden-discussions summary") || $("#back") || search;
  next.focus({ preventScroll: true });
}

function discussFromPin(team, continuing = false) {
  const view = pinView(team);
  discuss(team);
  // Polling and drafts can replace the original button. Avoid stealing focus from a new view.
  dialog.addEventListener("close", () => {
    const target = document.activeElement;
    if (!dialog.open && !launch.open && (target === document.body || dialog.contains(target))) {
      const action = continuing && !roundCount(team) && !view.hasDraft ? view.review : view.talk;
      focusDiscussion(action);
    }
  }, { once: true });
}

function discussionRow(team, review, rounds, start = false) {
  const sample = team === starter;
  const continuing = !sample && !start;
  const view = pinView(team);
  const row = document.createElement("div");
  row.className = continuing ? "pin-thread" : "starter-row";
  const copy = review?.querySelector(".copy") || document.createElement("span");
  if (review) {
    review.setAttribute("aria-haspopup", "dialog");
    review.title = sample ? t("Review launch crew", "核对发布小队") : t("Review team", "核对小队");
  } else {
    // A filtered discussion has one action. Keep portraits and membership out of the roster.
    copy.className = "copy";
    copy.innerHTML = '<strong dir="auto">' + esc(teamName(team)) + "</strong>";
  }
  const talk = document.createElement("button");
  view.talk = talk;
  if (sample) talk.id = "starter-discuss";
  else if (start) talk.className = "pin-start";
  else {
    talk.className = "pin-resume";
    view.badge = document.createElement("small");
    view.badge.className = "pin-replies";
    copy.append(view.badge);
    showPinReplies(view);
  }
  talk.type = "button";
  talk.setAttribute("aria-haspopup", "dialog");
  const label = view.hasDraft
    ? t("Draft", "草稿")
    : rounds ? t("Continue", "继续讨论") : t("Discuss", "小组讨论");
  talk.innerHTML = icon("talk", 16) + label;
  talk.setAttribute("aria-label", label + " · " + teamName(team) + (sample ? " · Claude Code + Codex" : ""));
  talk.onclick = () => {
    if (!talk.isConnected || dialog.open || !teams.includes(team)) return;
    if (start && !canStartHere(inspectPin(team))) return;
    if (sample && !availableTeam(team)) return;
    if (continuing && !roundCount(team) && !view.hasDraft) return;
    discussFromPin(team, continuing);
  };
  row.append(review || copy, talk);
  return row;
}

function hiddenDiscussions(pins, expanded, related = false) {
  const box = document.createElement("details");
  box.id = "hidden-discussions";
  if (related) box.dataset.related = "";
  const summary = document.createElement("summary");
  const count = pins.length;
  const drafts = pins.filter(({ team }) => pinViews.get(team)?.hasDraft).length;
  summary.textContent = related
    ? t("Related discussions (" + count + ")", "关联讨论（" + count + " 组）")
    : t("Hidden discussions (" + count + ")", "隐藏的讨论（" + count + " 组）");
  if (drafts) summary.textContent += " · " + t(drafts + (drafts === 1 ? " draft" : " drafts"), drafts + " 份草稿");
  // A reply can arrive with the drawer closed. Refresh just the totals, preserving
  // keyboard focus and the disclosure state. A draft alone has no replies to count.
  const sent = pins.filter(({ rounds }) => rounds > 0).map(({ team }) => team);
  if (!demo && sent.length && roundtable.totalReplyCounts) {
    const badge = document.createElement("small");
    badge.id = "hidden-replies";
    summary.append(badge);
    refreshHiddenReplies = (changed) => {
      if (changed && !sent.includes(changed)) return;
      const counts = roundtable.totalReplyCounts(sent.map((team) => pinViews.get(team)?.counts));
      badge.hidden = !counts;
      if (counts) {
        showPinReplies({ badge, counts });
        if (related) badge.prepend(t("Team replies · ", "小组回信 · "));
      } else badge.textContent = "";
    };
    refreshHiddenReplies();
  }
  const rows = document.createElement("div");
  rows.id = "hidden-threads";
  box.append(summary, rows);
  // Populate on demand. Roster polling can replace this box between toggle events.
  function update() {
    if (!box.open) rows.replaceChildren();
    else if (!rows.childElementCount) {
      if (related) {
        const audience = document.createElement("p");
        audience.className = "note";
        audience.textContent = t("Each round goes to the whole team.", "下一轮消息会发给整支小队。");
        rows.append(audience);
      }
      for (const { team, rounds } of pins) rows.append(discussionRow(team, null, rounds));
    }
  }
  box.open = expanded;
  if (expanded) update();
  box.ontoggle = () => {
    if (box.isConnected) update();
  };
  return box;
}

function discussionPins() {
  return teams.map((team) => {
    const rounds = roundCount(team);
    const resume = (!demo || team === starter) && (rounds > 0 || !!pinViews.get(team)?.hasDraft);
    return { team, title: teamName(team), rounds, resume };
  });
}

function relatedDiscussions(exact, expanded) {
  if (exact?.length !== 1 || multi || !teams.length) return null;
  const related = teamTools.memberDiscussions?.(discussionPins(), exact);
  return related?.length ? hiddenDiscussions(related, expanded, true) : null;
}

function pinnedRows(list, query, expanded) {
  if (multi || practice || !teams.length) return 0;
  const pins = discussionPins();
  // Older cached team scripts cannot flag recipients hidden by platform or status.
  const hidePins = codexOnly || !!filter;
  const { visible, hidden, matched } = partitionPins
    ? partitionPins(pins, query, hidePins)
    : { visible: hidePins ? [] : pins.filter(({ title }) => title.toLowerCase().includes(query)), hidden: [] };
  if (hidden.length) list.append(hiddenDiscussions(hidden, expanded));
  for (const { team, title, rounds, resume } of visible) {
    const inspection = inspectPin(team);
    const { members, filteredSeats = [] } = inspection;
    const ready = offline || !writable ? 0 : members.filter((m) => m.reason === "ready").length;
    const button = document.createElement("button");
    button.className = "pinned" + (ready === members.length ? "" : " paused");
    const summary = ready + "/" + members.length + t(" available", " 可投递");
    const shortcut = team === starter && ready === members.length;
    const start = !resume && canStartHere(inspection);
    const discussion = shortcut || start || (!demo && resume);
    const pinLabel = rounds
      ? t(rounds + (rounds === 1 ? " round" : " rounds"), rounds + " 轮讨论")
      : t("Pinned", "已置顶");
    const subtitle = shortcut && !rounds
      ? "Claude Code + Codex"
      : icon("pin", 13) + pinLabel + (shortcut ? "" : " · " + summary);
    button.innerHTML =
      '<span class="team-faces" aria-hidden="true"></span>' +
      '<span class="copy"><strong>' +
      esc(title) +
      (discussion ? icon("next", 14) : "") +
      "</strong><small>" +
      subtitle +
      "</small></span>" +
      (discussion ? "" : icon("next", 17));
    if (filteredSeats.length) {
      const hint = document.createElement("small");
      hint.className = "pin-filtered";
      hint.textContent = t(filteredSeats.length + " hidden by filter", "地图上隐藏了 " + filteredSeats.length + " 位");
      button.querySelector(".copy").append(hint);
    }
    for (const member of members.slice(0, 3)) {
      const canvas = document.createElement("canvas");
      drawPortrait(canvas, member);
      button.firstChild.append(canvas);
    }
    button.onclick = () => {
      if (button.isConnected && !dialog.open && teams.includes(team)) reviewTeam(team);
    };
    const view = pinView(team);
    view.review = button;
    if (!discussion) view.talk = button;
    list.append(discussion ? discussionRow(team, button, rounds, start) : button);
  }
  return visible.length || (matched && hidden.length);
}

function saveSelection() {
  if (!multi || !writable || offline || practice) return;
  let team;
  try {
    const prefix = t("Team ", "小队 ");
    let index = 1;
    while (teamNameTaken(prefix + index)) index++;
    team = pinTeam(prefix + index, [...picks], agents);
  } catch {
    return toast(t("Check your selection before pinning.", "请先核对所选成员。"));
  }
  reviewTeam(team, true);
}

function discuss(team, { fromMailbox = false } = {}) {
  const pause = () => teamTools.discussionPause?.(team, agents, { offline, writable: writable && !practice });
  const refresh = openDiscussion(team, {
    t,
    zh,
    demo,
    fromMailbox,
    reviewMarks: liveOnly && secret && !practice ? () => teams.includes(team) : null,
    name: teamName(team),
    closeSavedDemo: demo && team === starter ? () => {
      dialog.close();
      pinView(team).talk?.focus();
    } : null,
    switchLanguage: demo && team === starter ? () => visitDiscussion(t("#discuss/zh", "#discuss/en")) : null,
    launchPractice: demo && team === starter ? launchPractice : null,
    launchView: demo && team === starter && launchActive ? () => openLaunch(true) : null,
    sampleAnswer: demo && team !== starter ? (id) => get(id).answer : null,
    popup,
    drawPortrait,
    mailStatus,
    mailHint,
    check: recheck,
    available: () => availableTeam(team),
    expired: () => linkExpired,
    pause,
    waitingOnManual: () => pause()?.kind === "manual", // Older cached discussion scripts.
    dispatch: (notes, text, target, notify, isOpen) =>
      deliverNotes(notes, text, target, notify, isOpen, $("#discussion")),
    updateDraft(hasDraft) {
      if (!teams.includes(team)) return;
      pinView(team).hasDraft = hasDraft;
      if (selected) render();
      else people();
    },
    updateReplies(counts) {
      if (!teams.includes(team)) return;
      const view = pinView(team);
      view.counts = counts;
      showPinReplies(view);
      refreshHiddenReplies?.(team);
      updateMailboxBadge();
      refreshFollowups?.();
    },
    updateRoster: render,
  });
  refreshTeam = withTeamScope(team, "round-scope", $("#round-send"), refresh);
}

function offerFreshDemo(hash, scene = null) {
  const choice = document.createElement("dialog");
  choice.id = "demo-choice";
  choice.setAttribute("aria-labelledby", "demo-choice-title");
  choice.innerHTML =
    '<h2 id="demo-choice-title"></h2><p></p><a class="primary" target="_blank" rel="noopener noreferrer"></a>' +
    '<button class="secondary" type="button" autofocus></button>';
  const chinese = hash === "#discuss/zh";
  choice.querySelector("h2").textContent = scene
    ? t("Open this link in a new tab?", "在新标签页打开这个链接？")
    : chinese
      ? t("Try the Chinese demo?", "试试中文演示？")
      : t("Try the English demo?", "试试英文演示？");
  choice.querySelector("p").textContent = scene
    ? t("Your work stays here. Only the public demo opens in the new tab.", "当前进度留在这里。新标签页只打开公开演示。")
    : t("Start at round one in a new tab. Your work stays here.", "新标签页会从第一轮开始。当前进度留在这里。");
  const link = choice.querySelector("a");
  const fresh = new URL(location.href);
  fresh.search = "";
  fresh.hash = hash;
  link.href = fresh.href;
  if (scene) {
    link.textContent = scene.card ? t("Open postcard ↗", "打开明信片 ↗") : t("Open demo ↗", "打开演示 ↗");
  } else {
    link.lang = chinese ? "zh-CN" : "en";
    link.textContent = chinese ? "打开中文演示 ↗" : "Open English demo ↗";
  }
  const stay = choice.querySelector("button");
  stay.textContent = t("Stay here", "留在本页");
  stay.onclick = link.onclick = () => choice.close();
  // History traversal can collapse a selection in the underlying excerpt picker.
  const field = $(".round-picker[open] textarea");
  const range = field && [field.selectionStart, field.selectionEnd, field.selectionDirection];
  choice.onclose = () => {
    choice.remove();
    if (field?.isConnected && field.closest("dialog")?.open) field.setSelectionRange(...range);
  };
  document.body.append(choice);
  choice.showModal();
}

function openSceneLink(target) {
  if (target.card) {
    // Only a shared postcard owns the address. Keep bookmarks in sync without
    // adding history entries or triggering another visit via hashchange.
    let current = location.hash;
    const onEdit = (hash) => {
      if (!demo || location.hash !== current || hash === current) return;
      try {
        history.replaceState(history.state, "", location.pathname + hash);
        current = hash;
      } catch {
        // Copy link and Save PNG still work if the browser limits history edits.
      }
    };
    showCard(target.card, (color) => {
      paintDemoBridge(color);
      render();
      bridgeButton.focus({ preventScroll: true });
    }, onEdit);
  } else if (target.bridge) showBridge();
  else if (target.practice) launchPractice();
}

function visitDemoLink(hash, from) {
  const target = sceneLink(hash);
  if (!target) return visitDiscussion(hash, from);
  const busy = active || multi || selected || dialog.open || launch.open || $("#postcard[open]");
  if (busy || notes.length || bridgeColor || roundCount(starter) || pinViews.get(starter)?.hasDraft) {
    history.replaceState(null, "", from);
    offerFreshDemo(hash, target);
    return;
  }
  // Visiting a shared scene must not overwrite the recipient's saved preferences.
  if (target.lang) zh = target.lang === "zh";
  farm = target.farm ?? farm;
  agents = demoVillagers(zh, bridgeColor);
  render();
  openSceneLink(target);
}

function visitDiscussion(hash, from) {
  if (!demo) return;
  const switching = dialog.open && !!$("#round-language");
  const input = switching && $("#round-question");
  const target = discussionTarget(hash, {
    rounds: roundCount(starter),
    edited: pinViews.get(starter)?.hasDraft || (input && input.value !== input.defaultValue),
    busy: active || multi || launch.open || $("#postcard[open]") || (dialog.open && !switching),
    unpinned: !teams.includes(starter),
  });
  if (!target) return;
  if (target.newTab) {
    // A fragment navigation already changed the URL. Keep the current tab's link accurate.
    if (from) history.replaceState(null, "", from);
    offerFreshDemo(hash);
    return;
  }
  if (!from) history.replaceState(null, "", hash);
  zh = target.lang === "zh";
  farm = true;
  agents = demoVillagers(zh, bridgeColor);
  render();
  discuss(starter);
  if (switching) $("#round-language").focus();
}

function reviewTeam(team, creating = false) {
  const offerDiscussion = creating && canStartHere(inspectPin(team));
  const reasons = {
    ready: t("Available", "可投递"),
    filtered: t("Filtered out", "筛选已隐藏"),
    dropped: t("Unselected", "未勾选"),
    unavailable: t("Unavailable", "不可投递"),
    missing: t("Not found", "未找到"),
    ambiguous: t("ID conflict", "编号冲突"),
    changed: t("Identity changed", "身份已变"),
  };
  const label = creating
    ? '<label for="team-label">' +
      t("Team name", "小队名称") +
      '</label><input id="team-label" maxlength="32" autocomplete="off">'
    : '<p class="team-heading">' + icon("pin", 16) + esc(teamName(team)) + "</p>";
  const createAction = offerDiscussion
    ? '<button type="button" id="pin-discuss" class="primary">' +
      icon("talk") + t("Pin and discuss", "建群并开始讨论") + icon("next", 16) + "</button>"
    : "";
  popup(
    creating ? t("Pin a team", "置顶小队") : t("Review team", "核对小队"),
    label +
      '<p class="note">' +
      (offerDiscussion
        ? t("Pin and discuss opens a blank question. Nothing is sent. Reloading clears pins.",
            "建群后可起草问题，不会自动发信。刷新页面会清除置顶记录。")
        : t("Pins last until you reload this page. No note is sent here.",
            "刷新页面会清除置顶记录。这里不会发送纸条。")) +
      "</p>" +
      '<div id="team-members"></div><p id="team-error" class="team-error" role="status"></p>' +
      (creating
        ? createAction
        : '<button id="team-discuss">' +
          icon("talk") +
          (roundCount(team) ? t("Continue discussion", "继续讨论") : t("Group discussion", "小组讨论")) +
          icon("next", 16) +
          '</button><p class="note">' +
          t(
            "Choose which replies to share next round. Unpinning clears this discussion.",
            "每轮由你选择要分享的回信。取消置顶会清除讨论。",
          ) +
          "</p>") +
      '<div class="row actions"><button class="secondary" id="team-remove">' +
      (creating ? t("Cancel", "取消") : t("Unpin", "取消置顶")) +
      '</button><button class="' + (offerDiscussion ? "secondary" : "primary") + '" id="team-next">' +
      (creating
        ? icon("pin", 17) + (offerDiscussion ? t("Just pin", "仅置顶") : t("Pin team", "置顶小队"))
        : icon("mail", 17) + t("Write a note", "写张纸条")) +
      "</button></div>",
  );
  const input = $("#team-label"),
    start = $("#pin-discuss"),
    status = $("#team-error"),
    next = $("#team-next");
  const current = () => dialog.open && next.isConnected && refreshTeam === refresh && !dialog.querySelector("dialog[open]");
  if (!creating) {
    const talk = $("#team-discuss");
    talk.onclick = () => {
      if (current() && teams.includes(team)) discuss(team);
    };
  }
  if (creating) {
    input.value = team.label;
    input.focus();
    input.select();
    input.oninput = () => {
      if (current()) refresh();
    };
    input.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      // Pinning focuses a new button. Don't activate it with the same keystroke.
      e.preventDefault();
      next.click();
    };
  }
  let restored = false;
  const dropped = (inspection) => start && !selected
    ? teamTools.restorableSeats?.(inspection, picks, pinMode()) || []
    : [];
  function syncRestore(missing) {
    const old = $("#restore-picks");
    if (!missing.length) {
      if (old && document.activeElement === old) status.focus({ preventScroll: true });
      old?.remove();
      return;
    }
    if (old) return;
    const button = document.createElement("button");
    button.id = "restore-picks";
    button.type = "button";
    button.textContent = t("Restore selection", "恢复原选择");
    button.setAttribute("aria-describedby", status.id);
    button.onclick = () => {
      if (!current() || !button.isConnected || !dropped(inspectPin(team)).length) return;
      // Rebuild in review order, even if the roster returned in a different order.
      picks.clear();
      for (const member of team.members) picks.add(member.id);
      multi = true;
      restored = true;
      render();
      refresh();
      // A second Enter must not create the team or open a discussion.
      status.focus();
    };
    start.before(button);
  }
  function refresh() {
    const inspection = inspectPin(team);
    const { members, filteredSeats = [] } = inspection;
    const missing = dropped(inspection);
    const rows = $("#team-members");
    rows.replaceChildren();
    for (const [seat, member] of members.entries()) {
      const row = document.createElement("div");
      const reason = offline || !writable ? "unavailable"
        : creating && filteredSeats.includes(seat) ? "filtered"
        : missing.includes(seat) ? "dropped" : member.reason;
      const paused = inspection.draftOnly && reason === "unavailable";
      row.className = "team-member" + (reason === "ready" ? "" : reason === "dropped" ? " dropped" : " paused");
      row.innerHTML =
        '<canvas aria-hidden="true"></canvas><div><strong>' +
        esc(member.name) +
        "</strong><small>" +
        esc(provider(member.reason === "ready" || paused ? get(member.id) : member) || t("CLI worker", "本机助手")) +
        "</small>" +
        (!creating && filteredSeats.includes(seat)
          ? '<small class="filtered-label">' + t("Hidden by Codex filter", "已被 Codex 筛选隐藏") + "</small>"
          : "") +
        "</div><span>" +
        (paused ? pickLabel(pickReason(get(member.id))) : reasons[reason]) +
        "</span>" +
        (secret ? "<code>" + esc(member.id) + "</code>" : "");
      drawPortrait(row.firstChild, member);
      rows.append(row);
    }
    let error = "";
    if (offline || !writable || practice || (!inspection.ready && !inspection.draftOnly))
      error = t(
        "All members must match and be available. No one will be substituted.",
        "请等所有原成员可用，或重新选人。不会用同名成员替换。",
      );
    else if (creating) {
      const name = input.value.trim();
      // A poll can drop a pick. Its ID returning to the roster must not reselect it.
      const ids = [...picks];
      if (missing.length)
        error = t("Everyone is available again. Check the IDs before restoring the original selection.",
                  "原成员都已恢复可选。请核对编号，再恢复原选择。");
      else if (!multi || filteredSeats.length || members.length !== ids.length ||
          members.some(({ id }, seat) => id !== ids[seat]))
        error = t("The selection changed. Choose members again.", "已选成员有变化，请重新选择。");
      else if (!name) error = t("Enter a team name.", "请填写小队名称。");
      else if (teamNameTaken(name))
        error = t("That name is taken. Choose another.", "小队名称重复，请换一个。");
    }
    if (error) restored = false;
    const message = restored
      ? t("Selection restored. No team created or message sent.", "已恢复原选择，尚未建群或发信。")
      : error || (inspection.draftOnly ? t(
          "Draft now. Sending waits for all members to be available and your confirmation. Nothing is queued.",
          "可先建群、写草稿。等全员可投递后，再由你确认发送。不会自动排队。",
        ) : "");
    if (status.textContent !== message) status.textContent = message;
    status.classList.toggle("restored", restored);
    if (start) {
      status.tabIndex = -1;
      syncRestore(missing);
    }
    next.disabled = !!error || (!creating && !inspection.ready);
    if (start) start.disabled = !!error || !canStartHere(inspection);
  }
  refreshTeam = refresh;
  refresh();
  $("#team-remove").onclick = () => {
    if (!current()) return;
    dialog.close();
    if (creating) return;
    const index = teams.indexOf(team);
    if (index >= 0) teams.splice(index, 1);
    render();
  };
  if (start) start.onclick = () => confirmTeam(start);
  next.onclick = () => confirmTeam(next);
  function confirmTeam(button) {
    if (!current() || !button.isConnected) return;
    refresh();
    if (button.disabled) return;
    if (!creating) return compose(team);
    // This exact object owns the room, draft and receipts for the life of the pin.
    const pinned = { ...team, label: input.value.trim() };
    teams.unshift(pinned);
    if (button === next) dialog.close();
    codexOnly = false;
    multi = false;
    picks.clear();
    filter = "";
    search.value = "";
    render();
    $("#people").scrollTop = 0;
    if (button === start) {
      discussFromPin(pinned);
      $("#paper").scrollTop = 0;
      const question = $("#round-question");
      question.focus({ preventScroll: true });
      question.scrollIntoView({ block: "nearest" });
    } else pinView(pinned).review?.focus();
  }
}

function watchHint() {
  if (activeCodex) return t("Waiting Codex threads are hidden.", "已隐藏等待你处理的 Codex 会话。");
  return t("Follows work, requests for input and recent activity.", "自动跟踪工作中、等你和近期活跃的成员。");
}
function emptyRosterHint(recovery) {
  const follow = t("New matches appear automatically.", "符合条件的会话会自动出现。");
  if (recovery.clear === "status") return t("No matches right now. ", "当前没有匹配的会话。") + follow;
  // A scan in progress can still have cached rows. Don't report stale waiting counts.
  if (recovery.clear === "platform" || checks.codex.recentState !== "ready")
    return codexScanHint(checks.codex);
  if (recovery.clear === "working")
    return t(
      "No Codex thread reported working. Recent activity only · " + recovery.hints,
      "暂未确认有 Codex 正在工作。另有 " + recovery.hints + " 个会话近期活跃。",
    );
  const { hidden } = recovery;
  const count = t(
    hidden === 1 ? "1 Codex thread hidden. " : hidden + " Codex threads hidden. ",
    "已收起 " + hidden + " 个 Codex 会话。",
  );
  return count + follow;
}
function registrationFor(member) {
  return bindCommand(member, agents, { windows, recentState: checks?.codex?.recentState, offline });
}
function appendRegistration(container, command, id) {
  // Keep the help URL independent of the local session and the selectable command.
  const check = document.createElement("a");
  check.className = "registration-check";
  check.href = "./guide.html#check-codex" + (zh ? "-zh" : "");
  check.target = "_blank";
  check.rel = "noreferrer";
  check.textContent = t("Check Codex CLI options ↗", "登记前核对 Codex 命令选项 ↗");
  const code = document.createElement("code");
  if (id) code.id = id;
  code.textContent = command;
  container.append(check, code);
}
function registrationHint(command) {
  return command
    ? t(
        "View only. Verify its ID, then run this in the Pipyard folder to register only this thread.",
        "当前仅查看。核对编号后，在 Pipyard 目录运行以下命令，只登记这个会话。",
      )
    : t("Wait for a fresh Codex scan and verify the thread ID.", "请等待 Codex 重新扫描，再核对会话编号。");
}
function pickLabel(reason) {
  if (reason === "unbound") return t("Not registered", "未登记");
  if (reason === "view") return t("View only", "仅查看");
  return state(reason);
}
function pickHint(member, command) {
  if (offline || !writable) return t("Messaging is unavailable.", "当前无法发信。");
  const current = agents.filter((a) => a.id === member.id);
  const row = current[0];
  if (current.length !== 1 || row.provider !== member.provider || row.name !== member.name ||
      (can(row) && teamTools.eligibleMembers?.(agents).has(row) === false))
    return t("The roster changed. Check the name and ID again.", "名单已变化，请重新核对名称和编号。");
  const reason = pickReason(row);
  if (reason === "ready")
    return t("Now available. Return to the list to select this agent.", "现在可以选择了。请返回名单勾选这位成员。");
  if (reason === "unbound") return registrationHint(command);
  if (canPick(row))
    return t("Return to the list to add this member to a draft team.", "返回名单即可选入小队，先起草问题。");
  if (reason === "busy")
    return t("This agent is working. Check its identity before selecting it.", "这位成员正在工作，请先核对它的身份。");
  if (reason === "waiting")
    return t("Check the original session for a pending request, then try again.", "请先回原会话处理待办请求，再回来勾选。");
  if (reason === "offline") return t("Wait for this agent to reconnect.", "请等待这位成员重新连接。");
  if (row.provider === "claude") return claudeHint(reason);
  return t("Open connection checks to verify this agent’s setup.", "请打开连接检查，确认这位成员的接入状态。");
}
const explainPick = (a, pool) => a && multi && secret && !practice && writable && !offline && !canPick(a, pool);
function showPickReason(member) {
  popup(
    t("Availability", "为什么不能选？"),
    '<section id="pick-reason"><strong>' +
      esc(member.name) +
      "</strong><code>" +
      esc(member.id) +
      '</code><p role="status"></p></section>',
  );
  const panel = $("#pick-reason");
  const hint = panel.querySelector("p");
  refreshTeam = () => {
    const command = writable && multi ? registrationFor(member) : "";
    const text = pickHint(member, command);
    if (hint.textContent !== text) hint.textContent = text;
    const old = $("#pick-bind");
    if (old?.textContent === command) return;
    panel.querySelector(".registration-check")?.remove();
    old?.remove();
    if (command) appendRegistration(panel, command, "pick-bind");
  };
  refreshTeam();
}
function mixedCodexHint(hasRows) {
  const hint = $("#codex-hint");
  if (!hint) return;
  // Other providers keep the roster populated, so the empty-state advice never appears.
  const count = hasRows && workingCodex && !codexOnly && !offline && !filter
    ? emptyRosterRecovery(agents, {
        codexOnly: true, workingCodex, recentState: checks?.codex?.recentState,
      })?.hints
    : 0;
  const message = count
    ? t(
        "The CLI may miss Desktop tasks.\nChoose Working + recent for " + count +
          (count === 1 ? " more thread." : " more threads."),
        "命令行可能漏掉桌面端任务。\n选「工作中和近期活跃」可补看 " + count + " 个会话。",
      )
    : "";
  if (hint.textContent !== message) hint.textContent = message;
  hint.hidden = !message;
}
function rosterResults() {
  const q = search.value.trim().toLowerCase();
  const visible = matching();
  const live = liveOnly && !practice;
  const exact = live ? sessionLookup(q, agents, visible) : null;
  const match = live && q && teamTools.memberKeywords?.(q);
  const curr = exact ?? visible.filter((a) => match ? match(a, provider(a)) :
    [a.name, a.task, a.id, provider(a), a.via, a.tty].join(" ").toLowerCase().includes(q));
  return { q, exact, curr };
}

function matchSummary({ q, exact, curr }, ready) {
  const info = $("#match-info");
  if (!info) return;
  info.hidden = !ready || !q || exact !== null;
  if (info.hidden) return;
  const count = curr.filter((row) => ready.has(row)).length;
  const message = t(
    curr.length + (curr.length === 1 ? " match" : " matches") + " · " + count + " eligible",
    "匹配 " + curr.length + " 位 · 可选 " + count + " 位",
  );
  if (info.textContent !== message) info.textContent = message;
}

const canReviewPicks = () => liveOnly && secret && multi && picks.size && writable && !offline && !practice;
const outsideSearch = (n) => t(n + " hidden by search", n + " 位不在搜索结果中");

function pickSummary(curr) {
  const button = $("#review-picks");
  if (!button) return;
  button.hidden = !canReviewPicks();
  if (button.hidden) return;
  const hidden = reviewPicks(picks, agents, curr).filter((row) => row.outside).length;
  button.innerHTML =
    t("Review picks", "核对已选") + (hidden ? "<small>" + outsideSearch(hidden) + "</small>" : "");
}

function openPicks() {
  if (dialog.open || !canReviewPicks()) return;
  popup(t("Selected recipients", "已选收件人"),
    '<p id="pick-total" class="note" role="status"></p><ul id="picked-members"></ul>');
  const list = $("#picked-members");
  let previous = [];
  function refresh(removed = -1) {
    if (!canReviewPicks()) {
      list.replaceChildren();
      dialog.close();
      if (multi && !offline && writable) search.focus();
      return;
    }
    const rows = reviewPicks(picks, agents, rosterResults().curr);
    if (JSON.stringify(previous) === JSON.stringify(rows)) return;
    const hidden = rows.filter((row) => row.outside).length;
    $("#pick-total").textContent = t(rows.length + " selected", "已选 " + rows.length + " 位") +
      (hidden ? " · " + outsideSearch(hidden) : "");
    const focused = [...list.querySelectorAll("button")].indexOf(document.activeElement);
    const focusId = previous[focused]?.id;
    previous = rows;
    const items = rows.map((member, index) => {
      const { id, name, outside, unresolved } = member;
      const item = document.createElement("li");
      item.className = "team-member";
      const platform = provider(member) || t("CLI worker", "本机助手");
      const title = unresolved ? t("Check this ID", "请核对编号") : name;
      item.innerHTML =
        '<canvas aria-hidden="true"></canvas><div><strong><bdi>' + esc(title) + '</bdi></strong>' +
        (unresolved ? "" : "<small>" + esc(platform) + "</small>") +
        (outside ? '<small class="filtered-label">' + t("Hidden by search", "不在搜索结果中") + "</small>" : "") +
        '</div><button type="button" aria-describedby="picked-id-' + index + '">' +
        t("Remove", "移除") + '</button><code id="picked-id-' + index + '">' + esc(id) + "</code>";
      drawPortrait(item.firstChild, member);
      const remove = item.querySelector("button");
      remove.setAttribute("aria-label", t("Remove ", "移除 ") + title);
      remove.onclick = () => {
        if (!dialog.open || !remove.isConnected || !canReviewPicks() || !picks.delete(id)) return;
        render();
        refresh(index);
      };
      return item;
    });
    list.replaceChildren(...items);
    if (removed >= 0) {
      items[Math.min(removed, items.length - 1)].querySelector("button").focus();
    } else if (focusId) {
      // A background poll must not move keyboard focus to a different recipient.
      const same = items[rows.findIndex((row) => row.id === focusId)];
      (same?.querySelector("button") ?? $("#close")).focus();
    }
  }
  refreshTeam = refresh;
  refresh();
}

function rosterPosition() {
  const drawer = $("#people #hidden-discussions");
  return { top: $("#people").scrollTop, open: drawer?.open, related: drawer?.hasAttribute("data-related") };
}

function people(position = rosterPosition()) {
  const list = $("#people");
  updateMailboxInvite();
  const results = rosterResults();
  const { q, exact, curr } = results;
  const ready = liveOnly && multi && writable && !practice && !offline &&
    (teamTools.pinnableMembers || teamTools.eligibleMembers)?.(agents);
  matchSummary(results, ready);
  $("#count").textContent = multi ? picks.size + "/6" : curr.length;
  pickSummary(curr);
  mixedCodexHint(!q && curr.length > 0);
  const old = position.top;
  const expanded = position.open && position.related === (exact !== null);
  refreshHiddenReplies = null;
  list.replaceChildren();
  if (vacant() && !offline && !q) {
    pinnedRows(list, "", expanded);
    list.insertAdjacentHTML("beforeend", connectionList());
    list.scrollTop = old;
    return;
  }
  const warning = document.createElement("button");
  if (offline || needsCheck()) {
    warning.className = "source-warning";
    warning.textContent = offline
      ? t("Disconnected · Retry", "连接中断 · 重试")
      : t("Some connections need attention →", "部分连接需要检查 →");
    warning.onclick = offline ? refreshNow : help;
    if (!linkExpired) list.append(warning);
  }
  const pinned = exact === null && pinnedRows(list, q, expanded);
  if (filter === "watch" && !offline && curr.length) {
    const tip = document.createElement("p");
    tip.className = "watch-tip";
    tip.textContent = watchHint();
    list.append(tip);
  }
  for (const a of curr) {
    const b = document.createElement("button");
    const conflict = ready && can(a) && !ready.has(a);
    const explain = conflict || explainPick(a, ready);
    const paused = ready && ready.has(a) && !can(a);
    b.className = "person" + (picks.has(a.id) ? " checked" : "");
    b.disabled = multi && !canPick(a, ready) && !explain;
    const info = practice
      ? job(a)
      : secret
        ? [
            paused && (pickLabel(pickReason(a)) + t(" · Group only", " · 仅组队")),
            a.recent && !explain && (multi || category(a) !== "recent") && state("recent"),
            provider(a),
            a.provider === "claude" ? a.via : !exact && a.id.slice(0, 8),
            a.tty,
          ]
            .filter(Boolean)
            .join(" · ")
        : provider(a) + " · " + a.task;
    b.title = a.name + " • " + info;
    b.innerHTML =
      face +
      '<span class="copy"><strong>' +
      esc(a.name) +
      "</strong><small>" +
      esc(info) +
      "</small>" +
      (exact ? "<code>" + esc(a.id) + "</code>" : "") +
      "</span>";
    if (explain) {
      b.classList.add("pick-help");
      b.setAttribute("aria-haspopup", "dialog");
      const label = conflict ? t("Check ID", "核对编号") : pickLabel(pickReason(a));
      b.insertAdjacentHTML(
        "beforeend",
        '<span class="pick-label">' + label + icon("next", 14) + "</span>",
      );
    } else if (multi) {
      b.setAttribute("aria-pressed", String(picks.has(a.id)));
      b.insertAdjacentHTML(
        "beforeend",
        '<span class="check">' + (picks.has(a.id) ? icon("check", 15) : "") + "</span>",
      );
    } else b.insertAdjacentHTML("beforeend", status(a));
    avatar(b, a);
    b.onclick = (e) => {
      if (!b.isConnected || dialog.open) return;
      if (explain) showPickReason(a);
      else choose(a.id, e);
    };
    b.onpointerenter = () => {
      if (multi) return;
      scene.update(onPage(), a.id);
    };
    b.onpointerleave = () => scene.update(onPage(), multi ? picks : selected);
    list.append(b);
  }
  // Keep the person first and the roster count unchanged. An exact ID must
  // never fall back to matching a team name or listing unrelated discussions.
  const related = relatedDiscussions(exact, expanded);
  if (related) list.append(related);
  if (practice && curr.length) {
    list.insertAdjacentHTML(
      "beforeend",
      '<div class="lesson"><strong>' +
        t("One note, two answers", "一张纸条，两份回信") +
        "</strong><p>" +
        t(
          "Choose Try both and send a note. After both replies arrive, pass Tally’s count to Echo from the mailbox.",
          "点「一起试试」寄张纸条。收到两份回信后，在信箱里把 Tally 统计的字数发给 Echo。",
        ) +
        '</p><p class="note">' +
        practiceTip() +
        "</p></div>",
    );
  }
  if (!curr.length && !q && !offline && secret && !practice && (filter || activeCodex || codexOnly)) {
    const recovery = emptyRosterRecovery(agents, {
      codexOnly, activeCodex, workingCodex, recentState: checks?.codex?.recentState,
    });
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.id = "watch-empty";
    const message = document.createElement("p");
    message.setAttribute("role", "status");
    message.textContent = emptyRosterHint(recovery);
    const reset = document.createElement("button");
    reset.className = "secondary";
    reset.textContent = {
      platform: t("Show all platforms", "查看所有平台"),
      working: t("Include recent activity", "也看近期活跃"),
      activity: t("Show other Codex threads", "显示其他 Codex 会话"),
      status: t("Clear status filter", "清除状态筛选"),
    }[recovery.clear];
    reset.onclick = () => {
      if (recovery.clear === "platform") codexOnly = false;
      if (recovery.clear === "working") workingCodex = false;
      if (recovery.clear === "activity") workingCodex = activeCodex = false;
      setFilter("");
    };
    empty.append(message, reset);
    list.append(empty);
  } else if (!curr.length && !pinned) {
    const empty = document.createElement("p");
    empty.className = "empty";
    if (linkExpired) empty.textContent = t("No matches in this tab.", "本页没有匹配的成员。");
    else if (offline) empty.textContent = t("Connection lost. Restart the local dashboard.", "连接中断，请重新启动本机看板。");
    else if (exact) empty.textContent = rosterIdHint();
    else if ($("#hidden-discussions"))
      empty.textContent = t("No matches. See Hidden discussions for other teams.", "没有匹配项。其他小队见「隐藏的讨论」。");
    else if (agents.length)
      empty.textContent = t("No matches. Try another name or filter.", "没有匹配项，请更换名称或筛选条件。");
    else empty.textContent = t(
      "No agents here yet. Open the menu to connect one.",
      "这里还没有成员，打开菜单了解接入方法。",
    );
    list.append(empty);
  }
  list.scrollTop = old;
}
function unavailableHint(row) {
  if (secret && !offline && row.provider === "claude") {
    if (row.canSend === false) return claudeHint(pickReason(row));
    if (!writable && pickReason(row) === "ready")
      return t(
        "Claude Code passed the initial checks. This dashboard is still view only.",
        "Claude Code 已通过初步检查。当前看板仍为只读。",
      );
  }
  return t(
    "View only. Check the original session for prompts or work in progress.",
    "当前仅可查看。请到原会话检查正在执行的任务或确认提示。",
  );
}
function details(a) {
  const d = $("#detail");
  const same = detailOwner?.id === a.id;
  const top = same ? d.scrollTop : 0;
  const expanded = same && d.querySelector("#hidden-discussions")?.open;
  refreshHiddenReplies = null;
  const registration = secret && !practice && registrationFor(a);
  d.innerHTML =
    '<button id="back" class="quiet">' +
    icon("back") +
    crew() +
    "</button>" +
    face +
    "<h2>" +
    esc(a.name) +
    '</h2><div class="center">' +
    status(a) +
    "</div><h3>" +
    t("Connection", "连接") +
    "</h3><p>" +
    esc([...new Set([provider(a), !a.manual && a.via, a.tty].filter(Boolean))].join(" · ")) +
    "</p>" +
    (practice
      ? "<h3>Python</h3><p>" + job(a) + "</p>"
      : secret
        ? "<h3>" + t("Session ID", "会话编号") + "</h3><code>" + esc(a.id) + "</code>"
        : "<h3>" + t("Current task", "当前任务") + "</h3><p>" + esc(a.task) + "</p>") +
    "<h3>" +
    t("Availability", "可用状态") +
    '</h3><p class="note">' +
    (a.status === "active_hint"
      ? t(
          "Local execution events in the last 3 minutes. Current runtime is unconfirmed. ",
          "近 3 分钟内有执行记录，尚不能确认此刻仍在运行。",
        )
      : "") +
    (codexAdvice(a) || (a.recent
      ? registrationHint(registration)
      : practice
        ? practiceTip()
        : a.manual
          ? t(
              "Reply in the terminal running join. Each reply needs a four-digit confirmation. Replies stay on disk.",
              "请在运行 join 的终端中回复，输入本条四位确认码后才会寄出。回复保存在本机。",
            )
          : can(a)
            ? secret
              ? t("Delivery checks run again when you send.", "发送时将重新检查接收条件。")
              : t("Try a practice note. Replies are scripted.", "试着写张纸条，演示回复为预设内容。")
            : unavailableHint(a))) +
    "</p>";
  if (liveOnly && secret && !practice && teamTools.detailMember) {
    // selectedMember already checked uniqueness and the current map filters.
    const related = relatedDiscussions([a], expanded);
    if (related) d.querySelector(".center").after(related);
  }
  if (registration) appendRegistration(d, registration, "recent-bind");
  if (!secret) {
    if (a.id === bridgeId) {
      const reply = document.createElement("button");
      reply.id = "bridge-detail";
      reply.className = "secondary";
      reply.textContent = bridgeAction();
      reply.onclick = showBridge;
      d.querySelector(".center").after(reply);
    }
    const card = document.createElement("button");
    card.className = "tourlink";
    card.innerHTML = icon("postcard", 18) + t("Make a postcard", "制作明信片");
    card.onclick = () => makeCard(agents.indexOf(a) + 1);
    d.append(card);
  }
  if (secret && !linkExpired && a.provider === "claude") {
    const peek = document.createElement("button");
    peek.className = "secondary";
    peek.style.marginTop = "18px";
    peek.textContent = t("Read latest reply", "查看最近回复");
    d.append(peek);
    peek.onclick = async () => {
      popup(t("Last completed reply", "最近一次完整回复"), '<p id="latest">…</p>');
      const box = $("#latest");
      box.style.whiteSpace = "pre-wrap";
      try {
        const ans = await request("last", { id: a.id });
        box.textContent =
          (ans.timestamp ? new Date(ans.timestamp).toLocaleString() + "\n\n" : "") + ans.reply;
      } catch {
        box.textContent = t(
          "No completed reply available in recent history.",
          "最近的记录里未找到完整回复。",
        );
      }
    };
  }
  avatar(d, a);
  d.scrollTop = top;
  $("#back").onclick = (event) => {
    if (!event.currentTarget.isConnected || dialog.open) return;
    selected = null;
    render();
  };
}

function selectedMember() {
  if (!selected) return null;
  const visible = matching();
  if (liveOnly && secret && !practice && teamTools.detailMember) {
    const original = detailOwner?.id === selected ? detailOwner : get(selected);
    return teamTools.detailMember(original, agents, visible);
  }
  return visible.find((a) => a.id === selected);
}

function renderSide(member) {
  // A poll can replace either view while someone is tabbing through the discussions.
  const active = document.activeElement;
  const control = active?.matches(".pinned") ? "review" : "talk";
  const focused = active?.matches(".pinned, .pin-start, .pin-resume, #starter-discuss")
    ? teams.find((team) => pinViews.get(team)?.[control] === active)
    : null;
  const summaryFocused = active?.matches("#hidden-discussions summary");
  const backFocused = active?.id === "back";
  // Only the visible panel owns the discussion controls and reply totals.
  if (member && !detailOwner) {
    savedRoster = rosterPosition();
    $("#people").replaceChildren();
  }
  $("#roster").hidden = !!member;
  $("#detail").hidden = !member;
  if (member) details(member);
  else {
    if (detailOwner) $("#detail").replaceChildren();
    people(savedRoster ?? rosterPosition());
    savedRoster = null;
  }
  if (backFocused) {
    const index = member ? -1 : rosterResults().curr.indexOf(detailOwner);
    const next = $("#back") || $("#people").querySelectorAll(".person")[index] || search;
    next.focus({ preventScroll: true });
  } else if (summaryFocused || focused) focusDiscussion(focused && pinViews.get(focused)[control]);
  detailOwner = member;
}

// Adding a member never sends a message, registers a session or changes the
// main roster selection. Keep existing discussions bound to their old seats.
function addPenMembers(team, notes) {
  const allowed = () => teams.includes(team) && writable && !offline && !practice && !linkExpired;
  if (dialog.open || !allowed() || team.members.length >= 6) return;
  const history = () => !!(roundCount(team) || pinViews.get(team)?.hasDraft);
  const branch = history();
  const original = new Set(team.members.map((m) => m.id));
  const chosen = new Map();
  const remaining = 6 - team.members.length;
  popup(t("Add members", "添加成员"),
    '<section id="pen-add-panel">' +
      '<div class="pen-current"><strong dir="auto">' + esc(team.label) + '</strong><span id="pen-count"></span></div>' +
      '<p class="pen-current-names" dir="auto">' + team.members.map((m) => esc(m.name)).join(" · ") + '</p>' +
      (branch ? '<label>' + t("New team name", "新小队名称") +
        '<input id="pen-add-name" autocomplete="off" maxlength="32"></label>' +
        '<p class="note">' + t("Start a separate chat. Drafts and replies stay with the original team.",
          "加人后另开讨论，原队的草稿和回信留在原处。") + '</p>' : "") +
      '<input id="pen-add-search" type="search" autocomplete="off">' +
      '<p role="status" id="pen-add-status"></p><div id="pen-add-list"></div>' +
      '<div class="pen-save"><span>' + t("This tab only · No messages sent", "仅本页生效，不发消息") + '</span>' +
        '<button type="button" class="primary" id="pen-add-confirm" disabled></button></div></section>');
  const name = $("#pen-add-name");
  if (name) {
    let i = 1;
    do {
      const suffix = t(" + group", " · 新组") + (i === 1 ? "" : " " + i);
      name.value = team.label.slice(0, 32 - suffix.length).replace(/[\uD800-\uDBFF]$/, "") + suffix;
      i++;
    } while (teamNameTaken(name.value));
    name.oninput = update;
  }
  const suggestedName = name?.value;
  const find = $("#pen-add-search"), list = $("#pen-add-list"), save = $("#pen-add-confirm");
  find.placeholder = t("Search names, platforms or IDs", "搜索成员、平台或编号");
  find.setAttribute("aria-label", find.placeholder);
  const current = () => dialog.open && save.isConnected && refreshTeam === update;
  const snapshot = () => teamTools.expandTeam(team, [...chosen.values()], agents, matching());

  function emptySearch() {
    // Explain the view without looking up hidden members. Don't suggest closing over edits.
    if (name?.value === suggestedName && activeCodex && checks?.codex?.recentState && $("#all-codex"))
      return t(
        "No matches in this view. For idle threads, close this dialog, choose All in the Codex filter, then try + Add again.",
        "当前范围内无匹配。要找空闲会话，关闭弹窗，在 Codex 筛选里选「全部」，再点「＋加人」。",
      );
    return t("No matches.", "找不到匹配的成员。");
  }

  function update() {
    if (!current()) return;
    const query = find.value.trim();
    const rows = matching().filter((a) => !original.has(a.id));
    const eligible = teamTools.pinnableMembers(agents);
    const matches = teamTools.memberKeywords(query);
    const exact = sessionLookup(query, agents, rows);
    const results = (exact || rows.filter((a) => matches(a, provider(a))))
      .filter((a) => !chosen.has(a.id))
      .sort((a, b) => Number(eligible.has(b)) - Number(eligible.has(a)));
    const active = document.activeElement;
    const focused = list.contains(active) && active.value;
    const scroll = list.scrollTop;
    const total = team.members.length + chosen.size;
    $("#pen-count").textContent = total + " / 6";
    const added = snapshot();
    let error = "";
    if (!allowed() || history() !== branch)
      error = t("Team or connection changed. Reopen the picker.", "小队或连接已变化，请重新打开名单。");
    else if (chosen.size && !added)
      error = t("A selection changed. Uncheck it and verify the ID.", "所选会话有变化，请取消勾选后重新核对编号。");
    else if (name && (!name.value.trim() || teamNameTaken(name.value.trim())))
      error = t("Choose an unused team name.", "请填写未使用的小队名称。");
    save.disabled = !!error || !added;
    save.textContent = branch ? t("Start new team", "另开小队")
      : chosen.size ? t("Add " + chosen.size, "加入 " + chosen.size + " 人") : t("Add", "确认加入");
    const status = $("#pen-add-status");
    const hint = results.length === 1 && results[0].recent && !chosen.size
      ? t("Open this thread in the roster to check its ID and registration steps.",
        "请先在成员名单点开这个 Codex 会话，核对编号后按提示登记。")
      : added && !inspectTeam(added, agents).ready
      ? t("You can group now. Sending waits for everyone to be available.", "可以先组队，等全员可收信后再发送。")
      : !results.length && !chosen.size ? (query ? emptySearch()
        : t("No other agents in this view. Check your filters.", "当前没有其他成员，可检查名单筛选。")) : "";
    // Checked rows stay available for review, but aren't hits for the next search.
    let summary = "";
    if (query && chosen.size) {
      const count = results.length;
      const hits = count ? t(count === 1 ? "1 other match" : count + " other matches", "另有 " + count + " 人匹配")
        : t("No other matches", "没有其他匹配");
      summary = hits + " · " + t(chosen.size + " selected", "已选 " + chosen.size + " 人");
    }
    const message = error || [summary, hint].filter(Boolean).join(t(". ", "。"));
    if (status.textContent !== message) status.textContent = message;
    status.classList.toggle("warning", !!error);
    const fragment = document.createDocumentFragment();
    function option(row, selected) {
      const item = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = row.id;
      box.checked = selected;
      box.disabled = !selected && (!eligible.has(row) || chosen.size >= remaining);
      const who = document.createElement("span");
      const reason = selected && !teamTools.expandTeam(team, [row], agents, rows)
        ? t("Check ID", "需核对")
        : !selected && !eligible.has(row)
          ? (row.recent ? t("Register first", "需先登记") : t("View only", "仅查看"))
          : can(get(row.id)) ? "" : t("Group only", "仅组队");
      who.innerHTML = '<bdi>' + esc(row.name) + '</bdi><small>' +
        esc([provider(row) || t("CLI worker", "本机助手"), row.id.slice(-6), reason].filter(Boolean).join(" · ")) +
        '</small><code>' + esc(row.id) + '</code>';
      item.title = row.id;
      item.append(box, who);
      fragment.append(item);
      box.onchange = () => {
        if (!current() || !box.isConnected) return;
        const hadFocus = document.activeElement === box;
        if (!box.checked) chosen.delete(row.id);
        else if (chosen.size < remaining) {
          chosen.set(row.id, row);
          find.value = "";
          list.scrollTop = 0;
        }
        update();
        // Follow a keyboard selection when clearing the search moves it below the fold.
        // A removed check may no longer match. Roster polls must never force a scroll.
        if (hadFocus) {
          if (list.contains(document.activeElement)) document.activeElement.closest("label")?.scrollIntoView({ block: "nearest" });
          else find.focus();
        }
      };
    }
    const picked = [...chosen.values()];
    const ordered = query && !error ? results.concat(picked) : picked.concat(results);
    for (const row of ordered) option(row, chosen.has(row.id));
    list.replaceChildren(fragment);
    if (focused) [...list.querySelectorAll("input")].find((box) => box.value === focused)?.focus({ preventScroll: true });
    list.scrollTop = scroll;
  }

  find.oninput = () => { list.scrollTop = 0; update(); };
  save.onclick = () => {
    if (!current()) return;
    update();
    const next = snapshot();
    if (save.disabled || !next) return;
    let target = team;
    if (branch) {
      target = { label: name.value.trim(), ...next };
      penTools.copyPenRoles(team, target, notes);
      teams.unshift(target);
    } else Object.assign(team, next);
    dialog.close();
    render();
    const card = document.querySelectorAll(".pen-chat")[teams.indexOf(target)];
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest", inline: "nearest" });
    toast(t("Added " + chosen.size + " to " + target.label, "已加入「" + target.label + "」 · 新增 " + chosen.size + " 人"));
  };
  refreshTeam = update;
  update();
  find.focus();
}

function renderPens() {
  // A cached scene or farm module may predate team pens.
  if (demo || !secret || !sceneTools.penArt) return;
  penTools.renderTeamPens?.({
    island: $("#island"),
    teams: practice || linkExpired ? [] : teams,
    show: farm && !multi && !filter && !codexOnly && !search.value.trim(),
    zh,
    agents: offline ? [] : matching(),
    inspect: inspectPin,
    rounds: roundCount,
    penArt: sceneTools.penArt,
    add: teamTools.expandTeam && penTools.copyPenRoles ? addPenMembers : null,
    editable: writable && !offline,
    open(team) {
      if (dialog.open || !teams.includes(team) || linkExpired || practice) return;
      const continuing = !!roundCount(team) || !!pinViews.get(team)?.hasDraft;
      if (!continuing && inspectPin(team).filteredSeats?.length) return reviewTeam(team);
      discussFromPin(team, continuing);
    },
  });
}

function render() {
  const member = selectedMember();
  if (selected && !member) {
    // A finished task can quietly leave the map. Explain a rejected identity
    // when the person still appears to be available for selection.
    if (!dialog.open && matching().some((row) => row.id === selected))
      toast(t("Member changed or ID duplicated. Check the roster.", "成员身份已变或编号重复，请核对名单。"));
    selected = null;
  }
  header();
  map();
  renderSide(member);
  renderPens();
  if (linkExpired) {
    $("#compose").disabled = true;
    $("#compose").textContent = t("Messaging stopped", "已停止收发");
    return;
  }
  if (vacant() || offline) {
    $("#compose").disabled = refreshing;
    $("#compose").innerHTML =
      icon("refresh") + (refreshing ? t("Checking…", "检查中…") : t("Refresh", "刷新"));
    return;
  }
  const noRecipient =
    secret &&
    !practice &&
    writable &&
    !selected &&
    !multi &&
    (filter || codexOnly || activeCodex) &&
    !matching().some(can);
  if (get(selected)?.recent || noRecipient) {
    $("#compose").disabled = true;
    $("#compose").textContent =
      noRecipient && !matching().length ? t("No matches yet", "暂无匹配成员") : state("recent");
    return;
  }
  $("#compose").disabled = offline || (writable && (selected ? !can(get(selected)) : multi && !picks.size));
  if (multi && writable && !picks.size) {
    $("#compose").innerHTML = icon("select") + t("Choose recipients", "请选择收件人");
    return;
  }
  if (hasPausedPicks()) {
    $("#compose").disabled = picks.size < 2;
    $("#compose").innerHTML = icon("pin") + (picks.size < 2
      ? t("Pick one more to pin", "再选一位即可建群")
      : t("Pin and draft", "先建群写草稿"));
    return;
  }
  $("#compose").innerHTML =
    icon("send") +
    (practice && !selected
      ? t("Try both", "一起试试")
      : writable
        ? multi
          ? t("Write to " + picks.size + (picks.size === 1 ? " recipient" : " recipients"), "写给 " + picks.size + " 位成员")
          : t("Send a note", "写张纸条")
        : t("Connect agents", "接入成员"));
}
function choose(id, event) {
  const member = get(id);
  // Map clicks and Shift-clicks can bypass the list's availability explanation.
  if (liveOnly && !practice && (multi || event?.shiftKey) &&
      (agents.filter((a) => a.id === id).length !== 1 ||
       (can(member) && teamTools.eligibleMembers?.(agents).has(member) === false)))
    return toast(t("Check the member's name and ID again.", "请重新核对成员名称和编号。"));
  if (explainPick(member)) return showPickReason(member);
  document.body.classList.remove("wide");
  page = Math.max(0, Math.floor(matching().findIndex((a) => a.id === id) / 24));
  if (multi || (event?.shiftKey && writable && !practice)) {
    if (!canPick(member)) return toast(t("View only", "当前只读"));
    multi = true;
    selected = null;
    if (picks.has(id)) picks.delete(id);
    else if (picks.size < 6) picks.add(id);
    else return toast(t("Up to six at a time", "每次最多六位"));
  } else selected = id;
  chime();
  render();
  if (selected && event?.detail === 0) $("#back").focus({ preventScroll: true });
  if (innerWidth <= 900 && !multi) side.scrollIntoView({ block: "start" });
}
function selectMany() {
  if (!multi && (!writable || offline || practice)) return;
  multi = !multi;
  selected = null;
  picks.clear();
  if (!secret || practice) filter = "";
  // Start with the same matches the user was looking at. Nothing is preselected.
  if (!multi || !liveOnly || practice) search.value = "";
  render();
  if (innerWidth <= 900) side.scrollIntoView();
}
function popup(title, body) {
  refreshTeam = null;
  refreshFollowups = null;
  $("#paper").innerHTML =
    '<div class="row"><h2>' +
    title +
    '</h2><span class="space"></span><button class="quiet" id="close" aria-label="' +
    t("Close", "关闭") +
    '">' +
    icon("close") +
    "</button></div>" +
    body;
  $("#close").onclick = () => dialog.close();
  if (linkExpired) markExpiredPanel();
  if (!dialog.open) dialog.showModal();
}

function markExpiredPanel() {
  // A modal covers the page banner. Keep the warning in the active view too.
  if ($("#check-panel")) {
    $("#refresh-now").hidden = true;
    return;
  }
  if ($("#discussion") || $("#panel-expired")) return;
  const notice = document.createElement("p");
  notice.id = "panel-expired";
  notice.setAttribute("role", "status");
  notice.textContent = $("#note")
    ? t("Link expired. Copy your note before closing. Nothing was sent.", "链接已失效，未发送。请先复制正文再关闭。")
    : $("#posts") && !practiceOnly
      ? t("Link expired. Check the original sessions for missing replies before sending again.",
          "链接已失效。回信未收齐时，请先核对原会话，避免重复发送。")
      : expiredMessage();
  if ($("#note")) $("#note-label").before(notice);
  else $("#paper").firstElementChild.after(notice);
  if ($("#posts")) {
    if (practiceOnly) updateRelay();
    $("#batch-tip").hidden = true;
    for (const tip of document.querySelectorAll("#posts .manual-note")) tip.hidden = true;
    for (const button of document.querySelectorAll("#check-pending, #posts [data-wait]")) button.disabled = true;
  }
}
function help() {
  if (practice) {
    popup(t("Offline practice", "离线练习"), "<p>" + practiceTip() + "</p>" + viewSetup(true));
    bindViewSetup();
    return;
  }
  if (secret) {
    popup(
      t("Connection checks", "连接检查"),
      '<p class="note" id="connection-mode"></p><div id="team-setup"></div><div id="check-panel">' +
        connectionList() +
        '</div><button class="secondary" id="refresh-now">' +
        icon("refresh") +
        t("Refresh", "刷新") +
        "</button>",
    );
    let review;
    refreshTeam = () => {
      const old = $("#team-start");
      updateTeamSetup();
      const panel = $("#team-start");
      if (panel !== old) review = panel && bindTeamReview(panel);
      review?.refresh();
    };
    refreshTeam();
    $("#refresh-now").onclick = refreshNow;
    return review;
  }
  popup(
    farm ? t("Your tiny agent farm", "你的牛马农场") : t("Your tiny agent village", "你的像素村庄"),
    "<p>" +
      t(
        "This is a playable demo with fictional agents. No messages leave this page.",
        "这是虚构角色的互动演示，消息不会离开页面。",
      ) +
      "</p><h3>" +
      t("Meet the team", "认识伙伴") +
      "</h3><p>" +
      (farm
        ? t(
            "Choose a cow or pony to see their task. An amber ! means they need you. Switch scenes anytime to keep working with the same team.",
            "点小牛或小马查看任务。黄色感叹号表示它在等你。切换场景会保留成员、选择和信箱。",
          )
        : t(
            "Click a villager to see their task. Pick Select to send one note to up to six villagers. An amber ! means someone needs you.",
            "点击村民查看任务。点“多选”可以同时给六位村民写纸条。黄色感叹号表示它在等你。",
          )) +
      '</p><div class="row actions"><button class="primary" id="help-local">' +
      t("Try offline practice", "在本机练习") +
      '</button><a class="secondary" href="./guide.html' +
      (zh ? "#zh" : "") +
      '" target="_blank" rel="noreferrer">' +
      t("Setup guide", "接入指南") +
      '</a></div><div><a class="tourlink" href="https://pipyard.dev/claude-code-codex.html" ' +
      'hreflang="en" target="_blank" rel="noopener noreferrer">' +
      t("Two-round code review with Claude Code and Codex →", "两轮代码评审示例（英文）→") +
      '</a></div><a class="tourlink" href="./guide.html#' +
      (zh ? "join-zh" : "join") +
      '" target="_blank" rel="noreferrer">' +
      (farm
        ? t("Join the farm from your terminal →", "在终端加入农场 →")
        : t("Join as a villager from your terminal →", "自己也当个村民，在终端回信 →")) +
      "</a>",
  );
  $("#help-local").onclick = launchPractice;
}

// The public demo only shows instructions. Clipboard writes require a button click.
const launch = $("#launch");
const labels = Array.from(launch.querySelectorAll("[data-zh]"), (el) => [el, el.textContent.trim()]);
const copyButton = $("#copy-command");
const copyStatus = $("#copy-status");
const launchActive = $("#launch-active");
const practiceCommands = new Map(
  Array.from(launch.querySelectorAll(".launch-command code"), (code) => [code.id, code.textContent.trim()]),
);
let commandId = /^win/i.test(navigator.userAgentData?.platform || navigator.platform)
  ? "launch-windows"
  : "launch-posix";
function launchPractice() {
  openLaunch(false);
}
function openLaunch(view) {
  if (!demo || launch.open) return;
  showLaunchMode(view);
  launch.showModal();
  launch.scrollTop = 0;
}
function showLaunchMode(view) {
  for (const [el, en] of labels) el.textContent = t(en, el.dataset.zh);
  key("#launch-close", "close", t("Close", "关闭"));
  $("#platforms").setAttribute("aria-label", t("Operating system", "操作系统"));
  const modes = $("#launch-modes");
  if (modes && launchActive) {
    modes.hidden = false;
    modes.setAttribute("aria-label", t("Setup options", "启动方式"));
    for (const button of modes.querySelectorAll("button")) {
      const group = button.id === "launch-group";
      button.setAttribute("aria-pressed", String(group === view));
      button.onclick = () => {
        if (!launch.open || group === view) return;
        // Keep the same dialog and operating system. Only the new command can report a copy.
        showLaunchMode(group);
        launch.scrollTop = 0;
      };
    }
  }
  const folder = $("#launch-folder");
  if (folder) {
    folder.hidden = false;
    folder.open = false;
    folder.ontoggle = () => {
      if (folder.open && launch.open) folder.scrollIntoView({ block: "nearest" });
    };
  }
  const guide = $("#launch-guide");
  if (launchActive) {
    $("#launch-settings .launch-filter")?.remove();
    $("#launch-settings").hidden = $("#launch-next").hidden = !view;
    $("#launch-practice").hidden = view;
    if (!view) {
      launchActive.checked = false;
      launchActive.onchange = null;
    }
  }
  if (view) {
    $("#launch-title").textContent = t("My agents · read only", "只读查看我的助手");
    $("#launch-run").textContent = t("Run the read-only command", "运行只读命令");
    guide.textContent = t("What will appear on the map? →", "地图上会出现哪些助手？→");
  } else {
    guide.href = "./guide.html" + (zh ? "#zh" : "");
    launch
      .querySelectorAll("canvas")
      .forEach((canvas, i) => drawPortrait(canvas, { id: i ? "Tally" : "Echo" }));
  }
  const platforms = launch.querySelectorAll("#platforms button");
  let scope;
  function showCommand(selectedId) {
    commandId = selectedId;
    if (view) {
      // A shared demo can be opened on a different OS from the one running the agents.
      const info = $("#launch-info");
      const support = commandId === "launch-windows"
        ? t("Pipyard can’t detect Claude Code on native Windows.",
            "原生 Windows 上，Pipyard 无法发现 Claude Code 会话。")
        : t("To reach Claude Code, use an idle tmux or iTerm2 (Mac) pane.",
            "给 Claude Code 发信需要 tmux 或 Mac 上的 iTerm2 空闲窗格。");
      const text = t("Python 3.10+ · Keep local links private. ", "Python 3.10+ · 请保管好本机链接。") + support;
      if (info.textContent !== text) info.textContent = text;
    }
    if (folder) {
      $("#folder-posix").hidden = commandId !== "launch-posix";
      $("#folder-windows").hidden = commandId !== "launch-windows";
    }
    for (const button of platforms) {
      const id = button.getAttribute("aria-controls");
      const code = document.getElementById(id);
      const text = view
        ? readOnlyCommand({ windows: id === "launch-windows", ...scope })
        : practiceCommands.get(id);
      code.innerHTML = commandMarkup(text);
      code.hidden = id !== commandId;
      button.setAttribute("aria-pressed", String(!code.hidden));
      if (!code.hidden) bindDemoCopy(code, text);
    }
  }
  for (const button of platforms) {
    button.onclick = () => showCommand(button.getAttribute("aria-controls"));
  }
  if (view) {
    bindReadOnlyScope("launch", (next) => {
      scope = next;
      showCommand(commandId);
    });
  } else showCommand(commandId);
}
function bindDemoCopy(code, text) {
  bindCommandCopy({
    code,
    button: copyButton,
    status: copyStatus,
    available: () => launch.open && !code.hidden,
    command: () => text,
    success: t(
      "Paste in a terminal in the folder containing pipyard.py and press Enter.",
      "在 pipyard.py 所在目录的终端里粘贴，按回车运行。",
    ),
    manual: t(
      "Copy the command manually, then paste it in your terminal.",
      "请手动复制上方命令，再粘贴到终端。",
    ),
  });
}
$("#launch-close").onclick = () => launch.close();
$("#local").onclick = launchPractice;
// A tour plays entirely on the sample island. It never calls the delivery API.
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function letter(start, end, duration, reply) {
  const envelope = document.createElement("div");
  envelope.className = "letter" + (reply ? " incoming" : "");
  envelope.innerHTML = icon("mail", 19);
  const pos = (box, y = 0) =>
    "translate(" +
    Math.round(box.left + box.width / 2 - 16) +
    "px," +
    Math.round(box.top + box.height / 2 - 13 + y) +
    "px)";
  document.body.append(envelope);
  const apex = {
    left: (start.left + end.left) / 2,
    top: (start.top + end.top) / 2,
    width: (start.width + end.width) / 2,
    height: (start.height + end.height) / 2,
  };
  const flight = envelope.animate(
    [
      { transform: pos(start) + " scale(.5)", opacity: 0 },
      {
        transform: pos(apex, -Math.min(65, innerWidth * 0.09)) + " rotate(" + (reply ? 10 : -10) + "deg)",
        opacity: 1,
        offset: 0.48,
      },
      { transform: pos(end) + " scale(.9)", opacity: 1 },
    ],
    { duration, easing: "ease-in-out" },
  );
  try {
    await flight.finished;
  } catch (error) {
    if (error.name !== "AbortError") throw error;
  } finally {
    envelope.remove();
  }
}
// Bean's question belongs to the fictional roster. It never enters the local send path.
const bridgeButton = demo ? document.createElement("button") : null;
if (bridgeButton) {
  bridgeButton.id = "bridge-open";
  bridgeButton.setAttribute("aria-haspopup", "dialog");
  bridgeButton.onclick = showBridge;
  const result = document.createElement("span");
  result.id = "bridge-result";
  result.setAttribute("role", "status");
  $("#scene").append(bridgeButton, result);
}
const bridgeLabel = (color) => (color === "mint" ? t("Mint", "薄荷绿") : t("Coral", "珊瑚色"));
const bridgeAction = () =>
  bridgeColor ? t("Repaint the bridge", "给小桥换色") : t("Reply to Bean", "给 Bean 回信");
function bridgePrompt() {
  if (!bridgeButton) return;
  bridgeButton.disabled = active;
  bridgeButton.hidden = multi;
  bridgeButton.classList.toggle("painted", !!bridgeColor);
  const title = bridgeColor
    ? zh
      ? bridgeLabel(bridgeColor) + "小桥"
      : bridgeLabel(bridgeColor) + " bridge"
    : t("Bean needs you", "Bean 在等你");
  bridgeButton.innerHTML =
    '<canvas aria-hidden="true"></canvas><span><strong>' +
    title +
    "</strong><small>" +
    (bridgeColor ? t("Repaint or share", "换色或分享") : t("Pick a bridge color", "给小桥选色")) +
    "</small></span>" +
    icon("next", 16);
  drawPortrait(bridgeButton.firstChild, get(bridgeId));
}
function showBridge() {
  if (secret || active) return;
  mailboxOpen = false;
  const bean = get(bridgeId);
  popup(
    bridgeAction(),
    '<section class="bridge-note"><canvas aria-hidden="true"></canvas><div><strong>Bean · Codex</strong>' +
      '<p id="bridge-question">' +
      esc(bean.answer) +
      "</p></div></section>" +
      '<p class="note" id="bridge-hint">' +
      t(
        "Choose a color to send a demo reply. Nothing leaves this page.",
        "点选颜色给 Bean 回信。仅限演示，消息不会离开本页。",
      ) +
      '</p><div id="bridge-choices" role="group" aria-labelledby="bridge-hint"></div>' +
      (bridgeColor
        ? '<button class="primary" id="bridge-card">' +
          icon("postcard", 18) +
          t("Make a postcard of this bridge", "把小桥做成明信片") +
          "</button>"
        : "") +
      '<a class="tourlink" id="bridge-guide" href="./guide.html#' +
      (zh ? "join-zh" : "join") +
      '" target="_blank" rel="noreferrer">' +
      icon("terminal", 16) +
      t("Reply from your own terminal →", "在自己的终端中回信 →") +
      "</a>",
  );
  drawPortrait($(".bridge-note canvas"), bean);
  if (bridgeColor) $("#bridge-card").onclick = () => makeCard();
  for (const color of ["coral", "mint"]) {
    const b = document.createElement("button");
    b.dataset.color = color;
    b.setAttribute("aria-describedby", "bridge-question");
    b.disabled = bridgeColor === color;
    b.innerHTML =
      '<canvas aria-hidden="true"></canvas><span>' +
      icon(b.disabled ? "check" : "send", 16) +
      bridgeLabel(color) +
      "</span>";
    b.setAttribute(
      "aria-label",
      (b.disabled ? t("Current color · ", "当前颜色 · ") : t("Reply with ", "回信选择")) + bridgeLabel(color),
    );
    drawBridgePreview(b.firstChild, color);
    b.onclick = () => replyToBean(color);
    $("#bridge-choices").append(b);
  }
  $("#paper").scrollTop = 0;
  dialog.scrollTop = 0;
  $("#bridge-choices button:enabled").focus({ preventScroll: true });
}
// A visit from a shared card changes only the demo scene. It creates no note.
function paintDemoBridge(color) {
  if (secret) return;
  agents = demoVillagers(zh, color);
  bridgeColor = color;
  scene.paintBridge(color);
}
async function replyToBean(color) {
  if (secret || active || color === bridgeColor || !["coral", "mint"].includes(color)) return;
  active = true;
  const text = zh ? "我选" + bridgeLabel(color) + "！" : "Let's go with " + color + "!";
  dialog.close();
  bridgeButton.disabled = true;
  $("#roll").disabled = true;
  if (innerWidth <= 900) window.scrollTo(0, 0);
  try {
    const index = agents.findIndex((a) => a.id === bridgeId);
    const target = $("#scene").querySelectorAll("button[aria-pressed]")[index];
    if (
      target &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      typeof target.animate === "function"
    ) {
      const origin = (bridgeButton.hidden ? $("#roll") : bridgeButton).getBoundingClientRect();
      const bean = target.getBoundingClientRect();
      await letter(origin, bean, 390, false);
      await letter(bean, scene.bridgePoint(), 490, true);
    }
  } finally {
    paintDemoBridge(color);
    const bean = get(bridgeId);
    addBatch([{ id: bean.id, name: bean.name, text, status: "answered", reply: bean.answer }]);
    active = false;
    $("#roll").disabled = false;
    render();
    posts();
    chime();
    if (!dialog.open && !launch.open && !$("#postcard")) bridgeButton.focus({ preventScroll: true });
    $("#bridge-result").textContent = "Bean · " + bean.answer;
  }
}

$("#roll").onclick = async () => {
  if (secret || active || dialog.open) return;
  active = true;
  selected = null;
  filter = "";
  search.value = "";
  multi = false;
  picks.clear();
  document.body.classList.remove("wide");
  render();
  if (innerWidth <= 900) window.scrollTo(0, 0);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const origin = $("#roll").getBoundingClientRect();
  const targets = [...document.querySelectorAll("#scene button[aria-pressed]")].map((b) =>
    b.getBoundingClientRect(),
  );
  const group = agents.map((a) => ({
    id: a.id,
    name: a.name,
    text: t("Roll call · What’s new?", farm ? "农场点名 · 有什么新进展？" : "全村点名 · 有什么新进展？"),
    status: "sending",
  }));
  addBatch(group);
  $("#roll").disabled = true;
  let replied = 0;
  chime();
  await Promise.all(
    group.map(async (n, i) => {
      if (!reduced) {
        await pause(i * 240);
        await letter(origin, targets[i], 580, false);
        await pause(190);
        await letter(targets[i], origin, 580, true);
      }
      n.status = "answered";
      n.reply = get(n.id).answer;
      $("#roll").textContent = ++replied + " / " + group.length + " " + t("back", "已回信");
      posts();
    }),
  );
  active = false;
  $("#roll").disabled = false;
  header();
  chime();
  if (!dialog.open && !launch.open && !$("#postcard")) mailbox();
};

let mailboxOpen = false, refreshFollowups = null;
let latestBatch = [];
function addBatch(group) {
  latestBatch = group;
  notes.unshift(...group);
}

function relayDraft() {
  if (!practice || !secret || liveOnly || !writable || offline || active) return null;
  return practiceRelay(latestBatch, agents);
}

function updateRelay() {
  const box = $("#practice-relay");
  if (!box) return;
  const note = latestBatch.length === 1 && latestBatch[0].relay ? latestBatch[0] : null;
  const relay = note ? note.relay : relayDraft();
  box.hidden = !practice || !relay;
  if (box.hidden) return;
  const button = $("#relay-send");
  const label = $("#relay-status");
  const focused = document.activeElement === button;
  drawPortrait($("#relay-from"), { id: relay.from });
  drawPortrait($("#relay-to"), { id: relay.to });
  $("#relay-text").textContent = relay.text;
  button.hidden = !!note;
  if (!note) {
    box.dataset.state = "ready";
    label.textContent = t("Send only Tally’s reply to Echo?", "只把 Tally 的这条回信发给 Echo？");
    button.onclick = () => sendRelay(relay);
    return;
  }
  button.onclick = null;
  if (note.checking || note.status === "sending") {
    box.dataset.state = "pending";
    label.textContent = t("Waiting for Echo’s reply…", "正在等 Echo 回信…");
  } else if (note.status === "answered" && note.reply === relay.text) {
    box.dataset.state = "verified";
    label.textContent = t("Matched! Echo returned Tally’s exact count.", "对上了！Echo 原样回传了 Tally 的计数。");
  } else {
    box.dataset.state = "unconfirmed";
    label.textContent = t("No match confirmed. Check Echo’s note below.", "尚未核对成功，请查看下方 Echo 的回信。");
  }
  if (focused) label.focus({ preventScroll: true });
}

async function sendRelay(shown) {
  const relay = relayDraft();
  if (
    !mailboxOpen ||
    !dialog.open ||
    !relay ||
    relay.to !== shown.to ||
    relay.from !== shown.from ||
    relay.used.some((value, i) => value !== shown.used[i]) ||
    relay.text !== $("#relay-text")?.textContent
  )
    return;
  const note = { id: relay.to, name: "Echo", text: relay.text, status: "sending", relay };
  active = true;
  addBatch([note]);
  posts();
  try {
    await deliverNotes([note], note.text);
  } catch {
    note.status = "unconfirmed";
  } finally {
    active = false;
    posts();
  }
}

const planLabel = (key) =>
  ({
    conflict: t("Conflict", "有冲突"),
    unknown: t("Unsure", "不确定"),
    unclear: t("Unclear", "需看原文"),
    pending: t("No reply yet", "未收到回复"),
    aligned: t("Aligned", "一致"),
  })[key];

function showPlan(summary) {
  const panel = $("#plan-results");
  panel.hidden = !summary;
  if (!summary) return;
  $("#plan-subject").textContent = latestBatch[0].text;
  const list = $("#positions");
  list.replaceChildren();
  for (const key of ["conflict", "unknown", "unclear", "pending", "aligned"]) {
    const group = summary[key];
    if (!group.length) continue;
    const row = document.createElement("div");
    row.className = "position " + key;
    const tag = document.createElement("strong");
    tag.textContent = planLabel(key) + " · " + group.length;
    const members = document.createElement("span");
    members.textContent = group.map((n) => n.name).join(zh ? "、" : ", ");
    row.append(tag, members);
    list.append(row);
  }
}

function updateBatch() {
  const box = $("#mail-batch");
  box.hidden = latestBatch.length < 2;
  if (box.hidden) return;
  const { total, answered, checking, pending, attention } = receiptSummary(latestBatch);
  const summary = latestBatch[0].plan ? planSummary(latestBatch) : null;
  $("#batch-title").textContent = summary ? t("Plan check", "计划核对") : t("Latest note", "最新纸条");
  showPlan(summary);
  box.classList.toggle("complete", summary ? summary.aligned.length === total : answered === total);
  box.classList.toggle("needs-review", !!summary && summary.aligned.length < total);
  const label = $("#batch-progress");
  label.textContent = zh ? `已回复 ${answered} / ${total}` : `${answered} of ${total} replied`;
  const track = $("#batch-track");
  track.innerHTML = Array.from({ length: total }, (_, index) =>
    index < answered ? '<i class="filled"></i>' : "<i></i>",
  ).join("");
  const counts = [
    checking && t(checking + " in progress", checking + " 份处理中"),
    pending.length && t(pending.length + " pending", pending.length + " 份待查"),
    attention && t(attention + " to review", attention + " 份需核对"),
  ].filter(Boolean);
  $("#batch-info").textContent = counts.join(" · ");
  const button = $("#check-pending");
  const hadFocus = document.activeElement === button;
  button.disabled = linkExpired;
  button.hidden = !pending.length;
  button.textContent = teamQueue()?.order.length
    ? t("Check notes (" + pending.length + ")", "查收纸条（" + pending.length + "）")
    : t("Check pending (" + pending.length + ")", "一键查收（" + pending.length + "）");
  $("#batch-tip").hidden = linkExpired || !pending.length;
  if (button.hidden && hadFocus) label.focus({ preventScroll: true });
}

function mailStatus(n) {
  if (n.checking) return n.manual ? t("Awaiting reply", "等待回信") : t("Checking…", "查收中…");
  if (n.plan && n.status === "answered") return planLabel(stance(n));
  return state(n.status);
}

function mailHint(n) {
  if (n.reply || n.error) return n.reply || n.error;
  if (n.manual || n.checking) return "";
  if (n.status === "observed")
    return t("The question appeared in the thread. No reply confirmed yet.", "提问已进入对话，回复待确认。");
  if (n.status === "unconfirmed" && canCheck(n))
    return t("No reply confirmed yet.", "尚未确认回复。");
  if (practice && n.status === "blocked")
    return t("Not sent to this worker. No reply to wait for.", "未发给这位助手，无需等它回信。");
  if (practice && n.status === "unconfirmed")
    return t("No receipt. Don’t resend this note.", "没有拿到回执，请勿重复发送。");
  if (["blocked", "failed", "unconfirmed"].includes(n.status))
    return t("Check the original session before sending again.", "请先核对原会话，避免重复发送。");
  return "";
}

function teamQueue() {
  if (liveOnly && secret && !practice && teams.length)
    return roundtable.followupQueue?.(teams.map((team) => roundCount(team) ? pinViews.get(team)?.counts : null));
}

function updateMailboxBadge() {
  const count = teamQueue()?.actionable || 0;
  const hint = count ? t(" · " + count + (count === 1 ? " team needs attention" : " teams need attention"),
    " · " + count + " 组待跟进") : "";
  for (const button of [$("#mail"), $("#farm-mail")]) {
    const label = button.id === "mail" ? t("Mailbox", "信箱") : t("Open the farm mailbox", "打开农场信箱");
    button.title = label + hint;
    button.setAttribute("aria-label", button.title);
    if (count) button.dataset.followups = count > 99 ? "99+" : String(count);
    else delete button.dataset.followups;
  }
}

function openFromMailbox(team) {
  mailboxOpen = false;
  discuss(team, { fromMailbox: true });
  const back = document.createElement("button");
  back.id = "follow-back";
  back.type = "button";
  back.className = "quiet";
  $("#paper > .row").prepend(back);
  key("#follow-back", "back", t("Back to mailbox", "返回信箱"));
  back.onclick = () => {
    if (back.isConnected && dialog.open && !$("#paper dialog[open]")) mailbox(team);
  };
}

// A single view over the current tab's teams. The collapsed summary contains
// counts only. No note, receipt or member data is moved into the personal inbox.
function mountFollowups(returnTo) {
  if (!teamQueue()?.order.length) {
    if (returnTo) $("#close").focus();
    return;
  }
  const box = document.createElement("details");
  box.id = "team-followups";
  const summary = document.createElement("summary");
  const list = document.createElement("div");
  box.append(summary, list);
  $("#mail-batch").before(box);
  const buttons = new Map();
  function refresh(target) {
    if (!box.isConnected || !mailboxOpen || !dialog.open) return;
    const { order, totals } = teamQueue() ?? { order: [] };
    const focused = target || [...buttons].find(([, button]) => button === document.activeElement)?.[0];
    const wasInside = focused || summary === document.activeElement;
    list.replaceChildren();
    buttons.clear();
    box.hidden = !order.length;
    if (box.hidden) {
      summary.replaceChildren();
      box.open = false;
      if (wasInside) $("#close").focus();
      return;
    }
    summary.textContent = t("Team follow-ups (" + order.length + ")", "小队跟进（" + order.length + " 组）");
    const status = document.createElement("small");
    status.textContent = openReplyText(totals);
    summary.append(status);
    if (!box.open) return;
    const hint = document.createElement("p");
    hint.className = "note";
    hint.textContent = [
      totals.review && t("Review delivery issues in the original session.", "需核对时，请查看原会话。"),
      totals.check && t("Check pending replies without resending.", "待查时，点「查收回复」即可，无需重发。"),
      totals.wait && t("Checks in progress need no action.", "处理中无需操作。"),
    ].filter(Boolean).join(zh ? "" : " ");
    list.append(hint);
    for (const index of order) {
      const team = teams[index];
      const { counts, hasDraft } = pinViews.get(team);
      const row = document.createElement("div");
      row.className = "follow-row";
      const copy = document.createElement("div");
      const title = document.createElement("strong");
      title.dir = "auto";
      title.textContent = teamName(team);
      const state = document.createElement("small");
      state.textContent = openReplyText(counts) + (hasDraft ? t(" · Draft", " · 草稿") : "");
      if (counts.review || counts.check) state.className = "needs-review";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "follow-open";
      open.textContent = t("Open", "查看");
      open.setAttribute("aria-label", [open.textContent, title.textContent, state.textContent].join(" · "));
      open.onclick = () => {
        if (!open.isConnected || !box.open || !mailboxOpen || !dialog.open || $("#paper dialog[open]")) return;
        if (teams.includes(team)) openFromMailbox(team);
      };
      buttons.set(team, open);
      copy.append(title, state);
      row.append(copy, open);
      list.append(row);
    }
    if (focused) (buttons.get(focused) || summary).focus();
  }
  box.open = !!returnTo;
  box.ontoggle = () => {
    if (box.open !== !!list.childElementCount) refresh();
  };
  refreshFollowups = () => refresh();
  refresh(returnTo);
}

function mailbox(returnTo = null) {
  mailboxOpen = true;
  $("#mail").classList.remove("unread");
  popup(
    t("Mailbox", "信箱"),
    '<p class="note">' +
      (practice
        ? t("Local Python replies · no model calls", "本机 Python 回信 · 未调用模型")
        : secret
          ? teamQueue()?.order.length
            ? t("All pinned teams in this tab, even when filtered. Reloading clears the mailbox.",
                "包含本页筛选隐藏的置顶小队。刷新页面会清空信箱。")
            : t("Only notes from this tab. Reloading clears this view.", "只显示本页的纸条，刷新后清空。")
          : t("Demo notes · scripted replies", "演示纸条 · 预设回复")) +
      "</p>" +
      (!secret
        ? '<div class="mail-links"><button class="tourlink" id="mail-local">' +
          icon("terminal", 17) +
          t("Try offline practice", "在本机练习") +
          '</button><button class="tourlink" id="mail-card">' +
          icon("postcard", 17) +
          t("Make a postcard", "制作明信片") +
          "</button></div>"
        : viewSetup()) +
      '<section id="mail-batch" hidden><div class="batch-title">' +
      icon("mail", 18) +
      '<span id="batch-title"></span>' +
      '<strong id="batch-progress" role="status" tabindex="-1"></strong></div>' +
      '<div id="batch-track" aria-hidden="true"></div><small id="batch-info"></small>' +
      '<div id="plan-results" hidden><p id="plan-subject"></p><div id="positions"></div><small>' +
      t("Self-reported views only. No approval or action follows.", "仅反映各自表态，不代表批准或执行。") +
      "</small></div>" +
      '<button class="secondary" id="check-pending" hidden></button>' +
      '<small id="batch-tip" hidden>' +
      t("Checks original receipts only. Nothing is resent.", "只查原回执，不会重发纸条。") +
      "</small></section>" +
      (practice && !liveOnly
        ? '<section id="practice-relay" hidden><div class="relay-route">' +
          '<canvas id="relay-from" aria-hidden="true"></canvas>Tally' +
          '<span aria-hidden="true">' + icon("mail", 17) + icon("next", 15) + "</span>" +
          'Echo<canvas id="relay-to" aria-hidden="true"></canvas></div>' +
          '<code id="relay-text"></code><p id="relay-status" role="status" tabindex="-1"></p>' +
          '<button class="primary" id="relay-send">' + icon("send", 16) +
          t("Send count to Echo", "把字数发给 Echo") + "</button></section>"
        : "") +
      '<div id="posts"></div>',
  );
  if (practice && !liveOnly) {
    bindViewSetup();
    refreshTeam = updateRelay;
  }
  $("#check-pending").onclick = () => {
    const { pending } = receiptSummary(latestBatch);
    for (const note of pending) recheck(note);
  };
  if (!secret) {
    $("#mail-local").onclick = launchPractice;
    $("#mail-card").onclick = () => makeCard();
  }
  posts();
  mountFollowups(returnTo);
}
function emptyMailbox() {
  if (!liveOnly || practice)
    return '<p class="empty">' + t("No mail yet. Choose a teammate and write a note.", "信箱里还没有信，选位伙伴写张纸条吧。") + "</p>";
  if (teams.some((team) => roundCount(team)))
    return '<p class="empty">' + t("No separate notes. Open a pinned team to read its replies.", "还没有单独的纸条。可从置顶小队查看已有回信。") + "</p>";
  return '<div class="empty"><p>' + t("No notes in this tab.", "本页还没有纸条。") +
    '</p><button type="button" id="mail-saved" class="secondary" hidden>' + icon("talk", 17) +
    t("Open saved chats", "查看已保存的对话") + '</button><p class="inbox-hint">' +
    t("Missing a reply? Check the original session before asking again.", "没找到回信？先核对原会话，避免重复提问。") +
    "</p></div>";
}

function posts() {
  if (!mailboxOpen || !$("#posts")) {
    $("#mail").classList.add("unread");
    return;
  }
  updateBatch();
  updateRelay();
  const focused = document.activeElement?.dataset.wait;
  const beanIndex = secret
    ? -1
    : notes.findIndex((note) => note.id === bridgeId && note.status === "answered");
  $("#posts").innerHTML =
    notes
      .map(
        (n, i) =>
          (i === latestBatch.length
            ? '<h3 class="earlier">' + t("Earlier notes", "更早的纸条") + "</h3>"
            : "") +
          '<div class="post"><div class="row"><strong>' +
          esc(n.name) +
          "</strong><span>" +
          mailStatus(n) +
          '</span></div><p class="note">' +
          esc(n.text) +
          "</p><p>" +
          esc(mailHint(n)) +
          "</p>" +
          (i === beanIndex
            ? '<button class="tourlink" id="bridge-mail">' + icon("mail", 16) + bridgeAction() + "</button>"
            : "") +
          (!linkExpired && n.manual && n.receipt && n.status !== "answered"
            ? '<p class="manual-note">' +
              icon("terminal", 16) +
              (n.status === "failed"
                ? t("Skipped or interrupted. No reply received.", "已跳过或中断，未收到回复。")
                : t(
                    "Confirm your reply in the terminal running join. You can check this note again later.",
                    "在运行 join 的终端中回复并确认。也可以稍后查收这张纸条。",
                  )) +
              "</p>"
            : "") +
          (canCheck(n)
            ? '<button class="quiet" data-wait="' + i + '">' + t("Check reply", "查收回复") + "</button>"
            : "") +
          "</div>",
      )
      .join("") || emptyMailbox();
  const saved = $("#mail-saved");
  if (saved) {
    inbox?.render();
    saved.onclick = () => {
      if (!saved.isConnected || saved.hidden || !mailboxOpen || !dialog.open || $("#paper dialog[open]")) return;
      if (!inbox?.openSaved?.()) return;
      mailboxOpen = false;
      $("#close").focus();
    };
  }
  if ($("#bridge-mail")) $("#bridge-mail").onclick = showBridge;
  $("#posts")
    .querySelectorAll("button[data-wait]")
    .forEach((b) => {
      const note = notes[+b.dataset.wait];
      b.disabled = linkExpired;
      b.onclick = () => recheck(note);
    });
  if (focused !== undefined) {
    const target =
      $(`button[data-wait="${focused}"]`) || (latestBatch.length > 1 ? $("#batch-progress") : $("#close"));
    target.focus({ preventScroll: true });
  }
}
// Only a direct user action can request the longer Codex receipt window.
function recheck(note, notify, isOpen) {
  return check(note, notify, isOpen, true);
}

async function check(n, notify = posts, isOpen = () => mailboxOpen, historical = false, panel = null) {
  if (linkExpired || !canCheck(n)) return;
  n.checking = true;
  notify();
  // Only an uninterrupted view of the sending panel may continue its original wait.
  // Reopening the same team creates a new panel. Explicit checks never opt in.
  const stop = () => { panel = null; };
  if (panel && !n.manual && !document.hidden) document.addEventListener("visibilitychange", stop, { once: true });
  else panel = null;
  try {
    // Give manual participants time to type. Recheck the same receipt, never the send.
    for (let i = 0; i < 8 && !linkExpired; i++) {
      const body = { id: n.id, receipt: n.receipt };
      if (historical && receiptHistory && /^[a-f0-9]{16}$/.test(n.receipt)) body.historical = true;
      const start = performance.now();
      const result = await request("wait", body);
      Object.assign(n, readReply(n, result));
      if (i === 0 && panel?.isConnected && !linkExpired && !offline && !document.hidden &&
          isOpen() && !panel.querySelector("dialog[open]") &&
          receiptTools.canExtendWait?.(n, result, performance.now() - start)) continue;
      if (!n.manual || !isOpen() || n.status !== "unconfirmed") break;
    }
    if (n.reply) chime();
  } catch {
    if (n.status !== "answered") Object.assign(n, readReply(n, null));
  } finally {
    document.removeEventListener("visibilitychange", stop);
    n.checking = false;
    notify();
  }
}

// Discussions and individual notes use the same team preflight and receipt checks.
async function deliverNotes(group, text, team, notify, isOpen, panel) {
  const ids = group.map((n) => n.id);
  const localPractice = practice && !liveOnly;
  for (const n of group) n.manual = get(n.id)?.manual === true;
  const result = await request("send", { text, ids, team: team?.members });
  for (const n of group) {
    if (localPractice) Object.assign(n, practiceTicket(result, n.id, n.relay?.used));
    else {
      const tickets = result.filter((r) => r.id === n.id);
      Object.assign(n, tickets.length === 1 ? tickets[0] : { status: "unconfirmed" });
    }
    if (["queued", "submitted"].includes(n.status)) check(n, notify, isOpen, false, panel);
  }
}
function heldNoteStatus() {
  let bar = $("#held-note");
  if (!heldNote?.pending || practice) {
    bar?.remove();
    return;
  }
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "held-note";
    bar.innerHTML = '<span role="status"></span><button type="button" id="discard-note"></button>';
    ($("#pick-actions") || $("#people")).before(bar);
    bar.lastChild.onclick = () => {
      if (dialog.open || !bar.isConnected) return;
      heldNote.discard();
      render();
      search.focus();
    };
  }
  if (linkExpired && heldNote.peek && !$("#view-held")) {
    const view = document.createElement("button");
    view.id = "view-held";
    view.type = "button";
    view.setAttribute("aria-haspopup", "dialog");
    bar.lastChild.before(view);
    view.onclick = () => {
      if (!view.isConnected || dialog.open || !heldNote.pending) return;
      popup(t("Saved text", "暂存正文"),
        '<textarea id="held-text" readonly rows="5" autocomplete="off" aria-label="' +
        t("Saved text", "暂存正文") + '"></textarea>');
      $("#held-text").value = heldNote.peek();
      $("#held-text").focus();
    };
  }
  if ($("#view-held")) $("#view-held").textContent = t("View text", "查看正文");
  const message = linkExpired
    ? t("Draft in this tab", "本页暂存")
    : multi
      ? t("Draft in this tab · pick recipients to restore", "正文暂存于本页，选人后可恢复")
      : t("Draft in this tab · use multi-select to restore", "正文暂存于本页，多选后可恢复");
  if (bar.firstChild.textContent !== message) bar.firstChild.textContent = message;
  bar.lastChild.textContent = t("Discard", "丢弃");
}

function compose(team = null) {
  if (team && !availableTeam(team)) return;
  if (vacant() || offline) return refreshNow();
  if (!writable) return help();
  if (!team && !selected && !multi && !practice) return selectMany();
  if (practice && !selected && agents.length !== 2)
    return toast(t("Waiting for both workers", "等待两位伙伴就绪"));
  const ids = team
    ? team.members.map((m) => m.id)
    : selected
      ? [selected]
      : practice
        ? agents.map((a) => a.id)
        : [...picks];
  if (ids.some((id) => !can(get(id))))
    return toast(t("A recipient is unavailable. Check your selection.", "有成员不可用，请重新选择。"));
  const onlyManual = ids.length > 0 && ids.every((id) => get(id).manual);
  const filtered = secret && !practice && !team && (filter || codexOnly || activeCodex);
  // A poll may clear the detail view while its note is still open.
  const direct = secret && !practice && !team && selected ? get(selected) : null;
  const draftPicks = secret && !practice && !team && multi && !selected
    ? reviewPicks(ids, agents, rosterResults().curr)
    : null;
  const outside = draftPicks?.filter((row) => row.outside).length || 0;
  const needsReload = (draftPicks && typeof teamTools.sameDraftPicks !== "function") ||
    (direct && typeof teamTools.detailMember !== "function");
  const recovery = (draftPicks || direct) && !needsReload && heldNote;
  let invalidated = false;
  const recipient = (id) => {
    const name = get(id).name;
    if (!secret || practice) return name;
    const prefix = id.slice(0, 8);
    const conflict = ids.some((other) => other !== id && other.startsWith(prefix));
    return [name, get(id).manual && provider(get(id)), conflict ? id : prefix].filter(Boolean).join(" · ");
  };
  popup(
    t("Send a note", "写张纸条"),
    (team
      ? '<p class="team-heading">' +
        icon("pin", 16) +
        esc(teamName(team)) +
        '</p><p class="team-error" id="team-block" role="status"></p>'
      : "") +
      (draftPicks ? '<div class="recipients" id="draft-recipients" tabindex="0">' : '<div class="recipients">') +
      ids.map((id, i) => {
        if (draftPicks) {
          const member = draftPicks[i];
          const hidden = member.outside
            ? '<small class="filtered-label">' + t("Hidden by search", "不在搜索结果中") + "</small>"
            : "";
          const label = member.unresolved
            ? t("Check this ID", "请核对编号")
            : esc(member.name) + " · " + esc(provider(member) || t("CLI worker", "本机助手"));
          return '<span class="tag"><bdi>' + label + "</bdi>" + hidden + "<code>" + esc(id) + "</code></span>";
        }
        const seat = team && activeCodex ? "#" + (i + 1) + " " : "";
        return '<span class="tag">' + seat + esc(recipient(id)) + "</span>";
      }).join("") +
      "</div>" +
      (!practice && ids.length > 1
        ? '<label class="plan-toggle"><input type="checkbox" id="plan-toggle">' +
          t("Check a plan for conflicts", "核对计划有没有冲突") +
          "</label>"
        : "") +
      (filtered || draftPicks || direct ? '<p id="scope-block" class="team-error" role="status" hidden></p>' : "") +
      (recovery
        ? '<button type="button" id="reselect-picks" class="draft-action" hidden>' +
          t("Keep text and choose again", "保留正文，重新选人") + '</button>'
        : "") +
      (recovery && draftPicks
        ? '<button type="button" id="restore-note" class="draft-action" aria-describedby="draft-recipients" hidden>' +
          t("Restore draft text", "恢复正文") + "</button>"
        : "") +
      '<label id="note-label" for="note">' +
      t("Message", "内容") +
      '</label><textarea id="note" rows="2" autocomplete="off" aria-describedby="note-error" placeholder="' +
      t("What’s blocking release?", "发布还差什么？") +
      '"></textarea><p id="note-error" role="status"></p>' +
      '<div id="plan-preview" hidden><p id="plan-help" class="note"></p>' +
      '<details><summary id="plan-size"></summary><p id="plan-text"></p></details>' +
      '<p id="plan-error" role="alert"></p></div><p class="note">' +
      (practice
        ? practiceTip()
        : onlyManual
          ? t(
              "Reply by hand in the terminal running join. Replies are saved on this computer. Avoid secrets.",
              "请在运行 join 的终端中手动回复。回复会保存在本机，请勿发送密钥。",
            )
          : secret
            ? t(
                "Real agents may run tools or use paid quota. No secrets. Delivery can be partial.",
                "真实会话可能调用工具或消耗额度。请勿发送密钥。可能只有部分成员收到。",
              )
            : t("Simulation only. Each teammate has a sample update.", "仅模拟投递，伙伴会给出示例进度。")) +
      "</p>" +
      (outside ? '<p class="team-scope" id="pick-scope">' +
        t(ids.length + " selected", "已选 " + ids.length + " 位") + " · " + outsideSearch(outside) + "</p>" : "") +
      '<div class="row actions"><button class="secondary" id="preset">' +
      t("Ask for status", "填入进度问题") +
      '</button><button class="primary" id="go">' +
      icon("send") +
      t("Send", "发送") +
      "</button></div>",
  );
  const input = $("#note");
  const toggle = $("#plan-toggle");
  const outgoing = () => (toggle?.checked ? planMessage(input.value, zh) : input.value.trim());
  function refreshDraft() {
    if (linkExpired) {
      $("#go").disabled = true;
      $("#go").setAttribute("aria-describedby", "panel-expired");
      $("#preset").hidden = true;
      if (toggle) toggle.disabled = true;
      for (const id of ["#reselect-picks", "#restore-note", "#scope-block", "#team-block"]) {
        const control = $(id);
        if (control) control.hidden = true;
      }
      return;
    }
    // Native maxlength drops pasted text and counts UTF-16 units. Keep the full
    // draft and check the outgoing Unicode code points, just like the workers.
    const plan = toggle?.checked === true;
    const text = outgoing();
    let length = 0;
    for (const _ of text) length++;
    let error = "";
    if (length > 500) {
      error = plan
        ? t("Shorten the plan to fit 500 characters with instructions.", "请缩短计划，含提示语最多 500 个字符。")
        : t("This note has " + length + " characters. Shorten it to 500 or fewer.",
            "纸条有 " + length + " 个字符，请缩短到 500 个以内。");
    } else if ((plan || (!demo && !practice)) && /^[!/]/.test(input.value.trim())) {
      error = t("Start with plain text. A leading / or ! is not allowed.", "请用普通文字开头，首字符不能是 / 或 !。");
    } else if (/[\p{C}\p{Z}]/u.test(text.replaceAll(" ", ""))) {
      error = t("Use one line of plain text. Remove line breaks, tabs and invisible characters.",
                "请用单行普通文字，移除换行、制表符和不可见字符。");
    }
    let valid = !error && (!plan || !!input.value.trim());
    input.setAttribute("aria-invalid", String(!!error));
    input.setAttribute("aria-describedby", plan ? "plan-error" : "note-error");
    const noteError = $("#note-error");
    const noteMessage = plan ? "" : error;
    if (noteError.textContent !== noteMessage) noteError.textContent = noteMessage;
    if (plan) {
      $("#plan-text").textContent = text;
      $("#plan-size").textContent = t("Preview full note", "预览完整纸条") + " · " + length + "/500";
      if ($("#plan-error").textContent !== error) $("#plan-error").textContent = error;
    }
    if (filtered || draftPicks || direct) {
      // Never re-enable an invalidated draft when an ID reappears in a later scan.
      if (draftPicks && (needsReload || !multi || !writable || offline || !teamTools.sameDraftPicks(draftPicks, picks, agents)))
        invalidated = true;
      // Only an identity change breaks a direct draft permanently. A temporary
      // outage or busy status can recover with the same unique recipient.
      if (direct && (needsReload || !teamTools.detailMember(direct, agents))) invalidated = true;
      const rows = filtered ? matching() : [];
      const changed = invalidated || (direct && !can(get(direct.id))) ||
        (filtered && ids.some((id) => !rows.some((a) => a.id === id && can(a))));
      const warning = $("#scope-block");
      warning.hidden = !changed;
      if (recovery) {
        $("#reselect-picks").hidden = !invalidated || heldNote.pending || !input.value.trim();
        if (draftPicks) $("#restore-note").hidden = changed || !heldNote.pending || input.value !== "";
        if (heldNote.pending && !input.value.trim()) valid = false;
      }
      let message = "";
      if (needsReload)
        message = t(
          "Recipient checks need an update. Save your draft and discussions before reloading the page.",
          "收件人核对功能需要更新。请先保存草稿和讨论，再刷新页面。",
        );
      else if (direct && invalidated && recovery && !heldNote.pending)
        message = t(
          "Can’t confirm the original recipient. Nothing sent. You can keep the text until you reload.",
          "无法确认原收件人，未发送。可在本页保留正文，刷新后清空。",
        );
      else if (invalidated && recovery && !heldNote.pending)
        message = t(
          "Recipients changed. Nothing sent. You can keep just the text in this tab until you reload.",
          "收件人已变化，未发送。可在本页只保留正文，刷新后清空。",
        );
      else if (invalidated && heldNote?.pending)
        message = t(
          "Recipients changed. Another draft is already held. Copy any new text before closing.",
          "收件人已变化。本页已暂存另一份正文，请先复制新内容再关闭。",
        );
      else if (invalidated)
        message = t(
          "Recipients changed. Nothing sent. Copy your draft before closing and choosing again.",
          "收件人已变化，未发送。请先复制草稿，再关闭窗口重新选人。",
        );
      else if (changed)
        message = t(
          "A recipient left this view or is unavailable. Nothing sent.",
          "收件人已离开筛选范围或暂不可用，未发送。",
        );
      if (warning.textContent !== message) warning.textContent = message;
      if (changed) valid = false;
      if (draftPicks) {
        if (outside) $("#pick-scope").hidden = changed;
        const description = changed ? "scope-block " : outside ? "pick-scope " : "";
        $("#go").setAttribute("aria-describedby", description + "draft-recipients");
      }
    }
    $("#go").disabled = !valid || (liveOnly && (offline || !writable)) || !!(team && !availableTeam(team));
  }
  if (toggle) {
    let draft = "";
    const placeholder = input.placeholder;
    toggle.onchange = () => {
      const on = toggle.checked;
      if (demo) {
        if (on) draft = input.value;
        input.value = on ? samplePlan(zh, farm) : draft;
        input.readOnly = on;
      }
      input.placeholder = on ? t("Release Friday after testing", "测试通过后周五发布") : placeholder;
      $("#note-label").textContent = on ? t("Proposed plan", "待核对的计划") : t("Message", "内容");
      $("#plan-preview").hidden = !on;
      $("#plan-help").textContent = demo
        ? t(
            "Fixed example with scripted replies. Your draft is kept.",
            "固定示例和预设回复，关闭核对可恢复草稿。",
          )
        : t(
            "Each person gets the same plan and a request for a position and a reason. Replies stay separate.",
            "每人会收到同一份计划和提示语，需说明立场和依据。回复彼此不可见。",
          );
      $("#preset").hidden = on;
      refreshDraft();
      if (on && !demo) input.focus();
    };
  }
  input.oninput = refreshDraft;
  if (recovery) {
    const current = () => !linkExpired && dialog.open && input.isConnected && $("#note") === input;
    $("#reselect-picks").onclick = () => {
      if (!current() || !invalidated || !heldNote.keep(input.value)) return;
      // Start a new selection. Never transfer IDs or the plan instructions.
      picks.clear();
      multi = true;
      selected = null;
      page = 0;
      search.value = "";
      dialog.close();
      $("#paper").replaceChildren();
      refreshTeam = null;
      render();
      search.focus();
    };
    if (draftPicks) $("#restore-note").onclick = () => {
      if (!current()) return;
      refreshDraft();
      if ($("#restore-note").hidden) return;
      const saved = heldNote.take(input.value);
      if (saved === null) return;
      input.value = saved;
      render();
      refreshDraft();
      input.focus();
    };
  }
  if (liveOnly || filtered || draftPicks || direct) {
    refreshTeam = refreshDraft;
    refreshDraft();
  }
  if (team) {
    refreshTeam = withTeamScope(team, "note-scope", $("#go"), () => {
      const ready = availableTeam(team);
      refreshDraft();
      $("#team-block").textContent = ready
        ? ""
        : t(
            "Team unavailable. Nothing sent. Review all members before sending.",
            "小队状态已变化，尚未发送。请重新核对全部成员。",
          );
    });
    refreshTeam();
  }
  if (practice) {
    input.value = t("Hello, village! 🌱", "村里的小伙伴们好🌱");
    $("#preset").hidden = true;
    if (practiceOnly) refreshTeam = refreshDraft;
  }
  input.focus();
  if (practice) input.select();
  $("#preset").onclick = () => {
    input.value = t(
      "What’s your latest update? Reply from context only. No tools or changes.",
      "请仅根据已有信息回复最新进度，不调用工具或修改任何内容。",
    );
    refreshDraft();
    input.focus();
  };
  $("#go").onclick = async () => {
    if (linkExpired || !dialog.open || !input.isConnected || $("#note") !== input) return;
    if (team && !availableTeam(team)) {
      refreshTeam();
      return;
    }
    refreshDraft();
    if ($("#go").disabled) return;
    const text = outgoing();
    const plan = toggle?.checked === true;
    if (!text || active) {
      input.focus();
      return;
    }
    if (ids.some((id) => !can(get(id)))) {
      dialog.close();
      toast(t("Availability changed", "成员状态已变化"));
      return;
    }
    active = true;
    const group = ids.map((id) => ({
      id,
      name:
        team || ids.some((other) => other !== id && get(other).name === get(id).name)
          ? recipient(id)
          : get(id).name,
      manual: get(id).manual === true,
      text: plan ? input.value.trim() : text,
      plan,
      status: "sending",
    }));
    addBatch(group);
    multi = false;
    picks.clear();
    render();
    mailbox();
    try {
      if (!secret) {
        await new Promise((r) => setTimeout(r, 650));
        for (const n of group) {
          n.status = "answered";
          n.reply = plan ? samplePosition(n.id, zh, bridgeColor) : get(n.id).answer;
        }
        chime();
      } else {
        await deliverNotes(group, text, team);
      }
    } catch (e) {
      for (const n of group) {
        n.status = "unconfirmed";
        n.error = e.message;
      }
    } finally {
      active = false;
      if (bridgeButton) bridgeButton.disabled = false;
      posts();
    }
  };
}
async function request(route, data = {}, signal) {
  if (!credential || linkExpired) throw Error("Missing local link");
  const r = await fetch("/api/" + route, {
    method: "POST",
    signal,
    headers: { Authorization: "Bearer " + credential, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (localOnly && r.status === 403 && route === "roster") {
    // A restarted server can reject an old tab. Stop all future requests from
    // this page without throwing away its local drafts or completed replies.
    linkExpired = true;
    try {
      if (sessionStorage.getItem("village") === credential) sessionStorage.removeItem("village");
    } catch {
      // Storage can be unavailable in private browsing.
    }
    credential = null;
    throw Error("Local link expired");
  }
  if (route === "send" && data.team && r.status === 400 && (await r.json()).code === "team_rejected") {
    const error = t(
      "Team check failed. Nothing sent. Review the pinned members.",
      "小队核对未通过，未发送。请检查置顶成员。",
    );
    return data.ids.map((id) => ({ id, status: "blocked", error }));
  }
  if (!r.ok) throw Error(t("Check the session before retrying.", "重试前请核对原会话。"));
  return r.json();
}
async function refreshNow() {
  if (refreshing || linkExpired) return;
  await poll();
  if (!offline)
    toast(t("Refreshed · " + agents.length + " found", "已刷新 · 发现 " + agents.length + " 个成员"));
}
async function poll() {
  if (refreshing || linkExpired) return;
  clearTimeout(pollTimer);
  refreshing = true;
  if (vacant() || offline) render();
  if ($("#refresh-now")) $("#refresh-now").disabled = true;
  // Leave room for three sequential 20s terminal probes. Bound only the
  // roster read (including the response body), never a send or receipt wait.
  const scan = new AbortController();
  const deadline = setTimeout(() => scan.abort(), 65_000);
  try {
    const result = await request("roster", {}, scan.signal);
    receiptHistory = result.receiptHistory === true;
    practice = result.practice === true;
    checks = result.checks || {};
    windows = result.windows === true;
    // Keep this tab's view-only selection during a refresh. A fresh registration wins.
    if (checks.codex?.recentState === "loading" && !practice) {
      const fresh = new Set(result.agents.map((a) => a.id));
      result.agents.push(...agents.filter((a) => a.recent && !fresh.has(a.id)));
    }
    agents = result.agents.map((a) =>
      a.manual === true && a.status === "busy" ? { ...a, status: "waiting" } : a,
    );
    writable = result.writable;
    offline = false;
    if (!checks.codex?.recentState || practice) workingCodex = activeCodex = codexOnly = false;
    // Keep a live watch at zero until the user clears it or a matching task starts.
    if (practice && !shown().some((a) => matchesStatus(a, filter))) filter = "";
    if (!agents.length && !searchingById()) search.value = "";
    if (multi && (!agents.length || [...picks].some((id) => !canPick(get(id))))) {
      picks.clear();
      multi = false;
      if (!dialog.open || !$("#draft-recipients"))
        toast(t("Availability changed. Select the team again.", "成员状态已变化，请重新选择。"));
    }
    trimPicks();
    receivedRoster = true;
    inbox?.update(result.inbox === true, result.inboxRecheck === true);
  } catch {
    offline = true;
    inbox?.update(false);
    if (liveOnly) writable = false;
  } finally {
    clearTimeout(deadline);
    refreshing = false;
  }
  if (linkExpired && !receivedRoster) return showExpiredLink();
  render();
  if (dialog.open) refreshTeam?.();
  if ($("#check-panel")) {
    $("#check-panel").innerHTML = connectionList();
    $("#refresh-now").disabled = linkExpired;
  }
  if (linkExpired) {
    if (dialog.open) markExpiredPanel();
    return;
  }
  // A roster poll can catch the practice pair just before both replies arrive.
  // Refresh availability promptly without resending or polling the receipts.
  const pairBusy =
    practice && !liveOnly && !offline && latestBatch.length === 2 && agents.some((a) => a.status === "busy");
  const delay = pairBusy ? 1000 : checks?.codex?.recentState === "loading" ? 2500 : 12000;
  if (!liveOnly || !document.hidden) pollTimer = setTimeout(poll, delay);
}
if (liveOnly && secret) {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimeout(pollTimer);
    else poll();
  });
}
const inbox = liveOnly && secret ? mountInbox({
  t, request, popup, icon, state,
  showSaved: (available) => {
    const saved = $("#mail-saved");
    if (saved) saved.hidden = !available;
  },
  live: () => writable && !offline && !practice && !linkExpired,
  roster: () => agents,
  visible: () => rosterResults().curr,
  canCompose: () => !multi && !heldNote?.pending,
  composeTo: ({ id, provider, name }) => {
    const member = get(id);
    if (multi || dialog.open || heldNote?.pending || !can(member) ||
        member.provider !== provider || member.name !== name ||
        agents.filter((a) => a.id === id).length !== 1 || !rosterResults().curr.includes(member)) return;
    choose(id);
    if (selected === id && selectedMember() === member) compose();
  },
}) : null;
$("#mode").onclick = $("#help").onclick = help;
$("#start-pair")?.addEventListener("click", () => {
  if (!dialog.open && canStartPair()) help()?.openPair();
});
$("#add-mailboxes")?.addEventListener("click", openMailboxInvite);
$("#farm-mail").onclick = $("#mail").onclick = () => mailbox();
$("#multi").onclick = selectMany;
$("#review-picks")?.addEventListener("click", openPicks);
$("#pin-team").onclick = saveSelection;
$("#compose").onclick = () => hasPausedPicks() ? saveSelection() : compose();
search.oninput = () => {
  if (selected) return;
  $("#hidden-discussions")?.removeAttribute("open");
  $("#people").scrollTop = 0;
  people();
  renderPens();
};
$("#expand").onclick = () => {
  document.body.classList.toggle("wide");
  header();
};
$("#sound").onclick = () => {
  audio = !audio;
  header();
  chime();
};
$("#lang").onclick = () => {
  zh = !zh;
  if (demo && discussionTarget?.(location.hash))
    history.replaceState(null, "", zh ? "#discuss/zh" : "#discuss/en");
  else if (demo && villageRoute.test(location.hash))
    history.replaceState(null, "", zh ? "#village/zh" : "#village/en");
  try {
    localStorage.setItem("language", zh ? "zh" : "en");
  } catch {
    // The language change still applies in this tab.
  }
  if (demo) agents = demoVillagers(zh, bridgeColor);
  render();
};
dialog.onclose = () => {
  if (dialog.open) return;
  $("#pen-add-panel")?.remove();
  $("#held-text")?.remove();
  $("#codex-requests")?.replaceChildren();
  $("#picked-members")?.remove();
  $("#pick-reason")?.remove();
  $("#live-joins")?.replaceChildren();
  $("#team-start")?.remove();
  $("#team-followups")?.remove();
  mailboxOpen = false;
  refreshTeam = null;
  refreshFollowups = null;
};
function showExpiredLink() {
  clearInterval(clockTimer);
  clearTimeout(hide);
  scene?.destroy();
  if (practiceOnly) {
    document.documentElement.lang = zh ? "zh-CN" : "en";
    document.title = t("Pipyard · Offline practice", "Pipyard · 离线练习");
    document.body.innerHTML = `
      <section id="practice-expired" role="main" aria-labelledby="practice-return">
        <img src="./mark.svg" width="48" height="48" alt="Pipyard" />
        <h1 id="practice-return">${t("Return to your practice tab", "请回到原来的练习页")}</h1>
        <p>${t(
          "This address can’t open Echo and Tally’s mailboxes. If your terminal shows the original practice link, open it here and keep it private.",
          "当前地址打不开 Echo 和 Tally 的练习信箱。如果终端里有完整的练习链接，也可以在本机打开。请勿分享该链接。",
        )}</p>
        <h2>${t("Closed the original tab?", "原来的标签页已关闭？")}</h2>
        <p>${t(
          "To start with empty mailboxes, run this in the folder containing pipyard.py.",
          "在 pipyard.py 所在目录运行以下命令，使用空信箱开始新练习。",
        )}</p>
        <code>${commandMarkup(practiceCommands.get(commandId))}</code>
      </section>`;
    return;
  }
  document.title = "Pipyard · 本地链接已失效 / Local link expired";
  document.body.innerHTML = `
    <section id="live-expired" style="margin:auto;max-width:30rem;padding:24px">
      <img src="./mark.svg" width="48" height="48" alt="Pipyard" />
      <h2 lang="zh-CN">本地链接已失效</h2>
      <p lang="zh-CN">请从启动器重新打开 Pipyard，或使用终端显示的完整本地链接。</p>
      <h2 lang="en" style="margin-top:20px">Local link expired</h2>
      <p lang="en">Reopen Pipyard from the launcher or use the full local link shown in your terminal.</p>
    </section>`;
}
if (locked) {
  showExpiredLink();
} else {
  clock();
  clockTimer = setInterval(clock, 15000);
  document.addEventListener("keydown", (e) => {
    if (linkExpired && !receivedRoster) return;
    if (!dialog.open && !launch.open && !$("#postcard") && !$("#demo-choice[open]") && e.key === "Escape") {
      document.body.classList.remove("wide");
      multi = false;
      selected = null;
      picks.clear();
      render();
    }
  });
  render();
  if (demo && discussionTarget) {
    window.addEventListener("popstate", () => $("#demo-choice[open]")?.close());
    window.addEventListener("hashchange", (event) => {
      if (event.newURL !== location.href) return;
      $("#demo-choice[open]")?.close();
      visitDemoLink(location.hash, event.oldURL);
    });
  }
  if (secret) {
    launch.remove();
    poll();
  } else if (sharedScene) openSceneLink(sharedScene);
  else if (discussionLang) discuss(starter);
}
