const assert = require("assert");
const fs = require("fs");
const http = require("http");
const net = require("net");
const { spawn } = require("child_process");
const path = require("path");
const os = require("os");
const { once } = require("node:events");
const { gunzipSync, gzipSync } = require("node:zlib");
const { DatabaseSync } = require("node:sqlite");

const root = path.resolve(__dirname, "..");

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address && typeof address === "object" ? address.port : 5510;
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

function request(method, url, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, {
      method,
      headers: body ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } : undefined
    }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, body: data }));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

async function waitForServer(base) {
  const started = Date.now();
  while (Date.now() - started < 5000) {
    try {
      const res = await request("GET", `${base}/`);
      if (res.status === 200) return;
    } catch (error) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("Server did not start");
}

(async () => {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "cafe-pos-test-"));
  const backupDir = path.join(directory, "backups");
  const dbPath = path.join(directory, "cafe-data.db");
  const start = (database) => spawn(process.execPath, ["server.cjs"], {
    cwd: root,
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", CAFE_DB_PATH: database, CAFE_BACKUP_DIR: backupDir },
    stdio: "ignore"
  });
  const stop = async (child) => {
    const exited = once(child, "exit");
    if (child.kill()) await exited;
  };
  const get = async (route) => JSON.parse((await request("GET", `${base}${route}`)).body);
  const post = (route, value) => request("POST", `${base}${route}`, JSON.stringify(value));
  let child = start(dbPath);

  try {
    await waitForServer(base);

    const home = await request("GET", `${base}/`);
    assert.strictEqual(home.status, 200);
    assert(home.body.includes("دفتر المقهى"));

    const traversal = await request("GET", `${base}/%2e%2e/hazem.bat`);
    assert.notStrictEqual(traversal.status, 200);
    assert(!traversal.body.includes("@echo off"));

    const bad = await request("GET", `${base}/%`);
    assert.strictEqual(bad.status, 400);

    const archive = { id: "archive", name: "السجل القديم", archived: true };
    const main = { id: "main", name: "الملف الرئيسي" };
    const older = { id: "other", date: "2026-12-01", total: 3 };
    const invoice = { id: "shared-id", date: "2026-12-05", customerId: "customer", total: 15 };
    const registry = { activeId: main.id, profiles: [archive, main] };
    const profiles = { main: { invoices: [invoice, older], businessName: "دفتر المقهى" }, archive: { invoices: [{ ...invoice, total: 8 }] } };
    assert.strictEqual((await get("/api/bootstrap?deferRecovery=1")).empty, true);
    assert.strictEqual((await post("/api/migrate", { registry, profiles })).status, 200);
    assert.strictEqual((await post("/api/migrate", { registry, profiles })).status, 409);
    assert.deepStrictEqual((await get("/api/bootstrap")).state.invoices, profiles.main.invoices);
    const record = { workspaceId: main.id, record: { ...invoice, total: 17 } };
    assert.strictEqual((await post("/api/records/invoices", record)).status, 200);
    assert.strictEqual((await post("/api/records/invoices", { ...record, workspaceId: archive.id })).status, 403);
    const batch = { changes: [
      { table: "invoices", workspaceId: main.id, id: invoice.id, record: { ...invoice, total: 2 } },
      { table: "invoices", workspaceId: archive.id, id: invoice.id, delete: true }
    ] };
    assert.strictEqual((await post("/api/records/batch", batch)).status, 403);
    assert.strictEqual((await get("/api/bootstrap")).state.invoices[0].total, 17);
    const all = await get("/api/bootstrap?records=1");
    assert.strictEqual(JSON.parse(all.records.find((entry) => entry.workspaceId === archive.id && entry.table === "invoices").payload).total, 8);
    assert.strictEqual((await request("GET", `${base}/cafe-data.db`)).status, 404);
    const connection = new DatabaseSync(dbPath, { readOnly: true });
    assert.strictEqual(connection.prepare("PRAGMA journal_mode").get().journal_mode, "wal");
    assert.strictEqual(connection.prepare("SELECT customer_id FROM invoices WHERE workspace_id = ? AND date = ?").get(main.id, invoice.date).customer_id, "customer");
    connection.close();
    assert.strictEqual((await request("DELETE", `${base}/api/records/invoices/${invoice.id}?workspaceId=${main.id}`)).status, 200);
    assert.deepStrictEqual((await get("/api/bootstrap")).state.invoices, [older]);

    const backupPayload = JSON.stringify({ ...profiles.main, exportedAt: "2026-12-05T20:00:00Z", workspacesBundle: { registry, profiles } });
    const backup = await request("POST", `${base}/api/backup`, JSON.stringify({
      fileName: "smoke-test-backup.json",
      payload: backupPayload
    }));
    assert.strictEqual(backup.status, 200);
    const file = JSON.parse(backup.body).fileName;
    assert.strictEqual(file, "smoke-test-backup.json.gz");
    assert.strictEqual(gunzipSync(fs.readFileSync(path.join(backupDir, file))).toString(), backupPayload);

    await stop(child);
    child = start(dbPath);
    await waitForServer(base);
    assert.deepStrictEqual((await get("/api/bootstrap")).state.invoices, [older]);
    await stop(child);
    fs.writeFileSync(path.join(backupDir, "later-copy.json"), JSON.stringify({ invoices: [], exportedAt: "2026-12-01T20:00:00Z" }));
    fs.writeFileSync(path.join(backupDir, "invalid.json.gz"), gzipSync("not JSON"));
    child = start(path.join(directory, "recovery.db"));
    await waitForServer(base);
    const recovered = await get("/api/bootstrap");
    assert.deepStrictEqual(recovered.state.invoices, profiles.main.invoices);
    assert.strictEqual(recovered.registry.profiles.find((entry) => entry.id === archive.id).archived, true);

    console.log("Smoke tests passed.");
  } finally {
    await stop(child);
    fs.rmSync(directory, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
