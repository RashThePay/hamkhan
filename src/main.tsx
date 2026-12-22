import { inspectLines, reviewed, chapterMap } from "./chapters.js";
import { request } from "./engine";
import React, { useState as state, useEffect as effect } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  Plus,
  Settings,
  ArrowRight,
  RefreshCw,
  LogOut,
  Search,
  LibraryBig,
  CloudCheck,
  Archive,
} from "lucide-react";
import {
  auth,
  userChanged,
  owner,
  login,
  logout,
  put,
  watch,
  upload,
  eraseArchive,
  removeEmpty,
  appendReaction,
  read,
} from "./store";
import { plan } from "./local.js";
import { group, prepare } from "./engine";
import { distinct, art, palettes } from "./art";
import { extract, clean } from "./import";
import sample from "./sample.txt?raw";
import "./style.css";
const uid = () => crypto.randomUUID(),
  fa = (n) => Number(n).toLocaleString("fa-IR"),
  targets = ["تمرکز بالا", "عادی", "روان"];
const statusText = (e) =>
  e.code === "permission-denied"
    ? "دسترسی رد شد. UID و قواعد Firestore را بررسی کن."
    : e.message || "ارتباط برقرار نشد.";
function Panel({ title, close, children }) {
  return (
    <div className="veil">
      <section role="dialog" aria-label={title}>
        <div className="line">
          <h2>{title}</h2>
          <button aria-label="بستن" onClick={close}>
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
function Cover({ book: b }) {
  const c = b.cover;
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const box = ref.current!,
      h = box.querySelector("strong")!,
      a = box.querySelector("small")!;
    function fit() {
      let n = 9.3;
      do {
        h.style.fontSize = n + "cqw";
        a.style.fontSize = Math.min(5.6, n * 0.8) + "cqw";
        n -= 0.25;
      } while (n > 1.3 && box.scrollHeight > box.clientHeight + 1);
    }
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    fit();
    document.fonts.ready.then(fit);
    return () => ro.disconnect();
  }, [b.title, b.author]);
  return (
    <div
      className="book"
      style={{
        background: palettes[c.pal][0],
        color: [1, 3, 5, 7, 9, 12, 14].includes(c.pal) ? "#fff8e9" : "#202928",
      }}
    >
      <div ref={ref} className="caption" title={b.title}>
        <strong dir="auto">{b.title}</strong>
        <small dir="auto">{b.author}</small>
      </div>
      <svg
        viewBox="0 137 320 314"
        dangerouslySetInnerHTML={{ __html: art(c) }}
      />
      <div className="line spine">
        <span>هم‌خوان</span>
        <span>{b.progress ? fa(b.progress) + "٪" : ""}</span>
      </div>
    </div>
  );
}
function App() {
  const [editing, edit] = state<any>(null);
  const [proposal, suggest] = state<any>(null),
    [design, theme] = state<any>(null),
    [direction, dir] = state("auto"),
    [preview, peek] = state<any>(null);

  const [legacy, setLegacy] = state(() =>
    Boolean(localStorage.getItem("doona")),
  );
  const [user, loginState] = state<any>(auth ? undefined : null),
    [error, fail] = state(""),
    [books, setBooks] = state<any[]>([]),
    [panel, show] = state(""),
    [query, search] = state(""),
    [archive, toggle] = state(false),
    [reading, frame] = state(""),
    [busy, working] = state(""),
    [pick, choose] = state<any>(null),
    [runs, history] = state<any[]>([]);
  const [mode, setMode] = state(localStorage.getItem("ocrMode") || "auto");
  const [meter, setMeter] = state<any>(null),
    [paused, setPaused] = state("");
  const stop = React.useRef(false);
  const [stopping, setStopping] = state(false);
  const [title, name] = state(""),
    [author, by] = state(""),
    [raw, text] = state(""),
    [foot, notes] = state(""),
    [target, amount] = state(1),
    [model, engine] = state(localStorage.getItem("model") || "gpt-6-luna"),
    [diagnosis, diagnose] = state("");
  effect(() => {
    suggest(null);
    peek(null);
  }, [raw, model, title, author]);
  const getToken = async () => {
    if (!auth?.currentUser)
      throw Error("برای پردازش با دونا ورود با Firebase لازم است.");
    return auth.currentUser.getIdToken();
  };

  const [runsReady, gotRuns] = state(false);
  const [ready, loaded] = state(false);
  const report = (e) =>
    fail(
      e instanceof TypeError && e.message.includes("fetch")
        ? "درخواست شبکه انجام نشد. اتصال اینترنت و وضعیت Vercel را بررسی کن."
        : statusText(e),
    );
  effect(() => {
    if (auth)
      return userChanged((u) => {
        loginState(u);
        if (!u || u.uid !== owner) {
          setBooks([]);
          loaded(false);
          frame("");
          show("");
          choose(null);
          history([]);
          delete (window as any).readerBridge;
        }
      });
  }, []);
  effect(() => {
    if (auth && (!user || user.uid !== owner)) return;
    return watch(
      "books",
      (data) => {
        setBooks(data.sort((a, b) => b.time - a.time));
        loaded(true);
      },
      report,
    );
  }, [user]);
  effect(() => {
    if (!pick || panel !== "book") return;
    return watch(
      "books/" + pick.id + "/runs",
      (r) => {
        history(r.sort((a, b) => b.time - a.time));
        gotRuns(true);
      },
      report,
    );
  }, [pick?.id, panel]);
  effect(() => {
    if (!reading) return;
    const bridge = (window as any).readerBridge;
    return watch(
      bridge.path + "/reactions",
      (r) => {
        const list = r.sort(
          (a, b) => a.time - b.time || a.id.localeCompare(b.id),
        );
        bridge.state.list = list;
        bridge.receive?.(list);
      },
      report,
    );
  }, [reading]);
  async function work(fn) {
    fail("");
    working("در حال آماده‌سازی…");
    try {
      await fn();
    } catch (e) {
      if (!(e as any)?.resume) report(e);
    } finally {
      working("");
    }
  }
  function open(b) {
    gotRuns(false);
    choose(b);
    history([]);
    show("book");
  }
  function resetForm() {
    edit(null);
    text("");
    by("");
    notes("");
    name("");
    amount(1);
    theme(null);
    dir("auto");
    suggest(null);
    peek(null);
  }
  async function editor(b) {
    const d = await read(b.id, b.rev);
    let lines: string[] = [];
    for (const u of d.units) {
      if (u.p || !lines.length) lines.push((u.h ? "# " : "") + u.text);
      else lines[lines.length - 1] += " " + u.text;
    }
    const body = d.source ?? lines.join("\n");
    resetForm();
    edit({ book: b, body, foot: d.foot || "" });
    name(b.title);
    by(b.author || "");
    notes(d.foot || "");
    text(body);
    dir(b.direction || "auto");
    amount(d.boundaries ? b.target : 1);
    show("add");
  }
  const latest = runs.find((r) => (r.rev || "") === (pick?.rev || ""));
  async function start(b, run?, source?) {
    const data =
        source || (await read(b.id, run ? run.rev || "" : b.rev || "")),
      id = run?.id || uid(),
      path = "books/" + b.id + "/runs",
      units = data.units;
    if (!run) {
      run = {
        id,
        time: Date.now(),
        i: 0,
        max: 0,
        done: false,
        final: "",
        target: data.boundaries ? b.target : 40,
        rev: b.rev || "",
        keep: [],
      };
      await put(path, id, run);
    }
    let version = 0;
    function mount() {
      const keep = run.keep || [],
        ends = data.boundaries
          ? [
              ...keep,
              ...data.boundaries[run.target].filter(
                (n) => n > (keep.at(-1) || 0),
              ),
            ]
          : group(units, run.target, keep);
      const headings: number[] = [],
        dividers: Record<number, string[]> = {};
      let last = 0;
      const continued: boolean[] = [];
      const lines = ends.map((limit, i) => {
        const para: string[][] = [];
        continued[i] = !units[last].p;
        for (const x of units.slice(last, limit)) {
          if (x.d) {
            (dividers[para.length ? i + 1 : i] ??= []).push(x.text);
            continue;
          }
          if (x.h) headings.push(i);
          if (!para.length || x.p) para.push([]);
          para.at(-1)!.push(x.text);
        }
        last = limit;
        return para;
      });
      const parts = lines.map((list) =>
        list.map((a) => a.join(" ")).join("\n"),
      );
      const chapters = chapterMap(parts, headings);
      const bridge: any = {
        chapters,
        palette: palettes[b.cover.pal],
        parts,
        lines,
        continued,
        headings,
        dividers,
        levels: !!data.boundaries,
        direction: b.direction || "auto",
        book: b.id,
        title: b.title,
        foot: data.foot,
        id,
        font: b.font,
        target: run.target,
        tint: palettes[b.cover.pal][1],
        path: path + "/" + id,
        state: { ...run, list: [] },
        ask: async (task, sample, lang) => {
          if (!auth)
            throw Error("برای استفاده از دونا، ورود به حساب هم‌خوان لازم است.");
          const r = await request(getToken, { model, task, sample, lang });
          return r.answer;
        },
        exit() {
          frame("");
          show("");
          delete (window as any).readerBridge;
        },
        append(item) {
          appendReaction(b.id, id, item).catch(report);
        },
        resize(n) {
          run.keep = ends.slice(0, run.max + 1);
          run.target = n;
          put(path, id, { keep: run.keep, target: n }).catch(report);
          mount();
        },
        persist(s) {
          const changes: any = {};
          for (const field of ["i", "max", "done", "final", "reached"])
            if (s[field] !== undefined && s[field] !== run[field])
              changes[field] = s[field];
          if (!Object.keys(changes).length) return;
          Object.assign(run, changes);
          run.time = Date.now();
          put(path, id, { ...changes, time: run.time }).catch(report);
          if ((run.rev || "") === (b.rev || ""))
            put("books", b.id, {
              progress: Math.round(
                (100 *
                  chapters.reduce((n, ch, j) => {
                    const pos = run.reached?.[j] ?? (j === 0 ? 0 : -1);
                    return (
                      n +
                      (pos >= ch.start
                        ? ends[Math.min(ch.end - 1, pos)] -
                          (ends[ch.start - 1] || 0)
                        : 0)
                    );
                  }, 0)) /
                  units.length,
              ),
              time: run.time,
            }).catch(report);
        },
      };
      (window as any).readerBridge = bridge;
      show("");
      frame(id + "-" + ++version);
    }
    mount();
  }
  function inspect() {
    const changes = inspectLines(raw);
    if (!changes.length) {
      fail("فصل یا فهرست مشخصی پیدا نشد. عنوان را با # مشخص کن.");
      return;
    }
    suggest({ local: true, changes, useTheme: false, title: "", author: "" });
  }
  async function analyze() {
    const rows = raw.split("\n");
    const ids = rows.map((_, i) => i).filter((i) => rows[i].trim());
    const candidates = [
      ...new Set([
        ...ids.slice(0, 25),
        ...ids.filter((i) =>
          /^\s*(?:#|فصل|بخش|chapter|part|contents|فهرست)/i.test(rows[i]),
        ),
        ...ids.slice(-6),
        ...ids.filter((i) => rows[i].length < 70),
      ]),
    ];
    const included = new Set<number>();
    let sample = JSON.stringify([title.slice(0, 200), author.slice(0, 200)]);
    for (const i of candidates) {
      let v = "\n" + JSON.stringify([i, rows[i].slice(0, 240)]);
      if (sample.length + v.length > 15000) break;
      sample += v;
      included.add(i);
    }
    const result = await request(getToken, { model, sample });
    const changes = inspectLines(raw, {
      heads: result.heads.filter((i) => included.has(i)),
      exclude: result.exclude.filter((i) => included.has(i)),
    });
    suggest({ ...result, changes });
  }
  function accept() {
    const { body, moved } = reviewed(raw, proposal.changes);
    if (proposal.title) name(clean(proposal.title));
    if (proposal.author) by(clean(proposal.author));
    if (moved.length) notes([foot, ...moved].filter(Boolean).join("\n"));
    text(body);
    if (!proposal.local) theme(proposal.useTheme === false ? null : proposal);
    suggest(null);
  }
  async function add() {
    const input = prepare(raw, false);
    if (!input.body || !title.trim()) throw Error("عنوان و متن را وارد کن.");
    const cover = editing
        ? { ...editing.book.cover }
        : distinct(books.map((b) => b.cover)),
      res = plan(input.body);
    if (design?.palette != null) cover.pal = design.palette;
    if (design?.layout != null) cover.layout = design.layout;
    let b = {
      id: uid(),
      time: Date.now(),
      title: title.trim(),
      author: author.trim(),
      cover,
      target,
      direction,
      font: design?.font || "",
      archived: false,
      progress: 0,
    };
    const data = {
      ...res,
      ...(input.body.length <= 500000 ? { source: input.body } : {}),
      foot: [foot, input.foot].filter(Boolean).join("\n"),
    };
    working("ذخیره در کتابخانه…");
    if (editing) {
      const old = books.find((b) => b.id === editing.book.id);
      if (!old || old.rev !== editing.book.rev)
        throw Error("نسخهٔ کتاب تغییر کرده. دوباره بازش کن.");
      const changed =
        input.body !== editing.body.trim() || editing.foot !== data.foot;
      const updated = {
        ...old,
        ...b,
        id: old.id,
        archived: old.archived,
        font: design?.font || old.font || "",
        rev: changed ? uid() : old.rev || "",
        progress: changed ? 0 : old.progress || 0,
      };
      if (changed) await upload(updated, data);
      else
        await put("books", old.id, {
          title: updated.title,
          author: updated.author,
          direction,
          cover,
          target,
          font: updated.font,
          time: updated.time,
        });
      resetForm();
      open(updated);
      return;
    }
    await upload(b, data);
    text("");
    name("");
    by("");
    notes("");
    theme(null);
    dir("auto");
    await start(b, undefined, data);
  }
  if (auth && (!user || user.uid !== owner))
    return (
      <main className="login">
        <BookOpen size={48} />
        <h1>هم‌خوان</h1>
        {user === undefined ? (
          "…"
        ) : user ? (
          <>
            <p>شناسهٔ حساب برای تنظیم دسترسی شخصی</p>
            <code>{user.uid}</code>
            <p>این شناسه را در قواعد و متغیر محیطی مالک وارد کن.</p>
            <button onClick={() => logout()}>خروج</button>
          </>
        ) : (
          <button className="primary" onClick={() => login().catch(report)}>
            ورود با گوگل
          </button>
        )}
        <p>{error}</p>
      </main>
    );
  const shown = books.filter(
    (b) =>
      !!b.archived === archive && (b.title + " " + b.author).includes(query),
  );
  const close = () => {
    if (!busy) {
      if (editing) resetForm();
      show("");
    }
  };
  const msg = error && (
    <button className="err" onClick={() => fail("")}>
      {error} ×
    </button>
  );
  if (reading)
    return (
      <>
        {msg}
        <iframe key={reading} title="خواندن" src="/reader.html" />
      </>
    );
  return (
    <>
      <header>
        <nav className="line wrap">
          <strong className="brand">
            <BookOpen />
            هم‌خوان
          </strong>
          <div className="fill" />
          <small>
            {auth ? (
              <>
                <CloudCheck size={16} /> حساب شخصی
              </>
            ) : (
              "فقط روی این دستگاه"
            )}
          </small>
          <button title="تنظیمات" onClick={() => show("prefs")}>
            <Settings />
          </button>
          {auth && (
            <button title="خروج" onClick={() => logout()}>
              <LogOut />
            </button>
          )}
        </nav>
      </header>
      <main className="wrap">
        <div className="line tools">
          <h1>
            {archive ? "بایگانی" : "کتابخانه"} <small>{fa(shown.length)}</small>
          </h1>
          <div className="fill" />
          <label className="search">
            <Search size={19} />
            <input
              placeholder="نام کتاب یا نویسنده"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <button
            title={archive ? "کتابخانه" : "بایگانی"}
            onClick={() => toggle(!archive)}
          >
            {archive ? <LibraryBig /> : <Archive />}
          </button>
          <button className="primary" onClick={() => show("add")}>
            <Plus />
            داستان تازه
          </button>
        </div>
        {!ready ? (
          <p>در حال دریافت کتابخانه…</p>
        ) : !books.length ? (
          <div className="intro">
            <div className="sample">
              <Cover
                book={{
                  title: "اتاق پرنده‌ها",
                  author: "داستان نمونه",
                  cover: {
                    layout: 3,
                    style: 0,
                    count: 5,
                    seed: 10938,
                    angle: 0,
                    soft: 0,
                    spread: 90,
                    pal: 1,
                    size: 100,
                    deviation: 26,
                  },
                }}
              />
            </div>
            <div>
              <small>نخستین خوانش</small>
              <h2>کتابخانه‌ات را با یک داستان شروع کن.</h2>
              <p>
                متن خودت را وارد کن یا با «اتاق پرنده‌ها» خواندن و ثبت واکنش را
                امتحان کن.
              </p>
              <button
                className="primary"
                onClick={() => {
                  text(sample);
                  name("اتاق پرنده‌ها");
                  by("داستان نمونه");
                  notes("");
                  theme(null);
                  dir("auto");
                  show("add");
                }}
              >
                امتحان با داستان نمونه
              </button>
            </div>
          </div>
        ) : (
          <div className="grid">
            {shown.map((b) => (
              <button className="tile" key={b.id} onClick={() => open(b)}>
                <Cover book={b} />
              </button>
            ))}
            {!shown.length && <p>داستانی پیدا نشد.</p>}
          </div>
        )}
      </main>
      {panel === "prefs" && (
        <Panel title="مدل و حساب" close={close}>
          <p>
            {auth
              ? "کتاب‌ها و واکنش‌های ثبت‌شده با حساب گوگل همگام می‌شوند."
              : "تنظیمات Firebase کامل نیست. داده‌ها فقط در این مرورگر ذخیره می‌شوند و به حساب منتقل نخواهند شد."}
          </p>
          <label>
            مدل دونا
            <select
              value={model}
              onChange={(e) => {
                engine(e.target.value);
                diagnose("");
              }}
            >
              {["gpt-6-luna", "claude-haiku-5-5", "gpt-oss-120b"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <p>
            کلید دونا روی سرور Vercel نگهداری می‌شود. با این دکمه ورود و وجود
            کلید را بدون ارسال متن و هزینه بررسی کن.
          </p>
          <button
            disabled={!!busy || !auth}
            onClick={() =>
              work(async () => {
                diagnose("");
                await request(getToken, { check: true });
                diagnose(
                  "حساب تأیید شد و کلید روی سرور تنظیم شده. اعتبار کلید با پردازش واقعی مشخص می‌شود.",
                );
              })
            }
          >
            {busy || "بررسی تنظیمات سرور"}
          </button>
          <button
            disabled={!auth || !!busy}
            onClick={() =>
              work(async () => {
                diagnose("");
                try {
                  await request(getToken, {
                    model,
                    sample: '["باران",""]\n[0,"فصل اول"]\n[1,"باران بند آمد."]',
                  });
                  diagnose(model + " · پاسخ معتبر دریافت شد.");
                } catch (e) {
                  diagnose(model + " · " + (e as Error).message);
                }
              })
            }
          >
            آزمون واقعی مدل با نمونهٔ کوتاه (هزینه‌دار)
          </button>
          <small>{diagnosis}</small>
          {legacy && (
            <button
              onClick={() => {
                if (
                  confirm("نسخهٔ قدیمی کلید دونا فقط از همین مرورگر حذف شود؟")
                ) {
                  localStorage.removeItem("doona");
                  setLegacy(false);
                }
              }}
            >
              حذف کلید قدیمی از این مرورگر
            </button>
          )}
          <button
            className="primary"
            onClick={() => {
              localStorage.setItem("model", model);

              close();
            }}
          >
            ذخیره
          </button>
        </Panel>
      )}
      {panel === "add" && (
        <Panel title={editing ? "ویرایش کتاب" : "افزودن داستان"} close={close}>
          <fieldset disabled={!!busy}>
            {!editing && (
              <label className="ocrMode">
                پردازش PDF
                <select
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value);
                    localStorage.setItem("ocrMode", e.target.value);
                  }}
                >
                  <option value="auto">خودکار</option>
                  <option value="eco">اقتصادی</option>
                  <option value="fast">سریع</option>
                </select>
              </label>
            )}
            {editing ? (
              <p className="versionHint">
                با تغییر متن یا فصل‌بندی، خوانش تازه از نسخهٔ اصلاح‌شده شروع
                می‌شود. خوانش‌های قبلی و واکنش‌هایشان با متن قبلی می‌مانند. برای
                تعیین شروع فصل، ابتدای عنوان # و فاصله بگذار.
              </p>
            ) : (
              <label>
                فایل PDF، EPUB، DOCX، TXT یا Markdown
                <input
                  type="file"
                  accept=".pdf,.epub,.txt,.md,.markdown,.docx"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f)
                      work(async () => {
                        stop.current = false;
                        setStopping(false);
                        setPaused("");
                        const result = await extract(
                          f,
                          (msg, info) => {
                            working(msg);
                            setMeter(info);
                          },
                          { mode, stop },
                        ).finally(() => setMeter(null));
                        if (result?.paused) {
                          setPaused(result.message);
                          return;
                        }
                        if (!result) return;
                        const input = prepare(result.body, false);
                        const fallback = clean(f.name.replace(/\.[^.]+$/, ""));
                        name(
                          clean(result.title).replace(
                            /^(untitled|unknown|microsoft word.*)$/i,
                            "",
                          ) || fallback,
                        );
                        by(clean(result.author));
                        text(input.body);
                        notes(
                          [input.foot, result.foot].filter(Boolean).join("\n"),
                        );
                        theme(null);
                        dir("auto");
                      });
                  }}
                />
              </label>
            )}
          </fieldset>
          {meter ? (
            <div className="ocrProgress">
              <div>{busy}</div>
              <progress max="1" value={meter.ratio} />
              <div className="line">
                <strong>
                  {fa(Math.floor(meter.ratio * 100))}٪ · {meter.eta}
                </strong>
                <button
                  disabled={stopping}
                  onClick={() => {
                    stop.current = true;
                    setStopping(true);
                  }}
                >
                  {stopping
                    ? "توقف در پایان صفحه…"
                    : meter.canSave
                      ? "ذخیره و توقف"
                      : "توقف"}
                </button>
              </div>
              {!meter.canSave && (
                <small>ذخیرهٔ موقت در این مرورگر ممکن نیست.</small>
              )}
            </div>
          ) : busy ? (
            <p role="status">{busy}</p>
          ) : !editing && paused ? (
            <p role="status">{paused}</p>
          ) : null}
          <fieldset disabled={!!busy}>
            <div className="line">
              <input
                placeholder="عنوان داستان"
                value={title}
                dir="auto"
                maxLength={300}
                onChange={(e) => name(e.target.value)}
              />
              <input
                dir="auto"
                placeholder="نویسنده"
                value={author}
                onChange={(e) => by(e.target.value)}
              />
            </div>
            <textarea
              placeholder="متن داستان را اینجا بچسبان یا بعد از ورود فایل اصلاح کن…"
              dir={direction as any}
              value={raw}
              onChange={(e) => text(e.target.value)}
            />
            <div className="line">
              <small>{fa(raw.match(/\S+/g)?.length || 0)} کلمه</small>
              <button
                onClick={() => {
                  const p = prepare(raw, true);
                  text(p.body);
                  if (p.foot) notes(foot + "\n" + p.foot);
                }}
              >
                اتصال سطرهای شکسته
              </button>
            </div>
            <details open={!!foot}>
              <summary>پانویس‌ها و پیوست‌های خارج از شمارش</summary>
              <textarea
                dir="auto"
                value={foot}
                onChange={(e) => notes(e.target.value)}
              />
            </details>
            <label>
              سطح مطالعه
              <select value={target} onChange={(e) => amount(+e.target.value)}>
                {targets.map((n, i) => (
                  <option value={i} key={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              جهت متن
              <select value={direction} onChange={(e) => dir(e.target.value)}>
                <option value="auto">خودکار برای هر بند</option>
                <option value="ltr">انگلیسی · چپ به راست</option>
                <option value="rtl">فارسی · راست به چپ</option>
              </select>
            </label>
            <small>
              عنوان فصل را با # و یک فاصله شروع کن. بخش‌های کنارگذاشته‌شده را در
              پانویس‌ها بررسی کن.
            </small>
            <button
              disabled={!raw.trim()}
              onClick={() =>
                work(async () => {
                  let a = plan(prepare(raw, false).body);
                  peek(a);
                })
              }
            >
              پیش‌نمایش تقطیع محلی
            </button>
            {preview && (
              <div className="preview">
                {fa(preview.boundaries[target].length)} قطعه
                {preview.boundaries[target].slice(0, 12).map((end, j, arr) => (
                  <p dir="auto" key={end}>
                    {preview.units
                      .slice(arr[j - 1] || 0, end)
                      .map((u) => u.text)
                      .join(" ")}
                  </p>
                ))}
              </div>
            )}
            <button disabled={!raw.trim()} onClick={inspect}>
              بازبینی محلی فصل‌ها و فهرست
            </button>
            <details>
              <summary>پیشنهاد مشخصات، فصل‌ها و تم با دونا</summary>
              <small>
                با زدن دکمه، عنوان، نویسنده و نمونه‌هایی از ابتدا، انتها و
                سطرهای کوتاه کتاب تا ۱۵ هزار نویسه به {model} ارسال می‌شود.
                تقطیع همیشه محلی است.
              </small>
              <button
                disabled={!auth || !raw.trim()}
                onClick={() => work(analyze)}
              >
                {auth ? "دریافت پیشنهاد" : "نیازمند ورود به حساب"}
              </button>
            </details>
            {proposal && (
              <div className="proposal">
                <p>
                  {proposal.local ? "بازبینی ساختار" : "پیشنهاد دونا"} · فقط
                  موارد علامت‌خورده اعمال می‌شوند.
                </p>
                {!proposal.local && (
                  <>
                    <label>
                      عنوان پیشنهادی
                      <input
                        dir="auto"
                        value={proposal.title}
                        onChange={(e) =>
                          suggest({ ...proposal, title: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      نویسنده
                      <input
                        dir="auto"
                        value={proposal.author}
                        onChange={(e) =>
                          suggest({ ...proposal, author: e.target.value })
                        }
                      />
                    </label>
                    <label className="line">
                      <input
                        type="checkbox"
                        checked={proposal.useTheme !== false}
                        onChange={(e) =>
                          suggest({ ...proposal, useTheme: e.target.checked })
                        }
                      />
                      استفاده از تم پیشنهادی
                    </label>
                  </>
                )}
                <div className="line">
                  <strong>
                    {fa(proposal.changes.filter((x) => !x.skip && x.on).length)}{" "}
                    فصل انتخاب شده
                  </strong>
                  <button
                    type="button"
                    onClick={() => {
                      const on = proposal.changes.some((x) => !x.skip && !x.on);
                      suggest({
                        ...proposal,
                        changes: proposal.changes.map((x) =>
                          x.skip ? x : { ...x, on },
                        ),
                      });
                    }}
                  >
                    {proposal.changes.some((x) => !x.skip && !x.on)
                      ? "انتخاب همهٔ فصل‌ها"
                      : "لغو انتخاب فصل‌ها"}
                  </button>
                </div>
                <div className="choices">
                  {proposal.changes.map((x) => (
                    <label key={x.i} className="line">
                      <input
                        type="checkbox"
                        checked={x.on}
                        onChange={() => {
                          suggest({
                            ...proposal,
                            changes: proposal.changes.map((y) =>
                              y === x ? { ...y, on: !y.on } : y,
                            ),
                          });
                        }}
                      />
                      {x.skip ? "انتقال به پیوست" : "عنوان فصل"} ·{" "}
                      <bdi>{x.label}</bdi>
                    </label>
                  ))}
                </div>
                <button onClick={accept}>اعمال پیشنهادها</button>
                <button onClick={() => suggest(null)}>انصراف</button>
              </div>
            )}
            {design && (
              <button onClick={() => theme(null)}>حذف تم پیشنهادی</button>
            )}
            <button
              className="primary"
              disabled={!!proposal}
              onClick={() => work(add)}
            >
              {(meter ? "در حال پردازش…" : busy) ||
                (editing ? "ذخیرهٔ تغییرات" : "افزودن و خواندن")}
            </button>
          </fieldset>
        </Panel>
      )}
      {panel === "book" && pick && (
        <Panel title={pick.title} close={close}>
          <div className="line record">
            <div className="sample">
              <Cover book={pick} />
            </div>
            <div className="actions">
              <button
                className="primary"
                disabled={!!busy || !runsReady}
                onClick={() => work(() => start(pick, latest))}
              >
                {busy || (latest ? "ادامهٔ خواندن" : "شروع خواندن")}
              </button>
              <button disabled={!!busy} onClick={() => work(() => start(pick))}>
                خوانش جدید
              </button>
              <button
                disabled={!!busy}
                onClick={() => work(() => editor(pick))}
              >
                ویرایش کتاب
              </button>
              <button
                disabled={!!busy}
                onClick={() =>
                  work(async () => {
                    const cover = distinct(books.map((b) => b.cover));
                    if (cover.pal === pick.cover.pal)
                      cover.pal =
                        (cover.pal +
                          1 +
                          Math.floor(Math.random() * (palettes.length - 1))) %
                        palettes.length;
                    await put("books", pick.id, { cover });
                    choose({ ...pick, cover });
                  })
                }
              >
                <RefreshCw size={17} />
                طرح تازه
              </button>
              <button
                onClick={() => {
                  put("books", pick.id, { archived: !pick.archived }).catch(
                    report,
                  );
                  close();
                }}
              >
                {pick.archived ? "بیرون از بایگانی" : "بایگانی"}
              </button>
            </div>
          </div>
          {pick.archived && (
            <button
              className="danger"
              disabled={!!busy || !runsReady}
              onClick={() => {
                if (
                  confirm(
                    "«" +
                      pick.title +
                      "» و تمام نسخه‌ها، خوانش‌ها و واکنش‌هایش برای همیشه حذف شوند؟ این کار برگشت ندارد.",
                  )
                )
                  work(async () => {
                    await eraseArchive(pick.id);
                    show("");
                    choose(null);
                  });
              }}
            >
              حذف دائمی کتاب
            </button>
          )}
          <h3>خوانش‌ها</h3>
          {runs.map((r, i) => (
            <div className="runRow" key={r.id}>
              <button
                disabled={!!busy}
                className="line run"
                key={r.id}
                onClick={() => work(() => start(pick, r))}
              >
                <span>{r.done ? "تمام‌شده" : "قطعهٔ " + fa(r.i + 1)}</span>
                <small>
                  {(r.rev || "") !== (pick.rev || "") ? "نسخهٔ قبلی · " : ""}
                  {new Date(r.time).toLocaleString("fa-IR")}
                </small>
              </button>
              {!r.hasReaction && !r.final?.trim() && (
                <button
                  disabled={!!busy}
                  className="danger"
                  onClick={() => {
                    if (
                      confirm(
                        "این خوانش فقط در صورت نداشتن واکنش حذف می‌شود. ادامه می‌دهی؟",
                      )
                    )
                      work(async () => {
                        await removeEmpty(pick.id, r.id);
                        if (
                          latest?.id === r.id &&
                          !runs.some(
                            (a) =>
                              a.id !== r.id &&
                              (a.rev || "") === (pick.rev || ""),
                          )
                        )
                          await put("books", pick.id, { progress: 0 });
                      });
                  }}
                >
                  حذف خوانش خالی
                </button>
              )}
            </div>
          ))}
        </Panel>
      )}
      {msg}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js").catch(console.error);
