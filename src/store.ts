import { readerData } from "./readerData.ts";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import {
  getFirestore,
  updateDoc,
  collection,
  doc,
  onSnapshot,
  getDocs,
  getDocsFromServer,
  getDocFromServer,
  query,
  where,
  limit,
  runTransaction,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { get, set, update, delMany, keys } from "idb-keyval";
const env = import.meta.env;
export const owner = env.VITE_OWNER_UID;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  appId: env.VITE_FIREBASE_APP_ID,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
};
const app = Object.values(config).every(Boolean) ? initializeApp(config) : null;
const db = app ? getFirestore(app) : null;
export const auth = app ? getAuth(app) : null;
export const login = () => signInWithPopup(auth!, new GoogleAuthProvider());
export const logout = () => signOut(auth!);
export const userChanged = (fn) => onAuthStateChanged(auth!, fn);
const col = (path: string) => collection(db!, "hamkhan/" + owner + "/" + path);
const local = new EventTarget();
function emit(path) {
  local.dispatchEvent(new Event(path));
}
export const active = () =>
  !!auth && !!owner && auth.currentUser?.uid === owner;
export async function put(path: string, id: string, data: any, merge = true) {
  if (db) {
    if (!active()) throw Error("ورود لازم است");
    if (
      merge &&
      ((path === "books" && !data.id) || (path.endsWith("/runs") && !data.id))
    )
      await updateDoc(doc(col(path), id), readerData(data));
    else await setDoc(doc(col(path), id), readerData(data), { merge });
  } else {
    await update<any>("hk/" + path, (obj = {}) => {
      if (!obj[id] && !data.id) throw Error("کتاب یا خوانش وجود ندارد.");
      return {
        ...obj,
        [id]: merge ? { ...obj[id], ...data } : data,
      };
    });
    emit(path);
  }
}
export function watch(path: string, fn, fail) {
  if (db)
    return onSnapshot(
      col(path),
      (snap) => fn(snap.docs.map((d) => d.data())),
      fail,
    );
  let live = true;
  const run = () =>
    get("hk/" + path)
      .then((o) => live && fn(Object.values(o || {})))
      .catch(fail);
  local.addEventListener(path, run);
  run();
  return () => {
    live = false;
    local.removeEventListener(path, run);
  };
}
export async function upload(meta, content) {
  if (db) {
    if (!active()) throw Error("ورود لازم است");
    const data = JSON.stringify(content),
      batch = writeBatch(db);
    if (data.length > 2100000)
      throw Error("کتاب را در چند بخش کوچک‌تر وارد کن.");
    for (let i = 0; i < data.length;) {
      let end = Math.min(data.length, i + 135000);
      if (/[\ud800-\udbff]/.test(data[end - 1])) end--;
      batch.set(
        doc(
          col("books/" + meta.id + "/pages"),
          (meta.rev ? meta.rev + "-" : "") + String(i),
        ),
        {
          ...(meta.rev ? { rev: meta.rev } : {}),
          offset: i,
          value: data.slice(i, end),
        },
      );
      i = end;
    }
    batch.set(doc(col("books"), meta.id), meta);
    await batch.commit();
  } else {
    await set("content/" + meta.id + (meta.rev ? "/" + meta.rev : ""), content);
    await put("books", meta.id, meta);
  }
}

export async function read(id, rev = "") {
  if (!db) return get("content/" + id + (rev ? "/" + rev : ""));
  const entries = col("books/" + id + "/pages");
  const pages = (
    await getDocs(rev ? query(entries, where("rev", "==", rev)) : entries)
  ).docs
    .map((d) => d.data())
    .filter((x) => (x.rev || "") === rev);
  if (!pages.length) throw Error("متن این نسخه پیدا نشد.");
  return JSON.parse(
    pages
      .sort((a, b) => a.offset - b.offset)
      .map((x) => x.value)
      .join(""),
  );
}
function hasDraft(id) {
  try {
    return Object.values(
      JSON.parse(localStorage.getItem("hk." + id) || "{}"),
    ).some((x) => String(x).trim());
  } catch {
    return true;
  }
}
const runPath = (id) => "books/" + id + "/runs";
export async function removeEmpty(book, id) {
  const path = runPath(book),
    rp = path + "/" + id + "/reactions";
  const reason = "این خوانش واکنش، یادداشت پایانی یا پیش‌نویس دارد و حذف نشد.";
  if (hasDraft(id)) throw Error(reason);
  if (db) {
    if (!active()) throw Error("ورود لازم است");
    const ref = doc(col(path), id);
    if (!(await getDocsFromServer(query(col(rp), limit(1)))).empty)
      throw Error(reason);
    await runTransaction(db, async (tx) => {
      const d = (await tx.get(ref)).data();
      if (!d || d.final?.trim() || d.hasReaction) throw Error(reason);
      tx.delete(ref);
    });
  } else {
    if (Object.keys((await get("hk/" + rp)) || {}).length) throw Error(reason);
    await update<any>("hk/" + path, (x) => {
      if (!x?.[id] || x[id].hasReaction || x[id].final?.trim())
        throw Error(reason);
      delete x[id];
      return x;
    });
    await delMany(["hk/" + rp]);
    emit(path);
  }
  localStorage.removeItem("hk." + id);
}
export async function appendReaction(book, run, item) {
  const path = runPath(book),
    rp = path + "/" + run + "/reactions";
  if (!db) {
    await put(path, run, { hasReaction: true });
    await put(rp, item.id, item);
    return;
  }
  if (!active()) throw Error("ورود لازم است");
  const ref = doc(col(path), run);
  const batch = writeBatch(db);
  batch.update(ref, { hasReaction: true });
  batch.set(doc(col(rp), item.id), readerData(item));
  await batch.commit();
}
export async function eraseArchive(id) {
  const path = runPath(id);
  let ids: string[] = [];
  if (db) {
    if (!active()) throw Error("ورود لازم است");
    const ref = doc(col("books"), id);
    if (!(await getDocFromServer(ref)).data()?.archived)
      throw Error("فقط کتاب بایگانی‌شده قابل حذف است.");
    const runs = (await getDocsFromServer(col(path))).docs;
    ids = runs.map((x) => x.id);
    const refs: any[] = [];
    for (const r of runs)
      refs.push(
        ...(
          await getDocsFromServer(col(path + "/" + r.id + "/reactions"))
        ).docs.map((x) => x.ref),
      );
    refs.push(
      ...(await getDocsFromServer(col("books/" + id + "/pages"))).docs.map(
        (x) => x.ref,
      ),
      ...runs.map((x) => x.ref),
      ref,
    );
    while (refs.length) {
      const batch = writeBatch(db);
      for (const d of refs.splice(0, 350)) batch.delete(d);
      await batch.commit();
    }
  } else {
    const data = await get("hk/books");
    if (!data?.[id]?.archived)
      throw Error("فقط کتاب بایگانی‌شده قابل حذف است.");
    ids = Object.keys((await get("hk/" + path)) || {});
    const targets = (await keys()).filter(
      (k) =>
        typeof k === "string" &&
        (k === "content/" + id ||
          k.startsWith("content/" + id + "/") ||
          k.startsWith("hk/books/" + id + "/")),
    );
    await delMany(targets);
    await update<any>("hk/books", (x) => {
      delete x[id];
      return x;
    });
    emit("books");
  }
  for (const i of ids) localStorage.removeItem("hk." + i);
  localStorage.removeItem("font." + id);
}
