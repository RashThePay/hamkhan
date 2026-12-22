const host = parent.readerBridge;
if (!host) location.replace("/");
const story = host.title;
const $ = (id) => document.getElementById(id),
  fa = (n) => n.toLocaleString("fa-IR"),
  root = document.documentElement,
  css = root.style,
  parts = host.parts,
  N = parts.length,
  A = $("note"),
  v = $("view"),
  key = "hk." + host.id,
  D = {
    phone: 75,
    t: "warm",
    unit: "قطعه",
    story: "S",
    note: "E",
    size: 13,
    ns: 12,
    lh: 2,
    nl: 1.8,
    width: 650,
    gap: 0.85,
    mode: "تا پایین صفحه",
    scrollMs: 460,
    lines: 9,
    pos: 22,
    past: 43,
    fade: 12,
    thick: 9,
    preview: 0,
    pw: 574,
    nh: 76,
    shadow: 12,
    speed: 210,
    space: 0,
    emoji: "پس از نوشتن",
  },
  s = { i: 0, max: 0, list: [], draft: {}, done: false };
let opt = { ...D },
  err = false;
try {
  s.draft = JSON.parse(localStorage.getItem(key) || "{}");
  Object.assign(opt, JSON.parse(localStorage.getItem("hk.prefs")));
} catch {}
Object.assign(s, host.state);
opt.story = localStorage.getItem("font." + host.book) || host.font || opt.story;
$("title").textContent = story;
$("title-info").textContent = story;
$("author-info").textContent = host.author;
document.title = story + " · هم‌خوان";
$("home").onclick = () => host.exit();
$("title").dir = "auto";
$("notesText").style.unicodeBidi = "plaintext";
if (host.levels) {
  const sel = $("target");
  sel.parentElement.firstChild.textContent = "سطح مطالعه برای ادامه";
  sel.replaceChildren(
    ...["تمرکز بالا", "عادی", "روان"].map((n, i) => new Option(n, i)),
  );
}
$("target").value = host.target;
$("target").onchange = () => host.resize(+$("target").value);
$("notesText").textContent = host.foot;
$("foot").hidden = !host.foot;
$("foot").onclick = () => $("footPanel").showModal();
$("lastNote").value = host.state.final || "";
$("lastNote").onchange = () => {
  s.final = $("lastNote").value;
  save();
};
host.receive = (list) => {
  s.list = list;
  info();
  if ($("modal").open && !$("review").hidden) review();
  if ($("recap").open) window.showMemories?.();
};
function save() {
  host.persist(s);
  try {
    localStorage.setItem(key, JSON.stringify(s.draft));
    localStorage.setItem("font." + host.book, opt.story);
    localStorage.setItem("hk.prefs", JSON.stringify(opt));
  } catch {
    err = true;
    $("notice").textContent =
      "ذخیره در مرورگر ممکن نیست. از تنظیمات خروجی بگیر.";
    $("status").textContent = "ذخیره نشد، خروجی بگیر";
  }
}
document.querySelectorAll("[data-icon]").forEach((x) => {
  x.insertAdjacentHTML(
    "afterbegin",
    '<svg viewBox="0 0 24 24"><path d="' + x.dataset.icon + '"/></svg>',
  );
  if (x.title) x.setAttribute("aria-label", x.title);
});
let spans = [],
  first = [],
  last = [],
  words = [],
  total = 0;
const chapters = host.chapters,
  chapterAt = (i) => chapters.findIndex((c) => c.start <= i && i < c.end);
