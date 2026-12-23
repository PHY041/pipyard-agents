// Pipyard's summer pasture. All drawing is on the same logical grid as the village.
// The skyline, crops and pens are cached. Only the sails and wildlife move each frame.
const cream = "#fff7d4",
  wood = "#844448",
  soil = "#af6543",
  pine = "#276750";
const mint = ["#246458", "#277c60", "#3f9f5d", "#93ce55", "#e2ed70"];
const apple = ["#336044", "#438747", "#6ab53e", "#b3db49", "#eef175"];

function valley(p, rand, bleed, sky) {
  const { r, oval, line } = p;
  const x0 = -bleed,
    w = 520 + 2 * bleed;
  r(x0, -sky, w, 324 + sky * 2, "#91e9ec");
  r(x0, 17, w, 54, "#a9f1eb");
  for (let x = x0; x < 520 + bleed; x += 73 + rand(44)) {
    const y = rand(22) - 3;
    for (let i = 0; i < 3; i++) {
      const a = x + i * 14,
        b = y + rand(5);
      oval(a, b, 19, 8, "#d6ffec");
      oval(a - 1, b - 2, 17, 7, "#fffeeb");
    }
    oval(x + 13, y - 6, 12, 10, "#fffeeb");
    r(x - 27, y + 3, 19, 2, "#fffeeb");
    r(x + 24, y + 11, 36, 1, "#fffeeb");
  }
  // Overlapping hills and sunny strips of distant fields.
  for (let x = x0; x < 520 + bleed; x += 2) {
    const y = Math.round(32 + 11 * Math.sin(x * 0.037) + 5 * Math.cos(x * 0.065));
    r(x, y, 2, 54, "#58b4a2");
    r(x, y, 2, 5, "#77cfad");
    const a = Math.round(48 + 6 * Math.sin(x * 0.051) + 7 * Math.cos(x * 0.032));
    r(x, a, 2, 35, "#92cf64");
    r(x, a, 2, 4, "#bcdf73");
    const b = Math.round(63 + 4 * Math.cos(x * 0.05) + 6 * Math.sin(x * 0.035));
    r(x, b, 2, 35, "#e6d761");
    r(x, b, 2, 2, "#fff08a");
    if (rand(6) === 0) r(x, b + 3, 3, 1, "#f9ed7b");
  }
  for (let x = x0; x < 520 + bleed; x += 4 + rand(6)) {
    const y = 60 + Math.round(Math.sin(x * 0.045) * 6) + rand(4);
    const h = 4 + rand(7);
    oval(x, y, 4, h, "#489064");
    oval(x - 1, y - 2, 3, h - 1, "#62b960");
    if (rand(3) === 0) line(x, y - h - 1, x - 2, y - 4, "#acdc69", 2);
  }
  r(x0, 86, w, 233, "#a6df68");
  for (let i = 0; i < 550; i++) {
    const x = x0 + rand(w),
      y = 87 + rand(181);
    r(x, y, 3 + rand(7), 1, rand(2) ? "#d6f478" : "#89ce56");
    if (i % 4 === 0) {
      r(x + 2, y - 2, 1, 2, "#73bc56");
      r(x + 4, y - 1, 1, 1, pine);
    }
  }
  // A brook curls behind a plank crossing. The bridge coordinates stay fixed.
  r(x0, 295, w, sky + 29, "#48c1d2");
  for (let x = x0; x < 520 + bleed; x += 2) {
    const n = Math.round(4 * Math.sin((x - 260) * 0.035) + 2 * Math.sin((x - 260) * 0.099));
    const y = 277 + n;
    r(x, y - 5, 2, 9, "#73bc56");
    r(x, y - 3, 2, 3, "#4a9e5b");
    r(x, y, 2, 6, "#a35e4e");
    r(x, y, 2, 3, "#e5a85b");
    r(x, y + 5, 2, 2, "#ccfff6");
    r(x, y + 7, 2, 13, "#72dee0");
    r(x, y + 12, 2, 10, "#52cad5");
  }
  for (let i = 0; i < 320; i++) {
    const x = x0 + rand(w),
      y = 291 + rand(112);
    r(x, y, rand(11) + 2, 1, ["#ccfff6", "#72dee0", "#52cad5", "#48b2c8"][rand(4)]);
  }
  for (const x of [9, 84, 176, 320, 351, 496]) {
    const y = 294 + rand(13);
    oval(x, y, 7, 3, "#318f94");
    oval(x, y - 1, 7, 2, "#6ac668");
    r(x, y - 1, 3, 1, "#bfe972");
    r(x - 2, y - 4, 5, 3, "#fe91a2");
    r(x - 1, y - 5, 3, 2, "#fff6bf");
  }
  // Footpath to the barn.
  for (let y = 88; y < 280; y++) {
    const half = 13 + Math.floor((y - 88) / 47) + rand(2);
    r(259 - half, y, 2 * half + 3, 1, "#daa95a");
    r(260 - half, y, 2 * half + 1, 1, "#f9ce79");
    if (rand(3) === 0) r(249 + rand(17), y, 3 + rand(4), 1, rand(2) ? "#fff1ab" : "#e8b564");
  }
}

