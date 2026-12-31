import assert from "node:assert/strict";
import test from "node:test";
import { bindCardCopy, cardURL, readCard } from "../docs/postcard.js";
import { demoVillagers } from "../docs/demo.js";

const base = "https://pipyard.dev/";
const sample = { number: 1, theme: "sunset", lang: "en" };
const hash = "#card/en/1/sunset";

function copyFixture() {
  const button = {}, status = {}, card = { ...sample };
  const link = {
    replaceChildren(origin, breakPoint, fragment) {
      assert.equal(breakPoint, "wbr");
      assert.equal(origin, base);
      this.textContent = origin + fragment;
    },
  };
  const writes = [], selections = [];
  const clipboard = {
    writeText: (url) => new Promise((resolve, reject) => writes.push({ url, resolve, reject })),
  };
  const view = {
    navigator: { clipboard },
    getSelection: () => ({ selectAllChildren: (element) => selections.push(element) }),
  };
  const panel = {
    open: true,
    isConnected: true,
    ownerDocument: { activeElement: button, defaultView: view, createElement: (name) => name },
    querySelector: (id) => ({ "#card-copy": button, "#card-status": status, "#card-link": link })[id],
  };
  const reset = bindCardCopy(panel, card, (en) => en);
  reset();
  return { panel, card, copy: button.onclick, reset, link, status, writes, selections };
}

test("only the latest copy of the same postcard controls status and manual fallback", async () => {
  for (const success of [true, false]) {
    const { copy, link, status, writes, selections } = copyFixture();
    const first = copy();
    const second = copy();
    assert.deepEqual(writes.map((write) => write.url), [base + hash, base + hash]);
    writes[1][success ? "resolve" : "reject"]();
    await second;
    writes[0][success ? "reject" : "resolve"]();
    await first;
    assert.equal(link.hidden, success);
    assert.match(status.textContent, success ? /Copied/ : /manually/);
    assert.deepEqual(selections, success ? [] : [link]);
    if (!success) assert.equal(link.textContent, base + hash);
  }
});

test("editing back to the same card or closing it invalidates pending writes", async () => {
  const { panel, card, copy, reset, link, status, writes } = copyFixture();
  const initial = status.textContent;
  const pending = copy();
  card.number = 3;
  reset();
  card.number = 1;
  reset();
  writes[0].resolve();
  await pending;
  assert.equal(status.textContent, initial);
  const last = copy();
  panel.open = false;
  writes[1].reject();
  await last;
  assert.equal(status.textContent, initial);
  assert.equal(link.hidden, true);
});

test("a clipboard refusal reveals the URL without disturbing focus elsewhere", async () => {
  const { panel, copy, link, selections, writes } = copyFixture();
  const pending = copy();
  panel.ownerDocument.activeElement = null;
  writes[0].reject();
  await pending;
  assert.deepEqual(selections, []);
  assert.equal(link.hidden, false);
  assert.equal(link.textContent, base + hash);
});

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

test("an unset bridge preserves the original URL and parsed fields", () => {
  for (const fields of [{}, { bridge: undefined }, { bridge: null }]) {
    const url = cardURL({ ...sample, ...fields });
    assert.equal(url, base + hash);
    assert.deepEqual(readCard(new URL(url).hash), sample);
  }
});

test("farm mode is opt-in and keeps existing village cards unchanged", () => {
  for (const bridge of [null, "mint", "coral"]) {
    const url = cardURL({ ...sample, bridge });
    assert.equal(cardURL({ ...sample, bridge, farm: false }), url);
    assert.equal(Object.hasOwn(readCard(new URL(url).hash), "farm"), false);
  }
  for (const farm of [null, 0, 1, "false", "true", "farm", [true], {}, new Boolean(true)]) {
    assert.throws(() => cardURL({ ...sample, farm }), RangeError);
  }
});

test("all 144 farm cards round-trip without local connection or session details", () => {
  for (const lang of ["en", "zh"]) {
    for (const theme of ["day", "sunset", "night"]) {
      for (let number = 1; number <= 8; number++) {
        for (const bridge of [null, "coral", "mint"]) {
          const card = { lang, number, theme, farm: true };
          if (bridge) card.bridge = bridge;
          const url = cardURL({
            ...card,
            origin: "http://localhost",
            hash: "#local=synthetic",
            id: "private-session",
            name: "Private title",
            reply: "Private reply",
          });
          const fragment = ["#farm-card", lang, number, theme, bridge].filter(Boolean).join("/");
          assert.equal(url, base + fragment);
          assert.deepEqual(readCard(new URL(url).hash), card);
        }
      }
    }
  }
});

test("farm links reject other prefixes, invalid catalog entries and extra fields", () => {
  for (const fragment of [
    "#farm/zh/1/sunset/mint",
    "#farmcard/zh/1/sunset/mint",
    "#Farm-card/zh/1/sunset/mint",
    "#farm-card/en/9/night",
    "#farm-card/zh/01/day",
    "#farm-card/zh/1/sunset/wood",
    "#farm-card/zh/1/sunset/mint/",
    "#farm-card/zh/1/sunset/mint#local=synthetic",
    "#farm-card/zh/1/sunset/mint?session=private",
    "#farm-card/zh/1/sunset/mint\n",
  ]) {
    assert.equal(readCard(fragment), null, fragment);
  }
});

test("all 96 painted bridge postcards round-trip without private fields", () => {
  for (const lang of ["en", "zh"]) {
    for (const theme of ["day", "sunset", "night"]) {
      for (let number = 1; number <= 8; number++) {
        for (const bridge of ["coral", "mint"]) {
          const card = { lang, number, theme, bridge };
          const url = cardURL({
            ...card,
            id: "synthetic-session",
            name: "Private title",
            reply: "Private reply",
            token: "example-only",
            hash: "#local=example-only",
          });
          assert.equal(url, base + `#card/${lang}/${number}/${theme}/${bridge}`);
          assert.deepEqual(readCard(new URL(url).hash), card);
        }
      }
    }
  }
});

test("bridge colors must be literal whitelist values in both directions", () => {
  const invalidColors = ["", "Mint", " coral", "mint ", "mint\n", "blue", "薄荷绿", "%6dint", "coral/mint"];
  for (const invalid of invalidColors) {
    assert.throws(() => cardURL({ ...sample, bridge: invalid }), RangeError);
    assert.equal(readCard(hash + "/" + invalid), null);
  }
  for (const bridge of [0, false, ["mint"], { toString: () => "coral" }]) {
    assert.throws(() => cardURL({ ...sample, bridge }), RangeError);
  }
  const painted = hash + "/mint";
  for (const input of [[painted], painted + "/", painted + "?x=1", painted + "#local=example"]) {
    assert.equal(readCard(input), null);
  }
});
