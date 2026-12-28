import { demoVillagers } from "./demo.js";
import { drawFarm, farmAir } from "./farm.js";
import { animalPortrait, livestock } from "./livestock.js";
/* Pipyard — original pixel sprites. The terrain is painted once per layout.
   All positions, including hit areas, use the same low-resolution world grid. */
const ink = "#322e50",
  white = "#fff9df",
  bark = "#824456",
  leaf = "#256457";
const W = 520,
  H = 324,
  bleed = 180,
  sky = 96;
const layerCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};
const round = Math.round;
const seq = (seed) => (n) => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n;
const hash = (id) =>
  [...String(id)].reduce((v, c) => Math.imul(v ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);

function paint(canvas, options) {
  const ctx = canvas.getContext("2d", options);
  ctx.imageSmoothingEnabled = false;
  function r(x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.fillRect(round(x), round(y), round(w), round(h));
  }
  function line(x, y, X, Y, c, weight = 1) {
    const n = Math.max(Math.abs(X - x), Math.abs(Y - y), 1);
    for (let i = 0; i <= n; i++) r(x + ((X - x) * i) / n, y + ((Y - y) * i) / n, weight, weight, c);
  }
  function oval(x, y, w, h, c) {
    for (let j = -h; j <= h; j++) {
      const u = round(w * Math.sqrt(1 - (j * j) / (h + 0.2) ** 2));
      r(x - u, y + j, 2 * u + 1, 1, c);
    }
  }
  function cut(x, y, w, h, d, c) {
    r(x, y + d, w, h - d * 2, c);
    for (let i = 0; i < d; i++) {
      r(x + d - i, y + i, w - 2 * (d - i), 1, c);
      r(x + d - i, y + h - i - 1, w - 2 * (d - i), 1, c);
    }
  }
  function poly(points, c) {
    const ys = points.map((p) => p[1]);
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      const edges = [];
      points.forEach(([x0, y0], i) => {
        const [x1, y1] = points[(i + 1) % points.length];
        if (y0 > y !== y1 > y) edges.push(round(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)));
      });
      edges.sort((a, b) => a - b);
      for (let i = 0; i < edges.length; i += 2) r(edges[i], y, edges[i + 1] - edges[i] + 1, 1, c);
    }
  }
  return { ctx, r, line, oval, cut, poly };
}

// Team pens use the same pixel grid and animal identities as the main map.
export function penArt(canvas) {
  return { brush: paint(canvas), hash };
}

const enamel = [
  ["#fff5db", "#eab383", "#b9685b"],
  ["#ffbe90", "#ec7766", "#b05b66"],
  ["#9be7ff", "#62a8e6", "#5966ad"],
  ["#b6f0b1", "#59bb8f", "#3b7f83"],
  ["#e2c9ff", "#b298f1", "#8066b9"],
  ["#ffaec7", "#ea7292", "#b85075"],
  ["#ffdf7e", "#f5a341", "#c2704d"],
  ["#84efdd", "#40b8c4", "#456ea4"],
];

function sprout({ r }, x, y, sway) {
  r(x, y - 2, 1, 4, leaf);
  r(x - 4 + sway, y - 3, 4, 3, leaf);
  r(x - 5 + sway, y - 3, 2, 2, leaf);
  r(x - 4 + sway, y - 4, 3, 2, "#a3ee61");
  r(x - 2 + sway, y - 2, 2, 1, "#54bb5b");
  r(x + 1 + sway, y - 4, 4, 3, leaf);
  r(x + 3 + sway, y - 5, 3, 3, leaf);
  r(x + 2 + sway, y - 4, 3, 2, "#68d956");
  r(x + 3 + sway, y - 5, 2, 1, "#dcff88");
}

function robot(p, x, y, id, frame = 0, blink = false, side = 0) {
  const { r, cut, line } = p;
  const [top, mid, low] = enamel[id % enamel.length];
  const ear = (id >>> 8) % 6;
  if (ear === 0 || ear === 3) {
    // Cat or bunny ears.
    const d = ear === 3 ? 2 : 0;
    for (const i of [-1, 1]) {
      cut(x + 6 * i - 2, y - 12 - d, 5, 8, 1, ink);
      r(x + 6 * i - 1, y - 11 - d, 3, 6, top);
      r(x + 6 * i, y - 10 - d, 1, 4, "#ff9185");
    }
  } else if (ear === 1) {
    for (const i of [-1, 1]) {
      cut(x + 7 * i - 3, y - 10, 7, 7, 2, ink);
      cut(x + 7 * i - 2, y - 9, 5, 5, 1, mid);
      r(x + 7 * i - 1, y - 8, 3, 3, "#ffc399");
    }
  } else if (ear === 2) {
    line(x - 6, y - 7, x - 8, y - 10, ink);
    line(x + 6, y - 7, x + 8, y - 10, ink);
    r(x - 10, y - 12, 3, 3, ink);
    r(x + 8, y - 12, 3, 3, ink);
    r(x - 9, y - 12, 2, 2, "#ffbf43");
    r(x + 8, y - 12, 2, 2, "#ffbf43");
  }
  for (const j of [-1, 1]) {
    cut(x + 10 * j - 2, y - 3, 5, 8, 1, ink);
    r(x + 10 * j - 1, y - 2, 3, 5, low);
    r(x + 10 * j - 1, y - 2, 3, 2, mid);
  }
  cut(x - 10, y - 8, 21, 17, 4, ink);
  cut(x - 9, y - 7, 19, 15, 3, low);
  cut(x - 9, y - 7, 19, 13, 3, mid);
  cut(x - 9, y - 7, 18, 11, 3, top);
  r(x - 6, y - 6, 5, 1, "#ffffff");
  r(x - 7, y - 5, 2, 1, "#ffffff");
  const X = x + side;
  cut(X - 8, y - 4, 17, 11, 3, low);
  cut(X - 8, y - 3, 17, 10, 3, "#fff8e5");
  r(X - 6, y + 3, 3, 1, "#ff938c");
  r(X + 4, y + 3, 3, 1, "#ff938c");
  for (const dx of [-4, 4]) {
    const xx = X + dx;
    if (blink) r(xx - 1, y + 1, 3, 1, ink);
    else {
      cut(xx - 1, y - 2, 3, 5, 1, ink);
      r(xx - 1, y - 1, 1, 1, "#ffffff");
      r(xx, y + 2, 1, 1, "#725c92");
    }
  }
  r(X - 1, y + 3, 3, 1, ink);
  if ((id >>> 16) % 2 === 0 && !blink) r(X, y + 4, 1, 1, "#f18589");
  sprout(p, x, y - 8, frame);
}

export function drawPortrait(canvas, agent, farm = false) {
  canvas.width = canvas.height = 28;
  canvas.style.imageRendering = "pixelated";
  if (farm) animalPortrait(paint(canvas), hash(agent.id));
  else robot(paint(canvas), 14, 15, hash(agent.id));
}

function flower({ r }, x, y, c) {
  r(x, y, 1, 3, "#519855");
  r(x - 1, y + 1, 3, 1, "#429658");
  r(x - 1, y - 1, 3, 1, c);
  r(x, y - 2, 1, 3, c);
  r(x, y - 1, 1, 1, "#ffa847");
}

function sparkle({ r }, x, y, c, s = 1) {
  r(x - s, y, s * 2 + 1, 1, c);
  r(x, y - s - 1, 1, s * 2 + 3, c);
}