function rail(p, x, y, w) {
  const { r, cut } = p;
  r(x, y + 1, w + 3, 2, "#77ae49");
  for (const d of [5, 10]) {
    r(x, y - d, w, 4, "#aa6943");
    r(x, y - d, w, 3, "#f1bc75");
    r(x, y - d, w, 1, cream);
  }
  const n = Math.max(1, Math.round(w / 19));
  for (let i = 0; i <= n; i++) {
    const a = x + Math.round((i * w) / n);
    cut(a - 2, y - 13, 6, 16, 1, "#945541");
    r(a - 1, y - 12, 4, 13, "#edb26c");
    r(a - 1, y - 11, 2, 11, "#ffdb8a");
    r(a - 1, y - 13, 4, 3, cream);
    r(a, y - 9, 1, 1, wood);
  }
}

function barn({ r, line, cut, oval, poly }) {
  const red = "#b13e40",
    tile = "#e35a40",
    deep = "#723a49",
    slate = "#34415b",
    trim = "#fff1c6";
  oval(262, 98, 69, 7, "#77b94d");
  // Tin grain silo, behind the gambrel roof.
  cut(304, 29, 33, 69, 4, deep);
  oval(320, 34, 16, 15, slate);
  oval(320, 34, 14, 13, "#7d9ab0");
  oval(316, 31, 9, 9, "#adcacb");
  r(306, 34, 29, 60, "#92a4ad");
  r(307, 34, 23, 60, "#c8d2bb");
  r(311, 34, 5, 60, "#fff2c6");
  for (let y = 35; y <= 91; y += 12) {
    r(305, y, 31, 2, "#778797");
    r(305, y, 31, 1, "#e2ebd0");
  }
  r(317, 16, 7, 4, slate);
  r(318, 15, 5, 2, "#ffbd64");
  // Red boards, white braces and a sunny hay loft.
  r(204, 60, 112, 40, deep);
  r(206, 61, 108, 35, red);
  for (let i = 0; i < 18; i++) {
    r(207 + i * 6, 62, 4, 33, tile);
    r(207 + i * 6, 62, 1, 33, "#ff8954");
  }
  r(205, 95, 110, 3, "#f8ce91");
  for (const sign of [-1, 1]) {
    const x = 260 + sign * 38;
    r(x - 13, 67, 26, 25, red);
    r(x - 11, 69, 22, 21, trim);
    r(x - 8, 71, 16, 16, "#3e4958");
    r(x - 7, 73, 14, 14, "#62b2ba");
    r(x - 6, 73, 5, 2, "#bae8d0");
    r(x - 1, 71, 2, 17, trim);
    r(x - 8, 78, 16, 2, trim);
    r(x - 12, 88, 24, 2, "#fbd089");
    r(258 + sign * 51, 61, 4, 35, trim);
  }
  poly(
    [
      [203, 63],
      [218, 35],
      [260, 18],
      [302, 35],
      [317, 63],
    ],
    deep,
  );
  poly(
    [
      [210, 60],
      [222, 39],
      [260, 22],
      [298, 39],
      [310, 60],
    ],
    "#ff8052",
  );
  for (let i = -7; i <= 7; i++) {
    const y = 25 + 2 * Math.abs(i);
    r(259 + i * 5, y, 3, 59 - y, "#d75141");
  }
  for (const sign of [-1, 1]) {
    const X = (x) => 260 + sign * x - 2;
    for (const [dy, c] of [
      [5, deep],
      [3, trim],
      [0, slate],
      [-3, "#527087"],
      [-5, slate],
    ]) {
      line(X(0), 19 + dy, X(41), 36 + dy, c, 5);
      line(X(41), 36 + dy, X(56), 62 + dy, c, 5);
    }
    line(X(0), 19 - 3, X(41), 36 - 3, "#82a4ad", 2);
    line(X(41), 36 - 3, X(56), 62 - 3, "#82a4ad", 2);
    line(X(15), 39, X(34), 56, trim, 3);
  }
  r(211, 58, 98, 5, deep);
  r(211, 58, 98, 3, trim);
  r(248, 33, 25, 25, deep);
  r(249, 33, 23, 22, trim);
  r(252, 36, 17, 16, "#693947");
  r(253, 37, 15, 4, "#462d43");
  for (let i = 0; i < 6; i++) {
    const x = 253 + i * 2;
    line(x, 51, x + 3, 45 - (i % 3), i % 2 ? "#ffba39" : "#ffe465", 2);
  }
  r(246, 53, 29, 3, "#ffd189");
  // Two cross-braced sliding doors.
  r(238, 63, 45, 37, deep);
  r(240, 63, 41, 36, trim);
  r(243, 66, 35, 33, "#9e3541");
  for (let i = 0; i < 8; i++) r(244 + i * 4, 68, 3, 30, i % 2 ? "#d24c3c" : "#ea6042");
  for (const x of [243, 261]) {
    line(x, 67, x + 14, 94, trim, 3);
    line(x + 14, 67, x, 94, trim, 3);
  }
  r(259, 66, 3, 33, trim);
  r(242, 96, 37, 3, trim);
  r(255, 81, 2, 4, deep);
  r(264, 81, 2, 4, deep);
  r(236, 61, 49, 3, slate);
  r(239, 61, 42, 1, "#8997a4");
  // Ridge pole and a little red rooster weather vane.
  r(259, 3, 2, 13, slate);
  r(251, 9, 19, 2, deep);
  r(252, 7, 3, 2, deep);
  r(252, 11, 3, 2, deep);
  cut(256, 3, 9, 6, 2, "#aa3842");
  r(262, 0, 4, 6, "#db4d40");
  r(266, 2, 2, 2, "#ffbe3b");
  r(254, 1, 2, 5, "#aa3842");
  r(256, 2, 2, 4, "#e55939");
}

