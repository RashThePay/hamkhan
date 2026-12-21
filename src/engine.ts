export type Unit = { text: string; p: boolean; score: number; n: number };
export function split(text: string) {
  const out: Unit[] = [];
  for (const raw of text.trim().split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const hard = /^(?:#{1,6}\s|فصل\s|[*⁂ـ—-]{3,})/u.test(line);
    if (hard && out.length) out.at(-1)!.score = 4;
    let start = 0;
    const push = (end: number, score: number) => {
      const value = line.slice(start, end).trim();
      if (value)
        out.push({
          text: value,
          p: start === 0,
          score,
          n: value.split(/\s+/).length,
        });
      start = end;
    };
    if (!hard)
      for (const m of line.matchAll(/[،,؛;:.؟?!…]+[»”)"]*(?=\s)/gu)) {
        const end = m.index! + m[0].length;
        if (
          /[،,؛;:]/u.test(m[0]) &&
          line.slice(start, end).trim().split(/\s+/).length < 4
        )
          continue;
        push(end, /[،,؛;:]/u.test(m[0]) ? 1 : 2);
      }
    push(line.length, hard ? 4 : 3);
  }
  if (out.length) out.at(-1)!.score = 4;
  return out;
}
// Costs are evaluated over the entire suffix. Protected boundaries never move.
export function group(a: Unit[], target: number, keep: number[] = []) {
  const n = a.length,
    from = keep.at(-1) || 0,
    dp = new Float64Array(n + 1),
    next = new Int32Array(n);
  for (let i = n - 1; i >= from; i--) {
    dp[i] = Infinity;
    let words = 0;
    for (let j = i; j < n; j++) {
      const x = a[j];
      words += x.n;
      if (words > target * 1.85 && j > i) break;
      const cost =
        dp[j + 1] +
        Math.pow((words - target) / target, 2) * 3 +
        [4, 1, 0.22, 0, 0][x.score] +
        (words < target * 0.38 ? 1 : 0);
      if (cost < dp[i]) {
        dp[i] = cost;
        next[i] = j + 1;
      }
      if (x.score === 4) break;
    }
  }
  const ends = keep.slice();
  for (let i = from; i < n;) {
    i = next[i];
    ends.push(i);
  }
  return ends;
}
export function prepare(raw: string, wrap: boolean) {
  const text = raw.replace(/\r\n?/g, "\n");
  const ix = text.search(
    /^\s*(?:پانوشت‌ها|پانویس‌ها|پانوشت ها|پاورقی‌ها|پانویس|Footnotes)\s*$/im,
  );
  let body = ix < 0 ? text : text.slice(0, ix);
  if (wrap) body = body.replace(/([^\n])\n(?=[^\n])/g, "$1 ");
  return { body: body.trim(), foot: ix < 0 ? "" : text.slice(ix).trim() };
}
type Answer = {
  scores: number[];
  palette?: number;
  layout?: number;
  font?: string;
};
type Saved = { answer?: Answer; limit?: number };
type Cache = {
  load: (id: string) => Promise<Saved | undefined>;
  save: (id: string, value: Saved) => Promise<void>;
};
export async function score(
  a: Unit[],
  model: string,
  getToken: () => Promise<string>,
  progress: (x: string) => void,
  cache?: Cache,
  remainingLocal = false,
) {
  let design: { palette: number; layout: number; font: string } | undefined;
  const copy = a.map((u) => ({ ...u }));
  let offset = 0;
  while (offset < a.length) {
    const id = String(offset);
    const saved = await cache?.load(id);
    let x = saved?.answer;
    if (!x && remainingLocal) break;
    let size = Math.min(saved?.limit || 48, a.length - offset);
    if (x) size = x.scores.length;
    const valid = (y: any) =>
      size > 0 &&
      size <= 48 &&
      size + offset <= a.length &&
      Array.isArray(y?.scores) &&
      y.scores.length === size &&
      y.scores.every((v) => [0, 1, 2, 3, 4].includes(v));
    try {
      if (!x) {
        progress(
          "دونا · ریزقطعه‌های " +
            (offset + 1) +
            " تا " +
            (offset + size) +
            " از " +
            a.length,
        );
        x = await request(getToken, {
          model,
          first: offset === 0,
          parts: a
            .slice(offset, offset + size)
            .map(({ text, p }) => ({ text, p })),
        });
      }
      if (!x || !valid(x))
        throw Object.assign(Error("امتیازها معتبر نیستند."), {
          code: "MODEL_SCHEMA",
        });
      if (!saved?.answer) await cache?.save(id, { answer: x });
    } catch (e) {
      const err = e as Error & { code?: string };
      if (
        /^MODEL_(LENGTH|COUNT|RANGE|JSON|SCHEMA|EMPTY)$/.test(err.code || "") &&
        size > 4
      )
        await cache?.save(id, { limit: Math.ceil(size / 2) });
      throw Object.assign(
        Error(
          model +
            " · " +
            offset +
            " از " +
            a.length +
            " ریزقطعه تأیید شد. " +
            err.message,
        ),
        { resume: true },
      );
    }
    x.scores.forEach((v, j) => {
      if (copy[offset + j].score !== 4) copy[offset + j].score = Math.min(v, 3);
    });
    if (
      !offset &&
      Number.isInteger(x.palette) &&
      x.palette! >= 0 &&
      x.palette! < 15 &&
      Number.isInteger(x.layout) &&
      x.layout! >= 0 &&
      x.layout! < 6
    )
      design = {
        palette: x.palette!,
        layout: x.layout!,
        font: x.font === "V" ? "V" : "S",
      };
    offset += size;
  }
  return { units: copy, design };
}
export async function request(getToken: () => Promise<string>, body: object) {
  const token = await getToken();
  const response = await fetch("/api/doona", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(65000),
  });
  const raw = await response.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    const tag =
      response.headers.get("x-vercel-error") ||
      raw.match(/FUNCTION_[A-Z_]+/)?.[0] ||
      "HTTP " + response.status;
    throw Error(
      "تابع Vercel · " +
        tag +
        " · " +
        (response.headers.get("x-vercel-id") || "/api/doona"),
    );
  }
  if (!response.ok && data?.code)
    throw Object.assign(Error(data.error + " · " + data.code), {
      code: data.code,
    });
  if (!response.ok || !data)
    throw Error(
      data?.error ||
        "مسیر /api/doona در دسترس نیست (" +
          response.status +
          "). استقرار Vercel را بررسی کن.",
    );
  return data;
}
