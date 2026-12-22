const number = /^(?:[۰-۹٠-٩0-9]{1,4}|[IVXLCDM]{1,8})[.)٫]?$/u;
const named =
  /^(?:chapter|part|book|act|فصل|بخش|باب|پرده|قسمت)\s+[^.؟!،]{1,65}$/iu;
const marked = /^#{1,6}\s+\S/;
const strip = (s) =>
  s
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .trim();
const list = /^(?:فهرست(?: مطالب| مندرجات)?|contents|table of contents)$/i;
const entry = /(?:\.{2,}|…+|ـ{3,})\s*[۰-۹٠-٩0-9]+$/;
const justNumber = (s) =>
  number.test(s) ||
  /^(?:chapter|part|act|book|فصل|بخش|باب|پرده|قسمت)\s+(?:[۰-۹٠-٩0-9IVXLCDM]+|\p{L}{1,15})$/iu.test(
    s,
  );
const subtitle = (s) =>
  s.length <= 70 &&
  /\p{L}/u.test(s) &&
  !/[.،,؟?!؛;…:»”]$/.test(s) &&
  !/^[-–—«“"\\*]/.test(s);
export function inspectLines(raw, model = { heads: [], exclude: [] }) {
  const rows = raw.split("\n"),
    indices = rows.map((_, i) => i).filter((i) => rows[i].trim());
  const ai = new Set(model?.heads),
    remove = new Set(model?.exclude);
  let contents = false,
    changes = [],
    prev = -1;
  for (let j = 0; j < indices.length; j++) {
    const i = indices[j],
      s = rows[i].trim(),
      v = strip(s),
      next = rows[indices[j + 1]]?.trim() || "";
    if (s.startsWith("\\")) {
      prev = -1;
      continue;
    }
    const toc = list.test(v),
      item = entry.test(v);
    if (toc) contents = true;
    const explicit = marked.test(s) || named.test(v) || ai.has(i);
    if (!toc && !item && (explicit || v.length >= 90)) contents = false;
    const last = changes.at(-1),
      adj = last && !last.skip && prev === j - 1;
    const paired =
      number.test(v) &&
      (marked.test(next) || subtitle(next) || ai.has(indices[j + 1]));
    const tail =
      adj &&
      justNumber(strip(rows[last.ids.at(-1)])) &&
      subtitle(s) &&
      i - last.ids.at(-1) <= 2;
    const head = explicit || paired || tail;
    if (
      toc ||
      item ||
      remove.has(i) ||
      (!head && (number.test(v) || contents))
    ) {
      changes.push({
        i,
        ids: [i],
        label: v,
        on: toc || item || remove.has(i),
        skip: true,
      });
      prev = -1;
    } else if (head) {
      if (adj) {
        last.ids.push(i);
        last.label += " · " + v;
      } else changes.push({ i, ids: [i], label: v, on: true, skip: false });
      prev = j;
    } else prev = -1;
  }
  return changes;
}
export function reviewed(raw, changes) {
  const rows = raw.split("\n"),
    moved = [];
  for (const a of changes) {
    if (a.skip) {
      if (a.on)
        for (let i of a.ids) {
          moved.push(rows[i]);
          rows[i] = "";
        }
      continue;
    }
    if (a.on) {
      rows[a.i] = "# " + a.label;
      for (let i of a.ids.slice(1)) rows[i] = "";
    } else for (let i of a.ids) rows[i] = "\\" + strip(rows[i]);
  }
  return { body: rows.join("\n"), moved };
}
export function chapterText(raw) {
  return reviewed(
    raw,
    inspectLines(raw).filter((x) => !x.skip),
  ).body;
}
export function chapterMap(parts, headings) {
  const heads = [...new Set(headings)].sort((a, b) => a - b);
  const out = [];
  if (!heads.length || heads[0] > 0)
    out.push({ start: 0, title: heads.length ? "پیش از فصل اول" : "متن کتاب" });
  for (let [j, i] of heads.entries()) {
    if (j && heads[j - 1] === i - 1) out.at(-1).title += " · " + parts[i];
    else out.push({ start: i, title: parts[i] });
  }
  return out.map((a, i) => ({ ...a, end: out[i + 1]?.start ?? parts.length }));
}
