export function clean(s = "") {
  return String(s || "")
    .replace(/ـ+/g, "")
    .replace(/[_]+|[-–—]{2,}|(?<=[آ-ی])-(?=[آ-ی])|\s+[-–—]\s+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export async function extract(
  file: File,
  progress,
  options = {},
): Promise<any> {
  if (/\.pdf$/i.test(file.name))
    return (await import("./pdf.js")).pdf(file, progress, options);

  if (file.size > 32e6) throw Error("حداکثر اندازهٔ فایل ۳۲ مگابایت است.");
  if (/\.docx$/i.test(file.name)) {
    const m = await import("mammoth/mammoth.browser");
    return {
      body: (await m.extractRawText({ arrayBuffer: await file.arrayBuffer() }))
        .value,
    };
  }
  if (!/\.epub$/i.test(file.name)) return { body: await file.text() };
  const zip = await (
    await import("jszip")
  ).default.loadAsync(await file.arrayBuffer());
  let total = 0;
  async function read(name: string) {
    const entry = zip.file(name);
    if (!entry) throw Error("فایل EPUB معتبر نیست یا دسترسی به آن محدود است.");
    const value = await entry.async("string");
    if ((total += value.length) > 12e6)
      throw Error("متن EPUB بیش از اندازه بزرگ است.");
    return new DOMParser().parseFromString(value, "application/xml");
  }
  const path = (await read("META-INF/container.xml"))
    .querySelector("rootfile")
    ?.getAttribute("full-path")!;
  const opf = await read(path),
    chapters: string[] = [],
    extras: string[] = [];
  const meta = (key: string) =>
    Array.from(opf.getElementsByTagNameNS("*", key))
      .map((e) => e.textContent?.trim())
      .filter(Boolean)
      .join("، ");

  for (const ref of opf.querySelectorAll("itemref")) {
    let item = Array.from(opf.querySelectorAll("item")).find(
      (e) => e.id === ref.getAttribute("idref"),
    );
    if (!item) continue;
    let name = decodeURIComponent(
      new URL(
        item.getAttribute("href")!,
        "https://local/" + path,
      ).pathname.slice(1),
    );
    const doc = await read(name);
    if (doc.querySelector("parsererror"))
      throw Error("ساختار یکی از فصل‌های EPUB قابل خواندن نیست.");
    const outside =
      ref.getAttribute("linear") === "no" ||
      /(^|[\s/._-])(toc|contents|titlepage|copyright|cover|nav|colophon)([\s/._-]|$)/i.test(
        name + " " + item.id + " " + item.getAttribute("properties"),
      ) ||
      /^(فهرست( مطالب)?|table of contents|contents)$/i.test(
        doc.querySelector("h1,h2")?.textContent?.trim() || "",
      );
    doc.querySelectorAll("script,style").forEach((e) => e.remove());
    if (!outside)
      doc.querySelectorAll("nav").forEach((e) => {
        extras.push(e.textContent || "");
        e.remove();
      });
    doc.querySelectorAll("br").forEach((e) => e.replaceWith("\n"));
    const blocks = Array.from(
      doc.querySelectorAll("h1,h2,h3,h4,h5,h6,p,li,blockquote,div"),
    ).filter((e) => !e.querySelector("p,div,li,h1,h2,h3,h4,h5,h6,blockquote"));
    (outside ? extras : chapters).push(
      blocks
        .map((e) =>
          e.textContent?.trim()
            ? /^h[1-6]$/i.test(e.localName) ||
              e.getAttribute("role") === "heading" ||
              /(^|[ _-])(chapter[-_]?(title|number|num)|subtitle|chapterhead)([ _-]|$)/i.test(
                e.getAttribute("class") || "",
              )
              ? "# " +
                e.textContent
                  .trim()
                  .split(/\n+/)
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .join(" · ")
              : e.textContent.trim()
            : "",
        )
        .filter(Boolean)
        .join("\n") ||
        doc.querySelector("body")?.textContent ||
        "",
    );
  }
  if (!chapters.join("").trim() && extras.length)
    chapters.push(...extras.splice(0));
  if (!chapters.join("").trim()) throw Error("متنی پیدا نشد.");
  return {
    body: chapters.filter((x) => x.trim()).join("\n\n\n"),
    title: meta("title"),
    author: meta("creator"),
    foot: extras.filter(Boolean).join("\n\n"),
  };
}
