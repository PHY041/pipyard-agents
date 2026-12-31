// Rebuild from the public catalog. Never serialize the current scene, URL, roster or mailbox.
import { demoVillagers } from "./demo.js";
import { drawPortrait, drawPostcardIsland, drawBridgePreview } from "./scene.js";

const themes = ["day", "sunset", "night"];
// The natural wood bridge has no URL suffix. Keep every original postcard link stable.
const bridges = [null, "coral", "mint"];
export function readCard(hash) {
  if (typeof hash !== "string") return null;
  const match = /^#(farm-)?card\/(en|zh)\/([1-8])\/(day|sunset|night)(?:\/(coral|mint))?$/.exec(hash);
  if (!match) return null;
  const [, farm, lang, number, theme, bridge] = match;
  const card = { lang, number: Number(number), theme };
  if (farm) card.farm = true;
  if (bridge) card.bridge = bridge;
  return card;
}
export function cardURL({ number, theme, lang, bridge = null, farm = false } = {}) {
  if (
    typeof farm !== "boolean" ||
    !Number.isInteger(number) ||
    number < 1 ||
    number > 8 ||
    !themes.includes(theme) ||
    !bridges.includes(bridge) ||
    !["en", "zh"].includes(lang)
  )
    throw new RangeError("Invalid demo postcard");
  return (
    "https://pipyard.dev/" +
    (farm ? "#farm-card/" : "#card/") +
    lang +
    "/" +
    number +
    "/" +
    theme +
    (bridge ? "/" + bridge : "")
  );
}

const ink = "#302f48";
const paper = "#fff9e9";
const colors = {
  day: ["#238377", "#86dfcf", "#ff775f"],
  sunset: ["#ac4850", "#ffbd8e", "#eb6063"],
  night: ["#484888", "#aca5ed", "#806ac6"],
};
function drawCard(canvas, island, card, guest) {
  const { lang, theme, number, farm } = card;
  const t = (en, cn) => (lang === "zh" ? cn : en);
  const [accent, tint, stripe] = colors[theme];
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function label(text, x, y, size, color = ink, weight = 700, max = 300) {
    ctx.font =
      weight + " " + size + 'px "Avenir Next", "Trebuchet MS", "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, max);
  }
  // Air mail edging, perforations and postage stamp.
  box(0, 0, 1200, 630, paper);
  ctx.save();
  ctx.transform(1, 0, -1, 1, 0, 0);
  for (let i = 0; i < 1850; i += 80) {
    box(i, 0, 20, 630, stripe);
    box(i + 40, 0, 20, 630, "#268e96");
  }
  ctx.restore();
  box(13, 13, 1174, 604, paper);
  for (let y = 50; y < 520; y += 16) box(345, y, 3, 8, "#d8cab4");
  ctx.textAlign = "center";
  const stamp = farm ? t("FARM FRIEND", "农场伙伴") : t("DEMO VILLAGER", "演示村民");
  label(stamp + "  0" + number + " / 08", 181, 84, 20, accent, 800);
  box(64, 111, 234, 217, tint);
  for (let k = 0; k < 13; k++) {
    for (const y of [108, 324]) box(69 + k * 18, y, 8, 8, paper);
    if (k < 12) for (const x of [61, 294]) box(x, 116 + k * 18, 8, 8, paper);
  }
  box(79, 126, 204, 187, paper);
  box(82, 129, 198, 181, tint);
  const portrait = document.createElement("canvas");
  drawPortrait(portrait, guest, farm);
  ctx.drawImage(portrait, 83, 128, 196, 196);
  for (const [x, y] of [
    [105, 163],
    [254, 179],
    [114, 274],
  ]) {
    box(x - 8, y - 2, 20, 4, paper);
    box(x, y - 10, 4, 20, paper);
  }
  label(guest.name, 181, 402, 68, ink, 900, 280);
  const tool = guest.provider === "claude" ? "Claude Code" : guest.provider === "codex" ? "Codex" : guest.via;
  label(tool, 181, 447, 28, accent, 800);
  label(guest.task, 181, 485, 23, ink, 500, 288);
  box(371, 49, 786, 481, ink);
  ctx.drawImage(island, 375, 53, 778, 473);
  ctx.textAlign = "left";
  label("Pipyard", 48, 587, 43, ink, 900, 176);
  const caption = farm
    ? t("A pixel farm for AI agents", "住着 AI 助手的像素农场")
    : t("A pixel village for AI agents", "住着 AI 助手的像素村庄");
  label(caption, 245, 584, 24, accent, 700, 425);
  ctx.textAlign = "right";
  label("github.com/PHY041/pipyard-agents", 1155, 584, 22, ink, 600, 460);
}

export function bindCardCopy(panel, card, t) {
  const copy = panel.querySelector("#card-copy");
  const link = panel.querySelector("#card-link");
  const status = panel.querySelector("#card-status");
  const doc = panel.ownerDocument;
  let attempt = 0;
  copy.onclick = async () => {
    if (!panel.open || !panel.isConnected) return;
    const id = ++attempt;
    const current = () => id === attempt && panel.open && panel.isConnected;
    const url = cardURL(card);
    try {
      await doc.defaultView.navigator.clipboard.writeText(url);
      if (!current()) return;
      link.hidden = true;
      status.textContent = t("Copied a link to this demo postcard.", "已复制这张演示明信片的链接。");
    } catch {
      if (!current()) return;
      // Let narrow displays wrap before the card fragment without adding a character.
      const fragment = url.indexOf("#");
      link.replaceChildren(url.slice(0, fragment), doc.createElement("wbr"), url.slice(fragment));
      link.hidden = false;
      status.textContent = t("Copy this public link manually.", "请手动复制下方公开链接。");
      if (doc.activeElement === copy) doc.defaultView.getSelection()?.selectAllChildren(link);
    }
  };
  return function resetCopy() {
    // A card can change and then return to the exact same URL before a write finishes.
    attempt++;
    link.hidden = true;
    status.textContent = t(
      "Demo characters only. Your notes and sessions stay out of the card.",
      card.farm ? "只包含演示农场伙伴，不会带上你的纸条或会话。" : "只包含演示村民，不会带上你的纸条或会话。",
    );
  };
}

