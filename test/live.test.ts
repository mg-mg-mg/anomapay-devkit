import { test, expect } from "bun:test";
import { doctor } from "../src/doctor.ts";
import { report } from "../src/report.ts";

test.skipIf(process.env.ANOMAPAY_LIVE !== "1")(
  "live configuration and disposable indexer registration",
  async () => {
    const r = report("doctor", "live");
    console.error(...r.securityNotice.slice(0, -1));
    await doctor(r);
    const http = (id: string) => r.checks.find((c) => c.id === id)?.http?.at(-1);
    const statuses = ["health", "tagsBefore", "register", "tagsAfter"].map(http);
    console.log("Configuration", http("config"), r.source, "Indexer", statuses);
    expect(http("config")).toBe(r.source === "live" ? 200 : 451);
    expect(statuses).toEqual([200, 401, 200, 200]);
    expect(r.exitCode).toBe(r.source === "live" ? 0 : 3);
  },
  60000,
);