function water(p, rand) {
  const { r, oval } = p;
  r(-bleed, -sky, W + 2 * bleed, H + 2 * sky, "#91e9ec");
  r(-bleed, 23, W + 2 * bleed, 35, "#a9f1eb");
  r(-bleed, 48, W + 2 * bleed, H - 48, "#72dee0");
  r(-bleed, 86, W + 2 * bleed, H - 86, "#5ed5d9");
  r(-bleed, 155, W + 2 * bleed, H - 155, "#52cad5");
  r(-bleed, 240, W + 2 * bleed, H + sky - 240, "#48c1d2");
  for (let i = 0; i < 690; i++) {
    const x = rand(W + 2 * bleed) - bleed,
      y = rand(H + sky - 48) + 48;
    const c = i % 4 === 0 ? "#ccfff6" : i % 3 === 0 ? "#228ab733" : "#dcffef55";
    r(x, y, rand(15) + 2, 1, c);
    if (rand(2)) r(x + rand(6) + 2, y + 1, rand(8) + 1, 1, c);
  }
  // Banks of clouds at the horizon.
  for (const [x, y, k] of [
    [-167, 37, 18],
    [-86, 41, 13],
    [9, 35, 23],
    [85, 43, 14],
    [188, 41, 15],
    [344, 37, 19],
    [417, 44, 15],
    [498, 35, 22],
    [579, 42, 18],
    [665, 39, 18],
  ]) {
    for (let j = 0; j < 7; j++) {
      const h = rand(k) + 5;
      oval(x - 55 + j * 18, y - h / 2, 21, h, "#e0ffef");
      oval(x - 55 + j * 18 - 3, y - h / 2 - 4, 18, h - 2, "#fffeeb");
    }
    r(x - 68, y + 1, 137, 4, "#e0ffef");
    r(x - 75, y + 5, 131, 2, "#c5f8ea");
  }
  for (let i = 0; i < 65; i++) r(rand(W + 2 * bleed) - bleed, rand(18) + 39, rand(40) + 5, 2, "#d6ffec");
  // Small outcrops around the edges of ultrawide displays.
  for (const [x, y] of [
    [-79, 118],
    [600, 235],
    [-132, 274],
    [668, 106],
  ]) {
    oval(x, y, 35, 8, "#92ebe0");
    oval(x, y - 4, 30, 9, "#328e92");
    oval(x, y - 7, 29, 10, "#d69b65");
    oval(x, y - 10, 28, 10, "#ffdfa0");
    oval(x - 1, y - 11, 23, 9, "#ace66e");
    tree(p, x - 5, y - 12, 0.73, mint);
    bush(p, x + 9, y - 9, 8, 5, greens);
  }
}

// A stepped, grass-topped escarpment. Offset the same contour for each stratum.
const edge = [
  [14, 168],
  [23, 143],
  [42, 136],
  [42, 101],
  [66, 91],
  [82, 80],
  [82, 71],
  [124, 55],
  [161, 62],
  [198, 47],
  [297, 43],
  [362, 63],
  [401, 54],
  [461, 76],
  [461, 89],
  [482, 99],
  [482, 126],
  [501, 134],
  [509, 158],
  [496, 172],
  [496, 190],
  [486, 195],
  [487, 223],
  [455, 238],
  [455, 246],
  [408, 266],
  [377, 266],
  [350, 277],
  [299, 277],
  [271, 288],
  [238, 288],
  [210, 277],
  [160, 277],
  [129, 265],
  [100, 265],
  [60, 249],
  [60, 239],
  [31, 225],
  [31, 199],
  [21, 192],
  [21, 173],
];
function terrain(p, rand) {
  const { r, oval, poly, cut } = p;
  function layer(dy, dx, c) {
    poly(
      edge.map(([x, y]) => [x + (x < 260 ? -dx : dx), y + dy]),
      c,
    );
  }
  layer(26, 7, "#8af4df");
  layer(24, 4, "#ccfff0");
  layer(24, 1, "#2c8494");
  layer(21, 0, "#634856");
  for (let i = 0; i < edge.length; i++) {
    const [x, y] = edge[i],
      [X, Y] = edge[(i + 1) % edge.length];
    if (X > x) continue;
    const light = Y > y;
    const c = light ? "#c38665" : "#e9af72",
      shade = light ? "#996067" : "#c47d5e";
    poly(
      [
        [x, y],
        [X, y - 2],
        [X, Y + 19],
        [x, y + 19],
      ],
      shade,
    );
    poly(
      [
        [x, y],
        [X, y - 2],
        [X, Y + 16],
        [x, y + 16],
      ],
      c,
    );
    for (let j = 1; j < x - X; j++) {
      const row = round(y + (j * (Y - y)) / (x - X));
      if (rand(8) === 0) r(x - j, row + 7, 1, rand(5) + 2, shade);
      if (rand(3) === 0) r(x - j, row + 17, 1, 2, shade);
      if (rand(9) === 0) r(x - j, row + 12, 2, 2, "#ffd891");
    }
  }
  layer(9, 0, "#97545f");
  layer(7, 0, "#348263");
  layer(4, 0, "#74bf57");
  layer(0, 0, "#e7f578");
  layer(-2, -2, "#a6df68");
  for (let i = 0; i < edge.length; i++) {
    const [x, y] = edge[i],
      [X, Y] = edge[(i + 1) % edge.length];
    if (X >= x) continue;
    for (let j = 6; j < x - X - 2; j += rand(14) + 6) {
      const row = round(y + (j * (Y - y)) / (x - X));
      const h = rand(9) + 3;
      r(x - j, row, 1, h, "#31775c");
      for (let k = 0; k < h; k += 3) {
        r(x - j + (k % 2 === 1 ? 0 : -2), row + k, 3, 2, "#4ca85a");
        r(x - j - 1, row + k, 1, 1, "#bde965");
      }
    }
  }
  for (let i = 0; i < 920; i++) {
    const x = rand(436) + 42,
      y = rand(193) + 69;
    if (
      y > 272 - Math.max(0, Math.abs(x - 260) - 121) * 0.6 ||
      y < 63 + Math.max(0, Math.abs(x - 260) - 130) * 0.51
    )
      continue;
    if (i % 7 === 0) {
      r(x, y, 1, 2, "#73bc56");
      r(x + 2, y - 1, 1, 3, "#73bc56");
      r(x + 4, y, 1, 1, "#73bc56");
    } else r(x, y, rand(5) + 1, 1, i % 2 ? "#d6f478" : "#89ce56");
  }
  for (let j = 0; j < 39; j++) {
    const y = 97 + j * 5,
      x = 260 + round(Math.sin(j / 5) * 2);
    if (y > 285) break;
    r(x - 15 - rand(3), y - 2, 33, 5, "#d6d76e");
    r(x - 13 - rand(2), y - 3, 29, 5, "#f8d789");
    for (let i = 0; i < 3; i++) r(x + rand(23) - 12, y, rand(4) + 1, 1, i ? "#ffe6a2" : "#ecbd76");
  }
  for (const x of [49, 471]) cut(x - 9, 137, 18, 51, 4, "#99d45b");
}

const greens = ["#1b6861", "#28906b", "#43b567", "#7ed75c", "#bced6a"];
const amber = ["#576c56", "#92a950", "#c7d54c", "#eded70", "#fff493"];
const pink = ["#904867", "#c65f80", "#ed8393", "#ffadac", "#ffe0bc"];
const mint = ["#216661", "#238875", "#35b884", "#5ad797", "#99ed98"];

function bush(p, x, y, w, h, colors = greens) {
  const { oval, r } = p,
    rand = seq(x * 789 + y * 457);
  const [dark, shade, base, light, shine] = colors;
  oval(x, y, w + 1, h + 1, dark);
  oval(x, y - 1, w, h, shade);
  oval(x - 1, y - 2, w - 1, h - 1, base);
  for (let i = 0; i < w; i++) {
    const xx = x + rand(w * 2) - w;
    const yy = round(y - Math.sqrt(Math.max(0, 1 - ((xx - x) / w) ** 2)) * h) + rand(h + 2) - 4;
    const c = yy < y - h * 0.6 ? light : i % 3 === 0 ? shade : base;
    const n = rand(3) + 2;
    oval(xx, yy, n, n - 1, c);
    if (i % 2) r(xx - 1, yy - n + 1, 2, 1, c === light ? shine : light);
  }
}

function tree(p, x, y, s = 1, colors = greens) {
  const { r, oval, line, cut } = p,
    rand = seq(x * 97 + y * 37),
    t = round(10 * s);
  oval(x + 3, y, 2 * t, 5, "#6fba56");
  oval(x + 1, y, t, 3, "#539851");
  cut(x - 5, y - 23, 10, 25, 2, "#644557");
  r(x - 3, y - 20, 6, 21, "#985644");
  r(x - 3, y - 14, 2, 13, "#c67f4d");
  r(x - 5, y - 2, 3, 2, "#aa6842");
  line(x - 10, y - 18, x - 2, y - 9, "#764046", 3);
  line(x + 2, y - 9, x + 9, y - 19, "#855049", 3);
  const Y = y - round(25 * s);
  bush(p, x, Y, round(1.86 * t), round(1.31 * t), colors);
  for (const [a, b, k] of [
    [0.99, 0.16, 0.95],
    [-1.05, 0.22, 1],
    [-0.08, 0.4, 1.1],
    [0.68, -0.77, 1],
    [-0.74, -0.81, 1],
    [-0.1, -1.3, 1.05],
  ]) {
    const X = round(x + t * a),
      yy = round(Y + t * b),
      radius = round(t * k);
    bush(p, X, yy, radius, round(radius * 0.76), colors);
    if (colors === greens && rand(4) === 0) {
      cut(X, yy + 2, 5, 5, 1, "#bb5463");
      r(X, yy + 2, 4, 3, "#ff8757");
      r(X + 1, yy + 2, 2, 1, "#ffeaa7");
    }
  }
}

