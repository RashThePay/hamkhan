import test from "node:test";
import assert from "node:assert/strict";
import {
  inspectLines,
  reviewed,
  chapterText,
  chapterMap,
} from "../src/chapters.js";
import { plan } from "../src/local.js";
test("40 paired EPUB headings and 40 complete titles in every level", () => {
  const raw = Array.from(
    { length: 40 },
    (_, i) => "# Chapter " + (i + 1) + "\n\n## The Morning\nShe woke up.",
  ).join("\n\n\n");
  const changes = inspectLines(raw);
  assert.equal(changes.length, 40);
  assert.ok(changes.every((x) => x.on && !x.skip && x.ids.length === 2));
  const body = reviewed(raw, changes).body;
  assert.equal(chapterText(body), body);
  const a = plan(body);
  assert.equal(a.units.filter((u) => u.h).length, 40);
  for (const ends of a.boundaries) assert.equal(ends.length, 80);
});
test("paired number and subtitle in Persian and mixed markup", () => {
  for (const a of ["۱۲", "فصل دوازدهم", "# ۱۲", "XII"]) {
    const raw = a + "\nخانهٔ روشن\nبه راه افتادم.";
    const changes = inspectLines(raw);
    assert.equal(
      changes[0].label,
      "۱۲ · خانهٔ روشن".replace("۱۲", a.replace("# ", "")),
    );
    assert.ok(changes[0].on);
    assert.equal(plan(raw).units.filter((u) => u.h).length, 1);
    changes[0].on = false;
    const after = plan(reviewed(raw, changes).body);
    assert.ok(!after.units.some((u) => u.h));
    assert.equal(after.units[0].text, a.replace("# ", ""));
  }
});
test("model heading pairs are merged, body and optional page numbers stay intact", () => {
  const raw = "Dawn\nThe Hill\nA bird sings.\n48";
  const changes = inspectLines(raw, { heads: [0, 1], exclude: [] });
  assert.deepEqual(changes[0].ids, [0, 1]);
  assert.equal(changes[1].on, false);
  assert.ok(reviewed(raw, changes).body.endsWith("A bird sings.\n48"));
});
test("legacy consecutive headings, front matter and nonchapter books", () => {
  assert.deepEqual(
    chapterMap(["Intro", "1", "Tea", "a", "2", "b"], [1, 2, 4]).map((c) => [
      c.start,
      c.end,
      c.title,
    ]),
    [
      [0, 1, "پیش از فصل اول"],
      [1, 4, "1 · Tea"],
      [4, 6, "2"],
    ],
  );
  assert.equal(chapterMap(["a", "b"], []).length, 1);
});
