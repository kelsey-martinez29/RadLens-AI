import { randomUUID } from "node:crypto";
import { ENTITY_NAMES, fileIdFromUri, fileUriFor, isEntityName } from "@/lib/records-shared";
import { resolveContentType } from "@/lib/uploads";

function cloneRow(row) {
  return JSON.parse(JSON.stringify(row));
}

function matches(row, query) {
  return Object.entries(query || {}).every(([key, value]) => row[key] === value);
}

function sortRows(list, sort) {
  if (!sort || !/^-?[A-Za-z_][A-Za-z0-9_]*$/.test(String(sort))) return [...list];
  const desc = String(sort).startsWith("-");
  const key = desc ? String(sort).slice(1) : String(sort);
  return [...list].sort((a, b) => {
    const av = a?.[key] ?? "";
    const bv = b?.[key] ?? "";
    if (av < bv) return desc ? 1 : -1;
    if (av > bv) return desc ? -1 : 1;
    return 0;
  });
}

function missing(name, id) {
  return Object.assign(new Error(`missing ${name} ${id}`), { status: 404 });
}

const BLOCKED_KEYS = new Set(["id", "created_date", "updated_date", "constructor", "prototype", "__proto__"]);

export function stripRecord(data) {
  const out = {};
  if (!data || typeof data !== "object" || Array.isArray(data)) return out;
  for (const [key, value] of Object.entries(data)) {
    if (BLOCKED_KEYS.has(key) || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    out[key] = value;
  }
  return out;
}

// In-memory records plus optional hooks so the same API can persist to disk.
// `rows` is the live table, used by tests. Reads handed to callers are copies.
export function createMemoryStore(seed = {}, hooks = {}) {
  const rows = {};
  for (const name of ENTITY_NAMES) {
    const list = Array.isArray(seed?.[name]) ? seed[name] : [];
    rows[name] = list.map((row) => cloneRow(row));
  }

  const files = new Map();
  const seededFiles = seed?.files && typeof seed.files === "object" ? seed.files : {};
  for (const [id, meta] of Object.entries(seededFiles)) {
    if (!fileIdFromUri(fileUriFor(id)) || !meta || typeof meta !== "object") continue;
    files.set(id, {
      name: typeof meta.name === "string" ? meta.name : "file",
      type: typeof meta.type === "string" ? meta.type : "application/octet-stream",
      size: Number(meta.size) || 0,
      bytes: meta.bytes ? Buffer.from(meta.bytes) : null,
    });
  }

  const touch = async () => {
    if (hooks.onChange) await hooks.onChange(snapshot());
  };

  function snapshot() {
    const entities = {};
    for (const name of ENTITY_NAMES) entities[name] = rows[name].map((row) => cloneRow(row));
    const fileMeta = {};
    for (const [id, file] of files) {
      fileMeta[id] = { name: file.name, type: file.type, size: file.size };
    }
    return { entities, files: fileMeta };
  }

  function api(name) {
    if (!isEntityName(name)) throw new Error(`Unknown record type ${name}`);
    return {
      async list(sort, limit) {
        const sorted = sortRows(rows[name], sort);
        const cap = Number.isFinite(Number(limit)) ? Number(limit) : sorted.length;
        return sorted.slice(0, Math.max(0, cap)).map((row) => cloneRow(row));
      },
      async filter(query = {}, sort, limit) {
        const matched = sortRows(rows[name].filter((row) => matches(row, query)), sort);
        const cap = Number.isFinite(Number(limit)) ? Number(limit) : matched.length;
        return matched.slice(0, Math.max(0, cap)).map((row) => cloneRow(row));
      },
      async get(id) {
        const row = rows[name].find((item) => item.id === id);
        if (!row) throw missing(name, id);
        return cloneRow(row);
      },
      async create(data = {}) {
        const now = new Date().toISOString();
        const row = { ...stripRecord(data), id: randomUUID(), created_date: now, updated_date: now };
        rows[name].push(row);
        await touch();
        return cloneRow(row);
      },
      async update(id, patch = {}) {
        const row = rows[name].find((item) => item.id === id);
        if (!row) throw missing(name, id);
        Object.assign(row, stripRecord(patch), { updated_date: new Date().toISOString() });
        await touch();
        return cloneRow(row);
      },
      async delete(id) {
        const index = rows[name].findIndex((item) => item.id === id);
        if (index === -1) throw missing(name, id);
        rows[name].splice(index, 1);
        await touch();
        return { ok: true };
      },
      async deleteMany(query = {}) {
        const kept = rows[name].filter((row) => !matches(row, query));
        rows[name].length = 0;
        rows[name].push(...kept);
        await touch();
      },
    };
  }

  async function saveFile({ bytes, name, type }) {
    const id = randomUUID();
    const payload = Buffer.from(bytes);
    const record = {
      name: name || "file",
      type: resolveContentType(payload, type),
      size: payload.length,
      bytes: payload,
    };
    if (hooks.writeFile) {
      await hooks.writeFile(id, record);
      files.set(id, { name: record.name, type: record.type, size: record.size, bytes: null });
    } else {
      files.set(id, record);
    }
    await touch();
    return { file_uri: fileUriFor(id) };
  }

  async function readFile(fileUri) {
    const id = fileIdFromUri(fileUri);
    if (!id) return null;
    const meta = files.get(id);
    if (!meta) return null;
    if (meta.bytes) return { name: meta.name, type: meta.type, size: meta.size, bytes: Buffer.from(meta.bytes) };
    if (!hooks.readFile) return null;
    const bytes = await hooks.readFile(id);
    if (!bytes) return null;
    return { name: meta.name, type: meta.type, size: meta.size || bytes.length, bytes: Buffer.from(bytes) };
  }

  const store = {
    rows,
    snapshot,
    saveFile,
    readFile,
    entities: new Proxy({}, { get: (_target, name) => (typeof name === "string" ? api(name) : undefined) }),
    integrations: {
      Core: {
        async UploadPrivateFile({ file }) {
          if (!file || typeof file.arrayBuffer !== "function") throw new Error("Upload requires a file.");
          const bytes = Buffer.from(await file.arrayBuffer());
          return saveFile({ bytes, name: file.name, type: file.type || "application/octet-stream" });
        },
        async CreateFileSignedUrl({ file_uri }) {
          const id = fileIdFromUri(file_uri);
          if (!id || !files.has(id)) throw new Error("Stored file was not found.");
          const path = `/api/files/${id}`;
          const base = typeof hooks.publicBase === "function" ? String(hooks.publicBase() || "").replace(/\/+$/, "") : "";
          return { signed_url: base ? `${base}${path}` : path };
        },
      },
    },
  };
  store.asServiceRole = store;
  return store;
}