function windowBox({ r, cut }, x, y) {
  cut(x - 8, y - 2, 17, 18, 3, bark);
  cut(x - 7, y, 15, 13, 2, "#744d62");
  cut(x - 6, y, 13, 12, 2, "#4d7990");
  r(x - 6, y + 4, 13, 8, "#71b9bb");
  r(x - 6, y + 8, 13, 4, "#b5e9cf");
  r(x, y, 1, 12, "#fff5b5");
  r(x - 6, y + 4, 13, 1, "#fff5b5");
  r(x - 5, y + 1, 2, 2, white);
  r(x + 4, y + 6, 1, 2, white);
  r(x - 9, y + 12, 19, 3, "#8c4756");
  r(x - 8, y + 12, 17, 1, "#ffca76");
}

function hall(p) {
  const { r, oval, line, cut, poly } = p;
  const rand = seq(189);
  oval(263, 95, 74, 8, "#8fc158");
  oval(262, 96, 62, 5, "#679955");
  r(207, 63, 107, 34, bark);
  r(209, 66, 103, 29, "#ffdb91");
  r(209, 66, 103, 9, "#c97c59");
  for (const x of [209, 235, 285, 309]) {
    r(x, 71, 3, 23, "#ab5b49");
    r(x, 72, 1, 20, "#e59b51");
  }
  r(208, 91, 104, 3, "#c27655");
  r(208, 91, 104, 1, "#ffecac");
  for (const x of [223, 297]) windowBox(p, x, 76);
  // Chimney, teal dormer and overlapping rows of clay tiles.
  r(286, 27, 12, 27, bark);
  r(287, 29, 9, 20, "#ffe19c");
  r(293, 29, 3, 20, "#cc7963");
  r(287, 33, 4, 2, "#d58057");
  cut(284, 25, 16, 6, 1, bark);
  r(285, 26, 14, 3, "#f78c53");
  poly(
    [
      [204, 65],
      [219, 36],
      [300, 36],
      [317, 65],
      [317, 71],
      [204, 71],
    ],
    "#693b4f",
  );
  r(216, 36, 88, 4, bark);
  r(217, 36, 86, 1, "#ffd585");
  for (let i = 0; i < 5; i++) {
    const y = 40 + i * 6,
      start = 216 - i * 3;
    for (let x = start; x < 519 - start; x += 9) {
      cut(x, y, 11, 7, 1, "#a24b4e");
      cut(x, y, 10, 6, 1, rand(3) ? "#e96245" : "#ef7850");
      r(x + 1, y, 7, 2, "#ffae5a");
      r(x + 1, y + 2, 2, 2, "#ff8652");
      r(x + 7, y + 1, 2, 3, "#d85948");
    }
  }
  for (const x of [224, 295]) {
    cut(x - 8, 51, 17, 13, 1, "#733e56");
    r(x - 6, 50, 13, 12, "#ffd899");
    cut(x - 4, 52, 9, 9, 2, "#4a5276");
    r(x - 3, 56, 7, 4, "#83bac1");
    r(x, 53, 1, 7, white);
    r(x - 3, 56, 7, 1, white);
    poly(
      [
        [x - 10, 52],
        [x, 43],
        [x + 10, 52],
      ],
      "#684054",
    );
    poly(
      [
        [x - 7, 50],
        [x, 44],
        [x + 7, 50],
      ],
      "#499d9a",
    );
    r(x - 8, 61, 17, 2, "#894e50");
  }
  // Lobby with projecting gable and bell clock.
  r(240, 52, 41, 47, bark);
  r(242, 53, 37, 44, "#edaf66");
  r(244, 54, 32, 41, "#ffe3a4");
  poly(
    [
      [238, 56],
      [260, 31],
      [282, 56],
    ],
    "#ffdb91",
  );
  for (const x of [242, 276]) {
    r(x, 52, 3, 43, "#b65a44");
    r(x, 54, 1, 40, "#ed9856");
    r(x - 1, 91, 5, 6, bark);
  }
  for (const s of [-1, 1]) {
    line(260, 28, 260 + s * 24, 54, ink, 5);
    line(260, 28, 260 + s * 24, 54, "#a24b4d", 4);
    line(260, 28, 260 + s * 24, 54, "#ffae50", 2);
    line(260, 28, 260 + s * 24, 54, "#ffe092");
  }
  r(247, 64, 27, 3, "#c47952");
  r(245, 66, 31, 2, bark);
  oval(260, 52, 11, 11, "#b46c4b");
  oval(260, 51, 10, 10, bark);
  oval(260, 51, 9, 9, "#f4af4e");
  oval(260, 51, 7, 7, "#fff6cb");
  for (const [x, y] of [
    [260, 45],
    [260, 57],
    [254, 51],
    [266, 51],
  ])
    r(x, y, 1, 1, bark);
  line(260, 51, 256, 48, ink);
  line(260, 51, 264, 46, ink);
  r(259, 50, 3, 3, bark);
  r(259, 13, 2, 15, bark);
  oval(260, 12, 2, 2, "#fff8a6");
  cut(250, 71, 21, 29, 6, bark);
  cut(252, 73, 17, 27, 5, "#4c4c69");
  cut(253, 74, 15, 24, 4, "#538085");
  cut(253, 81, 15, 18, 1, "#436577");
  r(260, 74, 1, 23, ink);
  r(254, 78, 13, 1, "#d9b56e");
  r(258, 88, 1, 2, "#ffde74");
  r(262, 88, 1, 2, "#ffde74");
  for (let j = 0; j < 3; j++) {
    r(248 - 2 * j, 96 + j * 3, 25 + 4 * j, 3, "#ab664a");
    r(248 - 2 * j, 96 + j * 3, 25 + 4 * j, 2, "#ffdc90");
  }
  for (const x of [247, 273]) {
    r(x - 2, 73, 5, 8, bark);
    r(x - 1, 75, 3, 4, "#fff176");
    r(x, 76, 1, 2, white);
    pot(p, x, 99);
  }
}

function pot(p, x, y) {
  const { r, cut } = p;
  cut(x - 5, y - 8, 11, 9, 2, "#924f52");
  r(x - 4, y - 7, 8, 6, "#f09054");
  r(x - 5, y - 7, 10, 2, "#ffce71");
  r(x + 1, y - 4, 3, 3, "#d37150");
  bush(p, x, y - 10, 5, 3, mint);
  flower(p, x - 1, y - 13, "#ffed6a");
}

function pennants({ line, poly, r }, x, y, X, Y, sag) {
  const yy = (i) => round(y + (Y - y) * i + Math.sin(i * Math.PI) * sag);
  for (let i = 0; i < 12; i++) {
    const a = round(x + ((X - x) * i) / 12),
      b = round(x + ((X - x) * (i + 1)) / 12);
    const h = yy(i / 12),
      k = yy((i + 1) / 12);
    if (i > 0 && i < 11) {
      const c = ["#e96758", "#ffe277", "#ffefbd", "#49a9af"][i % 4];
      poly(
        [
          [a + 1, h + 1],
          [b - 1, k + 1],
          [round((a + b) / 2), round((h + k) / 2) + 7],
        ],
        c,
      );
      r(a, h, 2, 2, white);
    }
    line(a, h, b, k, "#78525b");
  }
}

function pool(p, x, y) {
  const { oval, r } = p;
  for (const [dy, w, h, c] of [
    [0, 36, 16, "#d0e86b"],
    [-2, 34, 15, "#5eac5a"],
    [-1, 33, 14, "#448d67"],
    [1, 33, 13, "#3eaabb"],
    [3, 32, 11, "#4cd4ce"],
    [5, 27, 8, "#72e6cc"],
  ])
    oval(x, y + dy, w, h, c);
  for (const [a, b] of [
    [-19, -5],
    [-12, 0],
    [22, -3],
    [16, 5],
  ]) {
    oval(x + a, y + b, 5, 2, "#388f66");
    oval(x + a, y + b - 1, 4, 1, "#ace462");
    r(x + a + 2, y + b - 1, 2, 1, "#5ac1bc");
  }
  flower(p, x - 20, y - 6, "#ffd3d6");
  flower(p, x + 21, y - 5, "#fffeca");
}

