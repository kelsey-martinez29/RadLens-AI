const values = new Map();

export const secrets = {
  get(name) {
    const value = values.get(name);
    return value == null || value === "" ? null : value;
  },
};

export function setSecret(name, value) {
  if (value == null || value === "") values.delete(name);
  else values.set(name, value);
}

export function resetSecrets() {
  values.clear();
}