export function showCard(initial, onVisit = null, onEdit = null) {
  cardURL(initial);
  const { number, theme, lang, bridge = null, farm = false } = initial;
  const card = { number, theme, lang, bridge, farm };
  const zh = lang === "zh";
  const t = (en, cn) => (zh ? cn : en);
  const villagers = demoVillagers(zh);
  const title = farm ? t("Farm postcard", "农场明信片") : t("Village postcard", "村庄明信片");
  const guestLabel = farm ? t("Farm friend", "农场伙伴") : t("Villager", "村民");
  const visit = farm ? t("Explore the farm →", "去农场逛逛 →") : t("Explore the village →", "进村逛逛 →");
  const visitBridge = farm
    ? t("See this bridge on the farm →", "去农场看看这座小桥 →")
    : t("See this bridge in the village →", "进村看看这座小桥 →");
  const skies = [t("Day", "晴日"), t("Sunset", "晚霞"), t("Night", "星夜")];
  const finishes = [t("Wood", "原木"), t("Coral", "珊瑚色"), t("Mint", "薄荷绿")];
  const panel = document.createElement("dialog");
  panel.id = "postcard";
  panel.setAttribute("aria-labelledby", "postcard-title");
  panel.innerHTML = `
    <div class="row"><h2 id="postcard-title">${title}</h2>
      <div class="space"></div>
      <button class="quiet" id="card-close" aria-label="${t("Close", "关闭")}" autofocus>×</button>
    </div>
    <canvas id="print" width="1200" height="630" role="img"></canvas>
    <div id="card-guests" role="group" aria-label="${guestLabel}"></div>
    <div id="card-skies" role="group" aria-label="${t("Time of day", "时段")}"></div>
    <div id="card-bridges" role="group" aria-label="${t("Bridge color", "小桥颜色")}"></div>
    <div class="row actions">
      <button class="secondary" id="card-copy">${t("Copy link", "复制链接")}</button>
      <a class="primary" id="card-save">${t("Save PNG", "保存 PNG")}</a>
    </div>
    <p class="note" id="card-status" role="status"></p>
    <code id="card-link" hidden></code>
    ${onVisit ? '<button class="tourlink" id="card-visit"></button>' : ""}`;
  const $ = (key) => panel.querySelector(key);
  const preview = $("#print");
  const island = document.createElement("canvas");
  let sky, painted;
  const assets = $("#card-save");
  const resetCopy = bindCardCopy(panel, card, t);
  function update() {
    const guest = demoVillagers(zh, card.bridge)[card.number - 1];
    if (sky !== card.theme || painted !== card.bridge) {
      drawPostcardIsland(island, card.theme, card.bridge, farm);
      sky = card.theme;
      painted = card.bridge;
    }
    drawCard(preview, island, card, guest);
    const finish = finishes[bridges.indexOf(painted)];
    preview.setAttribute(
      "aria-label",
      [
        title,
        guest.name,
        guest.task,
        skies[themes.indexOf(sky)],
        zh ? finish + "小桥" : finish + " bridge",
      ].join(" · "),
    );
    if (onVisit) $("#card-visit").textContent = painted ? visitBridge : visit;
    for (const b of panel.querySelectorAll("#card-guests button"))
      b.setAttribute("aria-pressed", String(+b.value === card.number));
    for (const b of panel.querySelectorAll("#card-skies button"))
      b.setAttribute("aria-pressed", String(b.value === sky));
    for (const b of panel.querySelectorAll("#card-bridges button"))
      b.setAttribute("aria-pressed", String(b.value === (painted || "wood")));
    const prefix = farm ? "pipyard-farm" : "pipyard";
    assets.download =
      [prefix, guest.name.toLowerCase(), sky, lang, painted].filter(Boolean).join("-") + ".png";
    assets.href = preview.toDataURL("image/png");
    resetCopy();
    if (panel.open && onEdit) onEdit(new URL(cardURL(card)).hash);
  }
  villagers.forEach((a, i) => {
    const b = document.createElement("button");
    b.value = i + 1;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    drawPortrait(canvas, a, farm);
    b.append(canvas, a.name);
    b.onclick = () => {
      card.number = i + 1;
      update();
    };
    $("#card-guests").append(b);
  });
  themes.forEach((key, i) => {
    const b = document.createElement("button");
    b.value = key;
    b.textContent = skies[i];
    b.onclick = () => {
      card.theme = key;
      update();
    };
    $("#card-skies").append(b);
  });
  bridges.forEach((key, i) => {
    const button = document.createElement("button");
    button.value = key || "wood";
    const miniature = document.createElement("canvas");
    miniature.setAttribute("aria-hidden", "true");
    drawBridgePreview(miniature, key);
    button.append(miniature, finishes[i]);
    button.onclick = () => {
      card.bridge = key;
      update();
    };
    $("#card-bridges").append(button);
  });
  $("#card-close").onclick = () => panel.close();
  if (onVisit)
    $("#card-visit").onclick = () => {
      panel.close();
      if (typeof onVisit === "function") {
        if (farm) onVisit(card.bridge, true);
        else onVisit(card.bridge);
      }
    };
  panel.onclose = () => panel.remove();
  update();
  document.body.append(panel);
  panel.showModal();
}