function deck(p, x, y, n, gap, rand) {
  const { cut, r } = p;
  const w = n * gap + 3,
    h = gap - 5,
    X = round(x - w / 2),
    Y = round(y - h / 2 - 3);
  cut(X + 1, Y + 4, w, h, 5, "#80bf54");
  cut(X, Y + 2, w, h, 5, "#c38850");
  cut(X, Y, w, h, 5, "#ecb56b");
  cut(X + 1, Y, w - 2, h - 2, 4, "#ffe0a0");
  for (let j = 0; j < h - 6; j += 5) {
    const s = j === 0 ? 5 : 3;
    r(X + s, Y + j + 2, w - 2 * s, 4, rand(2) ? "#f8ce83" : "#ffdb91");
    r(X + s, Y + j + 5, w - 2 * s, 1, "#ecc07a");
    for (let k = X + 5 + rand(23); k < X + w - 8; k += 35) {
      r(k, Y + j + 2, 1, 4, "#ebbb71");
      r(k + 3, Y + j + 3, 4, 1, "#ffe3a2");
    }
  }
  for (const xx of [X + 3, X + w - 7])
    for (const yy of [Y + 2, Y + h - 7]) {
      cut(xx, yy, 5, 5, 1, "#bd7c50");
      cut(xx, yy, 5, 4, 1, "#ffebad");
      r(xx + 1, yy + 1, 3, 2, "#edaa60");
    }
}

function fountain({ r, oval, cut, line }, x, y) {
  oval(x, y + 2, 20, 9, "#9fbc62");
  oval(x, y, 19, 9, "#8a7880");
  oval(x, y - 2, 19, 9, "#c2a184");
  oval(x, y - 5, 19, 9, "#fff0be");
  oval(x, y - 5, 16, 7, "#4f9699");
  oval(x, y - 4, 16, 6, "#6ed6d1");
  r(x - 4, y - 17, 9, 15, "#b98e74");
  r(x - 3, y - 17, 5, 15, "#ffdf9b");
  oval(x, y - 17, 10, 5, "#ba856d");
  oval(x, y - 19, 11, 5, "#ffebb3");
  oval(x, y - 19, 9, 3, "#53c4c8");
  for (const i of [-1, 1]) {
    line(x + i * 8, y - 18, x + i * 10, y - 5, "#b2f8ea", 2);
    oval(x + i * 10, y - 4, 4, 1, white);
  }
  cut(x - 2, y - 26, 5, 10, 2, "#f48a48");
  oval(x, y - 27, 4, 4, "#d67743");
  oval(x - 1, y - 28, 3, 3, "#ffd44e");
  r(x - 2, y - 30, 2, 2, white);
}

const dockX = 260,
  dockY = 279;

function checkBridgeChoice(choice) {
  if (choice !== null && choice !== "mint" && choice !== "coral")
    throw new RangeError("Unknown bridge color");
}

function dock(p, x, y, choice) {
  const { r, cut, oval } = p;
  oval(x, y + 19, 23, 7, "#359db4");
  if (choice) {
    paintedDock(p, x, y, choice);
    return;
  }
  for (let i = 0; i < 9; i++) {
    r(x - 16, y + i * 4, 33, 5, "#8c4e54");
    r(x - 16, y + i * 4, 33, 3, "#e28f51");
    r(x - 16, y + i * 4, 33, 1, "#ffca76");
    r(x + (i % 3) * 6 - 9, y + i * 4 + 2, 4, 1, "#f5bb70");
  }
  for (const a of [-17, 17])
    for (const b of [-2, 14, 30]) {
      cut(x + a - 3, y + b - 4, 7, 11, 1, bark);
      r(x + a - 2, y + b, 3, 6, "#da814d");
      r(x + a + 2, y + b, 1, 6, "#8c4852");
      oval(x + a, y + b - 4, 3, 2, "#ffde8b");
      r(x + a - 1, y + b - 4, 3, 1, "#e3974f");
    }
}

function paintedDock(p, x, y, choice) {
  const { r, cut, oval, line } = p;
  const [outline, shade, main, alternate, rim, shine] =
    choice === "mint"
      ? ["#24566a", "#218980", "#52d8ac", "#71e4be", "#b2f7cc", "#e0ffe6"]
      : ["#833e55", "#cc4958", "#ff7666", "#ff8d75", "#ffc696", "#ffefc4"];
  // Rounded fascia, alternating planks and brass pegs.
  cut(x - 18, y - 1, 37, 39, 2, outline);
  for (let i = 0; i < 9; i++) {
    const yy = y + 4 * i;
    r(x - 16, yy, 33, 4, shade);
    r(x - 16, yy, 33, 3, i % 2 ? alternate : main);
    r(x - 14, yy, 29, 1, rim);
    r(x - 10 + ((i * 7) % 16), yy + 2, 5, 1, rim);
    for (const s of [-1, 1]) r(x + 12 * s, yy + 1, 1, 1, outline);
  }
  // Gold rope along each edge, topped with acorn-shaped lights.
  for (const s of [-1, 1]) {
    const xx = x + 17 * s;
    r(xx - 2, y, 5, 34, outline);
    r(xx - 1, y, 3, 34, "#ffb348");
    r(xx - 1, y, 1, 32, "#fff3a4");
    for (const dy of [-2, 14, 30]) {
      const yy = y + dy;
      cut(xx - 4, yy - 5, 9, 12, 2, outline);
      r(xx - 3, yy - 2, 7, 7, shade);
      r(xx - 2, yy - 1, 4, 6, main);
      r(xx - 3, yy + 1, 7, 1, "#ffdb79");
      oval(xx, yy - 4, 4, 2, outline);
      oval(xx, yy - 5, 3, 2, "#ffb94e");
      r(xx - 2, yy - 6, 4, 2, white);
      r(xx, yy - 7, 1, 1, "#fff698");
    }
    // Two short hanging pennants leave the central path unobstructed.
    for (const dy of [0, 16]) {
      const px = xx + 7 * s,
        py = y + dy + 5;
      line(xx + 3 * s, py - 4, px, py, bark);
      line(px, py, xx + 3 * s, py + 6, bark);
      cut(px - 3, py - 1, 7, 6, 1, outline);
      r(px - 2, py, 5, 5, main);
      r(px - 1, py + 5, 3, 1, shade);
      r(px - 2, py, 4, 1, rim);
      r(px, py + 2, 1, 2, shine);
    }
    sparkle(p, x + 29 * s, y + 16 + s * 4, white, 1);
  }
  sparkle(p, x, y + 17, shine, 3);
  sparkle(p, x - 6, y + 13, shine, 1);
  sparkle(p, x + 6, y + 21, shine, 1);
}

// Crop the same boardwalk as the map from an independent, empty background.
export function drawBridgePreview(canvas, choice) {
  checkBridgeChoice(choice);
  canvas.width = 112;
  canvas.height = 64;
  const background = layerCanvas(W + 2 * bleed, H + 2 * sky);
  landscape(background, teams(8), choice);
  paint(canvas).ctx.drawImage(background, bleed + dockX - 56, sky + H - 64, 112, 64, 0, 0, 112, 64);
}

function mailbox({ cut, r, oval }, x, y, sign) {
  oval(x + 1, y, 6, 2, "#70b859");
  r(x - 1, y - 13, 3, 14, bark);
  r(x - 1, y - 12, 1, 12, "#f7ba5d");
  cut(x - 7, y - 20, 15, 12, 2, bark);
  cut(x - 6, y - 19, 13, 10, 2, "#d24b45");
  cut(x - 6, y - 19, 11, 8, 2, "#ff7852");
  r(x - 5, y - 19, 8, 1, "#ffbd68");
  r(x - 4, y - 16, 8, 2, ink);
  r(x - 4, y - 15, 7, 4, white);
  r(x - 2, y - 14, 3, 1, "#ef935c");
  r(x + sign * 6, y - 23, 1, 9, bark);
  r(x + sign * 6 - (sign < 0 ? 3 : 0), y - 24, 4, 4, "#ef594d");
}

