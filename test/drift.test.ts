import { test, expect } from "bun:test";
import { audit, compare, namedExports } from "../src/drift.ts";
import { loadSdk } from "../src/sdk.ts";
import ref from "../docs/measure/r2/evidence/docs-vs-sdk-audit.json" with { type: "json" };
test("installed runtime + public declarations reproduce r2", async () => {
  expect(await audit(await loadSdk())).toMatchObject({
    symbols: 37,
    missing: ref.missing,
    typeOnly: ref.typeOnlyOrTypeLike,
    missingPaths: ["/api", "/constants", "/domain", "/lib", "/wasm"],
  });
});
test("restored exports, aliases and paths reduce drift", () => {
  const types = namedExports(
    "/* export { FeedbackClient } */ declare class IndexerClient {} export type { Inner as EnvioClient, type UserKeyring }",
  );
  expect([...types]).toEqual(["EnvioClient", "UserKeyring"]);
  const d = compare(
    new Set([...ref.present, "IndexerClient"]),
    new Set([...types, ...ref.typeOnlyOrTypeLike]),
    (p) => p === "/api",
  );
  expect(d.missing).toHaveLength(16);
  expect(d.missingPaths).toHaveLength(4);
  expect(() => namedExports("declare class Hidden {}")).toThrow();
});
