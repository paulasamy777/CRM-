import type { ArrivalInput, Scan } from "@/lib/api/schemas/field";

/** Something the phone still has to send. The id is made here, so the server never counts it twice. */
export type OutboxItem =
  | { id: string; tripId: string; type: "scan"; scan: Scan }
  | { id: string; tripId: string; type: "arrival"; input: ArrivalInput }
  | { id: string; tripId: string; type: "photo"; file: File; blurred: File; bookingIds: string[] };

const NAME = "tripit-field";
let connection: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("kept");
      request.result.createObjectStore("outbox", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      connection = null;
      reject(request.error);
    };
  });
  return connection;
}

async function run<T>(store: "kept" | "outbox", mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await open();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(store, mode);
    const request = work(transaction.objectStore(store));
    // Wait for the end of the transaction, so "saved" is true even if the phone turns off now.
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}

/** Answers of the server that the app needs without signal. */
export const kept = {
  get: <T>(key: string): Promise<T | undefined> => run("kept", "readonly", (store) => store.get(key) as IDBRequest<T | undefined>),
  set: (key: string, value: unknown) => run("kept", "readwrite", (store) => store.put(value, key)),
  keys: () => run("kept", "readonly", (store) => store.getAllKeys()) as Promise<string[]>,
  remove: (key: string) => run("kept", "readwrite", (store) => store.delete(key)),
  clear: () => run("kept", "readwrite", (store) => store.clear()),
};

export const outboxStore = {
  all: () => run<OutboxItem[]>("outbox", "readonly", (store) => store.getAll() as IDBRequest<OutboxItem[]>),
  add: (item: OutboxItem) => run("outbox", "readwrite", (store) => store.put(item)),
  async remove(ids: readonly string[]) {
    for (const id of ids) await run("outbox", "readwrite", (store) => store.delete(id));
  },
};

/** After signing out nothing about the travellers stays on the phone. Work that was not sent yet stays, for the next sign-in. */
export async function forgetField(): Promise<void> {
  try {
    await kept.clear();
    for (const name of await caches.keys()) if (name.startsWith("tripit-field-")) await caches.delete(name);
  } catch {
    // A browser without this storage has nothing to forget.
  }
}
