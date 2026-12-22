import { mountScene, drawPortrait } from "./scene.js";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const icons = {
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
let zh = (localStorage.getItem("language") || navigator.language).startsWith("zh");
const t = (en, cn) => (zh ? cn : en);
const sample = [
  [
    "Miso",
    "claude",
    "busy",
    "Map editor",
    "开发地图编辑器",
    "The editor works. I’m testing the save button.",
    "编辑器已能使用，正在测试保存按钮。",
  ],
  [
    "Pico",
    "codex",
    "idle",
    "Reviewing pull requests",
    "审核拉取请求",
    "Both reviews are in. I’m ready for the next patch.",
    "两份审查都完成了，随时可以看新补丁。",
  ],
  [
    "Bean",
    "codex",
    "waiting",
    "Needs a color choice",
    "等待配色选择",
    "Should the bridge be coral or mint?",
    "小桥选珊瑚色还是薄荷绿？",
  ],
  [
    "Nori",
    "claude",
    "busy",
    "Field guide",
    "编写村庄指南",
    "I have two more shortcuts to document.",
    "还差两个快捷键说明。",
  ],
  [
    "Taro",
    "worker",
    "idle",
    "Checking translations",
    "检查翻译",
    "Chinese and English labels fit the new layout.",
    "中英文标签都能适配新布局。",
  ],
  [
    "Peach",
    "claude",
    "waiting",
    "Launch date",
    "等待发布日期",
    "I need a launch date to finish the release notes.",
    "我需要发布日期来完成更新说明。",
  ],
  [
    "Fig",
    "codex",
    "busy",
    "Testing the mailbox",
    "测试信箱",
    "One delivery test is still running.",
    "还有一个投递测试在跑。",
  ],
  [
    "Yuzu",
    "claude",
    "idle",
    "New sprites",
    "绘制角色",
    "The little frogs are ready for the pond.",
    "小青蛙们准备好下水了。",
  ],
];
const demo = () =>
  sample.map(([name, provider, status, en, cn, a, b], i) => ({
    name,
    provider,
    status,
    task: t(en, cn),
    answer: t(a, b),
    id: "sample-" + i,
    canSend: true,
    via: ["iTerm2", "Codex CLI", "Codex CLI", "tmux", "Gemini CLI", "Terminal", "Codex CLI", "iTerm2"][i],
  }));
const localHost = location.hostname === "127.0.0.1";
const secret = localHost
  ? location.hash.match(/^#local=([\w-]{43})$/)?.[1] || sessionStorage.getItem("village")
  : null;
if (secret) {
  sessionStorage.setItem("village", secret);
  history.replaceState(null, "", location.pathname);
}
let practice = false,
  agents = secret ? [] : demo(),
  writable = !secret,
  selected = null,
  filter = "",
  multi = false,
  page = 0,
  audio = false,
  offline = false,
  active = false;
const picks = new Set(),
  notes = [];
const scene = mountScene($("#scene"), (id, event) => choose(id, event));
const dialog = $("dialog"),
  search = $("#find input"),
  side = $("aside");
const get = (id) => agents.find((a) => a.id === id);
const state = (k) =>
  ({
    busy: t("Working", "工作中"),
    waiting: t("Needs you", "等你"),
    idle: t("Idle", "空闲"),
    shell: t("Shell", "终端"),
    unknown: t("Linked", "已连接"),
    offline: t("Offline", "离线"),
    answered: t("Replied", "已回复"),
    queued: t("Queued", "已排队"),
    observed: t("Received", "已接收"),
    submitted: t("Submitted", "已提交"),
    blocked: t("Blocked", "已拦截"),
    failed: t("Failed", "失败"),
    unconfirmed: t("Unconfirmed", "未确认"),
    sending: t("Sending…", "发送中…"),
  })[k] || t("Unknown", "未知");
const provider = (a) => ({ claude: "Claude Code", codex: "Codex", worker: a.via })[a.provider];
const status = (a) =>
  '<span class="state ' + esc(a.status) + '"><i class="dot"></i>' + state(a.status) + "</span>";
const can = (a) => a?.canSend && writable && !offline;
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
clock();
setInterval(clock, 15000);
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
function header() {
  $("#roll").hidden = !!secret;
  $("#roll").innerHTML = icon("mail", 16) + t("Try roll call", "全村点名");
  document.documentElement.lang = zh ? "zh-CN" : "en";
  $("#lang").textContent = t("中文", "EN");
  $("#mode").classList.toggle("live", !!secret && !offline);
  $("#mode").innerHTML =
    '<i class="dot"></i>' +
    (offline
      ? t("Disconnected", "连接中断")
      : practice
        ? t("Offline practice", "离线练习")
        : secret
          ? writable
            ? t("Local village", "本机村庄")
            : t("View only", "本机只读")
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
  $("#code").innerHTML = icon("git", 18) + "<span>GitHub</span>";
  $("#code").setAttribute("aria-label", "GitHub");
  $("#heading").textContent = practice
    ? t("Your first delivery", "寄出第一张纸条")
    : multi
      ? t("Pick a team", "选择成员")
      : t("Villagers", "村民");
  search.placeholder = t("Search agents or tasks", "搜索成员或任务");
  search.setAttribute("aria-label", search.placeholder);
  $("#multi").innerHTML = multi ? t("Cancel", "取消") : icon("select", 16) + t("Select", "多选");
  $("#multi").hidden = practice || !writable;
  $("#find").hidden = practice;
}
$("#find").insertAdjacentHTML("afterbegin", icon("search", 17));
function map() {
  const pages = Math.max(1, Math.ceil(agents.length / 24));
  page = Math.min(pages - 1, page);
  scene.update(agents.slice(page * 24, page * 24 + 24), multi ? picks : selected);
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
  bar.replaceChildren();
  for (const s of ["", "busy", "waiting", "idle", "shell", "unknown"]) {
    const n = agents.filter((a) => !s || a.status === s).length;
    if (!n && s) continue;
    const b = document.createElement("button");
    b.className = (filter === s ? "on " : "") + s;
    b.innerHTML = (s ? '<i class="dot"></i>' + state(s) : t("All", "全部")) + " <b>" + n + "</b>";
    b.onclick = () => {
      filter = filter === s ? "" : s;
      selected = null;
      search.value = "";
      document.body.classList.remove("wide");
      render();
    };
    bar.append(b);
  }
  if (bar.children.length < 6)
    bar.insertAdjacentHTML(
      "beforeend",
      '<span class="hint">' +
        (practice
          ? t("Local Python only", "仅运行本机 Python")
          : secret
            ? t("Local sessions", "本机会话")
            : t("Click a villager to meet them", "点击村民打个招呼")) +
        "</span>",
    );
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
function people() {
  const list = $("#people"),
    q = search.value.trim().toLowerCase(),
    curr = agents.filter(
      (a) =>
        (!filter || a.status === filter) &&
        [a.name, a.task, a.id, provider(a), a.via, a.tty].join(" ").toLowerCase().includes(q),
    );
  $("#count").textContent = multi ? picks.size + "/6" : curr.length;
  const old = list.scrollTop;
  list.replaceChildren();
  for (const a of curr) {
    const b = document.createElement("button");
    b.className = "person" + (picks.has(a.id) ? " checked" : "");
    b.disabled = multi && !can(a);
    const info = practice
      ? job(a)
      : secret
        ? [provider(a), a.provider === "claude" ? a.via : a.id.slice(0, 8), a.tty].filter(Boolean).join(" · ")
        : provider(a) + " · " + a.task;
    b.title = a.name + " • " + info;
    b.innerHTML =
      face +
      '<span class="copy"><strong>' +
      esc(a.name) +
      "</strong><small>" +
      esc(info) +
      "</small></span>" +
      (multi ? '<span class="check">' + (picks.has(a.id) ? icon("check", 15) : "") + "</span>" : status(a));
    avatar(b, a);
    b.onclick = (e) => choose(a.id, e);
    b.onpointerenter = () => {
      scene.update(agents.slice(page * 24, page * 24 + 24), a.id);
    };
    b.onpointerleave = () => scene.update(agents.slice(page * 24, page * 24 + 24), multi ? picks : selected);
    list.append(b);
  }
  if (practice && curr.length) {
    list.insertAdjacentHTML(
      "beforeend",
      '<div class="lesson"><strong>' +
        t("One note, two answers", "一张纸条，两份回信") +
        "</strong><p>" +
        t(
          "Choose Try both, edit your note and send it. Check the mailbox for two independent replies.",
          "点击“一起试试”，改写纸条并发送。打开信箱，看看两位伙伴分别怎么回复。",
        ) +
        '</p><p class="note">' +
        practiceTip() +
        "</p></div>",
    );
  }
  if (!curr.length)
    list.innerHTML =
      '<p class="empty">' +
      (offline
        ? t("Connection lost. Restart the local dashboard.", "连接中断，请重新启动本机看板。")
        : agents.length
          ? t("No matches. Try another name or filter.", "没有匹配项，请更换名称或筛选条件。")
          : t(
              "No agents here yet. Open the village menu to connect one.",
              "这里还没有成员，打开村庄菜单了解接入方法。",
            )) +
      "</p>";
  list.scrollTop = old;
}
function details(a) {
  const d = $("#detail");
  d.innerHTML =
    '<button id="back" class="quiet">' +
    icon("back") +
    t("Villagers", "村民") +
    "</button>" +
    face +
    "<h2>" +
    esc(a.name) +
    '</h2><div class="center">' +
    status(a) +
    "</div><h3>" +
    t("Connection", "连接") +
    "</h3><p>" +
    esc([...new Set([provider(a), a.via, a.tty].filter(Boolean))].join(" · ")) +
    "</p>" +
    (practice
      ? "<h3>Python</h3><p>" + job(a) + "</p>"
      : secret
        ? "<h3>" + t("Session ID", "会话编号") + "</h3><code>" + esc(a.id) + "</code>"
        : "<h3>" + t("Current task", "当前任务") + "</h3><p>" + esc(a.task) + "</p>") +
    "<h3>" +
    t("Availability", "可用状态") +
    '</h3><p class="note">' +
    (practice
      ? practiceTip()
      : can(a)
        ? secret
          ? t("Delivery checks run again when you send.", "发送时将重新检查接收条件。")
          : t("Try a practice note. Replies are scripted.", "试着写张纸条，演示回复为预设内容。")
        : t(
            "View only. Check the original session for prompts or work in progress.",
            "当前仅可查看。请到原会话检查正在执行的任务或确认提示。",
          )) +
    "</p>";
  if (secret && a.provider === "claude") {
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
  $("#back").onclick = () => {
    selected = null;
    render();
  };
}
function render() {
  if (!get(selected)) selected = null;
  header();
  map();
  $("#roster").hidden = !!selected;
  $("#detail").hidden = !selected;
  if (selected) details(get(selected));
  else people();
  $("#compose").disabled = offline || (writable && (selected ? !can(get(selected)) : multi && !picks.size));
  $("#compose").innerHTML =
    icon("send") +
    (practice && !selected
      ? t("Try both", "一起试试")
      : writable
        ? multi
          ? t("Write to ", "写给 ") + picks.size + t(" villagers", " 位成员")
          : t("Send a note", "写张纸条")
        : t("Connect agents", "接入成员"));
}
function choose(id, event) {
  document.body.classList.remove("wide");
  page = Math.floor(agents.findIndex((a) => a.id === id) / 24);
  if (multi || (event?.shiftKey && writable && !practice)) {
    if (!can(get(id))) return toast(t("View only", "当前只读"));
    multi = true;
    selected = null;
    if (picks.has(id)) picks.delete(id);
    else if (picks.size < 6) picks.add(id);
    else return toast(t("Up to six at a time", "每次最多六位"));
  } else selected = id;
  chime();
  render();
  if (innerWidth <= 900 && !multi) side.scrollIntoView({ block: "start" });
}
function selectMany() {
  multi = !multi;
  selected = null;
  picks.clear();
  filter = "";
  search.value = "";
  render();
  if (innerWidth <= 900) side.scrollIntoView();
}
function popup(title, body) {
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
  if (!dialog.open) dialog.showModal();
}
function help() {
  if (practice)
    return popup(
      t("Offline practice", "离线练习"),
      "<p>" +
        practiceTip() +
        "</p><p>" +
        t(
          "Stop with Ctrl+C to clear the temporary mailbox. Restart with --live to view your agents.",
          "按 Ctrl+C 停止并清理临时信箱。重新启动时使用 --live 即可查看自己的会话。",
        ) +
        '</p><a class="tourlink" href="./guide.html" target="_blank" rel="noreferrer">' +
        t("Setup guide →", "接入指南 →") +
        "</a>",
    );
  popup(
    t("Your tiny agent village", "你的像素村庄"),
    "<p>" +
      (secret
        ? t(
            "This village uses local sessions. Keep the link private.",
            "本村庄连接了本机会话，请保管好链接。",
          )
        : t(
            "This is a playable demo with fictional agents. No messages leave this page.",
            "这是虚构角色的互动演示，消息不会离开页面。",
          )) +
      "</p><h3>" +
      t("Meet the team", "认识伙伴") +
      "</h3><p>" +
      t(
        "Click a villager to see their task. Pick Select to send one note to up to six villagers. An amber ! means someone needs you.",
        "点击村民查看任务。点“多选”可以同时给六位村民写纸条。黄色感叹号表示它在等你。",
      ) +
      "</p><h3>" +
      t("Run locally", "在本机运行") +
      '</h3><pre><code>git clone https://github.com/PHY041/pipyard-agents.git\ncd pipyard-agents\npython3 pipyard.py serve --practice --open</code></pre><p class="note">' +
      t(
        "Practice with two local Python workers. Use --live instead of --practice for a read-only view of your agents.",
        "先和两位本机伙伴练习。把 --practice 换成 --live 可只读查看自己的会话。",
      ) +
      '</p><div class="row actions"><a class="primary" href="./guide.html" target="_blank" rel="noreferrer">' +
      t("Setup guide", "接入指南") +
      "</a></div>",
  );
}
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
  } finally {
    envelope.remove();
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
  const targets = [...document.querySelectorAll("#scene button")].map((b) => b.getBoundingClientRect());
  const group = agents.map((a) => ({
    id: a.id,
    name: a.name,
    text: t("Roll call · What’s new?", "全村点名 · 有什么新进展？"),
    status: "sending",
  }));
  notes.unshift(...group);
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
  if (!dialog.open) mailbox();
};

let mailboxOpen = false;
function mailbox() {
  mailboxOpen = true;
  $("#mail").classList.remove("unread");
  popup(
    t("Mailbox", "信箱"),
    '<p class="note">' +
      (practice
        ? t("Local Python replies · no model calls", "本机 Python 回信 · 未调用模型")
        : secret
          ? t("Only notes from this tab. Reloading clears this view.", "只显示本页的纸条，刷新后清空。")
          : t("Practice notes · scripted replies", "演示纸条 · 预设回复")) +
      "</p>" +
      (secret && !practice
        ? ""
        : '<a class="tourlink" href="./guide.html" target="_blank" rel="noreferrer">' +
          t("Connect your own agents →", "接入你的小伙伴 →") +
          "</a>") +
      '<div id="posts"></div>',
  );
  posts();
}
function posts() {
  if (!mailboxOpen || !$("#posts")) {
    $("#mail").classList.add("unread");
    return;
  }
  $("#posts").innerHTML =
    notes
      .map(
        (n, i) =>
          '<div class="post"><div class="row"><strong>' +
          esc(n.name) +
          "</strong><span>" +
          state(n.status) +
          '</span></div><p class="note">' +
          esc(n.text) +
          "</p><p>" +
          esc(n.reply || n.error || "") +
          "</p>" +
          (n.receipt && n.status !== "answered"
            ? '<button class="quiet" data-wait="' + i + '">' + t("Check reply", "查收回复") + "</button>"
            : "") +
          "</div>",
      )
      .join("") ||
    '<p class="empty">' +
      t("No mail yet. Select a villager and write a note.", "信箱里还没有信，点选村民写一张纸条吧。") +
      "</p>";
  $("#posts")
    .querySelectorAll("button")
    .forEach((b) => (b.onclick = () => check(notes[+b.dataset.wait])));
}
async function check(n) {
  if (n.checking) return;
  n.checking = true;
  n.status = "sending";
  posts();
  try {
    const result = await request("wait", { id: n.id, receipt: n.receipt });
    Object.assign(n, result);
    if (n.reply) chime();
  } catch {
    n.status = "unconfirmed";
  } finally {
    n.checking = false;
    posts();
  }
}
function compose() {
  if (!writable) return help();
  if (!selected && !multi && !practice) return selectMany();
  if (practice && !selected && agents.length !== 2)
    return toast(t("Waiting for both workers", "等待两位伙伴就绪"));
  const ids = selected ? [selected] : practice ? agents.map((a) => a.id) : [...picks];
  if (ids.some((id) => !can(get(id))))
    return toast(t("A recipient is unavailable. Check your selection.", "有成员不可用，请重新选择。"));
  popup(
    t("Send a note", "写张纸条"),
    '<div class="recipients">' +
      ids
        .map(
          (id) =>
            '<span class="tag">' +
            esc(get(id).name) +
            (secret && !practice ? " · " + id.slice(0, 8) : "") +
            "</span>",
        )
        .join("") +
      '</div><label for="note">' +
      t("Message", "内容") +
      '</label><input id="note" maxlength="500" autocomplete="off" placeholder="' +
      t("What’s blocking release?", "发布还差什么？") +
      '"><p class="note">' +
      (practice
        ? practiceTip()
        : secret
          ? t(
              "Real agents may run tools or use paid quota. No secrets. Delivery can be partial.",
              "真实会话可能调用工具或消耗额度。请勿发送密钥。可能只有部分成员收到。",
            )
          : t("Simulation only. Each villager has a sample update.", "仅模拟投递，村民会给出示例进度。")) +
      '</p><div class="row actions"><button class="secondary" id="preset">' +
      t("Ask for status", "填入进度问题") +
      '</button><button class="primary" id="go">' +
      icon("send") +
      t("Send", "发送") +
      "</button></div>",
  );
  const input = $("#note");
  if (practice) {
    input.value = t("Hello, village! 🌱", "村里的小伙伴们好🌱");
    $("#preset").hidden = true;
  }
  input.focus();
  if (practice) input.select();
  $("#preset").onclick = () => {
    input.value = t(
      "What’s your latest update? Reply from context only. No tools or changes.",
      "请仅根据已有信息回复最新进度，不调用工具或修改任何内容。",
    );
    input.focus();
  };
  $("#go").onclick = async () => {
    const text = input.value.trim();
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
    const group = ids.map((id) => ({ id, name: get(id).name, text, status: "sending" }));
    notes.unshift(...group);
    multi = false;
    picks.clear();
    render();
    mailbox();
    try {
      if (!secret) {
        await new Promise((r) => setTimeout(r, 650));
        for (const n of group) {
          n.status = "answered";
          n.reply = get(n.id).answer;
        }
        chime();
      } else {
        const result = await request("send", { text, ids });
        for (const n of group) {
          Object.assign(
            n,
            result.find((r) => r.id === n.id),
          );
          if (["queued", "submitted"].includes(n.status)) check(n);
        }
      }
    } catch (e) {
      for (const n of group) {
        n.status = "unconfirmed";
        n.error = e.message;
      }
    } finally {
      active = false;
      posts();
    }
  };
}
async function request(route, data = {}) {
  const r = await fetch("/api/" + route, {
    method: "POST",
    headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw Error(t("Check the session before retrying.", "重试前请核对原会话。"));
  return r.json();
}
async function poll() {
  try {
    const result = await request("roster");
    practice = result.practice === true;
    agents = result.agents;
    writable = result.writable;
    offline = false;
  } catch {
    offline = true;
  }
  render();
  setTimeout(poll, 12000);
}
$("#mode").onclick = $("#help").onclick = help;
$("#mail").onclick = mailbox;
$("#multi").onclick = selectMany;
$("#compose").onclick = compose;
search.oninput = people;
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
  localStorage.setItem("language", zh ? "zh" : "en");
  if (!secret) agents = demo();
  render();
};
dialog.onclose = () => {
  mailboxOpen = false;
};
document.addEventListener("keydown", (e) => {
  if (!dialog.open && e.key === "Escape") {
    document.body.classList.remove("wide");
    multi = false;
    selected = null;
    picks.clear();
    render();
  }
});
render();
if (secret) poll();