function apiary({ r, oval, cut }, x, y) {
  oval(x, y, 18, 3, "#74bc55");
  r(x - 10, y - 6, 3, 7, bark);
  r(x + 8, y - 6, 3, 7, bark);
  cut(x - 13, y - 7, 27, 4, 1, bark);
  r(x - 12, y - 7, 25, 2, "#e1935b");
  for (const [yy, w] of [
    [-12, 11],
    [-17, 10],
    [-22, 8],
    [-27, 5],
  ]) {
    cut(x - w, y + yy, 2 * w + 1, 7, 2, "#ae5f40");
    cut(x - w + 1, y + yy, 2 * w - 1, 5, 1, "#f5a63e");
    r(x - w + 2, y + yy, 2 * w - 4, 2, "#ffdc64");
    r(x - w + 3, y + yy + 1, 2, 1, white);
  }
  cut(x - 3, y - 14, 7, 8, 2, bark);
  cut(x - 2, y - 13, 5, 7, 1, ink);
  for (const [j, k] of [
    [-17, -18],
    [16, -24],
  ]) {
    oval(x + j, y + k, 2, 1, "#966443");
    r(x + j - 1, y + k - 1, 2, 3, "#ffdf60");
    r(x + j - 1, y + k - 3, 3, 2, white);
  }
}

function picnic(p, x, y) {
  const { cut, oval, r } = p;
  cut(x - 21, y - 18, 43, 20, 3, "#8db952");
  cut(x - 21, y - 20, 43, 20, 3, "#ffe1ac");
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 8; i++)
      r(x - 20 + 5 * i, y - 18 + 4 * j, 5, 4, i % 2 === j % 2 ? (i % 2 ? "#f06856" : "#fff2c8") : "#ffa388");
  oval(x - 5, y - 8, 8, 3, "#bb7651");
  cut(x - 10, y - 24, 11, 11, 3, bark);
  cut(x - 8, y - 22, 7, 9, 2, "#fed9ae");
  cut(x - 14, y - 17, 19, 11, 2, "#a25543");
  cut(x - 13, y - 16, 17, 9, 2, "#e6924e");
  r(x - 13, y - 15, 17, 2, "#ffca6b");
  for (let j = 0; j < 3; j++) r(x - 11 + j * 6, y - 13, 1, 5, "#c07443");
  for (const dx of [-8, -1]) {
    oval(x + dx, y - 18, 3, 3, "#bc4a49");
    r(x + dx - 2, y - 20, 4, 4, "#f76e4d");
    r(x + dx, y - 22, 3, 2, leaf);
  }
  oval(x + 12, y - 8, 5, 3, "#c74f48");
  oval(x + 12, y - 9, 5, 3, white);
  oval(x + 12, y - 9, 3, 2, "#ffb040");
}

function landscape(canvas, groups, bridgeChoice = null, farm = false) {
  const p = paint(canvas),
    rand = seq(823),
    { r, line, oval } = p;
  p.ctx.setTransform(1, 0, 0, 1, bleed, sky);
  if (farm) {
    drawFarm(p, groups, rand, { tree, bush, flower, bleed, sky });
    dock(p, dockX, dockY, bridgeChoice);
    return;
  }
  water(p, rand);
  terrain(p, rand);
  for (const [x, y, s, c] of [
    [93, 89, 0.93, mint],
    [123, 74, 0.9, greens],
    [150, 84, 1, pink],
    [175, 73, 1.1, mint],
    [195, 73, 0.87, greens],
    [324, 74, 0.98, mint],
    [347, 73, 0.8, greens],
    [367, 78, 1.1, pink],
    [396, 70, 0.8, mint],
    [426, 86, 1.1, greens],
  ])
    tree(p, x, y, s, c);
  for (const x of [50, 470]) {
    tree(p, x, 129, 1.12, mint);
    tree(p, x + (x === 50 ? 26 : -26), 109, 1.18, greens);
  }
  pool(p, 135, 93);
  pool(p, 385, 93);
  for (const x of [93, 184, 331, 426]) {
    bush(p, x, 92, 12, 6);
    for (let j = 0; j < 5; j++) flower(p, x + rand(16) - 8, 90 + rand(6), j % 2 ? white : "#ffe475");
  }
  for (const x of [108, 412]) {
    r(x - 1, 42, 3, 37, bark);
    r(x - 1, 43, 1, 34, "#d08d58");
    oval(x, 41, 2, 2, "#fff1a3");
  }
  pennants(p, 108, 43, 218, 42, 20);
  pennants(p, 301, 42, 412, 43, 20);
  hall(p);
  for (let i = 0; i < 90; i++) {
    const x = rand(400) + 60,
      y = rand(156) + 103;
    if (Math.abs(260 - x) > 20 && y < 267 - Math.max(0, Math.abs(x - 260) - 120) * 0.46)
      flower(p, x, y, ["#ff7865", "#fff8d1", "#fff8d1", "#ffe76a"][rand(4)]);
  }
  for (const g of groups) {
    const sign = g.x < 260 ? -1 : 1;
    // Warm stepping stones from the central path to each platform.
    const distance = round(Math.abs(260 - g.x) - (g.count * g.gap) / 2);
    for (let i = 18; i < distance; i += 8) {
      const xx = 260 + sign * i,
        yy = g.y + rand(4) - 2;
      oval(xx, yy, 4, 2, "#c3b85c");
      oval(xx, yy - 1, 4, 2, "#f6dc88");
      r(xx - 2, yy - 2, 3, 1, "#ffefa8");
    }
    deck(p, g.x, g.y, g.count, g.gap, rand);
  }
  if (groups.length <= 4) {
    for (const sign of [-1, 1]) {
      const x = 260 + sign * 145;
      const y = groups.length <= 2 ? 232 : 192;
      if (sign > 0) apiary(p, x, y);
      else picnic(p, x, y);
      if (groups.length <= 2) {
        for (let j = 0; j < 3; j++) {
          const xx = 260 + sign * (78 + j * 24);
          bush(p, xx, 129, 11, 5, j % 2 ? greens : amber);
          for (let k = 0; k < 6; k++) flower(p, xx + rand(16) - 8, 129 + rand(5), k % 2 ? white : "#ff7579");
        }
      }
      if (!groups.some((g) => g.count > 2)) {
        const X = 260 + sign * 176;
        mailbox(p, X, 150, sign);
        bush(p, X + 10 * sign, 154, 8, 4, mint);
        for (let j = 0; j < 6; j++) flower(p, X + rand(11) - 4, 153 + rand(5), j % 2 ? "#ffab56" : white);
      }
    }
  }
  fountain(p, 260, 194);
  for (const x of [49, 471]) {
    const s = x < 260 ? -1 : 1;
    tree(p, x + s * 6, 161, 1, greens);
    bush(p, x + 4 * s, 181, 13, 9, amber);
    tree(p, x - s * 3, 210, 0.95, pink);
    tree(p, x - s * 16, 229, 1.16, greens);
    bush(p, x + 3 * s, 222, 11, 8, mint);
    for (let j = 0; j < 8; j++) flower(p, x - s * rand(24), 228 + rand(7), rand(2) ? "#ff9b62" : white);
  }
  for (const sign of [-1, 1]) {
    const x = 260 + sign * 145;
    for (let j = 0; j < 4; j++) bush(p, x + sign * (j * 17 - 5), 256 - j * 4, 9, 5, j % 2 ? mint : greens);
    for (let j = 0; j < 8; j++) flower(p, x + rand(40) - 20, 255 + rand(5), j % 2 ? white : "#ff6b67");
    tree(p, 260 + sign * 78, 272, 0.53, mint);
    bush(p, 260 + sign * 61, 269, 12, 6, greens);
    for (let j = 0; j < 9; j++)
      flower(p, 260 + sign * (41 + rand(32)), 265 + rand(7), j % 2 ? "#ffe47c" : "#fff8e4");
  }
  dock(p, dockX, dockY, bridgeChoice);
  for (const sign of [-1, 1])
    for (const yy of groups.length > 4 ? [160, 270] : [129, 230, 270]) {
      const x = 260 + sign * 21;
      oval(x + 1, yy, 4, 2, "#afbe63");
      r(x - 1, yy - 14, 3, 14, bark);
      r(x - 3, yy - 17, 7, 8, bark);
      r(x - 2, yy - 16, 5, 6, "#ffa94e");
      r(x - 1, yy - 16, 3, 5, "#fffb94");
      line(x - 4, yy - 17, x + 4, yy - 17, ink);
      r(x - 2, yy - 19, 5, 2, "#536370");
      r(x, yy - 20, 1, 1, ink);
    }
}

function teams(count) {
  if (!count) return [];
  const rows = count <= 4 ? 1 : count <= 12 ? 2 : 3;
  const gap = rows === 3 ? 42 : 50;
  const n = Math.min(count, rows * 2);
  return Array.from({ length: n }, (_, i) => ({
    x: 260 + (i % 2 ? 1 : -1) * (rows === 3 ? 106 : 104),
    y: rows === 3 ? 134 + Math.floor(i / 2) * 48 : rows === 2 ? 146 + Math.floor(i / 2) * 74 : 181,
    count: Math.floor((count + n - 1 - i) / n),
    gap,
  }));
}

