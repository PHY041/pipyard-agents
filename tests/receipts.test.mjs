import assert from "node:assert/strict";
import test from "node:test";
import { mountInbox, noteClock, relatedDeliveries, retainedDelivery } from "../docs/inbox.js";
import { canCheck, canExtendWait, practiceRelay, practiceTicket, readReply, receiptSummary } from "../docs/receipts.js";

test("a foreground round may extend a slow pending lookup only for the same receipt", () => {
  const id = "seat";
  for (const [receipt, ref] of [
    ["a".repeat(16), { tag: "a".repeat(16) }],
    ["b".repeat(12) + ":55", { receipt: "b".repeat(12) + ":55", logged: true }],
    ["c".repeat(32), {}],
  ]) {
    const note = Object.freeze({ id, receipt, checking: true });
    const result = Object.freeze({ id, ...ref, status: "unconfirmed" });
    assert.equal(canExtendWait(note, result, 7999), false);
    assert.equal(canExtendWait(note, result, 8000), true);
    assert.equal(canExtendWait(note, { ...result, status: "observed" }, 8400), true);
    assert.equal(canExtendWait(note, result, 16000), false);
    for (const bad of [null, {}, { ...result, id: "other" }, { ...result, tag: "other" },
      { ...result, receipt: "other" }, { ...result, status: "failed" },
      { ...result, status: "answered", reply: "" }, { ...result, status: "queued" }])
      assert.equal(canExtendWait(note, bad, 8000), false);
    if (receipt.length !== 32)
      assert.equal(canExtendWait(note, { id, status: "unconfirmed" }, 8000), false);
  }
  assert.equal(canExtendWait({ id, receipt: "?" }, { id, receipt: "?", status: "observed" }, 8000), false);
});

const saved = (n, overrides = {}) => Object.freeze({
  id: "recipient-" + n, key: n.toString(16).padStart(32, "0"), batch: "a".repeat(32),
  provider: n % 2 ? "claude" : "codex", name: "Review", source: "cli",
  created: 1800000000000, sender: "chair", status: "answered", ...overrides,
});