let current = chapterAt(s.i);
let section = chapters[current];
if (!s.reached) {
  s.reached = {};
  chapters.forEach((c, j) => {
    if (c.start <= s.max) s.reached[j] = Math.min(s.max, c.end - 1);
  });
}
const horizon = () => s.reached[current] ?? section.start;
const title = $("title");
$("toc").hidden = chapters.length < 2 && !host.headings.length;
function renderChapter() {
  stopScrollOnChange();
  spans = [];
  first = [];
  last = [];
  words = [];
  total = 0;
  $("book").replaceChildren();
  if (current === 0) $("book").append(title);
  $("chapterLabel").textContent = section.title;
  $("toc").title =
    "فهرست فصل‌ها · " + fa(current + 1) + " از " + fa(chapters.length);
  for (let i = section.start; i < section.end; i++) {
    const s = parts[i];
    for (const d of host.dividers?.[i] || []) {
      const div = document.createElement("div");
      div.textContent = d;
      div.style.cssText = "text-align:center;margin:1.4em auto";
      $("book").append(div);
    }
    s.split("\n").forEach((line, j) => {
      let p;
      if (j === 0 && host.continued[i]) {
        p = $("book").lastChild;
        p.append(" ");
      } else {
        p = document.createElement("p");
        p.dir = host.direction || "auto";
        p.style.textAlign = "start";
        if (host.headings.includes(i)) {
          p.className = "chapter-heading";
          p.style.textAlign = "center";
        }
        $("book").append(p);
      }
      host.lines[i][j].forEach((chunk, k) => {
        const el = document.createElement("span");
        el.textContent = chunk.trim();
        el.dataset.i = i;
        if (k) p.append(" ");
        p.append(el);
        spans.push(el);
        first[i] ??= el;
        last[i] = el;
        total += el.textContent.split(/\s+/).length;
      });
    });
    words[i] = total;
  }
  if (section.end === N)
    for (const d of host.dividers?.[parts.length] || []) {
      const div = document.createElement("div");
      div.textContent = d;
      div.style.textAlign = "center";
      $("book").append(div);
    }
}
function stopScrollOnChange() {
  v.scrollTop = 0;
}
renderChapter();
$("tocClose").onclick = () => $("contents").close();
$("toc").onclick = () => {
  const box = $("chapterList");
  box.replaceChildren();
  $("tocHeading").textContent = "فهرست · " + fa(chapters.length) + " بخش";
  chapters.forEach((ch, j) => {
    const b = document.createElement("button"),
      label = document.createElement("bdi"),
      num = document.createElement("small"),
      tag = document.createElement("small");
    num.textContent = fa(j + 1);
    label.textContent = ch.title;
    if (j === current) b.setAttribute("aria-current", "location");
    const seen = s.reached[j];
    tag.textContent =
      j === current
        ? "اینجا هستی"
        : seen === undefined
          ? ""
          : seen >= ch.end - 1
            ? "تا پایان"
            : "تا قطعهٔ " + fa(seen - ch.start + 1);
    b.append(num, label, tag);
    b.onclick = () => {
      $("contents").close();
      go(ch.start);
    };
    box.append(b);
  });
  $("contents").showModal();
  const active = box.children[current];
  active.focus({ preventScroll: true });
  active.scrollIntoView({ block: "center" });
};
const units = ["قطعه", "کلمه", "صفحه", "درصد", "مخفی"];
function info() {
  let n = words[s.i],
    u = opt.unit,
    idx = units.indexOf(u),
    a = [s.i - section.start + 1, n, Math.ceil(n / 250)],
    b = [section.end - section.start, total, Math.ceil(total / 250)];
  $("count").textContent =
    idx < 3
      ? u + " " + fa(a[idx]) + " از " + fa(b[idx])
      : idx === 3
        ? fa(Math.round((n * 100) / total)) + "٪"
        : "";
  $("bar").style.width = idx === 4 ? "0" : (n * 100) / total + "%";
  $("prev").disabled = !s.i;
  $("jump").hidden = s.i >= horizon();
  $("jump").textContent = "برگشت به " + fa(horizon() - section.start + 1);
  $("action").textContent =
    s.i === N - 1
      ? "پایان"
      : s.i === section.end - 1
        ? "فصل بعد"
        : s.i < horizon()
          ? "مرور"
          : "ادامه";
  $("status").textContent = err
    ? "ذخیره نشد"
    : s.i < horizon()
      ? ""
      : s.review
        ? "تا اینجا خواندی"
        : s.list.length
          ? fa(s.list.length) + " واکنش"
          : "";
}
let motion = 0;
function stopMotion() {
  cancelAnimationFrame(motion);
  motion = 0;
}
for (let event of ["pointerdown", "wheel", "touchstart"])
  v.addEventListener(event, stopMotion, { passive: true });
