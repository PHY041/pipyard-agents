// Work on the original note objects. Never rediscover a recipient or match by name.
const workerReceipt = (value) => typeof value === "string" && /^[a-f0-9]{32}$/.test(value);

// Only /wait can supply a practice reply. Reject repeated tickets and never
// merge arbitrary fields from a send response into a note.
export function practiceTicket(results, id, used = []) {
  const matches = Array.isArray(results) ? results.filter((r) => r?.id === id) : [];
  const ticket = matches[0];
  if (matches.length === 1 && ticket.status === "blocked" && Object.keys(ticket).length === 2)
    return { status: "blocked" };
  if (
    matches.length !== 1 ||
    ticket.status !== "queued" ||
    !workerReceipt(ticket.receipt) ||
    used.includes(ticket.receipt) ||
    results.some((r) => r !== ticket && r?.receipt === ticket.receipt)
  )
    return { status: "unconfirmed" };
  return { status: "queued", receipt: ticket.receipt };
}

// The practice pair has one specific exercise. Only the count can cross
// mailboxes, never the original text or an arbitrary worker response.
export function practiceRelay(batch, roster) {
  if (batch.length !== 2 || roster.length !== 2) return null;
  const echo = batch.find((n) => n.name === "Echo");
  const tally = batch.find((n) => n.name === "Tally");
  if (!echo || !tally || echo.id === tally.id || echo.receipt === tally.receipt) return null;
  for (const note of batch) {
    const row = roster.find((r) => r.id === note.id);
    if (
      !row ||
      typeof row.id !== "string" ||
      !row.id ||
      row.name !== note.name ||
      row.provider !== "worker" ||
      row.via !== "Python" ||
      row.manual ||
      row.recent ||
      row.status !== "idle" ||
      row.canSend !== true ||
      note.checking ||
      note.status !== "answered" ||
      !workerReceipt(note.receipt)
    )
      return null;
  }
  if (typeof echo.text !== "string" || echo.text !== tally.text || echo.reply !== echo.text) return null;
  const count = Array.from(echo.text.trim()).length;
  if (!count || count > 500 || tally.reply !== "Characters: " + count) return null;
  return { from: tally.id, to: echo.id, text: tally.reply, used: [tally.receipt, echo.receipt] };
}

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
function matchesReceipt(note, result) {
  return result && typeof result === "object" &&
    typeof result.id === "string" && result.id.trim() && result.id === note.id &&
    ("receipt" in result || "tag" in result || workerReceipt(note.receipt)) &&
    (!("receipt" in result) || result.receipt === note.receipt) &&
    (!("tag" in result) || result.tag === note.receipt);
}

// Only a slow, explicitly pending response can extend the initial eight-second wait.
// An early exit (e.g. a permission prompt) or a suspended tab shouldn't restart it.
export function canExtendWait(note, result, elapsed) {
  return elapsed >= 8000 && elapsed < 16000 && !!matchesReceipt(note, result) &&
    (result.status === "observed" || result.status === "unconfirmed") &&
    typeof note.receipt === "string" && /^(?:[a-f0-9]{16}|[a-f0-9]{32}|[a-f0-9]{12}:\d{1,15})$/.test(note.receipt);
}

export function readReply(note, result) {
  // A missed recheck cannot undo seeing this question on an earlier lookup.
  // Each note belongs to one ticket, even across rounds with the same member.
  const pending = { status: note.status === "observed" ? "observed" : "unconfirmed" };
  if (!matchesReceipt(note, result)) return pending;
  // Claude can log the question before a final answer exists. Match the saved
  // inbox's "observed" state only for the original Claude tag and byte offset.
  if (
    result.status === "unconfirmed" && result.logged === true &&
    typeof result.receipt === "string" && /^[a-f0-9]{12}:\d{1,15}$/.test(result.receipt)
  ) return { status: "observed" };
  if (result.status === "observed" || result.status === "failed") return { status: result.status };
  if (result.status !== "answered") return pending;
  return typeof result.reply === "string" && result.reply.trim()
    ? { status: "answered", reply: result.reply }
    : pending;
}
