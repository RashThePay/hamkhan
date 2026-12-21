export async function extract(file: File) {
  if (file.size > 32e6) throw Error("حداکثر اندازهٔ فایل ۳۲ مگابایت است.");
  if (/\.docx$/i.test(file.name)) {
    const m = await import("mammoth/mammoth.browser");
    return (await m.extractRawText({ arrayBuffer: await file.arrayBuffer() }))
      .value;
  }
  if (!/\.epub$/i.test(file.name)) return file.text();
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
    chapters: string[] = [];
  for (const ref of opf.querySelectorAll("itemref")) {
    let item = Array.from(opf.querySelectorAll("item")).find(
      (e) => e.id === ref.getAttribute("idref"),
    );
    if (!item || item.getAttribute("properties")?.includes("nav")) continue;
    let name = decodeURIComponent(
      new URL(
        item.getAttribute("href")!,
        "https://local/" + path,
      ).pathname.slice(1),
    );
    const doc = await read(name);
    if (doc.querySelector("parsererror"))
      throw Error("ساختار یکی از فصل‌های EPUB قابل خواندن نیست.");
    doc.querySelectorAll("script,style,nav").forEach((e) => e.remove());
    doc.querySelectorAll("br").forEach((e) => e.replaceWith("\n"));
    const blocks = Array.from(
      doc.querySelectorAll("h1,h2,h3,h4,p,li,blockquote,div"),
    ).filter((e) => !e.querySelector("p,div,li,h1,h2,h3,h4,blockquote"));
    chapters.push(
      blocks
        .map((e) => e.textContent?.trim())
        .filter(Boolean)
        .join("\n") ||
        doc.querySelector("body")?.textContent ||
        "",
    );
  }
  if (!chapters.join("").trim()) throw Error("متنی پیدا نشد.");
  return chapters.join("\n\n");
}