function slideTo(y) {
  stopMotion();
  const from = v.scrollTop,
    dx = Math.max(0, Math.min(v.scrollHeight - v.clientHeight, y)) - from;
  if (Math.abs(dx) < 1) return;
  if (!opt.scrollMs || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    v.scrollTop = from + dx;
    return;
  }
  const begin = performance.now();
  function tick(t) {
    const f = Math.min(1, Math.max(0, (t - begin) / opt.scrollMs));
    v.scrollTop = from + dx * f * f * (3 - 2 * f);
    motion = f < 1 ? requestAnimationFrame(tick) : 0;
  }
  motion = requestAnimationFrame(tick);
}
function align(force = false) {
  const r = v.getBoundingClientRect(),
    H = r.height;
  if (!H) return;
  const a = first[s.i].getBoundingClientRect().top - r.top,
    b = last[s.i].getBoundingClientRect().bottom - r.top;
  const L = parseFloat(getComputedStyle($("book")).lineHeight);
  const edge = Math.min(9, H * 0.03),
    start = Math.max(edge, Math.min((H * opt.pos) / 100, H - edge - (b - a)));
  const end =
    opt.mode === "تا پایین صفحه"
      ? H - edge
      : Math.min(H - edge, start + L * opt.lines);
  if (!force && a >= edge - 1 && b <= end + 1) {
    stopMotion();
    return;
  }
  slideTo(
    s.i === section.start && b + v.scrollTop <= H - edge
      ? 0
      : v.scrollTop + a - start,
  );
}
function draw(force = false) {
  spans.forEach((e) => {
    let i = +e.dataset.i;
    e.className = i === s.i ? "" : i < s.i || i <= horizon() ? "old" : "muted";
    if (
      i === s.i + 1 &&
      i > horizon() &&
      e.parentNode !== last[s.i].parentNode &&
      e === first[i] &&
      opt.preview
    ) {
      let node = e.firstChild,
        seq = e.textContent.split(" ");
      if (e._text) seq = e._text.split(" ");
      e._text = seq.join(" ");
      let m = Math.min(opt.preview, seq.length - 1);
      if (m > 0) {
        e.className = "";
        e.replaceChildren();
        let h = document.createElement("span"),
          q = document.createElement("span");
        h.className = "hint";
        q.className = "muted";
        h.textContent = seq.slice(0, m).join(" ");
        q.textContent = seq.slice(m).join(" ");
        e.append(h, " ", q);
      }
    } else if (e._text) {
      e.textContent = e._text;
      delete e._text;
    }
    e.setAttribute("aria-hidden", i > horizon());
  });
  info();
  requestAnimationFrame(() => align(force));
}
function fit() {
  $("reactions").hidden =
    opt.emoji === "خاموش" ||
    (opt.emoji === "پس از نوشتن" && !/[\p{L}\p{N}]/u.test(A.value));
  A.style.height = "0px";
  A.style.height = A.scrollHeight + "px";
}
function change() {
  s.draft[s.i] = A.value;
  fit();
  save();
}
A.oninput = change;
function loadNote() {
  A.value = s.draft[s.i] || "";
  fit();
}
function go(i) {
  window.clearGloss?.();
  stopMotion();
  const changed = i < section.start || i >= section.end;
  if (changed) {
    current = chapterAt(i);
    section = chapters[current];
    renderChapter();
  }
  s.review = i < horizon() || (!changed && s.review && i === horizon());
  if (s.reached[current] === undefined || i > horizon())
    s.reached = { ...s.reached, [current]: i };
  s.i = i;
  s.max = Math.max(i, s.max);
  loadNote();
  draw();
  save();
}
function advance(stay = false, dir = -1) {
  let t = A.value.trim();
  if (t) {
    const item = {
      id: crypto.randomUUID(),
      at: s.i,
      through: horizon(),
      text: t,
      time: Date.now(),
    };
    s.list.push(item);
    host.append(item);
    delete s.draft[s.i];
    if (opt.speed && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      let ghost = $("sheet").cloneNode(true);
      ghost.querySelector("textarea").value = A.value;
      ghost.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
      ghost.removeAttribute("id");
      ghost.inert = true;
      let box = $("sheet").getBoundingClientRect();
      ghost.style.cssText =
        "position:fixed;z-index:4;pointer-events:none;background:var(--paper);padding:0 17px 9px;overflow:hidden;width:" +
        box.width +
        "px;height:" +
        box.height +
        "px;left:" +
        box.left +
        "px;top:" +
        box.top +
        "px;";
      ghost.firstElementChild.style.cssText =
        "height:" +
        $("grip").offsetHeight +
        "px;color:var(--gold);padding-top:6px";
      ghost.querySelector("textarea").style.cssText =
        A.style.cssText +
        ";font:var(--ns)/var(--nl) var(--note);color:var(--pen);width:100%;resize:none;zoom:" +
        getComputedStyle(A).zoom +
        ";";
      ghost.lastElementChild.hidden = true;
      document.body.append(ghost);
      ghost.animate(
        [
          { transform: "none", opacity: 1 },
          {
            transform:
              "translateX(" + dir * 80 + "%) rotate(" + dir * 4 + "deg)",
            opacity: 0,
          },
        ],
        { duration: opt.speed, easing: "ease-out" },
      ).onfinish = () => ghost.remove();
    }
  }
  if (!stay && s.i < N - 1) go(s.i + 1);
  else {
    loadNote();
    if (!stay) {
      s.done = true;
      review();
    }
    save();
    info();
  }
}
$("prev").onclick = () =>
  go(
    s.i === section.start && current > 0
      ? (s.reached[current - 1] ?? chapters[current - 1].start)
      : Math.max(s.i - 1, 0),
  );