function mill(p) {
  const { r, oval, poly, cut, line } = p;
  oval(115, 93, 31, 6, "#77ad47");
  for (const [pad, c] of [
    [0, "#724357"],
    [2, "#e7aa71"],
    [5, "#fff2c6"],
  ]) {
    poly(
      [
        [88 + pad, 94 - Math.floor(pad / 2)],
        [99 + pad, 48],
        [126 - pad, 48],
        [136 - pad, 94 - Math.floor(pad / 2)],
      ],
      c,
    );
  }
  for (const y of [62, 75, 85]) {
    r(99, y, 5, 2, "#dda575");
    r(120, y - 3, 5, 2, "#e5ba87");
  }
  cut(105, 75, 15, 19, 4, "#835042");
  r(105, 81, 15, 13, "#834643");
  r(107, 80, 11, 14, "#d76c49");
  r(109, 78, 7, 16, "#eb8754");
  r(114, 85, 2, 2, cream);
  poly(
    [
      [91, 50],
      [112, 23],
      [133, 50],
    ],
    "#643748",
  );
  poly(
    [
      [95, 48],
      [112, 27],
      [129, 48],
    ],
    "#cf4744",
  );
  poly(
    [
      [96, 48],
      [112, 28],
      [111, 48],
    ],
    "#ff7445",
  );
  r(90, 48, 44, 5, "#704752");
  r(91, 49, 42, 2, "#f5ad65");
  r(94, 65, 36, 4, "#854746");
  r(94, 65, 36, 2, "#ffbb69");
  for (let x = 95; x < 132; x += 6) line(x, 61, x, 66, "#ad6043", 2);
}

