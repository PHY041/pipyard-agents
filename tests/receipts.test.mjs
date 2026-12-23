import assert from "node:assert/strict";
import test from "node:test";
import { canCheck, readReply, receiptSummary } from "../docs/receipts.js";

test("an empty batch has no work left", () => {
  assert.deepEqual(receiptSummary([]), {
    total: 0,
    answered: 0,
    checking: 0,
    pending: [],
    attention: 0,
  });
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