const statusColors = {
  active_hint: ["#85521d", "#ffe077"],
  idle: ["#347461", "#83ed82"],
  busy: ["#31559e", "#7fdfff"],
  shell: ["#68479d", "#e3c4ff"],
  waiting: ["#b44a3c", "#ffce49"],
  offline: ["#5b586c", "#cac6cb"],
};

function bubble({ r, cut }, x, y, status, t) {
  const [base, fill] = statusColors[status] || statusColors.offline;
  cut(x - 7, y - 6, 15, 12, 3, base);
  r(x - 4, y + 5, 4, 2, base);
  r(x - 4, y + 7, 2, 1, base);
  cut(x - 6, y - 5, 13, 10, 2, fill);
  r(x - 3, y + 5, 2, 1, fill);
  r(x - 4, y - 4, 8, 1, "#ffffff77");
  if (status === "waiting") {
    r(x - 1, y - 4, 3, 5, "#8d332d");
    r(x - 1, y + 2, 3, 2, "#8d332d");
  } else if (status === "active_hint") {
    // A small clock signals activity seen recently, without claiming a live turn.
    r(x - 1, y - 4, 2, 5, base);
    r(x, y, 4, 2, base);
  } else if (status === "busy") {
    for (let i = -1; i <= 1; i++) r(x + i * 3 - 1, y - (t % 6 === (i + 1) * 2 ? 2 : 0), 2, 2, base);
  } else if (status === "shell") {
    r(x - 4, y - 3, 2, 2, base);
    r(x - 2, y - 1, 2, 2, base);
    r(x - 4, y + 1, 2, 2, base);
    r(x + 1, y + 2, 4, 1, base);
  } else if (status === "idle") {
    r(x - 3, y - 1, 6, 3, base);
    r(x - 1, y - 2, 5, 2, base);
    r(x - 2, y + 2, 3, 1, base);
    r(x - 4, y + 2, 1, 1, base);
    r(x - 1, y, 2, 1, white);
    r(x + 1, y - 1, 1, 1, white);
  } else r(x - 3, y - 1, 7, 2, base);
}

function worker(p, slot, t, active, x, y, farm = false) {
  const { r, oval, ctx } = p,
    { agent, id } = slot;
  const status = agent.status;
  const wave = t + (id % 97);
  const ease = active ? 2 : 0;
  ctx.save();
  ctx.translate(x, y);
  oval(1, 13, 16, 4, active ? "#e08045" : farm ? "#82a747" : "#d4a360");
  if (active) {
    oval(0, 12, 18, 6, "#72507d");
    oval(0, 12, 17, 5, white);
    oval(0, 12, 15, 4, "#faac4b");
    sparkle(p, -15, -10 - (t % 6 < 3 ? 2 : 0), "#fffdec", 2);
  }
  if (farm) livestock(p, slot, t, active, 0, 0);
  else robotBody(p, slot, t, wave, ease);
  bubble(p, 13, -17 - ease - round(Math.sin(wave * 0.32)), status, wave);
  if (active) {
    const offset = round(Math.sin(t * 0.4) * 2);
    for (let j = 0; j < 6; j++) r(-5 + j, -28 + j + offset, 11 - j * 2, 1, ink);
    for (let j = 0; j < 4; j++) r(-3 + j, -27 + j + offset, 7 - j * 2, 1, "#fff479");
  }
  ctx.restore();
}

function robotBody(p, slot, t, wave, ease) {
  const { r, cut } = p,
    { agent, id } = slot,
    status = agent.status;
  const busy = status === "busy",
    laptop = agent.provider === "codex";
  const bob = (busy ? wave % 6 < 2 : wave % 28 < 9) ? 1 : 0;
  const idle = status === "idle" || status === "offline";
  const yy = -4 - bob - ease;
  const [top, mid] = enamel[id % enamel.length];
  cut(-8, 0, 17, 14, 3, ink);
  cut(-7, 1, 15, 10, 2, mid);
  cut(-8, 10, 6, 6, 2, ink);
  cut(3, 10, 6, 6, 2, ink);
  r(-7, 11, 4, 3, mid);
  r(4, 11, 4, 3, mid);
  if (idle || agent.manual) {
    cut(-10, 4, 7, 6, 2, ink);
    cut(4, 4, 7, 6, 2, ink);
    r(-9, 5, 4, 4, top);
    r(5, 5, 4, 4, top);
  }
  robot(
    p,
    0,
    yy,
    id,
    Math.floor(wave / 9) % 2,
    (wave % 57 === 1 && t > 2) || status === "offline",
    busy ? 1 : 0,
  );
  if (agent.manual) {
    // A sealed envelope for the person answering in their terminal.
    const y = 4 - bob - ease;
    cut(-8, y, 17, 11, 2, ink);
    cut(-7, y + 1, 15, 9, 1, white);
    r(-6, y + 8, 13, 2, "#ffdda8");
    for (let i = 0; i < 5; i++) {
      r(-7 + i, y + 1 + i, 2, 1, "#c58067");
      r(6 - i, y + 1 + i, 2, 1, "#c58067");
    }
    r(-2, y + 4, 2, 1, "#e04856");
    r(1, y + 4, 2, 1, "#e04856");
    r(-2, y + 5, 5, 1, "#e04856");
    r(-1, y + 6, 3, 1, "#e04856");
    r(0, y + 7, 1, 1, "#e04856");
  } else if (idle) {
    if ((id >>> 20) % 3 === 1) {
      // A stack of notes for the quieter gardeners.
      cut(-6, 5, 13, 8, 1, bark);
      r(-5, 6, 11, 6, "#ff805b");
      r(-5, 6, 11, 1, white);
      r(0, 7, 1, 5, "#bd504c");
      r(3, 7, 1, 3, "#f9dd57");
    } else {
      // Tiny mug of tea.
      cut(-4, 5, 9, 7, 1, bark);
      r(4, 6, 2, 4, bark);
      r(-3, 6, 7, 5, white);
      r(-2, 6, 5, 1, "#a5664d");
      r(0, 8, 2, 2, "#ed705b");
    }
  } else {
    const tap = wave % 4 < 2 ? 1 : 0;
    cut(-11, 6, 24, 7, 2, ink);
    r(-10, 7, 22, 5, "#b88a78");
    cut(-11, 3 + tap, 6, 5, 1, ink);
    r(-10, 4 + tap, 4, 3, top);
    cut(-5, 3, 17, 10, 2, ink);
    cut(-4, 4, 15, 8, 1, laptop ? "#569ccd" : "#de755b");
    r(-3, 4, 13, 1, laptop ? "#a9e4e6" : "#ffd09d");
    r(-6, 12, 18, 1, "#cfcfce");
    if (laptop) {
      r(1, 7, 5, 3, white);
      r(2, 6, 3, 5, white);
      r(3, 7, 1, 3, "#699fce");
    } else sparkle(p, 3, 8, white, 2);
  }
}

function boat(p, x, y) {
  const { oval, r, line, poly } = p;
  oval(x, y + 3, 20, 3, "#2e9bb2");
  r(x - 23, y + 2, 40, 1, "#d4ffec");
  poly(
    [
      [x - 18, y - 7],
      [x + 17, y - 7],
      [x + 11, y + 1],
      [x - 12, y + 1],
    ],
    bark,
  );
  poly(
    [
      [x - 16, y - 6],
      [x + 15, y - 6],
      [x + 10, y - 1],
      [x - 12, y - 1],
    ],
    "#f67c4d",
  );
  r(x - 18, y - 7, 36, 2, "#fff4be");
  r(x - 1, y - 36, 2, 30, bark);
  poly(
    [
      [x - 2, y - 33],
      [x - 16, y - 10],
      [x - 2, y - 10],
    ],
    "#fff6d4",
  );
  poly(
    [
      [x + 1, y - 29],
      [x + 14, y - 11],
      [x + 1, y - 11],
    ],
    "#ffcd87",
  );
  line(x - 3, y - 15, x - 11, y - 15, "#ff8754", 2);
  line(x - 1, y - 36, x + 6, y - 34, "#f8654b", 2);
}

