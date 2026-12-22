// The reader runs in an iframe. Firestore rejects even plain objects with
// another window's Object.prototype. Copy nested values in the parent realm.
export function readerData<T>(value: T): T {
  return structuredClone(value);
}
