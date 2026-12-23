import assert from "node:assert/strict";
import test from "node:test";
import { planMessage, planSummary, stance } from "../docs/plan.js";

const answer = (reply) => ({ status: "answered", reply });

test("only a completed reply with one exact tag and a reason declares a stance", () => {
  assert.equal(stance(answer("[ALIGNED] Tests passed.")), "aligned");
  assert.equal(stance(answer("[CONFLICT]   上线日期不同。")), "conflict");
  assert.equal(stance(answer("[UNKNOWN] No estimate yet.")), "unknown");
  for (const status of ["sending", "submitted", "queued", "observed", "unconfirmed", "blocked", "failed"]) {
    assert.equal(stance({ status, reply: "[ALIGNED] Looks good." }), "pending");
  }
});

test("ambiguous answers never count as votes", () => {
  for (const reply of [
    undefined,
    "",
    "I agree.",
    "[aligned] Fine.",
    "[YES] Fine.",
    "[ALIGNED]",
    "[ALIGNED]   ",
    "[UNKNOWN]No data.",
    "[CONFLICT]\tMismatch.",
    "Result: [ALIGNED] Fine.",
    "**[ALIGNED]** Fine.",
    "[ALIGNED] [UNKNOWN] No details.",
    "[ALIGNED] Fine. [CONFLICT] Except timing.",
    "[UNKNOWN] First line\nSecond line",
    "[CONFLICT] First line\rSecond line",
  ]) {
    assert.equal(stance(answer(reply)), "unclear", JSON.stringify(reply));
  }
});

test("summaries preserve namesakes, original references and order within each group", () => {
  const notes = Object.freeze(
    [
      answer("[ALIGNED] Ready."),
      answer("[CONFLICT] Missing signoff."),
      { status: "queued" },
      answer("[UNKNOWN] No data."),
      answer("Looks fine."),
      answer("[ALIGNED] Checked."),
    ].map((note, id) => Object.freeze({ ...note, name: "Bean", id: String(id) })),
  );
  const summary = planSummary(notes);
  const expected = {
    aligned: [notes[0], notes[5]],
    conflict: [notes[1]],
    unknown: [notes[3]],
    unclear: [notes[4]],
    pending: [notes[2]],
  };
  assert.deepEqual(summary, expected);
  for (const [group, entries] of Object.entries(expected)) {
    entries.forEach((entry, index) => assert.equal(summary[group][index], entry));
  }
  assert.deepEqual(planSummary([]), { aligned: [], conflict: [], unknown: [], unclear: [], pending: [] });
});

test("both languages ask for a reply only and end with the trimmed plan", () => {
  const plan = "Launch 版本 2 on Friday";
  for (const zh of [false, true]) {
    const message = planMessage("  " + plan + "  ", zh);
    assert.equal(message, planMessage(plan, zh));
    assert.ok(message.endsWith(plan));
    assert.doesNotMatch(message, /[\r\n]/);
    const instructions = message.slice(0, -plan.length);
    for (const tag of ["[ALIGNED]", "[CONFLICT]", "[UNKNOWN]"]) {
      assert.ok(instructions.includes(tag));
    }
    const noForward = zh ? /[不勿禁].*转发/ : /\b(no|not|never|without|don['’]t)\b.*forward/i;
    const noAction = zh
      ? /[不勿禁].*(行动|执行|操作|工具)/
      : /\b(no|not|never|without|don['’]t)\b.*\b(act|execute|tools?)/i;
    assert.match(instructions, noForward);
    assert.match(instructions, noAction);
  }
});
