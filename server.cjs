const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { gzipSync, gunzipSync } = require("node:zlib");
const { DatabaseSync } = require("node:sqlite");
const schema = require("./js/00-storage-schema.js");

const root = __dirname;
const port = Number(process.env.PORT || 5510);
const host = process.env.HOST || "127.0.0.1";
const backupDir = process.env.CAFE_BACKUP_DIR || path.join(root, "backups");
const db = new DatabaseSync(process.env.CAFE_DB_PATH || path.join(root, "cafe-data.db"));
const maxBytes = 64 * 1024 * 1024;
const types = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8", ".webmanifest": "application/manifest+json; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL,
    archived INTEGER NOT NULL CHECK (archived IN (0, 1)), position INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS applied_operations (id TEXT PRIMARY KEY);
`);

const records = new Map();
for (const table of schema.tables) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${table} (
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      id TEXT NOT NULL, position REAL NOT NULL, date TEXT, customer_id TEXT, payload TEXT NOT NULL,
      PRIMARY KEY (workspace_id, id)
    );
    CREATE INDEX IF NOT EXISTS ${table}_date ON ${table}(workspace_id, date);
    CREATE INDEX IF NOT EXISTS ${table}_customer ON ${table}(workspace_id, customer_id);
  `);
  records.set(table, {
    all: db.prepare(`SELECT workspace_id AS workspaceId, id, position, payload FROM ${table}`),
    workspace: db.prepare(`SELECT workspace_id AS workspaceId, id, position, payload FROM ${table} WHERE workspace_id = ?`),
    position: db.prepare(`SELECT position FROM ${table} WHERE workspace_id = ? AND id = ?`),
    lastPosition: db.prepare(`SELECT MAX(position) AS position FROM ${table} WHERE workspace_id = ?`),
    put: db.prepare(`INSERT INTO ${table}(workspace_id, id, position, date, customer_id, payload) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(workspace_id, id) DO UPDATE SET position = excluded.position, date = excluded.date,
        customer_id = excluded.customer_id, payload = excluded.payload`),
    remove: db.prepare(`DELETE FROM ${table} WHERE workspace_id = ? AND id = ?`)
  });
}

const getProfiles = db.prepare("SELECT id, name, created_at AS createdAt, archived FROM workspaces ORDER BY position, id");
const getProfile = db.prepare("SELECT archived FROM workspaces WHERE id = ?");
const putProfile = db.prepare(`INSERT INTO workspaces(id, name, created_at, archived, position) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET name = excluded.name, created_at = excluded.created_at,
    archived = excluded.archived, position = excluded.position`);
const getOperation = db.prepare("SELECT id FROM applied_operations WHERE id = ?");
const putOperation = db.prepare("INSERT INTO applied_operations(id) VALUES (?)");

function requestError(status, message) {
  return Object.assign(new Error(message), { status });
}

