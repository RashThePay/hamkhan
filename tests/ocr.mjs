import { test } from "node:test";
import assert from "node:assert/strict";
import { Pool, ceiling } from "../src/ocrPool.js";
test("OCR limits respect device hints and user settings", () => {
  assert.equal(ceiling("auto", 8, 8), 4);
  assert.equal(ceiling("auto", 4, 8), 2);
  assert.equal(ceiling("fast", 16, 8), 6);
  assert.equal(ceiling("eco", 16, 8), 1);
  assert.equal(ceiling("fast", 16, 2), 1);
  assert.equal(ceiling("fast", 1, 4), 1);
});
test("OCR preserves order when lines finish out of order", async () => {
  const pool = new Pool("auto");
  pool.cap = 3;
  pool.workers = Array.from({ length: 3 }, () => ({
    postMessage({ w }) {
      setTimeout(() => this.onmessage({ data: String(w) }), w === 1 ? 20 : 1);
    },
  }));
  const rows = Array.from({ length: 9 }, () => ({})),
    log = [];
  await pool.run(
    rows,
    (i) => ({ w: i + 1, img: new Uint8Array(4) }),
    (n) => log.push(n),
  );
  assert.equal(rows.map((x) => x.text).join(""), "123456789");
  assert.equal(log.join(""), "123456789");
});
