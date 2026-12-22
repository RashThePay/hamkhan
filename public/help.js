(() => {
  const box = $("gloss"),
    book = $("book"),
    lang = $("answerLang"),
    cache = new Map();
  lang.value = localStorage.getItem("hk.answer") === "en" ? "en" : "fa";
  lang.onchange = () => localStorage.setItem("hk.answer", lang.value);
  let query = null,
    rect,
    language,
    seq = 0,
    answer = "",
    summarySeq = 0;
  function close() {
    seq++;
    box.hidden = true;
    query = null;
    answer = "";
    box.classList.remove("expanded");
  }
  window.clearGloss = close;
  function place() {
    const w = box.offsetWidth,
      h = box.offsetHeight,
      margin = 9;
    const left = Math.max(
      margin,
      Math.min(innerWidth - w - margin, (rect.left + rect.right - w) / 2),
    );
    const above = rect.top - margin - h;
    const top =
      above > margin
        ? above
        : Math.max(
            margin,
            Math.min(innerHeight - h - margin, rect.bottom + margin),
          );
    box.style.left = left + "px";
    box.style.top = top + "px";
  }
  function selection() {
    const sel = getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) {
      if (!box.classList.contains("expanded")) close();
      return;
    }
    const range = sel.getRangeAt(0);
    const node = (n) =>
      (n.nodeType === 1 ? n : n.parentElement)?.closest("[data-i]");
    const a = node(range.startContainer),
      b = node(range.endContainer);
    if (
      !a ||
      !b ||
      !book.contains(a) ||
      !book.contains(b) ||
      +b.dataset.i > s.i
    ) {
      if (!box.contains(range.startContainer)) close();
      return;
    }
    const chosen = sel.toString().trim();
    if (!chosen) {
      close();
      return;
    }
    const left = document.createRange(),
      right = document.createRange();
    left.setStartBefore(first[Math.max(section.start, +a.dataset.i - 3)]);
    left.setEnd(range.startContainer, range.startOffset);
    right.setStart(range.endContainer, range.endOffset);
    right.setEndAfter(last[Math.min(s.i, +b.dataset.i + 2)]);
    const context = (r) => {
      const f = r.cloneContents();
      f.querySelectorAll("p").forEach((p) => p.append("\n"));
      return f.textContent;
    };
    const before = context(left).slice(-800),
      after = context(right).slice(0, 500);
    close();
    query = { selection: chosen, before, after };
    rect = range.getBoundingClientRect();
    box.hidden = false;
    $("explain").hidden = false;
    $("glossBody").hidden = true;
    place();
  }
  document.addEventListener("selectionchange", selection);
  $("explain").addEventListener("mousedown", (e) => e.preventDefault());
  document.addEventListener("pointerdown", (e) => {
    if (!box.contains(e.target)) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  v.addEventListener("scroll", close);
  $("glossClose").onclick = close;
  async function ask(task, sample, language) {
    const id = JSON.stringify([task, sample, language]);
    if (cache.has(id)) return cache.get(id);
    const result = await host.ask(task, sample, language);
    if (!result) throw Error("پاسخ خالی بود.");
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    cache.set(id, result);
    return result;
  }
  async function explain(again = false) {
    if (!query) return;
    const token = ++seq;
    box.classList.add("expanded");
    $("glossBody").hidden = false;
    $("explain").hidden = true;
    $("glossQuote").textContent = query.selection;
    $("switchLanguage").textContent = language === "fa" ? "EN" : "فا";
    $("explanation").textContent = "در حال پرسیدن…";
    $("retryMeaning").disabled = $("switchLanguage").disabled = true;
    place();
    try {
      if (query.selection.length > 3000)
        throw Error("برای توضیح دقیق‌تر، حداکثر چند جمله را انتخاب کن.");
      const sample = JSON.stringify({
        ...query,
        ...(again && answer ? { previous: answer.slice(0, 1600) } : {}),
      });
      const result = await ask(
        again && answer ? "retry" : "meaning",
        sample,
        language,
      );
      if (token !== seq) return;
      answer = result;
      $("explanation").textContent = result;
    } catch (e) {
      if (token !== seq) return;
      answer = "";
      $("explanation").textContent = e.message;
    }
    if (token !== seq) return;
    $("retryMeaning").textContent = answer ? "هنوز نفهمیدم" : "دوباره بپرس";
    $("retryMeaning").disabled = $("switchLanguage").disabled = false;
    place();
  }
  $("explain").onclick = () => {
    language = lang.value;
    explain();
  };
  $("retryMeaning").onclick = () => explain(true);
  $("switchLanguage").onclick = () => {
    language = language === "fa" ? "en" : "fa";
    explain();
  };
  const memories = $("memories");
  window.showMemories = () => {
    memories.replaceChildren();
    const prior = s.list
      .filter((r) => r.at <= s.i && r.through <= s.i)
      .slice(-3);
    if (!prior.length) memories.textContent = "تا اینجا واکنشی ثبت نکردی.";
    for (const item of prior) {
      const q = document.createElement("blockquote"),
        note = document.createElement("p");
      const ctx = parts[item.at] || "";
      q.dir = note.dir = "auto";
      q.textContent = ctx.length > 125 ? "…" + ctx.slice(-125) : ctx;
      note.textContent = item.text;
      memories.append(q, note);
    }
  };
  let excerpt = "",
    nearby = "";
  $("recall").onclick = () => {
    close();
    $("lastRead").textContent = parts[s.i];
    window.showMemories();
    $("recapText").textContent = "";
    const text = parts.slice(section.start, s.i + 1).join("\n");
    excerpt = text.slice(-17500);
    const recent = [excerpt];
    for (let j = current - 1; j >= 0 && recent.join(" ").length < 8000; j--) {
      const ch = chapters[j],
        end = s.reached[j];
      if (end == null || end < ch.start) break;
      if (end !== ch.end - 1) break;
      recent.unshift(parts.slice(ch.start, ch.end).join("\n").slice(-8000));
    }
    nearby = recent
      .join("\n")
      .slice(-8000)
      .trim()
      .split(/\s+/)
      .slice(-900)
      .join(" ");
    $("scope").textContent =
      "فقط با درخواست خلاصه، متن خوانده‌شده به دونا می‌رود. «همین حوالی» تا ۹۰۰ واژه را پوشش می‌دهد." +
      (text.length > excerpt.length
        ? " این فصل طولانی است؛ فقط ۱۷٬۵۰۰ نویسهٔ آخر تا اینجا ارسال می‌شود."
        : "");
    $("chapter").textContent =
      text.length > excerpt.length ? "بخش اخیر فصل" : "این فصل تا اینجا";
    $("recap").showModal();
    $("recap").scrollTop = 0;
  };
  $("recapClose").onclick = () => $("recap").close();
  $("recap").onclose = () => {
    summarySeq++;
    $("near").disabled = $("chapter").disabled = false;
  };
  for (const id of ["near", "chapter"])
    $(id).onclick = async () => {
      const token = ++summarySeq;
      $("near").disabled = $("chapter").disabled = true;
      const dest = $("recapText");
      dest.textContent = "در حال خلاصه‌کردن…";
      dest.scrollIntoView({ block: "nearest" });
      try {
        let result = await ask(id, id === "near" ? nearby : excerpt, "fa");
        if (token === summarySeq) dest.textContent = result;
      } catch (e) {
        if (token === summarySeq) dest.textContent = e.message;
      }
      if (token === summarySeq) {
        $("near").disabled = $("chapter").disabled = false;
        dest.scrollIntoView({ block: "nearest" });
      }
    };
})();
