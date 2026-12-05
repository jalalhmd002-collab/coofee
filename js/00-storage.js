// مخزن السجلات في المتصفح وقائمة المزامنة عند انقطاع الاتصال.
const cafeStorage = (() => {
  const schema = cafeStorageSchema;
  const rowsByWorkspace = new Map();
  const useServer = /^https?:$/.test(location.protocol);
  let databasePromise;
  let currentRegistry = null;
  let queuedWrites = Promise.resolve();
  let syncPromise;
  let retryTimer;
  let pendingInMemory = [];
  let syncRequested = false;

  function open() {
    if (!databasePromise) {
      databasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open("cafe-pos-ledger", 1);
        request.onupgradeneeded = () => {
          const database = request.result;
          database.createObjectStore("meta");
          database.createObjectStore("records");
          database.createObjectStore("outbox", { autoIncrement: true });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    return databasePromise;
  }

  async function transact(stores, mode, action) {
    const database = await open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(stores, mode);
      const result = action(tx);
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error("تعذر حفظ السجلات في المتصفح."));
    });
  }

  function install(registry, rows) {
    currentRegistry = registry;
    rowsByWorkspace.clear();
    for (const profile of registry.profiles) rowsByWorkspace.set(profile.id, new Map());
    for (const entry of rows) rowsByWorkspace.get(entry.workspaceId).set(schema.key(entry), entry);
  }

  async function request(route, method = "GET", body, operationId) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (operationId) headers["X-Cafe-Operation"] = operationId;
    const response = await fetch(`./api/${route}`, {
      method, cache: "no-store", signal: AbortSignal.timeout(10000), headers,
      body: body ? JSON.stringify(body) : undefined
    });
    if (!response.ok) throw Object.assign(new Error(`تعذرت مزامنة البيانات (${response.status}).`), { status: response.status });
    return response.json();
  }

  async function send(operation) {
    const { operationId } = operation;
    if (operation.migration) {
      await request("migrate", "POST", { state: operation.migration, replace: operation.replace }, operationId);
      return;
    }
    const { changes } = operation;
    if (changes.length !== 1) {
      await request("records/batch", "POST", { changes }, operationId);
      return;
    }
    const [entry] = changes;
    const route = `records/${entry.table}`;
    if (entry.delete && ![".", ".."].includes(entry.id)) {
      await request(`${route}/${encodeURIComponent(entry.id)}?workspaceId=${encodeURIComponent(entry.workspaceId)}`, "DELETE", undefined, operationId);
    } else if (entry.delete) {
      await request("records/batch", "POST", { changes }, operationId);
    } else {
      await request(route, "POST", entry, operationId);
    }
  }

  function sync() {
    if (!useServer) return Promise.resolve(true);
    if (syncPromise) {
      syncRequested = true;
      return syncPromise;
    }
    clearTimeout(retryTimer);
    retryTimer = null;
    syncPromise = (async () => {
      let databaseAvailable = true;
      try { await open(); } catch (error) { databaseAvailable = false; }
      // Read keys and values together so a newly queued write cannot shift their alignment.
      if (databaseAvailable) {
        const pending = await transact(["outbox"], "readonly", (tx) => {
          const store = tx.objectStore("outbox");
          return { keys: store.getAllKeys(), values: store.getAll() };
        });
        for (let index = 0; index < pending.keys.result.length; index++) {
          await send(pending.values.result[index]);
          await transact(["outbox"], "readwrite", (tx) => tx.objectStore("outbox").delete(pending.keys.result[index]));
        }
      }
      while (pendingInMemory.length) {
        await send(pendingInMemory[0]);
        pendingInMemory.shift();
      }
      return true;
    })().catch((error) => {
      if (error.status && error.status >= 400 && error.status < 500) {
        showToast("تعذرت مزامنة بعض التغييرات مع الخادم. التغييرات محفوظة في هذا المتصفح إذا كان التخزين متاحاً.");
      }
      retryTimer = setTimeout(sync, 5000);
      return false;
    }).finally(() => {
      syncPromise = null;
      const runAgain = syncRequested && !retryTimer;
      syncRequested = false;
      if (runAgain) sync();
    });
    return syncPromise;
  }

  function queueWrite(registry, changes, { reset = false, operation } = {}) {
    if (operation && useServer) {
      operation.operationId = Array.from(crypto.getRandomValues(new Uint32Array(4)), (value) => value.toString(16).padStart(8, "0")).join("");
    }
    const write = queuedWrites.then(async () => {
      try {
        const stores = ["meta", "records", "outbox"];
        await transact(stores, "readwrite", (tx) => {
          tx.objectStore("meta").put(registry, "registry");
          const records = tx.objectStore("records");
          if (reset) records.clear();
          for (const entry of changes) {
            const key = schema.key(entry);
            if (entry.delete) records.delete(key);
            else records.put(entry, key);
          }
          if (useServer && operation) tx.objectStore("outbox").add(operation);
        });
      } catch (error) {
        if (!useServer || !operation) throw error;
        pendingInMemory.push(operation);
        if (!await sync()) throw error;
        return;
      }
      if (operation) sync();
    });
    queuedWrites = write.catch((error) => {
      console.error("تعذر حفظ بيانات دفتر المقهى", error);
      showToast("تعذر حفظ بعض التغييرات. تحقق من اتصال الخادم ومساحة التخزين.");
    });
    return write;
  }

  function snapshot(id) {
    const rows = rowsByWorkspace.get(id);
    return rows?.size ? schema.decode(rows.values()) : null;
  }

  function replace(registry, profiles, replaceServer = true) {
    const rows = [];
    for (const profile of registry.profiles) {
      for (const entry of schema.encode(profile.id, profiles[profile.id] || {})) rows.push(entry);
    }
    install(registry, rows);
    return queueWrite(registry, rows, { reset: true, operation: {
      migration: JSON.parse(JSON.stringify({ registry, profiles })), replace: replaceServer
    } });
  }

  function save(registry, id, state) {
    if (!currentRegistry) return replace(registry, { [id]: state }, false);
    const previous = rowsByWorkspace.get(id) || new Map();
    const next = new Map(schema.encode(id, state, previous).map((entry) => [schema.key(entry), entry]));
    const changes = [];
    for (const [key, entry] of next) {
      const old = previous.get(key);
      if (!old || old.payload !== entry.payload || old.position !== entry.position) changes.push(entry);
    }
    for (const [key, entry] of previous) {
      if (!next.has(key)) changes.push({ table: entry.table, workspaceId: id, id: entry.id, delete: true });
    }
    if (!changes.length) return queuedWrites;
    rowsByWorkspace.set(id, next);
    return queueWrite(currentRegistry, changes, { operation: { changes } });
  }

  async function initialize(readLegacy) {
    try {
      const local = await transact(["meta", "records"], "readonly", (tx) => ({
        registry: tx.objectStore("meta").get("registry"), rows: tx.objectStore("records").getAll()
      }));
      if (local.registry.result) install(local.registry.result, local.rows.result);
    } catch (error) {
      // The server is still usable when browser storage is disabled.
    }
    if (useServer) {
      try {
        if (!await sync()) throw new Error("المزامنة مؤجلة.");
        let remote = await request("bootstrap?records=1&deferRecovery=1");
        let migratedLegacy = false;
        if (remote.empty) {
          const legacy = currentRegistry ? null : await readLegacy();
          if (legacy) {
            try {
              await request("migrate", "POST", legacy);
              migratedLegacy = true;
            } catch (error) {
              if (error.status !== 409) throw error;
            }
          }
          remote = await request("bootstrap?records=1");
        }
        if (!remote.empty) {
          install(remote.registry, remote.records);
          try { await queueWrite(remote.registry, remote.records, { reset: true }); } catch (error) {}
          return { registry: currentRegistry, clearLegacy: migratedLegacy };
        }
        if (currentRegistry) {
          const profiles = Object.fromEntries(currentRegistry.profiles.map(({ id }) => [id, snapshot(id)]));
          await replace(currentRegistry, profiles, false);
        }
      } catch (error) {
        console.warn("تعذر الاتصال بخادم دفتر المقهى", error);
      }
    }
    if (currentRegistry) return { registry: currentRegistry, clearLegacy: !useServer };
    const legacy = await readLegacy();
    if (legacy) {
      try {
        await replace(legacy.registry, legacy.profiles, false);
        return { registry: currentRegistry, clearLegacy: !useServer };
      } catch (error) {
        return { registry: currentRegistry, clearLegacy: false };
      }
    }
    return { registry: null, clearLegacy: false };
  }

  if (useServer) window.addEventListener("online", sync);
  return { initialize, snapshot, save, replace };
})();