function sails({ oval, line, poly }, t) {
  // Each blade rotates around the fixed axle, including its wooden frame.
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.71 + t * 0.038;
    const pt = (d, s) => [
      112 + Math.round(Math.cos(a) * d - Math.sin(a) * s),
      48 + Math.round(Math.sin(a) * d + Math.cos(a) * s),
    ];
    poly([pt(10, 0), pt(11, 6), pt(34, 8), pt(34, 0)], wood);
    poly([pt(11, 1), pt(12, 5), pt(33, 7), pt(33, 1)], "#fffbda");
    for (let d = 14; d < 34; d += 5) line(...pt(d, 1), ...pt(d, d < 22 ? 5 : 6), "#e2a161");
    line(...pt(1, -1), ...pt(35, -1), "#733e42", 3);
    line(...pt(5, -1), ...pt(34, -1), "#dda65c");
  }
  oval(112, 48, 5, 5, "#653b4b");
  oval(112, 47, 4, 4, "#fa9156");
  oval(111, 46, 2, 2, "#ffe88a");
}

function pumpkins({ r, oval }, x, y) {
  oval(x + 1, y + 1, 7, 2, "#6c9647");
  oval(x, y - 3, 7, 5, "#b75031");
  oval(x, y - 4, 7, 4, "#f67a2c");
  oval(x, y - 4, 4, 5, "#dd5b26");
  oval(x, y - 5, 3, 4, "#ffaf30");
  r(x - 2, y - 8, 2, 3, "#ffe971");
  r(x + 4, y - 7, 2, 2, "#ffcc54");
  r(x, y - 11, 2, 4, pine);
  r(x + 1, y - 11, 4, 2, "#419444");
}

function crops(p, rand, x, y, w, n, type) {
  const { r, line, cut, oval } = p;
  const h = 10 * n + 4;
  cut(x - 2, y - 1, w + 5, h + 4, 5, "#87b34a");
  cut(x, y, w, h, 4, soil);
  cut(x + 1, y + 1, w - 2, h - 4, 3, "#e49149");
  for (let j = 0; j < n; j++) {
    const Y = y + 8 + j * 10;
    r(x + 3, Y + 1, w - 7, 2, "#b55f37");
    for (let i = 6; i < w - 4; i += type === "grain" ? 6 : 12) {
      const X = x + i;
      if (type === "grain") {
        for (let k = 0; k < 2; k++) {
          const a = X + k * 3,
            b = Y - 7 - rand(4);
          line(a - 1, Y, a, b, "#eb9529", 2);
          line(a, Y - 1, a, b, "#ffdf44");
          r(a - 1, b, 3, 5, "#ffc335");
          r(a, b - 1, 2, 4, "#fff591");
          r(a + 2, b + 2, 1, 2, "#e79822");
          r(a - 2, b + 4, 3, 1, "#ffef71");
        }
      } else {
        oval(X, Y, 5, 2, "#9a5135");
        oval(X, Y - 2, 5, 3, pine);
        oval(X, Y - 4, 5, 3, "#468e43");
        oval(X - 3, Y - 4, 2, 2, "#8bd23e");
        oval(X + 3, Y - 5, 2, 2, "#459f50");
        r(X - 1, Y - 7, 3, 4, "#badd4d");
        r(X + 2, Y - 7, 3, 1, "#c8f56e");
        if (type === "tomato") {
          cut(X - 2, Y - 4, 6, 5, 1, "#bb3e42");
          r(X - 2, Y - 4, 5, 4, "#ff6244");
          r(X - 1, Y - 4, 2, 1, "#ffe9ac");
        } else {
          cut(X - 2, Y - 4, 5, 4, 1, "#91db51");
          r(X - 2, Y - 4, 4, 1, "#e2f976");
        }
      }
    }
  }
}

function bale({ r, cut, oval }, x, y) {
  oval(x + 2, y + 1, 15, 3, "#81a348");
  cut(x - 13, y - 15, 27, 17, 3, "#ab6032");
  cut(x - 12, y - 15, 25, 15, 2, "#efa12d");
  cut(x - 12, y - 15, 25, 7, 2, "#ffdb56");
  for (let i = 0; i < 7; i++) {
    r(x - 10 + i * 3, y - 14 + (i % 2), 2, 2, "#fff38d");
    r(x - 10 + i * 3, y - 7 + (i % 3), 2, 3, "#ffcc42");
  }
  for (const a of [x - 8, x + 6]) {
    r(a, y - 15, 2, 15, wood);
    r(a, y - 15, 2, 6, "#c16838");
  }
}

