// A plan check asks for an opinion, never permission to act.
export function planMessage(plan, zh) {
  const instruction = zh
    ? "仅根据已有信息对照当前工作。不要调用工具、执行操作或转发。在必要的回执标记后用一行回复，先选 [ALIGNED] 一致、[CONFLICT] 冲突或 [UNKNOWN] 不确定中的一个英文标签，再空一格写理由或依据。计划："
    : "Compare this plan with your current work using existing context only. No tools, actions or forwarding. After any required receipt tag, give one line with one label [ALIGNED], [CONFLICT] or [UNKNOWN], a space and a reason or reference. Plan: ";
  return instruction + plan.trim();
}

// Never infer agreement from the prose, a receipt, or a missing reply.
export function stance(note) {
  if (note.status !== "answered") return "pending";
  if (typeof note.reply !== "string") return "unclear";
  const match = /^\[(ALIGNED|CONFLICT|UNKNOWN)\] +(.+)$/.exec(note.reply);
  if (!match || !match[2].trim() || /\[(?:ALIGNED|CONFLICT|UNKNOWN)\]/i.test(match[2])) return "unclear";
  return match[1].toLowerCase();
}

export function planSummary(notes) {
  const result = { aligned: [], conflict: [], unknown: [], unclear: [], pending: [] };
  for (const note of notes) result[stance(note)].push(note);
  return result;
}
