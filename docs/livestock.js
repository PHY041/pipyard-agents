// The cow and pony share a face grid. Their coats, markings and ribbons stay
// tied to the same villager across the farm, portraits and postcards.
const ink = "#37283f",
  eye = "#241c36",
  cream = "#fff8dd",
  gold = "#ffaf32",
  glint = "#fff894",
  pink = "#ff897f";

const cows = [
  ["#fff7df", "#f1c692", "#a9543b", "#df8354"],
  ["#fffcef", "#e6cec5", "#484463", "#6b698c"],
  ["#fffceb", "#e5c4bd", "#73414b", "#a65455"],
  ["#fff6d9", "#e9c5a2", "#514354", "#786078"],
];
const ponies = [
  ["#f4a859", "#d46a45", "#813951", "#bb5051"],
  ["#ffd377", "#e69053", "#934627", "#da713d"],
  ["#e98855", "#bd5346", "#553049", "#8e4151"],
  ["#ffedcc", "#dfb5a1", "#874576", "#cc6c9a"],
  ["#cda6e9", "#a779be", "#4d4071", "#7160af"],
];
const ribbons = [
  ["#ff6950", "#be3747"],
  ["#62e4bc", "#159990"],
  ["#8ccaff", "#5070cf"],
  ["#ff87bb", "#cd3d71"],
];

function colors(id) {
  // The low bit alone repeats for many sequential and prefixed IDs.
  const pony = ((id ^ (id >>> 30)) & 1) === 1;
  const coats = pony ? ponies : cows;
  const [coat, shade, mane, gloss] = coats[(id >>> 1) % coats.length];
  const [ribbon, fold] = ribbons[(id >>> 9) % ribbons.length];
  return { pony, coat, shade, mane, gloss, ribbon, fold };
}

// Mirror a single ear around the central pixel column.
function ear({ ctx, r, cut }, fur, side, twitch) {
  ctx.save();
  if (side < 0) {
    ctx.translate(1, 0);
    ctx.scale(-1, 1);
  }
  ctx.translate(0, twitch);
  if (fur.pony) {
    cut(5, -11, 5, 8, 1, ink);
    r(6, -12, 4, 3, ink);
    r(7, -13, 2, 1, ink);
    r(6, -10, 3, 6, fur.coat);
    r(7, -12, 2, 3, fur.coat);
    r(7, -10, 1, 5, "#ad4c54");
    r(7, -8, 1, 2, pink);
  } else {
    // Small butter-yellow horns above floppy, pink-lined ears.
    cut(5, -11, 5, 7, 1, ink);
    r(7, -12, 2, 2, ink);
    r(6, -9, 3, 4, gold);
    r(7, -10, 2, 3, glint);
    r(8, -10, 1, 2, cream);
    cut(7, -6, 7, 6, 2, ink);
    r(12, -5, 2, 3, ink);
    r(8, -5, 4, 4, fur.mane);
    r(10, -5, 3, 1, fur.gloss);
    r(9, -4, 4, 2, pink);
    r(10, -2, 2, 1, "#bd5b63");
  }
  ctx.restore();
}

function coatPattern({ r, cut }, fur, id) {
  const { pony, mane, gloss } = fur;
  if (pony) {
    // White blaze and a swept, two-layer forelock.
    cut(-2, -5, 5, id & 8 ? 6 : 4, 1, cream);
    r(-1, -1, 3, 5, cream);
    cut(-6, -10, 12, 6, 2, ink);
    r(-3, -11, 5, 2, ink);
    r(-2, -12, 2, 2, ink);
    r(-4, -9, 9, 3, mane);
    r(-2, -10, 5, 2, mane);
    r(-5, -7, 5, 2, mane);
    r(-6, -6, 3, 2, mane);
    r(-6, -4, 2, 1, ink);
    r(1, -7, 5, 2, mane);
    r(4, -5, 3, 1, mane);
    r(5, -4, 2, 1, ink);
    r(-3, -9, 5, 1, gloss);
    r(-5, -8, 3, 1, gloss);
    const curl = id & 16 ? 0 : 2;
    r(-1 + curl, -6, 3, 2, ink);
    r(-2 + curl, -5, 3, 2, mane);
    r(-2 + curl, -6, 2, 2, gloss);
    r(-2 + curl, -3, 1, 1, ink);
  } else {
    const near = id & 16 ? 2 : -8;
    cut(near, -6, 7, 9, 2, mane);
    r(near + 1, -6, 4, 2, gloss);
    r(near + 1, -3, 5, 5, gloss);
    if (id & 4) cut(near < 0 ? 4 : -8, -5, 5, 4, 1, mane);
    // Curled forelock.
    r(-3, -9, 6, 2, ink);
    r(-2, -10, 3, 1, ink);
    r(-2, -9, 2, 1, fur.coat);
    r(0, -8, 2, 1, fur.coat);
    if (id & 32) cut(near < 0 ? 1 : -3, -7, 4, 3, 1, mane);
  }
}

