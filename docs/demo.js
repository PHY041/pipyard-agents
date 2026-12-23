// Only these fictional villagers appear on public postcards. Return a fresh roster each time.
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
export const bridgeId = "sample-2";

export function readBridge(hash) {
  if (hash === "#bridge/en") return "en";
  if (hash === "#bridge/zh") return "zh";
  return null;
}

export function demoVillagers(zh, choice = null) {
  if (![null, "mint", "coral"].includes(choice)) throw new RangeError("Unknown bridge color");
  const agents = sample.map(([name, provider, status, en, cn, a, b], i) => ({
    name,
    provider,
    status,
    task: zh ? cn : en,
    answer: zh ? b : a,
    id: "sample-" + i,
    canSend: true,
    via: ["iTerm2", "Codex CLI", "Codex CLI", "tmux", "Gemini CLI", "Terminal", "Codex CLI", "iTerm2"][i],
  }));

  if (choice) {
    const color = choice === "mint" ? (zh ? "薄荷绿" : "mint") : zh ? "珊瑚色" : "coral";
    const bean = agents.find((a) => a.id === bridgeId);
    bean.status = "idle";
    bean.task = zh ? color + "小桥已完工" : "Finished the " + color + " bridge";
    bean.answer = zh
      ? "小桥刷成" + color + "了，快来走走！"
      : "I painted the bridge " + color + ". Come take a look!";
  }
  return agents;
}

// Scripted positions only apply to this fixed proposal in the public demo.
export function samplePlan(zh, farm = false) {
  if (farm) return zh ? "今晚发布农场更新。" : "Release the farm update tonight.";
  return zh ? "今晚发布村庄更新。" : "Release the village update tonight.";
}

export function samplePosition(id, zh, color) {
  const sampleReplies = {
    "sample-0": ["CONFLICT", "Save-button tests are still running.", "保存按钮还在测试。"],
    "sample-1": ["ALIGNED", "Both patch reviews are complete.", "两份补丁审查均已完成。"],
    "sample-2": color
      ? ["ALIGNED", "The bridge is painted.", "小桥已经上色。"]
      : ["UNKNOWN", "The bridge color is undecided.", "桥的颜色还没定。"],
    "sample-3": ["CONFLICT", "The guide still needs two shortcuts.", "指南还缺两个快捷键的说明。"],
    "sample-4": ["ALIGNED", "Both translations fit the layout.", "两种语言都已适配布局。"],
    "sample-5": [
      "UNKNOWN",
      "I need a confirmed launch time for the notes.",
      "还缺具体发布时间，无法确认发布说明。",
    ],
    "sample-6": ["CONFLICT", "One delivery test is unfinished.", "还有一项投递测试没完成。"],
    "sample-7": ["ALIGNED", "The new sprites are ready.", "新角色已准备好。"],
  };
  const [label, en, cn] = sampleReplies[id];
  return "[" + label + "] " + (zh ? cn : en);
}
