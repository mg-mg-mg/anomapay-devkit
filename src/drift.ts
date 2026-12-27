import { existsSync, readFileSync } from "node:fs";
import { pkg } from "./sdk.ts";
import type { Loaded } from "./sdk.ts";
import docs from "./snapshot/docs-imports.json" with { type: "json" };

export function namedExports(source: string) {
  const names = new Set<string>();
  const clean = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  for (const [, list] of clean.matchAll(/\bexport\s+(?:type\s*)?\{([^}]*)\}/g)) {
    for (const entry of list?.split(",") ?? []) {
      const name = entry
        .trim()
        .replace(/^type\s+/, "")
        .split(/\s+as\s+/)
        .at(-1);
      if (name) names.add(name);
    }
  }
  for (const [, name] of clean.matchAll(
    /\bexport\s+(?:declare\s+)?(?:class|function|const|interface|type|enum|let|var)\s+(\w+)/g,
  ))
    if (name) names.add(name);
  if (!names.size) throw Error();
  return names;
}
export function compare(runtime: Set<string>, types: Set<string>, exists: (path: string) => boolean) {
  const absent = docs.unique.filter((n) => !runtime.has(n));
  return {
    docsDate: docs.docsDate,
    symbols: docs.unique.length,
    paths: docs.subpaths.length,
    missing: absent.filter((n) => !types.has(n)),
    typeOnly: absent.filter((n) => types.has(n)),
    missingPaths: docs.subpaths.filter((p) => !exists(p)),
  };
}
export async function audit({ sdk, meta, url }: Loaded) {
  const runtime = new Set(Object.keys(sdk)),
    types = new Set<string>();
  for (const key of [".", "./primitives"]) {
    if (key !== "." && !meta.exports[key]) continue;
    const entry = pkg + key.slice(1);
    if (key !== ".") for (const n of Object.keys(await import(entry))) runtime.add(n);
    const declaration = meta.exports[key]?.types ?? import.meta.resolve(entry).replace(/\.m?js$/, ".d.ts");
    for (const n of namedExports(readFileSync(new URL(declaration, url), "utf8"))) types.add(n);
  }
  return compare(runtime, types, (p) => {
    try {
      return existsSync(new URL(import.meta.resolve(pkg + p)));
    } catch {
      return false;
    }
  });
}