$("jump").onclick = () => go(horizon());
$("next").onclick = () => advance();
$("book").onclick = (e) => {
  let el = e.target.closest("[data-i]");
  if (el && +el.dataset.i > s.i && !getSelection().toString()) advance();
};
$("count").onclick = () => {
  opt.unit = units[(units.indexOf(opt.unit) + 1) % units.length];
  apply();
  save();
};
for (let emoji of [
  "😂",
  "🥹",
  "😭",
  "😳",
  "🤨",
  "🙄",
  "😬",
  "😌",
  "😶",
  "😮‍💨",
  "🤯",
  "🫠",
  "❤️",
]) {
  let b = document.createElement("button");
  b.textContent = emoji;
  b.onclick = () => {
    A.setRangeText(emoji, A.selectionStart, A.selectionEnd, "end");
    change();
    A.focus({ preventScroll: true });
  };
  $("reactions").append(b);
}
document.addEventListener("pointerdown", (e) => {
  if (
    document.activeElement === A &&
    e.target.closest("#next,#prev,#reactions,#jump,#grip")
  )
    e.preventDefault();
});
document.addEventListener("keydown", (e) => {
  if (
    document.querySelector("dialog[open]") ||
    e.isComposing ||
    (!$("gloss").hidden && e.key === "Escape")
  )
    return;
  if (!$("panel").hidden) {
    if (e.key === "Escape") toggle();
    return;
  }
  if (
    e.target !== A &&
    e.target.closest("button") &&
    ["Enter", " "].includes(e.key)
  )
    return;
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (!e.repeat) advance(e.ctrlKey || e.metaKey);
  } else if (
    e.target !== A &&
    e.key.length === 1 &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey
  ) {
    A.focus({ preventScroll: true });
  }
});
let drag = null,
  sh = $("sheet");
