import test from "node:test";
import assert from "node:assert/strict";
import { group, split, prepare, score } from "../src/engine.ts";
import { art, fresh } from "../src/art.js";
test("boundaries retain source characters, scene breaks and locked prefix", () => {
  const s =
    "«چطوری؟»\nگفت «خوبم.»\nبیرون باران می‌بارید، صبح شده بود.\n***\n".repeat(
      8,
    );
  const units = split(s);
  assert.equal(
    units
      .map((x) => x.text)
      .join("")
      .replace(/\s/g, ""),
    s.replace(/\s/g, ""),
  );
  for (const size of [15, 25, 40, 60, 90]) {
    const ends = group(units, size);
    assert.equal(ends.at(-1), units.length);
    units.forEach((u, i) => {
      if (u.score === 4) assert.ok(ends.includes(i + 1));
    });
    assert.deepEqual(
      group(units, 90, ends.slice(0, 3)).slice(0, 3),
      ends.slice(0, 3),
    );
  }
});
test("notes are excluded", () =>
  assert.equal(prepare("متن\nپانویس‌ها\n۱", false).body, "متن"));
test("21 stable geometric layouts", () => {
  for (let i = 0; i < 21; i++) {
    let x = { ...fresh(), layout: i };
    assert.equal(art(x), art(x));
    assert.doesNotMatch(art(x), /NaN|undefined/);
  }
});
test("invalid model output cannot replace text", async () => {
  const a = split("خانه. ما.");
  const fake = (scores) => async () => Response.json({ scores });
  const orig = global.fetch;
  try {
    global.fetch = fake([1]);
    await assert.rejects(
      score(
        a,
        "test",
        async () => "test",
        () => {},
      ),
    );
    global.fetch = fake([1, 1]);
    let r = await score(
      a,
      "test",
      async () => "test",
      () => {},
    );
    assert.equal(r.units[1].score, 4);
    assert.equal(r.units[0].text, "خانه.");
  } finally {
    global.fetch = orig;
  }
});
test("batch 4 fails: retain 3 batches, finish locally or retry smaller without repeating successful work", async () => {
  const a = split("صبح شد. ".repeat(200));
  const cache = new Map();
  const store = { load: (i) => cache.get(i), save: (i, x) => cache.set(i, x) };
  const run = (local = false) =>
    score(
      a,
      "gpt-6-luna",
      async () => "test",
      () => {},
      store,
      local,
    );
  const orig = global.fetch,
    sizes = [];
  try {
    global.fetch = async (url, { body }) => {
      const n = JSON.parse(body).parts.length;
      sizes.push(n);
      if (sizes.length === 4)
        return Response.json(
          { code: "MODEL_JSON", error: "invalid" },
          { status: 502 },
        );
      return Response.json({ scores: Array(n).fill(1), palette: 3, layout: 2 });
    };
    await assert.rejects(run(), /144/);
    const local = await run(true);
    assert.equal(local.units[143].score, 1);
    assert.equal(local.units[144].score, a[144].score);
    assert.equal(sizes.length, 4);
    const finished = await run();
    assert.deepEqual(sizes, [48, 48, 48, 48, 24, 32]);
    assert.equal(finished.design.palette, 3);
    assert.equal(finished.units[144].score, 1);
    await run();
    assert.equal(sizes.length, 6);
  } finally {
    global.fetch = orig;
  }
});
