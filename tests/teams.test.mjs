import assert from "node:assert/strict";
import test from "node:test";
import { category, inspectTeam, matchesStatus, pinTeam } from "../docs/teams.js";

test("watch follows current activity without conflating signals or granting delivery", () => {
  const rows = ["busy", "waiting", "active_hint", "idle", "shell", "unknown", "offline"].map((status) =>
    Object.freeze({ provider: "codex", recent: true, status, canSend: false }),
  );
  const active = rows.filter((row) => matchesStatus(row, "watch"));
  assert.deepEqual(active.map(category), ["busy", "waiting", "active_hint"]);
  assert.ok(active.every((row) => !row.canSend));
  assert.deepEqual(
    rows.filter((row) => matchesStatus(row, "busy")),
    [rows[0]],
  );
  assert.equal(category(rows[5]), "recent");
  assert.equal(category({ ...rows[5], recent: false }), "registered");
  assert.equal(category({ provider: "worker", status: "unknown" }), "unknown");
});

test("a watched roster can reach zero and automatically pick up a new session", () => {
  const history = Array.from({ length: 50 }, (_, id) => ({
    id,
    provider: "codex",
    recent: true,
    status: "unknown",
    canSend: false,
  }));
  const snapshot = (rows, filter) => rows.filter((row) => matchesStatus(row, filter)).map((r) => r.id);
  const first = [{ ...history[0], status: "active_hint" }, ...history.slice(1)];
  const later = [...history.slice(0, 49), { ...history[49], status: "waiting" }];
  assert.deepEqual(snapshot(first, "watch"), [0]);
  assert.deepEqual(snapshot(history, "watch"), []);
  assert.deepEqual(snapshot(later, "watch"), [49]);
  assert.deepEqual(snapshot(later, "active_hint"), []);
  assert.equal(snapshot(later, "").length, 50);
});

const roster = Array.from({ length: 7 }, (_, i) => ({
  id: `sample-${i}`,
  provider: i % 2 ? "codex" : "claude",
  name: "Review",
  canSend: true,
  task: "private task",
  reply: "private reply",
  tty: "private terminal",
}));
const ids = roster.map((r) => r.id);
const pair = [ids[1], ids[0]];

test("pinTeam trims the label and snapshots only the requested identities in order", () => {
  const rows = roster.map((r) => ({ ...r }));
  const team = pinTeam("  发版小队  ", pair, rows);
  rows[1].name = "Renamed";
  assert.deepEqual(team, {
    label: "发版小队",
    members: [
      { id: "sample-1", provider: "codex", name: "Review" },
      { id: "sample-0", provider: "claude", name: "Review" },
    ],
  });
});

test("accepts the label and team size boundaries", () => {
  assert.equal(pinTeam("A", pair, roster).members.length, 2);
  const label = "X".repeat(32);
  const team = pinTeam(` ${label} `, ids.slice(0, 6), roster);
  assert.equal(team.label, label);
  assert.deepEqual(
    team.members.map((m) => m.id),
    ids.slice(0, 6),
  );
});

test("rejects invalid labels, sizes, duplicate IDs and missing members", () => {
  for (const label of ["", " \t ", "x".repeat(33), null, 42]) {
    assert.throws(() => pinTeam(label, pair, roster), RangeError);
  }
  for (const selection of [[], [ids[0]], ids, [ids[0], ids[0]], [ids[0], "missing"]]) {
    assert.throws(() => pinTeam("A", selection, roster), RangeError);
  }
});

test("refuses ambiguous IDs and requires explicit delivery eligibility", () => {
  const duplicate = [...roster, { ...roster[0], provider: "worker" }];
  assert.throws(() => pinTeam("A", pair, duplicate), RangeError);
  const team = pinTeam("A", pair, roster);
  const offline = [{ ...roster[0], status: "offline" }, roster[1]];
  assert.throws(() => pinTeam("A", pair, offline), RangeError);
  assert.equal(inspectTeam(team, offline).members[1].reason, "unavailable");
  for (const canSend of [false, undefined, 1, "true"]) {
    const rows = [{ ...roster[0], canSend }, roster[1]];
    assert.throws(() => pinTeam("A", pair, rows), RangeError);
    const result = inspectTeam(team, rows);
    assert.equal(result.ready, false);
    assert.equal(result.members[1].reason, "unavailable");
  }
});

test("every pinned identity must match even after the roster is reordered", () => {
  const team = pinTeam("Launch", ids.slice(0, 6), roster);
  const rows = [
    roster[5],
    { ...roster[4], canSend: false },
    { ...roster[3], name: "Other" },
    { ...roster[2], provider: "worker" },
    roster[1],
    { ...roster[1] },
    roster[6], // Same name and provider as the missing member, different ID.
  ];
  const reasons = ["missing", "ambiguous", "changed", "changed", "unavailable", "ready"];
  assert.deepEqual(inspectTeam(team, rows), {
    ready: false,
    members: team.members.map((m, i) => ({ ...m, reason: reasons[i] })),
  });
  assert.deepEqual(inspectTeam(team, [...roster].reverse()), {
    ready: true,
    members: team.members.map((m) => ({ ...m, reason: "ready" })),
  });
});

test("members with the same name and ID prefix cannot replace each other", () => {
  const a = { ...roster[0], id: "aaaaaaaa-0000-4000-8000-000000000001" };
  const b = { ...a, id: "aaaaaaaa-0000-4000-8000-000000000002" };
  const team = pinTeam("Pair", [a.id, b.id], [a, b]);
  const result = inspectTeam(team, [b]);
  assert.equal(result.ready, false);
  assert.deepEqual(
    result.members.map((m) => [m.id, m.reason]),
    [
      [a.id, "missing"],
      [b.id, "ready"],
    ],
  );
});
