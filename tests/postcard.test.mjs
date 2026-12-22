import assert from "node:assert/strict";
import test from "node:test";
import { cardURL, readCard } from "../docs/postcard.js";
import { demoVillagers } from "../docs/demo.js";

const base = "https://phy041.github.io/pipyard-agents/";
const sample = { number: 1, theme: "sunset", lang: "en" };
const hash = "#card/en/1/sunset";

test("published numbers keep their meaning across languages and fresh copies", () => {
  const names = ["Miso", "Pico", "Bean", "Nori", "Taro", "Peach", "Fig", "Yuzu"];
  const edited = demoVillagers(false);
  edited[0].name = "Synthetic change";
  for (const zh of [true, false]) {
    assert.deepEqual(
      demoVillagers(zh).map((a) => a.name),
      names,
    );
  }
});

test("all 48 postcards round-trip through their canonical public links", () => {
  for (const lang of ["en", "zh"]) {
    for (const theme of ["day", "sunset", "night"]) {
      for (let number = 1; number <= 8; number++) {
        const card = { number, theme, lang };
        const url = cardURL(card);
        assert.equal(url, base + `#card/${lang}/${number}/${theme}`);
        assert.deepEqual(readCard(new URL(url).hash), card);
      }
    }
  }
});

test("private data and local connection details never enter a postcard", () => {
  const url = cardURL({
    ...sample,
    id: "synthetic-session",
    name: "Private title",
    reply: "Private reply",
    token: "example-only",
    origin: "http://localhost",
    hash: "#local=example-only",
  });
  assert.equal(url, base + hash);
  assert.deepEqual(readCard(hash), sample);
});

test("readCard accepts only exact literal fragments", () => {
  for (const input of [
    null,
    undefined,
    1,
    [hash],
    {},
    "",
    hash.slice(1),
    base + hash,
    " " + hash,
    hash + "\n",
    hash + "/",
    hash + "/extra",
    hash + "?id=1",
    hash + "#local=example",
    "#local=example",
    "#card/EN/1/sunset",
    "#card/zh/8/NIGHT",
    "#card/en/1/dawn",
    "#card/fr/1/day",
    ...["0", "9", "-1", "+1", "01", "1.0", "1e0", "%31", "１", ""].map((n) => `#card/zh/${n}/day`),
  ]) {
    assert.equal(readCard(input), null, JSON.stringify(input));
  }
});

test("cardURL rejects invalid values without coercion", () => {
  for (const [field, values] of Object.entries({
    number: [0, 9, -1, 1.5, NaN, Infinity, "1", true, null, undefined],
    theme: ["", "DAY", "dawn", "night#extra", ["day"], null, undefined],
    lang: ["fr", "EN", "zh ", "en/1", ["en"], null, undefined],
  })) {
    for (const value of values) {
      assert.throws(() => cardURL({ ...sample, [field]: value }), RangeError);
    }
  }
});
