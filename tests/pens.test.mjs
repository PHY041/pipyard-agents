import assert from "node:assert/strict";
import test from "node:test";
import { penCast, penStep, renderTeamPens } from "../docs/farm.js";
import { inspectTeam } from "../docs/teams.js";

function members() {
  return [
    { id: "a", name: "Patch", provider: "claude", status: "busy", canSend: false },
    { id: "b", name: "Pip", provider: "codex", status: "busy", canSend: true },
    { id: "c", name: "Bean", provider: "worker", manual: true, status: "idle", canSend: true },
  ];
}

function group(rows) {
  return {
    members: rows.map(({ id, name, provider }) => ({ id, name, provider })),
    manualIds: new Set(["c"]),
    label: "Launch",
  };
}

test("pens use the pinned order even while busy, but leave filtered seats empty", () => {
  const rows = members();
  const team = group(rows);
  const checked = inspectTeam(team, rows).members;
  assert.deepEqual(penCast(team, checked, [...rows].reverse()), rows);
  assert.deepEqual(penCast(team, checked, [rows[2], rows[0]]), [rows[0], null, rows[2]]);
  assert.deepEqual(penCast(team, checked, []), [null, null, null]);
  assert.deepEqual(team, group(rows));
});

test("a replacement, duplicate, hidden collision or change in reply mode never inherits an animal", () => {
  const rows = members();
  const team = group(rows);
  const replaced = rows.map((row, i) => {
    const patch = [{ provider: "codex" }, { name: "New" }, { manual: false }][i];
    return { ...row, ...patch };
  });
  assert.deepEqual(penCast(team, inspectTeam(team, replaced).members, replaced), [null, null, null]);
  const duplicates = [...rows, ...rows];
  assert.deepEqual(penCast(team, inspectTeam(team, duplicates).members, rows), [null, null, null]);
  assert.deepEqual(penCast(team, inspectTeam(team, rows).members, duplicates), [null, null, null]);
});

test("herds of 2–6 roam without crossing a fence or another seat", () => {
  for (let n = 2; n <= 6; n++) {
    const visits = new Set();
    for (let tick = 0; tick < 120; tick++) {
      let prior = -20;
      for (let i = 0; i < n; i++) {
        const { x, y, flip } = penStep(i, n, tick);
        assert.ok(x >= 18 && x <= 234 && y >= 34 && y <= 43);
        assert.ok(x - prior >= 35);
        prior = x;
        visits.add(i + ":" + flip);
      }
    }
    assert.equal(visits.size, 2 * n);
  }
});

test("no pins, village and filtered views never mount a new pen", () => {
  const island = Object.freeze({});
  assert.equal(renderTeamPens({ island, teams: [], show: true }), undefined);
  assert.equal(renderTeamPens({ island, teams: [group(members())], show: false }), undefined);
});