function sunflowers({ r, oval }, x, y) {
  for (let i = 0; i < 3; i++) {
    const a = x + i * 9,
      b = y - (i === 1 ? 22 : 14) + i;
    r(a - 1, b, 2, y - b, pine);
    oval(a + (i === 1 ? -3 : 3), b + 8, 3, 2, "#3a9041");
    for (const [dx, dy] of [
      [0, -3],
      [0, 3],
      [-3, 0],
      [3, 0],
      [-2, -2],
      [2, 2],
      [-2, 2],
      [2, -2],
    ])
      oval(a + dx, b + dy, 2, 2, dy > 0 ? "#ffab27" : "#ffde3e");
    oval(a, b, 3, 3, "#b45831");
    oval(a, b, 2, 2, "#6f4041");
    r(a - 1, b - 1, 2, 1, "#cc7740");
  }
}

function paddock(p, g, rand) {
  const { cut, r, oval } = p;
  const half = Math.floor((g.gap * g.count) / 2) + (g.gap === 42 ? 0 : 6);
  const x = g.x - half,
    w = half * 2 + 1,
    y = g.y;
  // A quiet, continuous patch under each working group, with an open gate.
  cut(x, y - 18, w, 39, 11, "#74b952");
  cut(x, y - 20, w, 39, 11, "#e2ed78");
  cut(x + 1, y - 17, w - 2, 34, 10, "#c6e969");
  for (let i = 0; i < g.count * 7; i++) {
    const X = x + 4 + rand(w - 8),
      Y = y - 12 + rand(24);
    r(X, Y, 3, 1, "#def575");
    r(X - 1, Y - 2, 1, 2, "#acd555");
  }
  if (g.gap > 42) {
    for (const X of [x, x + w - 2]) {
      oval(X + 1, y + 9, 5, 2, "#72a74c");
      r(X - 2, y - 7, 6, 17, wood);
      r(X - 1, y - 6, 4, 14, "#d5824a");
      r(X - 1, y - 4, 2, 11, "#ffc065");
      r(X - 2, y - 7, 6, 3, cream);
    }
  }
}

