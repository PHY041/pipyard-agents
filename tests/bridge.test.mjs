import assert from "node:assert/strict";
import test from "node:test";
import { demoVillagers, readBridge } from "../docs/demo.js";

test("Bean asks for a bridge color in both languages until a choice is made", () => {
  for (const zh of [false, true]) {
    const villagers = demoVillagers(zh);
    assert.deepEqual(demoVillagers(zh, null), villagers);
    const bean = villagers[2];
    assert.equal(bean.name, "Bean");
    assert.equal(bean.id, "sample-2");
    assert.equal(bean.status, "waiting");
    assert.match(bean.answer, zh ? /珊瑚色/ : /coral/i);
    assert.match(bean.answer, zh ? /薄荷绿/ : /mint/i);
    assert.match(bean.answer, /[?？]/);
  }
});

test("choosing a color changes only Bean's status, task and answer in the new roster", () => {
  for (const zh of [false, true]) {
    const original = demoVillagers(zh);
    const snapshot = structuredClone(original);
    for (const choice of ["mint", "coral"]) {
      const villagers = demoVillagers(zh, choice);
      const { task, answer } = villagers[2];
      const color = zh ? { mint: /薄荷绿/, coral: /珊瑚色/ }[choice] : new RegExp(choice, "i");
      assert.match(task, color);
      assert.match(answer, color);
      assert.notEqual(answer, snapshot[2].answer);
      const expected = structuredClone(snapshot);
      Object.assign(expected[2], { status: "idle", task, answer });
      assert.deepEqual(villagers, expected);
      assert.deepEqual(original, snapshot);
      assert.deepEqual(demoVillagers(zh), snapshot);
    }
  }
});

test("switching language or choosing another color leaves earlier replies intact", () => {
  const mint = demoVillagers(false, "mint");
  const previous = structuredClone(mint);
  const coral = demoVillagers(true, "coral");
  assert.match(coral[2].answer, /珊瑚色/);
  assert.deepEqual(mint, previous);
  assert.deepEqual(demoVillagers(false, "mint"), previous);
});

test("unsupported colors fail without coercion", () => {
  for (const choice of ["", "Mint", " coral", "blue", "薄荷绿", 0, false, ["mint"], {}]) {
    assert.throws(() => demoVillagers(false, choice), RangeError);
  }
});

test("only exact English and Chinese bridge fragments open the activity", () => {
  assert.equal(readBridge("#bridge/en"), "en");
  assert.equal(readBridge("#bridge/zh"), "zh");
  for (const input of [
    null,
    undefined,
    false,
    ["#bridge/en"],
    {},
    "",
    "bridge/en",
    "#bridge/EN",
    "#bridge/fr",
    "#bridge/zh/",
    "#bridge/en/mint",
    "#bridge/%65n",
    "#bridge/en?color=mint",
    "#bridge/zh#local=example",
    "#bridge/en\n",
    " #bridge/zh",
    "#card/en/3/day",
    "#local=example",
  ]) {
    assert.equal(readBridge(input), null, JSON.stringify(input));
  }
});
