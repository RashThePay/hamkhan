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
  const fake = (scores) => async () => ({
    ok: true,
    json: async () => ({
      scores,
    }),
  });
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
