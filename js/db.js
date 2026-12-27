// The only module that touches IndexedDB.

export const DB_NAME = 'health-tracker-db';
// Upgrades must only add stores or indexes, never delete or clear them.
export const DB_VERSION = 1;

const request = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

export function createStore(name) {
  let opening;

  function open() {
    opening ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(name, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const [store, keyPath] of [['daily', 'date'], ['monthly', 'month'], ['meta', 'key']]) {
          if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath });
        }
      };
      req.onsuccess = () => {
        req.result.onversionchange = () => {
          req.result.close();
          opening = undefined;
        };
        resolve(req.result);
      };
      req.onerror = () => {
        opening = undefined;
        reject(req.error);
      };
    });
    return opening;
  }

  /** Runs `work` in one transaction and resolves only after it has committed. */
  async function transaction(stores, mode, work) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result;
      tx.oncomplete = () => resolve(result?.result);
      tx.onabort = () => reject(tx.error ?? new Error('Database transaction aborted'));
      try {
        result = work((store) => tx.objectStore(store));
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
  }

  const read = async (store, method, ...args) => {
    const db = await open();
    return request(db.transaction(store).objectStore(store)[method](...args));
  };

  return {
    get: (store, key) => read(store, 'get', key),
    getAll: (store) => read(store, 'getAll'),
    /** add() rejects with ConstraintError when the date or month already exists. */
    add: (store, record) => transaction([store], 'readwrite', (s) => s(store).add(record)),
    put: (store, record) => transaction([store], 'readwrite', (s) => s(store).put(record)),
    remove: (store, key) => transaction([store], 'readwrite', (s) => s(store).delete(key)),
    async getMeta(key) {
      return (await read('meta', 'get', key))?.value;
    },
    setMeta: (key, value) => transaction(['meta'], 'readwrite', (s) => s('meta').put({ key, value })),
    /** Applies a plan from planImport() atomically: everything is written or nothing is. */
    applyImport: (plan) => transaction(['daily', 'monthly'], 'readwrite', (s) => {
      for (const name of ['daily', 'monthly']) {
        const store = s(name);
        const { add, overwrite } = plan[name];
        if (plan.mode === 'replace') store.clear();
        for (const record of add) store.add(record);
        for (const record of overwrite) store.put(record);
      }
    }),
    async destroy() {
      (await opening)?.close();
      opening = undefined;
      await request(indexedDB.deleteDatabase(name));
    },
  };
}

export const db = createStore(DB_NAME);
