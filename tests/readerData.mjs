import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { initializeApp, deleteApp } from "firebase/app";
import { getFirestore, doc, writeBatch, terminate } from "firebase/firestore";
import { readerData } from "../src/readerData.ts";

test("Firestore accepts reader progress and reactions from another window", async () => {
  const app = initializeApp({projectId: "demo-hamkhan"}, "validation");
  const db = getFirestore(app);
  try {
    const run = doc(db, "books/a/runs/b");
    const note = doc(run, "reactions/c");
    const { reached, item } = runInNewContext(`({
      reached: {0: 12, 1: 20},
      item: {id:"c", at:12, through:20, time:123, text:"یادداشت"}
    })`);
    const data = { i: 12, max: 20, reached };
    // These calls perform the SDK's real validation without committing writes.
    assert.throws(() => writeBatch(db).set(run, data), /custom Object/);
    assert.throws(() => writeBatch(db).set(note, item), /custom Object/);
    const clean = readerData(data);
    assert.deepEqual(clean.reached, {0:12, 1:20});
    assert.equal(readerData(item).text, "یادداشت");
    writeBatch(db).set(run, clean, {merge:true});
    writeBatch(db).update(run, clean);
    writeBatch(db).update(run, {hasReaction:true}).set(note, readerData(item));
  } finally {
    await terminate(db);
    await deleteApp(app);
  }
});
