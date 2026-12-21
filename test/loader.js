import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function aliasFile(specifier) {
  const absolute = path.join(root, "src", specifier.slice(2));
  if (fs.existsSync(absolute)) return absolute;
  if (fs.existsSync(`${absolute}.js`)) return `${absolute}.js`;
  if (fs.existsSync(path.join(absolute, "index.js"))) return path.join(absolute, "index.js");
  return `${absolute}.js`;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "base44:runtime") {
    return {
      url: pathToFileURL(path.join(root, "test/stubs/base44-runtime.js")).href,
      shortCircuit: true,
    };
  }
  if (specifier.startsWith("@/")) {
    return nextResolve(pathToFileURL(aliasFile(specifier)).href, context);
  }
  return nextResolve(specifier, context);
}
