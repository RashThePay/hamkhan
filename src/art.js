const palettes = [
  "f2dfbd b33e26 242d32 e99044",
  "203f46 e0ab49 eee4c5 64a69a",
  "ecc7bb 9e3149 2c374c d97558",
  "273256 a4b9d8 f3debb 677da9",
  "e9e3cb 35624a d17948 92a074",
  "a43730 fcd69e 392431 e5885a",
  "dbdfec 383c77 d7613b 8b88b4",
  "18382e bcd2ae f5ae56 438373",
  "efc363 763529 263737 f9e8bc",
  "3c283b d79d94 f9dfbb ac515e",
  "c3d9ce 1f514b ce6137 f2e7bc",
  "eae4d7 242831 b63536 93968c",
  "402f26 e9bd8f e27543 a46c53",
  "e9cbdc 752966 233967 c2689c",
  "204b71 f09954 fbedc9 6095b5",
].map((x) => x.split(" ").map((c) => "#" + c));
const styles = ["هندسی", "ارگانیک", "ترکیبی", "همه"],
  layouts = ["مدار", "تقاطع", "ردیف", "لایه‌ها", "چرخش", "تعادل"],
  fields = [
    ["size", "مقیاس", 60, 145],
    ["count", "تعداد فرم‌ها", 3, 10],
    ["angle", "چرخش", -90, 90],
    ["spread", "پراکندگی", 30, 135],
    ["soft", "انحنا", 0, 100],
  ];
