// Server-only configuration. Tests can pin values without touching process.env
// for the rest of the process: once a test calls setSecret or resetSecrets,
// only those overrides are visible until the process exits.

let isolated = false;
const overrides = new Map();

export function secretGet(name) {
  if (!name) return null;
  if (overrides.has(name)) {
    const value = overrides.get(name);
    return value ? String(value) : null;
  }
  if (isolated) return null;
  const value = process.env[name];
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed || null;
}

export function setSecret(name, value) {
  isolated = true;
  if (value == null || value === "") overrides.set(name, "");
  else overrides.set(name, String(value));
}

export function resetSecrets() {
  overrides.clear();
  isolated = true;
}