function air(p, t) {
  const { r, oval } = p;
  for (let j = 0; j < 16; j++) {
    const a = round(Math.sin(t * 0.45 - j * 0.4));
    r(261 + j, 13 + a, 1, 9, "#a54950");
    r(261 + j, 13 + a, 1, 8, "#f66b53");
    r(261 + j, 13 + a, 1, 1, "#ffba6d");
    if (j > 4 && j < 10) r(261 + j, 16 + a, 1, 2, white);
  }
  for (let j = 0; j < 3; j++) {
    const i = (t + j * 10) % 30;
    oval(291 + round(i * 0.52), 22 - i, round(2 + i / 7), round(2 + i / 10), "#ffffff88");
  }
  boat(p, 469, round(298 + Math.sin(t * 0.23)));
  for (let i = 0; i < 14; i++) {
    const x = [16, 103, 22, 482, 501, 163, 319, 36, 385, 408, 135, 383, 64, 11][i];
    const y = [93, 301, 256, 244, 108, 317, 309, 77, 303, 287, 97, 94, 284, 207][i];
    const j = (t + i * 7) % 26;
    if (j <= 10) sparkle(p, x, y, white, j < 3 || j > 7 ? 1 : 2);
  }
  for (const j of [-1, 1]) {
    const z = (t + 10 * j + 20) % 13;
    r(260 + j * 10, 176 + z, 1, 2, white);
    for (let i = 0; i < 2; i++) {
      const x = 260 + j * (119 + i * 90) + round(7 * Math.cos(t * 0.11 + i + j));
      const y = 125 + i * 96 + round(5 * Math.sin(t * 0.17 + i - j));
      const w = t % 4 < 2 ? 1 : 2;
      r(x, y, 1, 3, ink);
      r(x - w, y - 1, w, 3, "#fff598");
      r(x + 1, y - 1, w, 3, "#fffaff");
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = 32 + round(Math.sin(t * 0.043) * 17) + i * 16,
      y = 296 + round(Math.sin((t + i) * 0.22) * 2) - i * 4;
    r(x - 7, y + 3, 12, 1, "#e4fff7");
    oval(x, y, 4, 2, "#ffe99c");
    oval(x + 3, y - 3, 2, 2, "#fff6c0");
    r(x + 5, y - 3, 2, 1, "#f48750");
    r(x + 3, y - 4, 1, 1, ink);
  }
}

// Recolor only a freshly drawn, empty island. Keep the workers' enamel colors
// and the lanterns separate from the ambient light.
function postcardLight(p, night, farm) {
  const { ctx, r, oval, cut, line } = p;
  const palette = new Map();
  function swap(source, dusk, moon) {
    const colors = night ? moon : dusk;
    source.forEach((c, i) => palette.set(c, colors[i]));
  }
  // Sky and clouds, tide, meadow, and the two shades of orchard.
  swap(
    [0x91e9ec, 0xa9f1eb, 0xfffeeb, 0xe0ffef, 0xc5f8ea, 0xd6ffec],
    [0xeb8595, 0xffad89, 0xffddb2, 0xffba94, 0xee9092, 0xffda9b],
    [0x242255, 0x343176, 0x4b4795, 0x6459ae, 0x7669ba, 0x8e92de],
  );
  swap(
    [0x72dee0, 0x5ed5d9, 0x52cad5, 0x48c1d2, 0xccfff6, 0x8af4df, 0xccfff0],
    [0xffb789, 0xf6968c, 0xdd8294, 0x9f70a4, 0xffefb9, 0xfea487, 0xffdda7],
    [0x484899, 0x364387, 0x2c3879, 0x222e64, 0xabaeff, 0x536dc0, 0x829cde],
  );
  swap(
    [0xa6df68, 0xd6f478, 0x89ce56, 0x73bc56, 0xe7f578],
    [0xe8be62, 0xffdf80, 0xd69d51, 0xc88a4e, 0xffdf84],
    [0x376578, 0x669a97, 0x335573, 0x274c65, 0x79a9a5],
  );
  swap(
    [0x1b6861, 0x28906b, 0x43b567, 0x7ed75c, 0xbced6a],
    [0x633e62, 0x885464, 0xbc704b, 0xec9552, 0xffcd71],
    [0x1f214a, 0x202e53, 0x2b4870, 0x456590, 0x699ac5],
  );
  swap(
    [0x216661, 0x238875, 0x35b884, 0x5ad797, 0x99ed98],
    [0x4f405b, 0x586259, 0x90934d, 0xcabb5b, 0xfde289],
    [0x162149, 0x1f345f, 0x285372, 0x2c7484, 0x62b5b4],
  );
  const frame = ctx.getImageData(0, 0, W, H);
  const pixels = frame.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const red = pixels[i],
      green = pixels[i + 1],
      blue = pixels[i + 2];
    const color = palette.get((red << 16) | (green << 8) | blue);
    if (color !== undefined) {
      pixels[i] = color >> 16;
      pixels[i + 1] = (color >> 8) & 255;
      pixels[i + 2] = color & 255;
    } else {
      pixels[i] = night ? red * 0.52 + 6 : red * 0.98 + 26;
      pixels[i + 1] = night ? green * 0.49 + 7 : green * 0.77 + 5;
      pixels[i + 2] = night ? blue * 0.66 + 38 : blue * 0.81 + 17;
    }
  }
  ctx.putImageData(frame, 0, 0);
  const rand = seq(302);
  if (night) {
    for (let i = 0; i < 92; i++) {
      const x = rand(W),
        y = rand(24) + 1;
      if (x > 248 && x < 307) continue;
      if (i % 9 === 0) sparkle(p, x, y, "#ffefa2");
      else r(x, y, 1, 1, "#c6d8ff");
    }
    oval(449, 19, 18, 18, "#b9c7ff21");
    oval(449, 19, 14, 14, "#b9c7ff33");
    oval(449, 19, 11, 11, "#fff4ba");
    oval(454, 15, 9, 9, "#474692");
    sparkle(p, 455, 17, white, 1);
    for (let i = 0; i < 40; i++) {
      const x = rand(396) + 62,
        y = rand(149) + 107;
      oval(x, y, 2, 2, "#fafa693a");
      r(x, y, 1, 1, "#faff99");
    }
  } else {
    oval(449, 24, 22, 22, "#ffcb795f");
    oval(449, 24, 17, 17, "#ffdc84");
    oval(449, 24, 14, 14, "#fff4bc");
    r(429, 29, 26, 2, "#ffcf8e");
    r(444, 34, 30, 2, "#ffbf86");
    for (const [x, y] of [
      [62, 11],
      [77, 18],
      [50, 23],
    ]) {
      line(x - 4, y - 2, x, y, "#934e6b");
      line(x, y, x + 4, y - 2, "#934e6b");
    }
  }
  if (farm) {
    for (const x of [222, 298]) {
      oval(x, 79, 15, 14, "#ffb1412b");
      r(x - 7, 72, 6, 6, "#ffda72");
      r(x + 1, 72, 6, 6, "#ffda72");
      r(x - 7, 80, 6, 7, "#ffb64c");
      r(x + 1, 80, 6, 7, "#ffb64c");
    }
    return;
  }
  for (const x of [223, 297]) {
    oval(x, 81, 14, 13, "#ffb1412b");
    cut(x - 6, 76, 13, 12, 2, "#ffab46");
    r(x - 6, 81, 13, 7, "#ffe17e");
    r(x, 76, 1, 12, bark);
    r(x - 6, 80, 13, 1, bark);
    r(x - 5, 82, 3, 5, white);
  }
  if (night) {
    for (const x of [224, 295]) {
      cut(x - 3, 53, 7, 7, 1, "#ffc05a");
      r(x, 53, 1, 7, bark);
      r(x - 3, 56, 7, 1, bark);
    }
    for (const x of [239, 281])
      for (const y of [115, 216, 256]) {
        oval(x, y, 12, 11, "#ffba3c1e");
        oval(x, y, 6, 6, "#ffb03046");
        r(x - 2, y - 2, 5, 6, "#ffa038");
        r(x - 1, y - 2, 3, 5, "#fff9a9");
      }
  }
}

// The public postcard always starts with a new 520 × 324 miniature.
// It has no connection to mountScene, the roster, or the current selection.
export function drawPostcardIsland(canvas, theme, bridge = null, farm = false) {
  if (!["day", "sunset", "night"].includes(theme)) throw new RangeError("Unknown postcard theme");
  const villagers = demoVillagers(false, bridge);
  canvas.width = W;
  canvas.height = H;
  const p = paint(canvas, { willReadFrequently: true }),
    groups = teams(villagers.length);
  const background = layerCanvas(W + bleed * 2, H + sky * 2);
  landscape(background, groups, bridge, farm);
  p.ctx.drawImage(background, bleed, sky, W, H, 0, 0, W, H);
  if (theme !== "day") postcardLight(p, theme === "night", farm);
  if (farm) farmAir(p, 1);
  else air(p, 1);
  const sprite = layerCanvas(48, 48),
    pixel = paint(sprite);
  let i = 0;
  for (const g of groups) {
    for (let j = 0; j < g.count; j++) {
      const agent = villagers[i++];
      const id = hash(agent.id);
      const x = g.x + (j - 0.5) * g.gap;
      const y = g.y + (j - 0.5) * (g.x < 260 ? 2 : -2);
      pixel.ctx.clearRect(0, 0, 48, 48);
      worker(pixel, { id, agent }, 1, false, 24, 30, farm);
      p.ctx.drawImage(sprite, x - 30, y - 37, 60, 60);
    }
  }
}