sh.onpointerdown = (e) => {
  if (
    e.target.closest("#reactions") ||
    e.button !== 0 ||
    (e.target === A && e.pointerType === "mouse")
  )
    return;
  drag = [e.clientX, e.clientY, e.pointerId];
  if (e.target !== A) sh.setPointerCapture(e.pointerId);
};
sh.onpointermove = (e) => {
  if (!drag) return;
  let d = e.clientX - drag[0];
  if (Math.abs(d) > 14 && Math.abs(d) > Math.abs(e.clientY - drag[1]) * 1.5) {
    sh.setPointerCapture(e.pointerId);
    sh.style.transform = "translateX(" + d + "px) rotate(" + d / 70 + "deg)";
  }
};
sh.onpointercancel = () => {
  drag = null;
  sh.style.transform = "";
};
sh.onpointerup = (e) => {
  if (!drag) return;
  let d = e.clientX - drag[0],
    ok = sh.style.transform && Math.abs(d) > 60;
  sh.onpointercancel();
  if (ok) advance(false, Math.sign(d));
};
const fields = [
  "نمای گوشی",
  ["phone", "مقیاس خواندن ٪", 65, 110, 5],
  "داستان",
  [
    "story",
    "قلم داستان",
    {
      S: "ساحل",
      V: "وزیرمتن",
      G: "گندم",
      M: "صمیم",
      H: "شبنم",
      E: "استعداد",
      T: "تنها",
    },
  ],
  ["size", "اندازه (پوینت)", 10, 22, 0.5],
  ["lh", "فاصلهٔ سطرها", 1.4, 2.6, 0.1],
  ["gap", "فاصلهٔ بندها", 0, 2, 0.05],
  ["width", "عرض ستون", 270, 980, 10],
  "حرکت صفحه",
  ["mode", "اسکرول", ["تا پایین صفحه", "محدودهٔ ثابت"]],
  ["scrollMs", "مدت اسکرول (میلی‌ثانیه)", 0, 900, 20],
  ["lines", "سطرهای محدوده", 3, 16],
  ["pos", "جایگاه پس از حرکت ٪", 6, 45],
  ["past", "رنگ متن قبلی ٪", 15, 85],
  ["thick", "ضخامت اسکلت", 3, 18],
  ["fade", "رنگ اسکلت ٪", 2, 35],
  ["preview", "پیش‌نمایش (کلمه)", 0, 8],
  ["unit", "شمارنده", units],
  "کاغذ",
  ["note", "قلم واکنش", { E: "استعداد", T: "تنها" }],
  ["ns", "اندازه (پوینت)", 10, 20, 0.5],
  ["nl", "فاصلهٔ سطرها", 1.3, 2.4, 0.1],
  ["pw", "عرض کاغذ", 240, 900, 10],
  ["nh", "ارتفاع نوشته", 30, 180, 2],
  ["shadow", "سایه ٪", 0, 40],
  ["space", "فاصله از پایین", 0, 220, 5],
  ["speed", "تعویض کاغذ (میلی‌ثانیه)", 0, 500, 10],
  ["emoji", "ایموجی", ["پس از نوشتن", "همیشه", "خاموش"]],
];
for (let x of fields) {
  let box = $("controls");
  if (typeof x === "string") {
    let h = document.createElement("h3");
    h.textContent = x;
    box.append(h);
    continue;
  }
  let [k, name, min, max, step = 1] = x,
    l = document.createElement("label"),
    o = document.createElement("output"),
    input = document.createElement(max ? "input" : "select");
  if (max) {
    Object.assign(input, { type: "range", min, max, step });
    l.append(name, o, input);
  } else {
    for (let [value, title] of Object.entries(min))
      input.add(new Option(title, Array.isArray(min) ? title : value));
    l.append(name, input);
  }
  input.id = "set" + k;
  o.id = "val" + k;
  box.append(l);
  input.oninput = () => {
    opt[k] = max ? +input.value : input.value;
    apply();
    save();
  };
}
$("peek").onclick = () => {
  if (opt.preview) {
    s.peek = opt.preview;
    opt.preview = 0;
  } else opt.preview = s.peek || 3;
  apply();
  save();
};
function apply() {
  $("peek").style.color = opt.preview ? "var(--green)" : "var(--low)";
  $("peek").style.background = opt.preview ? "var(--rule)" : "none";
  $("peek").setAttribute("aria-pressed", !!opt.preview);
  css.setProperty("--m", opt.phone / 100);
  root.dataset.t = opt.t;
  const [base, accent, ink, detail] = host.palette;
  const dark = opt.t === "dark",
    backdrop = dark ? "#1a1d21" : opt.t === "warm" ? "#faf3e6" : "#fbfcfd";
  const mix = (a, n, b) => "color-mix(in srgb," + a + " " + n + "%," + b + ")";
  const hue = mix(base, 72, detail);
  css.setProperty("--bg", mix(backdrop, dark ? 86 : 84, hue));
  css.setProperty(
    "--green",
    mix(dark ? "#f8f6f1" : "#111718", dark ? 67 : 64, accent),
  );
  css.setProperty(
    "--gold",
    mix(dark ? "#fdf5ec" : "#251d15", dark ? 58 : 56, detail),
  );
  css.setProperty("--rule", mix("transparent", 78, accent));
  css.setProperty("--ink", mix(dark ? "#efece6" : "#15191b", 92, ink));
  document
    .querySelectorAll(".theme")
    .forEach((b) => b.classList.toggle("on", b.dataset.theme === opt.t));
  for (let [k, x] of Object.entries(opt)) {
    if (!$("set" + k)) continue;
    $("set" + k).value = x;
    if ($("val" + k)) $("val" + k).textContent = fa(x);
    let unit = ["width", "pw", "nh", "thick"].includes(k)
      ? "px"
      : ["ns", "size"].includes(k)
        ? "pt"
        : k === "gap"
          ? "em"
          : k === "speed"
            ? "ms"
            : ["shadow", "fade", "past"].includes(k)
              ? "%"
              : "";
    css.setProperty("--" + k, x + unit);
  }
  $("setlines").parentNode.hidden = opt.mode === "تا پایین صفحه";
  $("dock").style.marginBottom = "min(" + opt.space + "px,20dvh)";
  fit();
  draw();
}
document.querySelectorAll(".theme").forEach(
  (b) =>
    (b.onclick = () => {
      opt.t = b.dataset.theme;
      apply();
      save();
    }),
);
$("reset").onclick = () => {
  opt = { ...D };
  apply();
  save();
};
let resizeTimer;
function viewport() {
  let w = visualViewport;
  $("app").style.height = (w ? w.height : innerHeight) + "px";
  $("app").style.top = (w ? w.offsetTop : 0) + "px";
  $("app").classList.toggle("narrow", !$("panel").hidden && innerWidth > 850);
  fit();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => align(), 140);
}
function toggle() {
  $("panel").hidden = !$("panel").hidden;
  viewport();
}
$("settings").onclick = $("close").onclick = toggle;
window.onresize = viewport;
if (window.visualViewport) {
  visualViewport.onresize = viewport;
  visualViewport.onscroll = () => {
    $("app").style.top = visualViewport.offsetTop + "px";
  };
}
function dialog(help) {
  $("heading").textContent = help
    ? "راهنمای هم‌خوان"
    : s.done
      ? "پایان خوانش"
      : "واکنش‌ها";
  $("help").hidden = !help;
  $("review").hidden = help;
  if (!$("modal").open) $("modal").showModal();
}
function review() {
  $("final").hidden = !s.done;
  $("logs").textContent =
    s.list
      .map(
        (r, j) =>
          "واکنش " + fa(j + 1) + " · قطعهٔ " + fa(r.at + 1) + "\n" + r.text,
      )
      .join("\n\n") || "هنوز واکنشی ثبت نکردی.";
  dialog(false);
}
$("historyBtn").onclick = review;
$("guide").onclick = () => dialog(true);
$("again").onclick = () => {
  $("modal").close();
  s.done = false;
  go(0);
};
function download(file, str) {
  let a = document.createElement("a");
  a.download = file;
  a.href = URL.createObjectURL(
    new Blob([str], { type: "text/plain;charset=utf-8" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
$("importOpt").onclick = () => $("importFile").click();
$("importFile").onchange = async (e) => {
  try {
    let data = JSON.parse(await e.target.files[0].text()),
      next = { ...opt },
      n = 0;
    for (const f of fields) {
      if (typeof f === "string") continue;
      const [k, , m, M] = f,
        x = data[k];
      if (
        M
          ? Number.isFinite(x) && x >= m && x <= M
          : (Array.isArray(m) ? m : Object.keys(m)).includes(x)
      ) {
        next[k] = x;
        n++;
      }
    }
    if (!n) throw Error();
    if (["light", "dark", "warm"].includes(data.t)) next.t = data.t;
    opt = next;
    apply();
    save();
    $("notice").textContent = err
      ? "تنظیمات اعمال شد ولی ذخیره نشد."
      : "تنظیمات اعمال و ذخیره شد.";
  } catch {
    $("notice").textContent = "فایل تنظیمات هم‌خوان معتبر نیست.";
  }
  e.target.value = "";
};
$("prefs").onclick = () =>
  download(
    "Hamkhan-settings.json",
    JSON.stringify({ ...opt, screen: [innerWidth, innerHeight] }, null, 2),
  );
$("export").onclick = () => {
  let out = "# " + story + "\n\n";
  parts.forEach((p, i) => {
    out +=
      "<!-- قطعه " +
      fa(i + 1) +
      " -->\n" +
      (host.headings.includes(i) ? "## " : "") +
      p.replaceAll("\n", "\n\n") +
      "\n\n";
    s.list.forEach((r, j) => {
      if (r.at === i)
        out +=
          "> **واکنش " +
          fa(j + 1) +
          (r.through > i
            ? " · پس از پیشروی تا قطعهٔ " + fa(r.through + 1)
            : "") +
          "**\n>\n> " +
          r.text.replaceAll("\n", "\n> ") +
          "\n\n";
    });
    if (s.draft[i]?.trim())
      out += "> پیش‌نویس · " + s.draft[i].replaceAll("\n", "\n> ") + "\n\n";
  });
  download(
    "Hamkhan-reading.md",
    out +
      (s.final ? "\n## پس از خواندن\n\n" + s.final : "") +
      (host.foot ? "\n\n" + host.foot : ""),
  );
};
loadNote();
viewport();
apply();
document.fonts.ready.then(() => {
  fit();
  align();
});