test("the mailbox offers saved chats only for available history and rejects stale opens", async () => {
  const previous = globalThis.document;
  const opener = { dataset: {}, setAttribute() {} };
  globalThis.document = {
    querySelector: () => ({ before() {} }), createElement: () => opener, addEventListener() {},
  };
  let live = true, offered, history;
  const calls = [];
  const inbox = mountInbox({
    t: (en) => en, icon: () => "", live: () => live,
    showSaved: (available) => { offered = available; },
    request: async (path, payload) => { calls.push([path, payload]); return history; },
    popup: () => assert.fail("Unexpected dialog"),
  });
  try {
    for (const [enabled, entries, expected] of [
      [false, [saved(1)], false], [true, [], false], [true, [saved(1)], true],
    ]) {
      history = { enabled, entries };
      inbox.update(true);
      assert.equal(offered, false);
      await Promise.resolve();
      assert.equal(offered, expected);
      if (expected) assert.equal(opener.dataset.replies, "1");
      live = false;
      assert.equal(inbox.openSaved(), false);
      inbox.update(false);
      assert.equal(offered, false);
      live = true;
    }
    assert.deepEqual(calls, Array.from({ length: 3 }, () => ["inbox", {}]));
  } finally {
    inbox.update(false);
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

test("a failed chat refresh hides stale controls and zero counts until a read-only retry", async () => {
  const previous = globalThis.document;
  const calls = [], elements = [];
  const dialog = { open: true, addEventListener() {} };
  const panel = {
    isConnected: true, closest: () => dialog, querySelector: () => null,
    replaceChildren() { elements.length = 0; },
    append(node) { elements.push(node); },
  };
  let opener;
  globalThis.document = {
    addEventListener() {},
    querySelector: (selector) => ({
      "#mail": { before(node) { opener = node; } }, "#inbox-panel": panel,
    })[selector],
    createElement: (tag) => ({ tag, isConnected: true, dataset: {}, setAttribute() {}, append: panel.append }),
  };
  let history = { enabled: true, entries: [saved(1)] };
  const inbox = mountInbox({
    t: (en) => en, icon: () => "", live: () => true, roster: () => [], visible: () => [],
    request: async (path, payload) => {
      calls.push([path, payload]);
      if (!history) throw Error("offline");
      return history;
    },
    popup() {},
  });
  const buttons = () => elements.filter((node) => node.tag === "button");
  try {
    inbox.update(true);
    await Promise.resolve();
    assert.equal(opener.dataset.replies, "1");
    history = null;
    opener.onclick();
    await Promise.resolve();
    assert.deepEqual(buttons().map((node) => node.textContent), ["Refresh"]);
    assert.equal(opener.dataset.replies, undefined);
    assert.equal(elements.some((node) => node.className === "inbox-empty" || node.tag === "strong"), false);
    history = { enabled: false, entries: [] };
    buttons()[0].onclick();
    await Promise.resolve();
    assert.equal(buttons()[0].textContent, "Enable local chats");
    assert.deepEqual(calls, Array.from({ length: 3 }, () => ["inbox", {}]));
  } finally {
    inbox.update(false);
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

test("choosing a note by time distinguishes seconds, years and repeated local hours", () => {
  for (const locale of ["en-US", "zh-CN"]) {
    const clock = noteClock(locale, "America/New_York");
    const at = Date.parse("2026-11-01T05:30:00Z");
    assert.notEqual(clock(at), clock(at + 1000));
    assert.notEqual(clock(at), clock(at + 3600000)); // The local clock repeats 01:30.
    assert.match(clock(at), /2026/);
    assert.equal(clock(null), "—");
    assert.equal(clock(Number.MAX_SAFE_INTEGER), "—");
  }
});

test("resuming a note follows its original delivery even after a later question and reply", () => {
  const opened = saved(1, { status: "observed" });
  const later = saved(2, { id: opened.id, provider: opened.provider, batch: "b".repeat(32) });
  const answered = saved(1, { answeredAt: opened.created + 5000 });
  assert.equal(retainedDelivery([later, answered], opened), answered);
  assert.equal(retainedDelivery([later], opened), null);
  assert.equal(retainedDelivery([later, answered], null), null);
});

test("a missing, ambiguous or reassigned delivery cannot be reopened by key", () => {
  const original = saved(1);
  for (const change of [
    { id: "other" }, { name: "Renamed" }, { provider: "codex" }, { sender: null },
    { source: "dashboard" }, { batch: "b".repeat(32) }, { created: original.created + 1 },
  ]) {
    const changed = saved(1, change);
    assert.equal(retainedDelivery([changed], original), null);
    assert.equal(retainedDelivery([original, changed], original), null);
  }
  const invalid = saved(1, { key: "" });
  assert.equal(retainedDelivery([invalid], invalid), null);
});

test("only the original send links saved replies, even with simultaneous sends and identical names", () => {
  const first = saved(1);
  const peer = saved(2, { status: "observed" });
  const rows = Object.freeze([
    saved(3, { batch: "b".repeat(32) }), peer, first,
    saved(4, { sender: first.id, id: first.sender }),
    saved(5, { source: "dashboard" }), saved(6, { created: first.created + 1 }),
  ]);
  assert.deepEqual(relatedDeliveries(rows, first), [peer]);
  assert.deepEqual(relatedDeliveries(rows, { ...peer, status: "queued" }), [first]);
  assert.deepEqual(relatedDeliveries(rows, { ...first, name: "Changed" }), []);
  assert.deepEqual(relatedDeliveries(rows, { ...first, provider: "worker" }), []);
  assert.deepEqual(relatedDeliveries([peer], first), []);
});

test("saved sibling delivery links tolerate partial history but reject ambiguous records", () => {
  const row = (n, overrides) => saved(n, { source: "dashboard", sender: null, ...overrides });
  const rows = Array.from({ length: 6 }, (_, i) => row(i + 1));
  const [anchor, other] = rows;
  assert.deepEqual(relatedDeliveries(rows, anchor), rows.slice(1));
  assert.deepEqual(relatedDeliveries([anchor], anchor), []);
  assert.deepEqual(relatedDeliveries([anchor, other, row(3, { id: other.id })], anchor), []);
  assert.deepEqual(relatedDeliveries([anchor, other, row(3, { key: other.key })], anchor), []);
  assert.deepEqual(relatedDeliveries([anchor, other, row(2, { batch: "e".repeat(32) })], anchor), []);
  assert.deepEqual(relatedDeliveries([...rows, row(7)], anchor), []);
  for (const batch of [undefined, null, "", "not-a-batch", "f".repeat(31)]) {
    const missing = row(1, { batch });
    assert.deepEqual(relatedDeliveries([missing, row(2, { batch })], missing), []);
  }
});

test("an empty batch has no work left", () => {
  assert.deepEqual(receiptSummary([]), {
    total: 0,
    answered: 0,
    checking: 0,
    pending: [],
    attention: 0,
  });
});

const pair = ["Echo", "Tally"].map((name, i) =>
  Object.freeze({ id: "worker-" + i, name, provider: "worker", via: "Python", status: "idle", canSend: true }),
);
const practiceNotes = pair.map(({ id, name }, i) =>
  Object.freeze({
    id,
    name,
    status: "answered",
    text: "你好🌱",
    reply: i ? "Characters: 3" : "你好🌱",
    receipt: (i ? "b" : "a").repeat(32),
  }),
);
const [echo, tally] = practiceNotes;

test("practice hands only the verified code point count to the original Echo", () => {
  const draft = practiceRelay([tally, echo], [...pair].reverse());
  assert.deepEqual(draft, {
    from: tally.id,
    to: echo.id,
    text: "Characters: 3",
    used: [tally.receipt, echo.receipt],
  });
  assert.ok(!JSON.stringify(draft).includes(echo.text));
});

test("both independent replies must match the same practice exercise", () => {
  for (const notes of [
    [],
    [echo],
    [echo, echo],
    [{ ...echo, reply: "different" }, tally],
    [{ ...echo, checking: true }, tally],
    [echo, { ...tally, status: "unconfirmed" }],
    [echo, { ...tally, receipt: echo.receipt }],
    [echo, { ...tally, receipt: "invalid" }],
    [echo, { ...tally, text: "xyz" }],
    [echo, { ...tally, reply: "Characters: 4" }],
    [echo, { ...tally, reply: "Characters: 3\nextra" }],
  ])
    assert.equal(practiceRelay(notes, pair), null);
});

test("a replacement worker, a live provider or an unavailable seat stops practice forwarding", () => {
  for (const change of [
    { id: "replacement" },
    { name: "Renamed" },
    { provider: "codex" },
    { via: "Other" },
    { manual: true },
    { recent: true },
    { status: "busy" },
    { canSend: false },
  ]) {
    for (const slot of [0, 1]) {
      const roster = pair.map((row, i) => (i === slot ? { ...row, ...change } : row));
      assert.equal(practiceRelay(practiceNotes, roster), null);
    }
  }
  assert.equal(practiceRelay(practiceNotes, [pair[0], pair[0]]), null);
});

test("a practice send can supply only a fresh ticket, never an answer or another destination", () => {
  const { used, to } = practiceRelay(practiceNotes, pair);
  const receipt = "c".repeat(32);
  const queued = { id: to, status: "queued", receipt };
  const extra = { ...queued, name: "Other", reply: "unverified" };
  assert.deepEqual(practiceTicket([extra], to, used), { status: "queued", receipt });
  for (const result of [
    null,
    [],
    [queued, queued],
    [queued, { ...queued, id: tally.id }],
    [{ ...queued, receipt: echo.receipt }],
    [{ ...queued, receipt: tally.receipt }],
    [{ ...queued, receipt: "bad" }],
    [{ ...queued, id: "another" }],
    [{ ...extra, status: "answered" }],
  ])
    assert.deepEqual(practiceTicket(result, to, used), { status: "unconfirmed" });
});

test("a blocked practice worker never hides a sibling ticket or enables a relay", () => {
  const queued = { id: echo.id, status: "queued", receipt: echo.receipt };
  const blocked = { id: tally.id, status: "blocked" };
  const results = [queued, blocked];
  const first = practiceTicket(results, echo.id);
  const second = practiceTicket(results, tally.id);
  assert.deepEqual(first, { status: "queued", receipt: echo.receipt });
  assert.deepEqual(second, { status: "blocked" });
  assert.equal(canCheck(second), false);
  assert.equal(practiceRelay([echo, { ...second, id: tally.id, name: "Tally" }], pair), null);
  for (const rows of [[blocked, blocked], [{ ...blocked, receipt: echo.receipt }], [{ ...blocked, reply: "fake" }]])
    assert.deepEqual(practiceTicket(rows, tally.id), { status: "unconfirmed" });
});

test("a mixed team preserves pending note identities and order, even for namesakes", () => {
  const notes = Object.freeze([
    Object.freeze({ id: "a", name: "Bean", status: "queued", receipt: "first" }),
    Object.freeze({ id: "b", status: "answered", receipt: "done" }),
    Object.freeze({ id: "c", name: "Bean", status: "submitted", receipt: "second" }),
    Object.freeze({ id: "d", status: "observed", receipt: "third" }),
    Object.freeze({ id: "e", status: "unconfirmed", receipt: "fourth", checking: false }),
    Object.freeze({ id: "f", status: "blocked", receipt: "blocked" }),
  ]);
  const summary = receiptSummary(notes);
  const pending = [notes[0], notes[2], notes[3], notes[4]];
  assert.deepEqual(summary, { total: 6, answered: 1, checking: 0, pending, attention: 1 });
  pending.forEach((note, index) => assert.equal(summary.pending[index], note));
});

test("missing or invalid receipts and failed deliveries need attention", () => {
  const notes = [
    { status: "unconfirmed" },
    { status: "queued", receipt: "" },
    { status: "submitted", receipt: null },
    { status: "observed", receipt: 123 },
    { status: "failed", receipt: "failed" },
    { status: "unknown", receipt: "unknown" },
  ];
  assert.deepEqual(receiptSummary(notes), {
    total: 6,
    answered: 0,
    checking: 0,
    pending: [],
    attention: 6,
  });
});

test("sending and active checks count once and never trigger a second lookup", () => {
  const notes = [
    { status: "sending" },
    { status: "sending", checking: true },
    { status: "queued", checking: true, receipt: "busy" },
    { status: "unconfirmed", checking: true, receipt: "retry" },
  ];
  assert.deepEqual(receiptSummary(notes), {
    total: 4,
    answered: 0,
    checking: 4,
    pending: [],
    attention: 0,
  });
});

test("successive checks reflect only the current batch and latest statuses", () => {
  const note = { id: "a", status: "queued", receipt: "original" };
  assert.equal(receiptSummary([note]).pending[0], note);
  note.checking = true;
  assert.equal(receiptSummary([note]).checking, 1);
  note.checking = false;
  note.status = "observed";
  assert.equal(receiptSummary([note]).pending[0], note);
  note.status = "answered";
  assert.deepEqual(receiptSummary([note]), {
    total: 1,
    answered: 1,
    checking: 0,
    pending: [],
    attention: 0,
  });
  const next = { id: "a", status: "unconfirmed", receipt: "new" };
  assert.equal(receiptSummary([next]).pending[0], next);
});

test("readReply accepts each adapter’s response and never replaces the original ticket", () => {
  const note = Object.freeze({ id: "a", receipt: "original", status: "queued" });
  for (const fields of [{ tag: "original" }, { receipt: "original" }]) {
    const result = { id: "a", status: "answered", reply: "ready", ...fields, name: "spoof" };
    assert.deepEqual(readReply(note, result), { status: "answered", reply: "ready" });
  }
  assert.deepEqual(readReply(note, { id: "a", status: "observed", tag: note.receipt, reply: "ignore" }), {
    status: "observed",
  });
  assert.equal(canCheck({ ...note, receipt: " " }), false);
});

test("inconclusive rechecks keep a previously observed question pending on its own ticket", () => {
  const note = { id: "a", receipt: "1234567890abcdef", status: "queued" };
  const ticket = { id: note.id, tag: note.receipt };
  const answer = { ...ticket, status: "answered", reply: "ready" };
  const other = { ...note, receipt: "fedcba0987654321" };
  const pair = [{ id: "b", status: "answered", reply: "first" }, note];
  Object.assign(note, readReply(note, { ...ticket, status: "observed" }));
  for (const result of [
    null,
    { ...ticket, status: "unconfirmed" },
    { ...answer, id: "b" },
    { ...answer, tag: other.receipt },
    { ...answer, reply: " " },
  ]) {
    Object.assign(note, readReply(note, result));
    assert.deepEqual(note, { id: ticket.id, receipt: ticket.tag, status: "observed" });
    assert.deepEqual(receiptSummary(pair).pending, [note]);
    assert.equal(receiptSummary(pair).answered, 1);
  }
  assert.deepEqual(readReply(other, answer), { status: "unconfirmed" });
  assert.deepEqual(readReply(note, { ...ticket, status: "failed" }), { status: "failed" });
  Object.assign(note, readReply(note, answer));
  assert.equal(note.reply, "ready");
  assert.equal(receiptSummary(pair).answered, 2);
  assert.equal(canCheck(note), false);
});

test("a logged Claude question is in the thread but stays pending until its own answer arrives", () => {
  const note = { id: "claude", receipt: "af001234bcef:42", status: "submitted" };
  const seen = { ...note, status: "unconfirmed", logged: true };
  const pair = [{ id: "codex", status: "answered", reply: "ready" }, note];
  Object.assign(note, readReply(note, seen));
  assert.equal(note.status, "observed");
  assert.deepEqual(receiptSummary(pair), { total: 2, answered: 1, checking: 0, pending: [note], attention: 0 });
  for (const miss of [null, { ...seen, logged: false }, { ...seen, receipt: "af001234bcef:41" }]) {
    Object.assign(note, readReply(note, miss));
    assert.equal(note.status, "observed");
    assert.equal(canCheck(note), true);
  }
  Object.assign(note, readReply(note, { id: note.id, receipt: note.receipt, status: "answered", reply: "revised" }));
  assert.equal(note.reply, "revised");
  assert.equal(receiptSummary(pair).answered, 2);
  assert.equal(canCheck(note), false);
});

test("only a matching Claude receipt and an explicit logged flag can confirm the question", () => {
  const note = { id: "claude", receipt: "af001234bcef:0" };
  const seen = { ...note, status: "unconfirmed", logged: true };
  assert.deepEqual(readReply(note, seen), { status: "observed" });
  for (const id of [undefined, "", " "]) {
    assert.deepEqual(readReply({ ...note, id }, { ...seen, id }), { status: "unconfirmed" });
  }
  for (const bad of [
    { ...seen, logged: false }, { ...seen, logged: "true" }, { ...seen, logged: 1 },
    { ...seen, id: "another" }, { ...seen, receipt: "af001234bcef:1" },
    { ...seen, tag: "different" }, { ...seen, status: "queued" },
    { id: note.id, tag: note.receipt, status: "unconfirmed", logged: true },
  ]) {
    assert.deepEqual(readReply(note, bad), { status: "unconfirmed" });
  }
  for (const receipt of ["a".repeat(16), "b".repeat(32), "malformed:0", "af001234bcef:", "af001234bcef:1234567890123456"]) {
    assert.deepEqual(readReply({ ...note, receipt }, { ...seen, receipt }), { status: "unconfirmed" });
  }
  assert.deepEqual(readReply(note, { ...seen, status: "failed" }), { status: "failed" });
});

test("only worker file lookups can return a reply without a receipt or tag", () => {
  const result = { id: "a", status: "answered", reply: "ready" };
  const worker = { id: "a", receipt: "b".repeat(32) };
  assert.deepEqual(readReply(worker, result), { status: "answered", reply: "ready" });
  assert.deepEqual(readReply(worker, { ...result, id: "b" }), { status: "unconfirmed" });
  for (const receipt of ["a".repeat(16), "c".repeat(12) + ":123", "g".repeat(32)]) {
    assert.deepEqual(readReply({ id: "a", receipt }, result), { status: "unconfirmed" });
  }
});

test("a wrong ID, wrong receipt or empty answer never counts as a reply", () => {
  const note = { id: "a", receipt: "one" };
  const ok = { id: "a", receipt: "one", status: "answered", reply: "done" };
  for (const bad of [
    null,
    {},
    { ...ok, id: "b" },
    { ...ok, tag: "two" },
    { ...ok, receipt: "two" },
    { ...ok, status: "foo" },
    { ...ok, reply: "  " },
    { ...ok, reply: 2 },
  ]) {
    assert.deepEqual(readReply(note, bad), { status: "unconfirmed" });
  }
});
