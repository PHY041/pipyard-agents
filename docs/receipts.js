// Work on the original note objects. Never rediscover a recipient or match by name.
export function canCheck(note) {
  return (
    !note.checking &&
    typeof note.receipt === "string" &&
    note.receipt.trim().length > 0 &&
    ["queued", "submitted", "observed", "unconfirmed"].includes(note.status)
  );
}

export function receiptSummary(notes) {
  const result = { total: notes.length, answered: 0, checking: 0, pending: [], attention: 0 };
  for (const note of notes) {
    if (note.status === "answered") result.answered++;
    else if (note.checking || note.status === "sending") result.checking++;
    else if (canCheck(note)) result.pending.push(note);
    else result.attention++;
  }
  return result;
}

// Match pipyard._collect. Only the worker's receipt-file lookup can omit a reference.
export function readReply(note, result) {
  if (
    !result ||
    typeof result !== "object" ||
    result.id !== note.id ||
    (!("receipt" in result || "tag" in result) && !/^[a-f0-9]{32}$/.test(note.receipt)) ||
    ("receipt" in result && result.receipt !== note.receipt) ||
    ("tag" in result && result.tag !== note.receipt) ||
    !["answered", "observed", "unconfirmed", "failed"].includes(result.status)
  )
    return { status: "unconfirmed" };
  if (result.status !== "answered") return { status: result.status };
  return typeof result.reply === "string" && result.reply.trim()
    ? { status: "answered", reply: result.reply }
    : { status: "unconfirmed" };
}