function transaction(action, mode = "IMMEDIATE") {
  db.exec(`BEGIN ${mode}`);
  try {
    const result = action();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function applyOperation(operation, action) {
  if (operation && !/^[a-f\d]{32}$/.test(operation)) throw requestError(400, "معرّف العملية غير صالح.");
  transaction(() => {
    if (operation && getOperation.get(operation)) return;
    action();
    if (operation) putOperation.run(operation);
  });
}

function registry() {
  const profiles = getProfiles.all().map((entry) => ({ ...entry, archived: Boolean(entry.archived) }));
  const activeId = (profiles.find((entry) => !entry.archived) || profiles[0])?.id || null;
  return { version: 1, activeId, profiles };
}

function validId(value) {
  return typeof value === "string" && value.length > 0 && !value.includes("\0");
}

function writeRecord(entry, allowArchive = false) {
  const { table, workspaceId, id } = entry || {};
  const statements = records.get(table);
  if (!statements || !validId(workspaceId) || !validId(id)) throw requestError(400, "السجل غير صالح.");
  const profile = getProfile.get(workspaceId);
  if (!profile) throw requestError(404, "ملف العمل غير موجود.");
  if (profile.archived && !allowArchive) throw requestError(403, "السجل القديم للعرض فقط.");
  if (entry.delete === true) {
    statements.remove.run(workspaceId, id);
    return;
  }
  const position = entry.position === undefined
    ? statements.position.get(workspaceId, id)?.position ?? ((statements.lastPosition.get(workspaceId).position ?? 0) + 1024)
    : entry.position;
  if (!Number.isFinite(position)) throw requestError(400, "ترتيب السجل غير صالح.");
  let value;
  try {
    value = typeof entry.payload === "string" ? JSON.parse(entry.payload) : entry.record;
  } catch (error) {
    throw requestError(400, "محتوى السجل غير صالح.");
  }
  if (value === undefined) throw requestError(400, "محتوى السجل مفقود.");
  const date = value?.saleDate || value?.date || value?.createdAt || value?.to || value?.closedAt;
  statements.put.run(workspaceId, id, position, typeof date === "string" ? date.slice(0, 10) : null,
    value?.customerId == null ? (table === "customers" ? id : null) : String(value.customerId), JSON.stringify(value));
}

function migrate(source, replace = false, operation) {
  if (!schema.isLegacyState(source) && !source?.registry) throw requestError(400, "بيانات الترحيل غير صالحة.");
  const { registry: imported, profiles } = source.registry ? source : schema.migration(source);
  if (!Array.isArray(imported.profiles) || !imported.profiles.length || !profiles || typeof profiles !== "object") {
    throw requestError(400, "ملفات العمل غير صالحة.");
  }
  const ids = new Set();
  for (const profile of imported.profiles) {
    if (!validId(profile?.id) || ids.has(profile.id) || !Object.hasOwn(profiles, profile.id)
        || !profiles[profile.id] || typeof profiles[profile.id] !== "object" || Array.isArray(profiles[profile.id])) {
      throw requestError(400, "أحد ملفات العمل مفقود أو غير صالح.");
    }
    ids.add(profile.id);
  }
  applyOperation(operation, () => {
    if (!replace && registry().profiles.length) throw requestError(409, "سبق تهيئة قاعدة البيانات.");
    if (replace) db.exec("DELETE FROM workspaces");
    const ordered = [...imported.profiles].sort((a, b) => Number(b.id === imported.activeId) - Number(a.id === imported.activeId));
    ordered.forEach((profile, position) => {
      putProfile.run(profile.id, String(profile.name || "ملف عمل"), String(profile.createdAt || new Date().toISOString()), Number(Boolean(profile.archived)), position);
      let state = profiles[profile.id];
      if (!replace && profile.archived && !Object.keys(state).length) {
        state = findDiskBackup((source) => source.workspacesBundle?.profiles?.[profile.id]) || state;
      }
      for (const entry of schema.encode(profile.id, state)) writeRecord(entry, true);
    });
  });
}

function findDiskBackup(select = (source) => source) {
  if (!fs.existsSync(backupDir)) return null;
  const candidates = fs.readdirSync(backupDir, { withFileTypes: true })
    .filter((file) => file.isFile() && /\.json(?:\.gz)?$/i.test(file.name))
    .map((file) => path.join(backupDir, file.name))
    .map((file) => ({ file, stats: fs.statSync(file) }));
  let newest = null;
  let newestTime = -Infinity;
  for (const { file, stats } of candidates) {
    try {
      if (stats.size > maxBytes) continue;
      const bytes = fs.readFileSync(file);
      const json = /\.gz$/i.test(file) ? gunzipSync(bytes, { maxOutputLength: maxBytes }) : bytes;
      const source = JSON.parse(json.toString("utf8").replace(/^\uFEFF/, ""));
      if (!schema.isLegacyState(source)) continue;
      const timestamp = Date.parse(source.exportedAt) || stats.mtimeMs;
      if (timestamp < newestTime) continue;
      const selected = select(source);
      if (!selected) continue;
      newest = selected;
      newestTime = timestamp;
    } catch (error) {
      console.warn("تعذرت قراءة إحدى النسخ الاحتياطية.", error.message);
    }
  }
  return newest;
}

function recoverDiskBackup() {
  if (registry().profiles.length) return;
  const source = findDiskBackup((entry) => entry.workspacesBundle?.complete === false ? null : entry);
  if (source) {
    try { migrate(source); } catch (error) { if (error.status !== 409) throw error; }
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) {
      req.resume();
      throw requestError(413, "حجم الطلب كبير جداً.");
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    throw requestError(400, "محتوى الطلب غير صالح.");
  }
}

async function handleApi(req, res, url) {
  const { pathname } = url;
  const operation = req.headers["x-cafe-operation"];
  if (req.method === "GET" && pathname === "/api/bootstrap") {
    if (!url.searchParams.has("deferRecovery")) recoverDiskBackup();
    const result = transaction(() => {
      const current = registry();
      const empty = !current.activeId;
      const rows = [];
      if (!empty) {
        for (const [table, statements] of records) {
          const entries = url.searchParams.has("records") ? statements.all.all() : statements.workspace.all(current.activeId);
          for (const entry of entries) rows.push({ table, ...entry });
        }
      }
      return { empty, registry: current, ...(!url.searchParams.has("records") ? { state: empty ? null : schema.decode(rows) } : { records: rows }) };
    }, "DEFERRED");
    sendJson(res, 200, result);
    return;
  }
  if (req.method === "POST") {
    requireSameOrigin(req);
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
      throw requestError(415, "صيغة الطلب غير مدعومة.");
    }
    const body = await readJson(req);
    if (pathname === "/api/migrate") {
      migrate(body?.state || body?.data || body, body?.replace === true, operation);
    } else if (pathname === "/api/records/batch") {
      if (!Array.isArray(body?.changes)) throw requestError(400, "قائمة السجلات غير صالحة.");
      applyOperation(operation, () => { for (const change of body.changes) writeRecord(change); });
    } else if (pathname === "/api/backup") {
      if (typeof body?.payload !== "string" || !body.payload) throw requestError(400, "محتوى النسخة مفقود.");
      try { JSON.parse(body.payload); } catch (error) { throw requestError(400, "محتوى النسخة غير صالح."); }
      const name = String(body.fileName || "backup").replace(/[\\/:*?"<>|\x00-\x1f]/g, "-").trim()
        .replace(/\.json(?:\.gz)?$/i, "").replace(/^[. ]+|[. ]+$/g, "") || "backup";
      const fileName = `${name}.json.gz`;
      await fs.promises.mkdir(backupDir, { recursive: true });
      const target = path.join(backupDir, fileName);
      const temporary = `${target}.${randomUUID()}.tmp`;
      try {
        await fs.promises.writeFile(temporary, gzipSync(body.payload));
        await fs.promises.rename(temporary, target);
      } finally {
        await fs.promises.rm(temporary, { force: true });
      }
      sendJson(res, 200, { ok: true, fileName });
      return;
    } else {
      const match = /^\/api\/records\/([^/]+)$/.exec(pathname);
      if (!match) throw requestError(404, "المسار غير موجود.");
      applyOperation(operation, () => writeRecord({ ...body, id: body?.id ?? body?.record?.id, table: match[1], delete: false }));
    }
    sendJson(res, 200, { ok: true });
    return;
  }
  if (req.method === "DELETE") {
    requireSameOrigin(req);
    const match = /^\/api\/records\/([^/]+)\/(.+)$/.exec(pathname);
    if (match) {
      applyOperation(operation, () => writeRecord({ table: match[1], id: decodeURIComponent(match[2]), workspaceId: url.searchParams.get("workspaceId"), delete: true }));
      sendJson(res, 200, { ok: true });
      return;
    }
  }
  throw requestError(404, "المسار غير موجود.");
}

function requireSameOrigin(req) {
  if (req.headers["sec-fetch-site"] === "cross-site" || req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
    throw requestError(403, "مصدر الطلب غير مسموح.");
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(`http://localhost${req.url || "/"}`);
    const requested = decodeURIComponent((req.url || "/").split("?")[0]);
    if (requested.includes("\0")) throw requestError(400, "الطلب غير صالح.");
    if (requested.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") throw requestError(405, "طريقة الطلب غير مسموحة.");
    const relative = requested === "/" ? "index.html" : requested.slice(1);
    const allowed = /^(?:index\.html|styles\.css|manifest\.webmanifest|service-worker\.js|js\/[\w-]+\.js)$/;
    if (!allowed.test(relative)) throw requestError(404, "الملف غير موجود.");
    const data = await fs.promises.readFile(path.join(root, relative));
    res.writeHead(200, { "Content-Type": types[path.extname(relative)] });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch (error) {
    const status = error.status || (error instanceof URIError ? 400 : error.code === "ENOENT" ? 404 : 500);
    if (status === 500) console.error(error);
    sendJson(res, status, { ok: false, error: error.status ? error.message : "تعذر إكمال الطلب." });
  }
});

server.listen(port, host, () => {
  console.log(`دفتر المقهى يعمل على http://localhost:${port}/`);
  if (host === "0.0.0.0") {
    for (const address of Object.values(os.networkInterfaces()).flat()) {
      if (address?.family === "IPv4" && !address.internal) console.log(`http://${address.address}:${port}/`);
    }
  }
});