export function drawFarm(p, groups, rand, { tree, bush, flower, bleed, sky }) {
  const { r, oval } = p;
  valley(p, rand, bleed, sky);
  // The orchard continues off the sides on a wide display.
  for (let x = -bleed; x < 520 + bleed; x += 29 + rand(7)) {
    if (x > 200 && x < 321) continue;
    tree(p, x, 83 + rand(10), 0.65 + rand(4) / 10, rand(2) ? mint : apple);
  }
  rail(p, -bleed, 98, bleed + 238);
  rail(p, 282, 98, 238 + bleed);
  mill(p);
  barn(p);
  for (const sign of [-1, 1]) {
    const x = 260 + sign * 193;
    const colors = sign < 0 ? apple : mint;
    tree(p, x, 106, 1.26, colors);
    bush(p, x + sign * 7, 107, 10, 5, mint);
    bush(p, x - sign * 8, 108, 7, 4, apple);
    for (let i = 0; i < 15; i++) {
      const a = x + rand(39) - 19,
        b = 63 + rand(24);
      oval(a, b, 2, 2, "#bf4540");
      r(a - 1, b - 2, 3, 3, "#ff6950");
      r(a - 1, b - 2, 1, 1, "#ffed9e");
    }
    sunflowers(p, 251 + sign * 93, 103);
    for (let i = 0; i < 53; i++) {
      const a = 260 + sign * (23 + rand(206)),
        b = 99 + rand(157);
      flower(p, a, b, [cream, "#ff8764", "#fff16c", cream][rand(4)]);
    }
    for (let k = 0; k < 3; k++) {
      const a = 260 + sign * (211 + k * 5);
      bush(p, a, 260 - k * 5, 11, 6, k % 2 ? mint : apple);
    }
  }
  // Twin fields on both sides leave the entire 24-member grid accessible.
  for (let x = -144; x < 650; x += 64) {
    if (x + 58 > 0 && x < 520) continue;
    crops(p, rand, x, 115, 57, 13, rand(2) ? "grain" : "cabbage");
  }
  crops(p, rand, 2, 115, 49, 5, "grain");
  crops(p, rand, 4, 176, 46, 4, "cabbage");
  crops(p, rand, 469, 114, 48, 5, "tomato");
  crops(p, rand, 470, 176, 48, 5, "grain");
  for (const x of [24, 486]) tree(p, x, 250, 1.06, mint);
  for (const x of [59, 460]) bush(p, x, 174, 8, 6, apple);
  if (groups.length <= 2) {
    crops(p, rand, 99, 121, 111, 2, "grain");
    crops(p, rand, 309, 121, 111, 2, "cabbage");
    crops(p, rand, 99, 222, 111, 2, "tomato");
    crops(p, rand, 309, 222, 111, 2, "grain");
  }
  if (groups.length <= 4) {
    if (!groups.some((g) => g.count >= 3)) {
      bale(p, 73, 158);
      bale(p, 81, 146);
      bale(p, 92, 159);
      pumpkins(p, 425, 156);
      pumpkins(p, 439, 158);
      sunflowers(p, 69, 224);
      bale(p, 431, 222);
    }
  }
  for (const g of groups) paddock(p, g, rand);
  rail(p, 36, 267, 194);
  rail(p, 290, 267, 194);
  for (const x of [46, 216, 285, 444]) {
    for (let i = 0; i < 8; i++) flower(p, x + rand(19), 266 + rand(6), i % 2 ? "#fff9d8" : "#ff7c64");
  }
  for (const x of [119, 139, 189, 362, 385, 401]) pumpkins(p, x, 270 - rand(4));
  sunflowers(p, 66, 265);
  sunflowers(p, 417, 268);
  bale(p, 310, 269);
  bale(p, 331, 269);
  if (groups.length <= 4) bale(p, 320, 256);
  for (const x of [177, 344]) bush(p, x, 103, 9, 4, apple);
  for (let i = 0; i < 22; i++) flower(p, 178 + rand(24), 99 + rand(8), i % 2 ? cream : "#ff805d");
  // The matching button is placed in scene.js in world coordinates.
  oval(260, 193, 12, 3, "#d49a57");
  r(258, 178, 5, 17, wood);
  r(259, 181, 2, 12, "#dd8645");
  p.cut(250, 164, 21, 17, 3, "#7a3c43");
  p.cut(251, 165, 19, 14, 3, "#c8413f");
  p.cut(252, 165, 15, 14, 3, "#fe6747");
  r(254, 166, 11, 1, "#ffba65");
  r(254, 169, 11, 2, "#853b3b");
  r(255, 173, 9, 5, cream);
  p.line(255, 173, 259, 176, "#ffa14c");
  p.line(259, 176, 263, 173, "#ffa14c");
  r(268, 158, 2, 14, "#784548");
  r(270, 158, 6, 5, "#ec4047");
  r(271, 159, 4, 1, "#ffad5a");
}

export function farmAir(p, t) {
  const { r, oval } = p;
  sails(p, t);
  // Two ducklings and their parent follow the ripples downstream.
  for (let i = 0; i < 3; i++) {
    const x = 392 + i * 19 + Math.round(24 * Math.sin(t * 0.031)),
      y = 301 + Math.round(3 * Math.sin(t * 0.16 - i)) - i * 2;
    const c = i === 2 ? "#fffbe9" : "#ffe249";
    r(x - 9, y + 4, 14, 1, "#ccfff6");
    r(x - 12, y + 2, 4, 1, "#8af4df");
    oval(x, y, i === 2 ? 8 : 5, i === 2 ? 4 : 3, c);
    oval(x + 4, y - 3, i === 2 ? 4 : 3, i === 2 ? 4 : 3, c);
    r(x - 3, y - 1, 5, 2, i === 2 ? "#f2d7a0" : "#ffb13f");
    r(x + 6, y - 4, 1, 2, "#544057");
    r(x + 7, y - 3, 3, 2, "#f17a41");
  }
  for (const sign of [-1, 1]) {
    const a = 260 + sign * 66 + Math.round(Math.cos(0.057 * t) * 16),
      b = 180 + Math.round(Math.sin(t * 0.19 + sign) * 4);
    const w = t % 4 < 2 ? 1 : 3;
    r(a, b, 1, 3, pine);
    r(a - w, b - 2, w, 4, cream);
    r(a + 1, b - 2, w, 4, "#ffb04f");
  }
}