function face(p, fur, id, closed, earUp, alert) {
  const { r, cut } = p;
  const { coat, shade, pony } = fur;
  ear(p, fur, -1, earUp ? -1 : 0);
  ear(p, fur, 1, 0);
  cut(-9, -8, 19, 16, 4, ink);
  cut(-8, -7, 17, 14, 3, shade);
  cut(-8, -7, 16, 12, 3, coat);
  coatPattern(p, fur, id);
  for (const side of [-1, 1]) {
    const x = side * 5;
    if (closed) {
      r(x - 2, -1, 5, 1, eye);
      r(x - 1, 0, 3, 1, eye);
    } else {
      cut(x - 1, -3, 3, 5, 1, eye);
      r(x, -2, 1, 1, "#ffffff");
      r(x, 1, 1, 1, alert ? "#ffcc70" : "#96769a");
    }
    r(side * 6 - 1, 2, 3, 2, pink);
    r(side * 6 - 1, 2, 1, 1, "#ffd2aa");
  }
  // Strawberry milk muzzle on calves, longer vanilla snout on ponies.
  const w = pony ? 5 : 6;
  cut(-w, 2, 2 * w + 1, 7, 2, ink);
  cut(1 - w, 3, 2 * w - 1, 5, 1, pony ? "#eca272" : "#eb7680");
  cut(1 - w, 3, 2 * w - 1, 4, 1, pony ? "#ffe2ac" : "#ffada3");
  r(-2, 3, 3, 1, pony ? cream : "#ffdfc4");
  const n = pony ? 3 : 2;
  r(-n, 4, 1, 2, "#883d51");
  r(n, 4, 1, 2, "#883d51");
  r(-1, 6, 3, 1, ink);
  if (alert) r(0, 7, 1, 1, "#ff6672");
  if ((id >>> 7) % 3 === 0) {
    r(-8, -7, 3, 5, fur.fold);
    r(-9, -6, 5, 3, fur.ribbon);
    r(-8, -7, 3, 4, fur.ribbon);
    r(-8, -6, 2, 2, glint);
  }
}

function scarf({ cut, r }, fur) {
  cut(-7, 0, 15, 6, 2, ink);
  cut(-6, 1, 13, 4, 1, fur.fold);
  r(-5, 1, 10, 2, fur.ribbon);
  cut(-2, 2, 5, 5, 1, ink);
  r(-1, 3, 3, 2, gold);
  r(-1, 3, 1, 1, glint);
  r(-2, 5, 5, 1, gold);
}

export function animalPortrait(p, id) {
  const fur = colors(id);
  p.ctx.save();
  p.ctx.translate(14, 21);
  scarf(p, fur);
  p.ctx.translate(0, -7);
  face(p, fur, id, false, false, true);
  p.ctx.restore();
}

