import test from "node:test";
import assert from "node:assert/strict";
import { plan } from "../src/local.js";
import { clean } from "../src/import.ts";
test("Persian title separators, English hyphenated words", () => {
  assert.equal(clean("بـه-جامعه_خدمت---کن"), "به جامعه خدمت کن");
  assert.equal(clean("The_Well-Known_Story"), "The Well-Known Story");
});
test("complete short introduction, nested cuts and a long clause in focused mode", () => {
  const s =
    "خم شدم. " +
    "کنار در ".repeat(12) +
    "ماندم، " +
    "منتظر او ".repeat(12) +
    "بودم.";
  const {
    units,
    boundaries: [fine, normal, wide],
  } = plan(s);
  assert.equal(normal.length, 1);
  assert.ok(fine.length > 1);
  assert.ok(
    normal.every((n) => fine.includes(n)) &&
      wide.every((n) => normal.includes(n)),
  );
  assert.equal(
    units
      .map((u) => u.text)
      .join(" ")
      .replace(/\s+/g, " "),
    s,
  );
});
test("Chapter boundaries are separate from prose", () => {
  const { units, boundaries } = plan(
    "# Chapter 1\nMr. A went home.\n# Chapter 2\nI sat down.",
  );
  assert.equal(units.filter((u) => u.h).length, 2);
  assert.ok(boundaries.every((l) => l.length === 4));
});
