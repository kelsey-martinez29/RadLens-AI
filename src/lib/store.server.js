import fs from "node:fs/promises";
import path from "node:path";
import { createMemoryStore } from "@/lib/record-store";
import { secretGet } from "@/lib/env.server";

export function resolveDataDir() {
  const configured = secretGet("RADLENS_DATA_DIR");
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), "data");
}

export async function openStore(dir) {
  const root = path.resolve(dir);
  const fileDir = path.join(root, "files");
  await fs.mkdir(fileDir, { recursive: true });
  const dbPath = path.join(root, "store.json");

  let saved = { entities: {}, files: {} };
  try {
    saved = JSON.parse(await fs.readFile(dbPath, "utf8"));
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  let chain = Promise.resolve();
  const enqueue = (fn) => {
    const run = chain.then(fn, fn);
    chain = run.then(() => {}, () => {});
    return run;
  };

  const writeSnapshot = (snapshot) => enqueue(async () => {
    const tmp = `${dbPath}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(snapshot));
    await fs.rename(tmp, dbPath);
  });

  return createMemoryStore(
    { ...(saved.entities || {}), files: saved.files || {} },
    {
      publicBase: () => secretGet("RADLENS_PUBLIC_URL") || "",
      onChange: writeSnapshot,
      writeFile: (id, record) => enqueue(() => fs.writeFile(path.join(fileDir, id), record.bytes)),
      readFile: async (id) => {
        try {
          return await fs.readFile(path.join(fileDir, id));
        } catch (error) {
          if (error?.code === "ENOENT") return null;
          throw error;
        }
      },
    },
  );
}

let singleton = null;
let opening = null;

export function getStore() {
  if (singleton) return Promise.resolve(singleton);
  if (!opening) {
    opening = openStore(resolveDataDir()).then((store) => {
      singleton = store;
      return store;
    });
  }
  return opening;
}

// Tests that point RADLENS_DATA_DIR at a temp folder call this so the next
// getStore() opens that folder instead of a store created earlier in the process.
export function resetStoreSingleton() {
  singleton = null;
  opening = null;
}
