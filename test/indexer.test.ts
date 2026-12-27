import { expect, test } from "bun:test";
import { loadSdk } from "../src/sdk.ts";
import { indexer } from "../src/network.ts";
import { report } from "../src/report.ts";
const loaded = await loadSdk();
async function run(statuses: number[], ms: unknown = 475, noKey = false) {
  const r = report("doctor", noKey ? "no-register" : "live"),
    requests: RequestInit[] = [],
    waits: number[] = [];
  await indexer(
    r,
    loaded,
    async (_, options) => {
      requests.push(options);
      const status = statuses.shift();
      if (!status) throw Error();
      return Response.json(
        { status: "ok", indexed_chains: [{ chain_id: 56 }], resources: [], errors: { retry_after_ms: ms } },
        { status },
      );
    },
    async (delay) => {
      waits.push(delay);
    },
  );
  return { r, requests, waits };
}
test("401 gates registration and both headers match only the disposable secret", async () => {
  const { r, requests } = await run([200, 401, 200, 200]);
  expect(r.exitCode).toBe(0);
  expect(requests.every((q) => q.redirect === "error" && q.signal)).toBe(true);
  const text = requests[2]?.body;
  if (typeof text !== "string") throw Error();
  const body: { secret_key: string; public_key: string } = JSON.parse(text);
  expect(requests[2]?.method).toBe("POST");
  expect(body.secret_key).toHaveLength(66);
  expect(body.public_key).toHaveLength(68);
  for (const i of [1, 3]) expect(requests[i]?.headers).toEqual({ "x-discovery-key": body.secret_key });
  for (const key of Object.values(body)) expect(JSON.stringify(r)).not.toContain(key);
});
test("no-register uses no headers or POST", async () => {
  const { requests, r } = await run([200, 401], 475, true);
  expect(requests).toHaveLength(2);
  expect(requests[1]?.headers).toEqual({});
  expect(r.exitCode).toBe(0);
});
test("one bounded retry", async () => {
  for (const ms of [0, 475, 10_000]) {
    const { r, waits } = await run([200, 401, 429, 200, 200], ms);
    expect(waits).toEqual([ms]);
    expect(r.checks[2]?.http).toEqual([429, 200]);
    expect(r.exitCode).toBe(0);
  }
  expect((await run([200, 401, 429, 429])).r.exitCode).toBe(1);
  for (const ms of [null, -1, 0.5, 10_001, 2147483648, "1"]) {
    const result = await run([200, 401, 429], ms);
    expect(result.r.exitCode).toBe(1);
    expect(result.waits).toEqual([]);
  }
});
test("failed prerequisites stop registration", async () => {
  for (const sequence of [[302], [200, 200], [200, 403]]) {
    const { requests, r } = await run(sequence);
    expect(r.exitCode).toBe(1);
    expect(requests.length).toBeLessThan(3);
  }
  expect((await run([])).r.exitCode).toBe(3);
});
