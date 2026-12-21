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
  collection,
  doc,
  onSnapshot,
  getDocs,
  setDoc,
  writeBatch,
} from "firebase/firestore";
import { get, set, update } from "idb-keyval";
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
    await setDoc(doc(col(path), id), data, { merge });
  } else {
    await update<any>("hk/" + path, (obj = {}) => ({
      ...obj,
      [id]: merge ? { ...obj[id], ...data } : data,
    }));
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
      batch.set(doc(col("books/" + meta.id + "/pages"), String(i)), {
        offset: i,
        value: data.slice(i, end),
      });
      i = end;
    }
    batch.set(doc(col("books"), meta.id), meta);
    await batch.commit();
  } else {
    await set("content/" + meta.id, content);
    await put("books", meta.id, meta);
  }
}
export async function read(id) {
  if (!db) return get("content/" + id);
  const pages = (await getDocs(col("books/" + id + "/pages"))).docs.map((d) =>
    d.data(),
  );
  return JSON.parse(
    pages
      .sort((a, b) => a.offset - b.offset)
      .map((x) => x.value)
      .join(""),
  );
}