export function mountScene(container, onSelect) {
  const mailbox = container.querySelector("#farm-mail");
  const stage = document.createElement("div"),
    canvas = document.createElement("canvas");
  const terrainCanvas = layerCanvas(W + 2 * bleed, H + 2 * sky),
    sprite = layerCanvas(48, 48);
  canvas.width = terrainCanvas.width;
  canvas.height = terrainCanvas.height;
  stage.style.cssText = "width:100%;height:100%;position:relative;overflow:hidden";
  canvas.style.cssText =
    "position:absolute;inset:50% auto auto 50%;transform:translate(-50%,-50%);image-rendering:pixelated;pointer-events:none";
  canvas.setAttribute("aria-hidden", "true");
  const tip = document.createElement("div");
  tip.style.cssText =
    "position:absolute;pointer-events:none;max-width:min(80%,260px);padding:5px 11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;border-radius:9px;background:#322e50;color:#fff9df;font-size:14px;font-weight:700;transform:translate(-50%,-100%);box-shadow:0 2px 0 #342a4d33;z-index:1";
  tip.hidden = true;
  tip.setAttribute("aria-hidden", "true");
  stage.append(canvas, tip);
  container.prepend(stage);
  const p = paint(canvas),
    pixel = paint(sprite),
    motion = matchMedia("(prefers-reduced-motion: reduce)");
  let tick = 0,
    farm = false,
    bridgeChoice = null,
    selected,
    hovered,
    slots = [],
    oldKey = "",
    oldLength = -1;
  let scale = 1,
    visible = true;
  function draw() {
    p.ctx.drawImage(terrainCanvas, 0, 0);
    p.ctx.save();
    p.ctx.translate(bleed, sky);
    if (farm) farmAir(p, tick);
    else air(p, tick);
    for (const slot of slots) {
      const active = selected.has(slot.agent.id) || hovered === slot.agent.id;
      const { x, y, large } = slot;
      if (slot.agent.status === "waiting") {
        const k = round(Math.sin(tick * 0.31) * 1.5);
        const d = large ? 24 : 20;
        const base = y + (large ? 15 : 12),
          radius = large ? 10 : 8;
        p.oval(x, base, d + k, radius + k, "#d86636");
        p.oval(x, base, d - 1 + k, radius - 1 + k, "#fff6a9");
        p.oval(x, base, d - 3 + k, radius - 3 + k, "#f9b74b");
      }
      if (large) {
        // Integer pixels on the sprite buffer keep the larger faces crisp.
        pixel.ctx.clearRect(0, 0, 48, 48);
        worker(pixel, slot, tick, active, 24, 30, farm);
        p.ctx.drawImage(sprite, x - 30, y - 37, 60, 60);
      } else worker(p, slot, tick, active, x, y, farm);
    }
    p.ctx.restore();
  }
  function showTip() {
    const slot = slots.find((s) => s.agent.id === hovered);
    tip.hidden = !slot;
    if (!slot) return;
    tip.textContent = slot.agent.name;
    const w = stage.clientWidth;
    const limit = tip.offsetWidth / 2 + 4;
    const center = w / 2 + (slot.x - W / 2) * scale;
    tip.style.left = Math.max(limit, Math.min(w - limit, center)) + "px";
    tip.style.top = stage.clientHeight / 2 + (slot.y - H / 2 - (slot.large ? 38 : 31)) * scale - 3 + "px";
  }
  function resize() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    scale = Math.min(w / (W - 20), h / (H - 12), Math.max(w / W, h / H));
    canvas.style.width = scale * canvas.width + "px";
    canvas.style.height = scale * canvas.height + "px";
    if (mailbox) {
      const size = Math.max(27, 32 * scale);
      Object.assign(mailbox.style, {
        width: size + "px",
        height: size + "px",
        top: h / 2 + (175 - H / 2) * scale + "px",
      });
    }
    for (const { x, y, button, large } of slots) {
      const b = large ? 48 : 39;
      Object.assign(button.style, {
        width: b * scale + "px",
        height: (b + 2) * scale + "px",
        left: w / 2 + (x - W / 2 - b / 2) * scale + "px",
        top: h / 2 + (y - H / 2 - b * 0.61) * scale + "px",
      });
    }
    showTip();
  }
  function update(agents, selectedId, farmView = farm) {
    const list = agents.slice(0, 24);
    selected = new Set(Array.isArray(selectedId) || selectedId instanceof Set ? selectedId : [selectedId]);
    const key = JSON.stringify(list.map((a) => a.id));
    if (oldLength !== list.length || farmView !== farm) {
      farm = farmView;
      stage.style.background = farm
        ? "linear-gradient(#91e9ec 25%,#a6df68 50%,#48c1d2 75%)"
        : "linear-gradient(#91e9ec,#72dee0 19%,#48c1d2)";
      landscape(terrainCanvas, teams(list.length), bridgeChoice, farm);
      oldLength = list.length;
    }
    if (key !== oldKey) {
      oldKey = key;
      hovered = null;
      slots.forEach((s) => s.button.remove());
      slots = [];
      const groups = teams(list.length);
      for (const g of groups)
        for (let j = 0; j < g.count; j++) {
          const agent = list[slots.length],
            button = document.createElement("button");
          const x = g.x + (j - (g.count - 1) / 2) * g.gap,
            y = g.y + round((j - (g.count - 1) / 2) * (g.x < 260 ? 2 : -2));
          const slot = { agent, id: hash(agent.id), button, x, y, large: g.gap > 42 };
          slots.push(slot);
          button.type = "button";
          button.style.cssText =
            "position:absolute;border:0;padding:0;cursor:pointer;background:transparent;box-shadow:none;border-radius:35%;touch-action:manipulation";
          const hover = () => {
            hovered = agent.id;
            showTip();
            draw();
          };
          const leave = () => {
            if (hovered === agent.id) hovered = null;
            showTip();
            draw();
          };
          button.addEventListener("pointerenter", hover);
          button.addEventListener("pointerleave", leave);
          button.addEventListener("focus", hover);
          button.addEventListener("blur", leave);
          button.addEventListener("click", (event) => onSelect(agent.id, event));
          button.addEventListener("keydown", (e) => {
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
            const horiz = ["ArrowLeft", "ArrowRight"].includes(e.key);
            const sign = ["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1;
            const next = slots
              .filter((s) => sign * (horiz ? s.x - x : s.y - y) > 10)
              .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
            if (next) {
              e.preventDefault();
              next.button.focus();
            }
          });
          stage.append(button);
        }
      resize();
    }
    for (const [index, slot] of slots.entries()) {
      const a = list[index];
      slot.agent = a;
      slot.button.setAttribute(
        "aria-label",
        [a.name, a.manual ? "Manual reply" : a.provider, a.status].join(" · "),
      );
      slot.button.setAttribute("aria-pressed", String(selected.has(a.id)));
    }
    showTip();
    draw();
  }
  const ro = new ResizeObserver(resize);
  const io = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
  });
  ro.observe(stage);
  io.observe(stage);
  const timer = setInterval(() => {
    if (!document.hidden && visible && !motion.matches) {
      tick++;
      draw();
    }
  }, 110);
  update([], null);
  return {
    update,
    paintBridge(choice) {
      checkBridgeChoice(choice);
      if (choice === bridgeChoice) return;
      bridgeChoice = choice;
      landscape(terrainCanvas, teams(slots.length), bridgeChoice, farm);
      draw();
    },
    bridgePoint() {
      const box = canvas.getBoundingClientRect();
      return {
        left: box.left + ((bleed + dockX) * box.width) / canvas.width,
        top: box.top + ((sky + dockY + 17) * box.height) / canvas.height,
        width: 0,
        height: 0,
      };
    },
    destroy() {
      clearInterval(timer);
      ro.disconnect();
      io.disconnect();
      stage.remove();
    },
  };
}
