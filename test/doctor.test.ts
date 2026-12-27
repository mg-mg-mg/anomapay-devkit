import { expect, test } from "bun:test";
import { doctor } from "../src/doctor.ts";
import { localWasm } from "../src/sdk.ts";
import { configuration, dns } from "../src/network.ts";
import { report } from "../src/report.ts";
import bsc from "../src/snapshot/bsc-config.json" with { type: "json" };
test("Node minimum stops early", async () => {
  const r = report("doctor", "live");
  r.node = "v21.0.0";
  await doctor(r, () => {
    throw Error();
  });
  expect(r.exitCode).toBe(1);
  expect(r.checks).toHaveLength(1);
});
test("offline includes WASM and four address fields with zero requests", async () => {
  const r = report("doctor", "offline");
  let calls = 0;
  await doctor(r, () => {
    calls++;
    throw Error();
  });
  expect(calls).toBe(0);
  expect(r.checks[4]?.detail).toContain("4 fields");
  expect(r.exitCode).toBe(0);
  expect(r.checks).toHaveLength(11);
});
test("WASM scope rejects unrelated files and restores fetch", async () => {
  const old = fetch;
  expect(await localWasm(() => fetch("file:///unrelated")).catch(() => null)).toBeNull();
  expect(fetch).toBe(old);
});
test("DNS compares A answers and NXDOMAIN", async () => {
  const r = report("doctor", "live");
  for (const Status of [0, 3])
    await dns(r, async () => Response.json({ Status, Answer: [{ type: 1, data: "127.0.0.1" }] }));
  expect(r.checks.map((c) => c.status)).toEqual(["pass", "warn"]);
  expect(r.checks[1]?.detail).toContain("NXDOMAIN");
});
test("live, blocked, timeout and malformed configurations", async () => {
  for (const status of [200, 451, 0, 500]) {
    const r = report("doctor", "live");
    await configuration(r, async () => {
      if (!status) throw Error();
      return Response.json({ configurations: [bsc] }, { status });
    });
    expect(r.exitCode).toBe(status === 200 ? 0 : status === 500 ? 1 : 3);
  }
  for (const configurations of [
    [],
    [bsc, bsc],
    [{ ...bsc, feeAuthorityPk: "bad" }],
    [{ ...bsc, tokens: bsc.tokens.map((t) => ({ ...t, decimals: 6 })) }],
  ]) {
    const r = report("doctor", "live");
    await configuration(r, async () => Response.json({ configurations }));
    expect(r.exitCode).toBe(1);
  }
});
