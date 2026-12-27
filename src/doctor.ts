import { loadSdk, localWasm, addressCheck } from "./sdk.ts";
import { audit } from "./drift.ts";
import { dns, configuration, indexer } from "./network.ts";
import type { Requester } from "./network.ts";
import { explanations } from "./report.ts";
import type { Report, Check } from "./report.ts";

export async function doctor(r: Report, get: Requester = fetch) {
  const add = (id: string, title: string, status: Check["status"], detail: string) =>
    r.checks.push({ id, title, status, detail });
  const ok = Number(r.node.slice(1).split(".")[0]) >= 22;
  add("node", "Node.js", ok ? "pass" : "fail", r.node);
  if (!ok) {
    r.exitCode = 1;
    return;
  }
  const loaded = await loadSdk().catch(() => undefined);
  r.sdk = loaded?.meta.version ?? null;
  add("sdk", "Installed SDK", !loaded ? "fail" : r.sdk === "2.0.1" ? "pass" : "warn", r.sdk ?? "Import failed");
  if (loaded) {
    try {
      const d = await audit(loaded);
      r.drift = d;
      const count = d.missing.length;
      add(
        "drift",
        "Documentation",
        count || d.missingPaths.length ? "warn" : "pass",
        count +
          "/" +
          d.symbols +
          " missing (" +
          ((100 * count) / d.symbols).toFixed(1) +
          "%) · " +
          d.missingPaths.length +
          "/" +
          d.paths +
          " missing paths",
      );
      if (count || d.missingPaths.length) r.warnings.push(explanations.drift);
    } catch {
      add("drift", "Documentation", "fail", "Cannot read SDK declarations");
    }
    try {
      await localWasm(() => loaded.sdk.initSdk());
      loaded.sdk.hashBytes(new Uint8Array([1, 2, 3]));
      add("wasm", "WASM", "pass", "initSdk + hashBytes OK");
    } catch {
      add("wasm", "WASM", "fail", explanations.wasm);
    }
    try {
      add("address", "Pay Address", "pass", addressCheck(loaded));
    } catch {
      add("address", "Pay Address", "fail", "Round-trip failed");
    }
  } else for (const id of ["drift", "wasm", "address"]) add(id, id, "skip", "SDK unavailable");
  if (r.mode === "offline") add("dns", "Documentation hosts", "skip", "Offline");
  else await dns(r, get);
  await configuration(r, get);
  await indexer(r, loaded, get);
  if (r.checks.some((c) => c.status === "fail")) r.exitCode = 1;
}
