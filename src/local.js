const size = (s) => s.replace(/[\p{M}\p{Cf}]/gu, "").length;
const dialog = (s) => /^\s*(?:[«“"–—−]|-\s)/u.test(s);
const divider = (s) =>
  /^(?:[\s*⁂✦✧❦◆•#ـ_—–=\-·~◇]){2,}$|^[⁂✦❦*◆]$/u.test(s.trim());
const heading = (s) =>
  /^(chapter|part|book|act)\s+.{1,55}$/i.test(s.trim()) ||
  /^(?:#{1,6}\s+.+|(?:فصل|بخش|پرده|باب|قسمت)\s+[^.؟!،]{1,34}|[۰-۹0-9٠-٩]{1,4})$/u.test(
    s.trim(),
  );
function unit(p, start, end) {
  let text = p.text.slice(start, end);
  return { p, start, end, n: size(text.trim()), text };
}
function sentences(p) {
  let s = p.text,
    arr = [],
    start = 0,
    depth = 0;
  for (let m of s.matchAll(/[«»()"“”]|[؟?!….۔]+[؟?!….۔»”"\])‌]*/gu)) {
    let v = m[0],
      end = m.index + v.length;
    if (!/^[؟?!….۔]/.test(v)) {
      depth =
        v == '"'
          ? 1 - depth
          : /[«(“]/.test(v)
            ? depth + 1
            : Math.max(0, depth - 1);
      continue;
    }
    if (
      v === "." &&
      /\b(?:Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|[A-Z])$/.test(
        s.slice(Math.max(0, m.index - 8), m.index),
      )
    )
      continue;
    if (
      v === "." &&
      /\p{N}/u.test(s[m.index - 1] || "") &&
      /\p{N}/u.test(s[end] || "")
    )
      continue;
    depth = Math.max(0, depth - (v.match(/[»”")]/g) || []).length);
    if (
      depth &&
      s.slice(end).includes(")") &&
      s.slice(0, end).lastIndexOf("(") > s.slice(0, end).lastIndexOf(")")
    )
      continue;
    if (s[end] && /[،؛:]/.test(s[end])) continue;
    if (s[end] && !/\s/.test(s[end]) && v === ".") continue;
    while (end < s.length && /\s/.test(s[end])) end++;
    if (end > start && s.slice(start, end).trim()) {
      arr.push(unit(p, start, end));
      start = end;
    }
  }
  if (start < s.length) arr.push(unit(p, start, s.length));
  return arr;
}
function parse(raw) {
  let ps = [],
    breakNext = false;
  for (let m of raw.matchAll(/[^\n]+/g)) {
    if (!m[0].trim()) continue;
    let text = m[0],
      prev = ps.at(-1),
      gap = prev ? raw.slice(prev.offset + prev.text.length, m.index) : "";
    let p = {
      text,
      id: ps.length,
      offset: m.index,
      gap,
      div: divider(text),
      head: heading(text),
      dialog: dialog(text),
      n: size(text.trim()),
      hard: breakNext || (gap.match(/\n/g) || []).length >= 3,
    };
    breakNext = p.div || p.head;
    p.parts = sentences(p);
    ps.push(p);
  }
  return ps;
}
function block(us, why) {
  return {
    us,
    why,
    n: us.reduce((a, b) => a + b.n, 0) + us.length - 1,
    at: us[0].p.offset + us[0].start,
  };
}
function splitWords(u, c, micro = false) {
  let tokens = [],
    s = u.text,
    start = 0;
  for (let m of s.matchAll(/\S+\s*/gu)) {
    let end = m.index + m[0].length;
    let a = unit(u.p, u.start + start, u.start + end),
      word = m[0].trim();
    let next = s.slice(end, end + 15);
    a.cost = /[؛;]/.test(word.slice(-1))
      ? 0
      : /[،,]/.test(word.slice(-1))
        ? 0.12
        : /[:]/.test(word.slice(-1))
          ? 1.2
          : /^(اما|ولی|چون|که|تا|و|وقتی|اگر|با این حال)\s/.test(next)
            ? 0.62
            : /^(به|از|با|در|تا|را|این|آن|و|که|اگر|چون|برای|یا|هر|یک|روی|اما|وقتی|همین|مثل|بدون|نه)$/.test(
                  word,
                )
              ? 3
              : 1.55;
    tokens.push(a);
    start = end;
  }
  let sets = opt(tokens, c, "word");
  return sets.map((a) => unit(u.p, a[0].start, a.at(-1).end));
}
function opt(a, c, type) {
  let cost = [0],
    prev = [],
    t = c.t;
  for (let j = 1; j <= a.length; j++) {
    let n = 0,
      all = true,
      longest = 0;
    cost[j] = Infinity;
    for (let i = j - 1; i >= 0; i--) {
      let k = j - i;
      longest = Math.max(longest, a[i].n);
      n += a[i].n + (k > 1 ? 1 : 0);
      all = all && a[i].p.dialog;
      if (
        type === "para" &&
        k > 1 &&
        a[i].p.dialog !== a[i + 1].p.dialog &&
        !(a[i + 1].p.dialog && /[:：]\s*$/.test(a[i].text))
      )
        break;
      let cap =
        (type === "para" ? (c.para ?? c.max) : c.max) +
        (type === "para" && all ? c.extra : 0);
      if (
        k > 1 &&
        (n > cap ||
          (type === "para" && (!c.group || a[i].n > t || a[i + 1].n > t)))
      )
        break;
      if (
        type === "para" &&
        k > 1 &&
        c.line &&
        (a[i].n > c.line || a[i + 1].n > c.line)
      )
        break;
      let eff = n + (type === "para" ? (k - 1) * c.gap : 0);
      let score = ((eff - t) / t) ** 2 + 0.29;
      if (type === "sentence") {
        if (c.flow) score += 0.23;
        const floor = c.min || 0;
        if (
          k > 1 &&
          longest > (c.flow ? 225 : c.t * 1.25) &&
          n - longest - 1 >= floor
        )
          break;
        if (n < floor) score += 4 + 2 * (1 - n / floor);
      }
      if (c.min && type === "word" && n < c.min) score += 2;
      if (type === "para" && k > 1 && c.line) {
        if (eff > cap) break;
        score += 0.07 * (k - 1);
      }
      if (type === "word") score += j < a.length ? a[j - 1].cost : 0;
      if (type === "para") {
        if (k > 1 && !all) score += 0.16 * (k - 1);
        if (j < a.length && a[j].p.dialog) {
          if (/[:：]\s*$/.test(a[j - 1].text)) score += 2;
          else if (a[j - 1].p.dialog) score += 0.43;
        }
        if (k === 1 && a[i].p.dialog && n < t * 0.5) score += 0.3;
      }
      if (cost[i] + score < cost[j]) {
        cost[j] = cost[i] + score;
        prev[j] = i;
      }
    }
  }
  let out = [];
  for (let i = a.length; i > 0; i = prev[i]) out.push(a.slice(prev[i], i));
  return out.reverse();
}
function refine(b, c) {
  let us = b.us,
    first = us[0].p,
    last = us.at(-1).p;
  if (first.div || first.head) return [b];
  if (b.why === "بخشی از جملهٔ خیلی بلند" && us.length === 1)
    return us[0].n <= c.max
      ? [b]
      : splitWords(us[0], c).map((v) => block([v], b.why));
  if (first !== last) {
    let res = [],
      buf = [];
    function flush() {
      for (let set of opt(buf, c, "para")) {
        if (set.length === 1)
          res.push(...refine(block(set, "پاراگراف کامل"), c));
        else
          res.push(
            block(
              set,
              set.every((u) => u.p.dialog)
                ? "گفت‌وگوی کوتاه"
                : "پاراگراف‌های کامل",
            ),
          );
      }
      buf = [];
    }
    for (let u of us) {
      if (u.n > c.t || (c.line && u.n > c.line)) {
        flush();
        res.push(...refine(block([u], "پاراگراف کامل"), c));
      } else buf.push(u);
    }
    flush();
    return res;
  }
  let parts =
    us.length === 1 && us[0].start === 0 && us[0].end === first.text.length
      ? first.parts
      : us;
  let out = [],
    buf = [];
  function flush() {
    for (let group of opt(buf, c, "sentence"))
      out.push(
        block(
          group,
          group.length === first.parts.length
            ? "پاراگراف کامل"
            : group.length === 1
              ? "جملهٔ مستقل"
              : "جمله‌های کامل",
        ),
      );
    buf = [];
  }
  for (let u of parts) {
    if (c.pause && u.n > c.max && /[،,؛;]/.test(u.text)) {
      flush();
      for (let v of splitWords(u, {
        ...c,
        max: Math.min(c.limit, 210),
        t: 130,
      }))
        out.push(block([v], "بخشی از جملهٔ خیلی بلند"));
    } else if (
      u.n <= Math.min(c.max, c.min ? c.max : c.flow ? 225 : c.t * 1.25)
    )
      buf.push(u);
    else {
      flush();
      if (u.n <= c.limit) out.push(block([u], "جملهٔ بلند و کامل"));
      else
        for (let v of splitWords(u, c))
          out.push(block([v], "بخشی از جملهٔ خیلی بلند"));
    }
  }
  flush();
  return out;
}
function buildLevels(ps, configs, reference = null) {
  let roots = [],
    buf = [];
  function flush() {
    if (buf.length) roots.push(block(buf, "پاراگراف کامل"));
    buf = [];
  }
  for (let p of ps) {
    if (p.hard || p.div || p.head) flush();
    let a = unit(p, 0, p.text.length);
    if (p.div || p.head)
      roots.push(block([a], p.div ? "جداکننده" : "عنوان بخش"));
    else buf.push(a);
  }
  flush();
  let levels = [];
  for (let i = 2; i >= 0; i--) {
    roots = roots.flatMap((b) => {
      if (i === 0 && reference) {
        const j = reference.byStart.get(b.at),
          u = b.us.at(-1),
          end = u.p.offset + u.end;
        if (j !== undefined) {
          let out = [];
          for (let k = j; k < reference.items.length; k++) {
            let a = reference.items[k],
              v = a.us.at(-1),
              stop = v.p.offset + v.end;
            if (stop > end) break;
            out.push(a);
            if (stop === end) return out;
          }
        }
      }
      return refine(b, configs[i]);
    });
    levels[i] = roots.filter((b) => !b.us[0].p.div);
  }
  return levels;
}

// Keep existing fine boundaries when a whole sequence still fits the new parent.
const cache = new WeakMap();
function segment(ps, configs) {
  const c = configs[0],
    key = JSON.stringify(c);
  let ref = cache.get(ps);
  if (!ref || ref.key !== key) {
    const legacy = (t, max, limit) => ({
      t: Math.max(t, c.t),
      max: Math.max(max, c.max),
      limit: Math.max(limit, c.limit),
      group: c.group,
      gap: 16,
      extra: 50,
    });
    const items = buildLevels(ps, [
      c,
      legacy(180, 260, 450),
      legacy(320, 450, 680),
    ])[0];
    ref = { key, items, byStart: new Map(items.map((b, i) => [b.at, i])) };
    cache.set(ps, ref);
  }
  return buildLevels(ps, configs, ref);
}
const defaults = [
  { pause: true, t: 100, max: 150, limit: 300 },
  {
    t: 205,
    max: 320,
    limit: 450,
    flow: true,
    min: 60,
    line: 75,
    para: 240,
    gap: 30,
  },
  { t: 320, max: 450, limit: 680, line: 75, para: 340, gap: 30 },
].map((c) => ({ min: 0, extra: 50, gap: 16, group: true, ...c }));
export function plan(text) {
  const ps = parse(text),
    levels = segment(ps, defaults),
    units = [],
    starts = new Map();
  const byPara = new Map();
  for (const l of levels)
    for (const b of l) {
      const a = b.us[0];
      if (!byPara.has(a.p)) byPara.set(a.p, []);
      byPara.get(a.p).push(a.start);
    }
  for (const p of ps) {
    let cuts = new Set([0, p.text.length]);
    for (const a of p.parts) cuts.add(a.start);
    for (let i of byPara.get(p) || []) cuts.add(i);
    let at = 0;
    for (let stop of [...cuts].sort((a, b) => a - b)) {
      if (stop <= at) continue;
      let u = unit(p, at, stop);
      for (let v of u.n > 90 ? splitWords(u, { t: 55, max: 90 }, true) : [u]) {
        starts.set(p.offset + v.start, units.length);
        units.push({
          text: v.text.trim().replace(p.head ? /^#{1,6}\s+/ : /^$/, ""),
          p: !v.start,
          ...(p.head ? { h: true } : {}),
          ...(p.div ? { d: true } : {}),
        });
      }
      at = stop;
    }
  }
  if (!levels[0].length) throw Error("متن کتاب خالی است.");
  let boundaries = levels.map((l) => [
    ...l.slice(1).map((b) => starts.get(b.at)),
    units.length,
  ]);
  return { units, boundaries };
}
