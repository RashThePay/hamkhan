let worker,
  ready = false,
  doc,
  report,
  canvas,
  pages;
function call(m, transfer = []) {
  return new Promise((ok, no) => {
    worker.onmessage = (e) =>
      e.data?.err ? no(Error(e.data.err)) : ok(e.data);
    worker.onerror = (e) => no(Error(e.message || "بارگذاری مدل ناموفق بود"));
    worker.postMessage(m, transfer);
  });
}
async function init() {
  if (ready) return;
  worker?.terminate();
  worker = new Worker("/ocr/worker.js");
  let [model, wasm] = await Promise.all(
    ["v10.onnx", "ort-wasm-simd-threaded.wasm"].map(async (n) => {
      let r = await fetch("/ocr/" + n);
      if (!r.ok) throw Error("بارگذاری مدل ناموفق بود");
      return new Uint8Array(await r.arrayBuffer());
    }),
  );

  await Promise.race([
    call({ model, wasm }, [model.buffer, wasm.buffer]),
    new Promise((_, reject) =>
      setTimeout(() => reject(Error("زمان راه‌اندازی مدل تمام شد")), 45000),
    ),
  ]);
  ready = true;
}
const median = (a) => a.slice().sort((a, b) => a - b)[a.length >> 1] || 1;
function detect(ctx, w, h) {
  let d = ctx.getImageData(0, 0, w, h).data,
    bands = [],
    gap = Math.max(3, Math.round(w / 290));
  for (let y = 0; y < h; y++) {
    let l = w,
      r = 0,
      n = 0;
    for (let x = 0, i = y * w * 4; x < w; x++, i += 4)
      if (d[i] < 170) {
        l = Math.min(l, x);
        r = x;
        n++;
      }
    if (n < 3) continue;
    let b = bands.at(-1);
    if (!b || y - b.y > gap) bands.push({ t: y, y, l, r });
    else {
      b.y = y;
      b.l = Math.min(b.l, l);
      b.r = Math.max(b.r, r);
    }
  }
  bands = bands.filter((b) => b.r - b.l > w * 0.004 && b.y - b.t > 1);
  let hh = median(bands.map((b) => b.y - b.t + 1)),
    lines = [];
  for (let b of bands) {
    let p = lines.at(-1);
    if (
      p &&
      b.y - p.t < 1.65 * hh &&
      (b.y - b.t < hh * 0.42 || p.y - p.t < hh * 0.42) &&
      b.t - p.y < hh * 0.56
    ) {
      p.y = b.y;
      p.l = Math.min(p.l, b.l);
      p.r = Math.max(p.r, b.r);
    } else lines.push(b);
  }
  return lines.filter((b) => b.y - b.t >= 4 && b.y - b.t < h * 0.14);
}
async function scan(i) {
  let p = await doc.getPage(i),
    v = p.getViewport({ scale: 1 }),
    scale = Math.min(2450 / v.width, 3600 / v.height, 5);
  v = p.getViewport({ scale });
  let c = canvas,
    ctx = c.getContext("2d", { willReadFrequently: true });
  c.width = Math.ceil(v.width);
  c.height = Math.ceil(v.height);
  await p.render({ canvasContext: ctx, viewport: v }).promise;
  p.cleanup();
  let rows = detect(ctx, c.width, c.height),
    small = document.createElement("canvas"),
    sc = small.getContext("2d", { willReadFrequently: true });
  for (let [j, b] of rows.entries()) {
    let H = b.y - b.t + 1,
      y = Math.max(
        0,
        b.t - Math.round(0.2 * H),
        j ? Math.floor((rows[j - 1].y + b.t) / 2) : 0,
      ),
      end = Math.min(
        c.height,
        b.y + 1 + Math.round(0.2 * H),
        rows[j + 1] ? Math.ceil((b.y + rows[j + 1].t) / 2) : c.height,
      );
    let x = Math.max(0, b.l - Math.round(0.4 * H)),
      width = Math.min(c.width, b.r + 1 + Math.round(0.4 * H)) - x;
    let w = Math.min(1600, Math.max(8, Math.round((48 * width) / (end - y))));
    small.width = w;
    small.height = 48;
    sc.imageSmoothingQuality = "high";
    sc.drawImage(c, x, y, width, end - y, 0, 0, w, 48);
    let img = sc.getImageData(0, 0, w, 48).data;
    report(
      "صفحهٔ " +
        i +
        " از " +
        doc.numPages +
        " · سطر " +
        (j + 1) +
        " از " +
        rows.length,
    );
    b.text = await call({ img, w }, [img.buffer]);
  }
  return rows;
}
function format() {
  let result = [],
    last;
  for (let rows of pages) {
    let pitch = median(rows.slice(1).map((b, i) => b.y - rows[i].y)),
      margin = Math.min(...rows.map((b) => b.l)),
      right = Math.max(...rows.map((b) => b.r));
    for (let [j, b] of rows.entries()) {
      if (!b.text) continue;
      let center = b.r < right - 100 && b.l > margin + 100;
      let sep =
        !last ||
        center ||
        last.end ||
        (j && b.y - rows[j - 1].y > pitch * 1.17);
      if (sep) result.push(b.text);
      else result[result.length - 1] += " " + b.text;
      last = { end: center || b.l > margin + pitch * 0.58 };
    }
  }
  return result.join("\n\n");
}
export async function pdf(file, progress) {
  const lib = await import(/* @vite-ignore */ "/ocr/pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  doc = await lib.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
    disableFontFace: true,
  }).promise;
  report = progress;
  canvas = document.createElement("canvas");
  try {
    let m = (await doc.getMetadata().catch(() => null))?.info || {};
    let range = prompt(
      "بازهٔ صفحات، مثلاً 2-12 یا یک شماره. برای همه تأیید کن.",
      "1-" + doc.numPages,
    );
    if (range === null) return null;
    let a = range
        .replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
        .split("-")
        .map(Number),
      [from, end = from] = a;
    if (
      a.length > 2 ||
      !Number.isInteger(from) ||
      !Number.isInteger(end) ||
      from < 1 ||
      end < from ||
      end > doc.numPages
    )
      throw Error("بازهٔ صفحات درست نیست.");
    let out = [],
      pending = [];
    function flush() {
      if (pending.length) {
        pages = pending;
        out.push(format());
        pending = [];
      }
    }
    for (let i = from; i <= end; i++) {
      report("بررسی صفحهٔ " + i);
      let page = await doc.getPage(i),
        items = (await page.getTextContent()).items.filter((x) =>
          x.str?.trim(),
        ),
        txt = items.map((x) => x.str).join(" ");
      if (/[a-z]/i.test(txt) && !/[\u0600-\u06ff\ufb50-\ufeff]/.test(txt)) {
        flush();
        let rows = [];
        for (let item of items) {
          let y = item.transform[5],
            r = rows.at(-1);
          if (!r || Math.abs(r.y - y) > 3)
            rows.push({ y, x: item.transform[4], text: item.str.trim() });
          else r.text += " " + item.str.trim();
        }
        let gap = median(
          rows.slice(1).map((r, j) => Math.abs(rows[j].y - r.y)),
        );
        out.push(
          rows
            .map(
              (r, j) =>
                ((j && Math.abs(rows[j - 1].y - r.y) > gap * 1.25) ||
                !j ||
                /^(chapter|part)\b/i.test(r.text) ||
                /^(chapter|part)\b/i.test(rows[j - 1]?.text)
                  ? "\n\n"
                  : " ") + r.text,
            )
            .join("")
            .trim(),
        );
      } else {
        report("بارگیری موتور محلی تشخیص متن…");
        await init();
        pending.push(await scan(i));
      }
    }
    flush();
    return { body: out.join("\n\n"), title: m.Title, author: m.Author };
  } finally {
    worker?.terminate();
    ready = false;
    canvas.width = 0;
    pages = [];
    await doc.destroy();
  }
}