function rng(n) {
  return () => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
const rnd = (n) => Math.floor(Math.random() * n),
  range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
function fresh(style = 0) {
  return {
    seed: rnd(9999999) + 1,
    style: 0,
    pal: rnd(15),
    layout: rnd(21),
    deviation: rnd(101),
    size: 85 + rnd(36),
    count: 4 + rnd(5),
    angle: [0, -30, 18, 45, -12, 0, 60][rnd(7)],
    spread: 75 + rnd(46),
    soft: 45 + rnd(50),
    pin: false,
  };
}
function art(c) {
  for (const k of [
    "pal",
    "count",
    "layout",
    "angle",
    "spread",
    "size",
    "seed",
    "deviation",
  ])
    if (!Number.isFinite(c[k])) return "";
  if (c.count < 3 || c.count > 12 || !colorsValid(c)) return "";
  function colorsValid(c) {
    return (
      !!palettes[c.pal] &&
      Number.isInteger(c.layout) &&
      c.layout >= 0 &&
      c.layout < 21
    );
  }

  let r = rng(c.seed),
    colors = palettes[c.pal],
    s = c.size / 100,
    k = c.spread / 100,
    n = c.count,
    a = c.soft / 100,
    g = "",
    flip = r() > 0.5 ? -1 : 1,
    offset = r() * 6.28;
  let d = c.deviation / 100;
  function shape(i, x, y, w, h, ang, type, col) {
    let rr = rng(c.seed + i * 4421);
    x += d * (rr() - 0.5) * 68;
    y += d * (rr() - 0.5) * 68;
    ang += d * (rr() - 0.5) * 66;
    w *= 1 + d * (rr() - 0.5) * 0.7;
    h *= 1 + d * (rr() - 0.5) * 0.7;
    let form =
      type === 0
        ? '<ellipse rx="' + w + '" ry="' + h + '"/>'
        : type === 1
          ? '<rect x="' +
            -w +
            '" y="' +
            -h +
            '" width="' +
            2 * w +
            '" height="' +
            2 * h +
            '"/>'
          : type === 2
            ? '<path d="M-' +
              w +
              " " +
              h +
              "A" +
              w +
              " " +
              2 * h +
              " 0 0 1 " +
              w +
              " " +
              h +
              'Z"/>'
            : '<path d="M-' +
              w +
              " " +
              h +
              "L" +
              w +
              " " +
              h +
              " " +
              w +
              " -" +
              h +
              'Z"/>';
    g +=
      '<g transform="translate(' +
      x +
      " " +
      y +
      ") rotate(" +
      ang +
      ')" fill="' +
      colors[col] +
      '">' +
      form +
      "</g>";
  }
  for (let i = 0; i < n; i++) {
    let t = i / (n - 1),
      theta = offset + (Math.PI * 2 * i) / n,
      j = 1 + (i % 3),
      z = r();

    if (c.layout >= 6) {
      const m = c.layout - 6,
        xx = (t - 0.5) * 203 * k,
        yy = Math.sin(t * Math.PI * (1 + (m % 3)) + offset) * 64 * k,
        b = 12 + z * 42;
      const options = [
        [xx, xx, 32, 32, 45, 1],
        [xx, yy, 20, 20 + z * 33, 0, 0],
        [yy, xx, b, 19, 0, 1],
        [((i % 3) - 1) * 78, (Math.floor(i / 3) - 1) * 78, 37, 37, i * 90, 2],
        [xx, 0, 23, b * 2, i * 12, 1],
        [Math.cos(theta) * 90, Math.sin(theta) * 90, 32, 32, 0, 0],
        [0, 0, 135 - 115 * t, 135 - 115 * t, i * 12, 1],
        [0, xx, 105, 8 + t * 9, 0, 1],
        [xx, yy, 55, 55, i * 90, 3],
        [yy, xx, 87, 32, (i % 2) * 180, 2],
        [xx, xx, b, b, 0, 0],
        [xx, yy, 22, 72, 45, 3],
        [xx, 0, 105 - 75 * t, 105 - 75 * t, i * 45, 2],
        [i % 2 ? 55 : -55, xx, 56, 77, (i % 2) * 180, 2],
        [xx, yy, b, b, i * 45, i % 4],
      ];
      const [x, y, w, h, ang, type] = options[m];
      shape(i, x, y, w, h, ang, type, j);
      continue;
    }
    switch (c.layout) {
      case 0: {
        let l = 116 * (1 - 0.82 * t);
        shape(
          i,
          (t - 0.5) * (72 + 32 * Math.cos(offset)) * k,
          Math.sin(t * 3 + offset) * 24,
          l,
          l,
          0,
          i === 0 ? 2 : 0,
          [2, 1, 3, 0][i % 4],
        );
        break;
      }
      case 1:
        shape(
          i,
          (z - 0.5) * 160 * k,
          (r() - 0.5) * 183 * k,
          i % 2 ? 109 : 30 + r() * 40,
          i % 2 ? 14 + z * 20 : 97,
          (i % 3) * 45,
          i === 0 ? 0 : i % 3 === 2 ? 2 : 1,
          i === n - 1 ? 2 : j,
        );
        break;
      case 2:
        shape(
          i,
          (t - 0.5) * 223 * k,
          Math.sin(t * 4 + offset) * 35,
          124 / n,
          54 + z * 65,
          0,
          i % 3 === 1 ? 2 : 1,
          j,
        );
        break;
      case 3:
        shape(
          i,
          (z - 0.5) * 80,
          (t - 0.36) * 270 * k,
          205,
          80 + z * 42,
          flip * (z * 24 - 12),
          i % 2 ? 2 : 0,
          j,
        );
        break;
      case 4:
        shape(
          i,
          Math.cos(theta) * 60 * k,
          Math.sin(theta) * 60 * k,
          66,
          21 + z * 16,
          (theta * 180) / Math.PI + 25,
          i % 2 ? 2 : 1,
          j,
        );
        break;
      case 5:
        shape(
          i,
          (i % 2 ? 1 : -1) * k * (i < 2 ? 52 : 30 + z * 78),
          (t - 0.5) * 184 * k,
          i < 2 ? 78 : 19 + z * 36,
          i < 2 ? 78 : 20 + z * 36,
          (i % 4) * 90,
          i < 2 ? i * 2 : i % 4,
          j,
        );
        break;
    }
  }
  return (
    '<g transform="translate(160 297) rotate(' +
    c.angle +
    ") scale(" +
    s * flip +
    " " +
    s +
    ')">' +
    g +
    "</g>"
  );
}

export { art, palettes, fresh };
export function distinct(previous) {
  const candidates = range(20, () => fresh());
  const rank = (x) =>
    previous.reduce(
      (a, c) =>
        a +
        (c.layout === x.layout ? 5 : 0) +
        (x.pal === c.pal ? 2 : 0) +
        (Math.abs(x.angle - c.angle) < 6 ? 0.1 : 0),
      0,
    );
  return candidates.sort((a, b) => rank(a) - rank(b))[0];
}