function body(p, fur, swish, tap, low) {
  const { r, cut, line } = p;
  const { coat, shade, mane, gloss, pony } = fur;
  if (pony) {
    cut(7, swish - 2, 8, 7, 2, ink);
    cut(11, swish, 5, 10, 2, ink);
    r(9, swish - 1, 4, 3, gloss);
    r(11, swish, 3, 4, mane);
    r(12, 1 + swish, 3, 6, mane);
    r(14, 2 + swish, 1, 3, gloss);
    r(11, 7 + swish, 3, 1, mane);
    r(12, 8 + swish, 1, 1, gloss);
  } else {
    line(8, 4, 13, 2 + swish, ink, 2);
    line(13, 3 + swish, 14, 6 + swish, ink, 2);
    cut(12, 6 + swish, 4, 5, 1, ink);
    r(13, 7 + swish, 2, 3, mane);
    r(14, 7 + swish, 1, 1, gloss);
  }
  for (const [x, far] of [
    [-4, 1],
    [4, 1],
    [-9, 0],
    [8, 0],
  ]) {
    const foot = 13 - far - (x === -9 && tap ? 1 : 0);
    cut(x, 7, 4, foot - 4, 1, ink);
    r(x + 1, 8, 2, foot - 8, far ? shade : coat);
    r(x + 1, foot, 2, 1, "#856376");
  }
  cut(-9, low, 21, 12, 4, ink);
  cut(-8, 1 + low, 19, 10, 3, shade);
  cut(-7, 1 + low, 17, 8, 3, coat);
  if (pony) {
    cut(2, -5, 7, 11, 2, ink);
    cut(3, -4, 5, 9, 1, mane);
    r(6, -3, 1, 5, gloss);
    r(7, 3, 2, 2, mane);
  } else {
    cut(6, 3 + low, 5, 6, 1, mane);
    r(5, 4 + low, 3, 3, mane);
    r(7, 3 + low, 2, 1, gloss);
  }
  p.ctx.save();
  p.ctx.translate(-2, 5 + low);
  scarf(p, fur);
  p.ctx.restore();
}

function prop({ r, line, cut }, agent, tap, y) {
  if (agent.manual) {
    // Mail bag with a heart seal.
    cut(1, 6, 14, 9, 2, ink);
    cut(2, 7, 12, 7, 1, cream);
    r(3, 12, 10, 2, "#ffda9b");
    line(2, 7, 7, 11, "#c57561");
    line(13, 7, 8, 11, "#c57561");
    r(6, 9, 1, 2, "#ee414d");
    r(8, 9, 1, 2, "#ee414d");
    r(7, 10, 1, 2, "#ee414d");
  } else if (agent.status === "busy" || agent.status === "shell") {
    const shell = agent.status === "shell";
    cut(3, 5, 12, 10, 1, ink);
    r(4, 6, 10, 7, shell ? "#7952ac" : "#265c85");
    r(4, 6, 10, 1, shell ? "#ca9fff" : "#7ce8fd");
    r(2, 13, 14, 2, ink);
    r(3, 13, 11, 1, "#e0e8f6");
    line(6, 8, 8, 10, cream);
    line(8, 10, 6, 12, cream);
    if (tap || shell) r(10, 11, 2, 1, "#74ffcc");
    cut(0, tap ? 10 : 9, 4, 4, 1, ink);
    r(1, tap ? 11 : 10, 2, 1, "#b98778");
  } else if (agent.status === "active_hint") {
    // Pocket watch for a recent task with no confirmed runtime.
    r(9, 3, 3, 3, ink);
    cut(5, 5, 11, 11, 3, ink);
    cut(6, 6, 9, 9, 2, "#ffd763");
    r(10, 7, 1, 4, ink);
    r(10, 10, 3, 1, ink);
  } else if (agent.status === "idle") {
    // A sprig of clover held in the corner of the mouth.
    line(-5, y, -12, y + 3, "#25533c", 2);
    cut(-15, y, 5, 4, 1, "#256550");
    cut(-14, y + 3, 5, 4, 1, "#256550");
    r(-14, y + 1, 3, 2, "#bbf739");
    r(-13, y + 4, 3, 2, "#78db3f");
  } else if (agent.status === "waiting") {
    cut(8, -6, 5, 6, 2, ink);
    r(10, -7, 1, 2, ink);
    r(9, -4, 3, 3, "#64d6ff");
    r(10, -5, 1, 2, "#bcf9ff");
  }
}

export function livestock(p, slot, t, active, x, y) {
  const { ctx } = p;
  const { id, agent } = slot;
  const fur = colors(id);
  const wave = t + (id % 67);
  const resting = agent.status === "offline" || agent.status === "unknown";
  const tap = agent.status === "busy" && wave % 4 < 2;
  const bob = active ? -1 : tap ? -1 : agent.status === "idle" && wave % 10 < 4 ? 1 : 0;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  body(p, fur, Math.round(Math.sin(wave * 0.26)), tap, resting ? 2 : 0);
  ctx.save();
  ctx.translate(fur.pony ? -4 : -3, -3 + bob + (resting ? 2 : 0));
  face(p, fur, id, resting || (t > 2 && wave % 60 === 0), t > 2 && wave % 21 < 3, active);
  ctx.restore();
  prop(p, agent, tap, 3 + bob);
  ctx.restore();
}
