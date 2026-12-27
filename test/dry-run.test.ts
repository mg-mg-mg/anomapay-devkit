import { expect, test } from "bun:test";
import { amounts, dryRun, units, recipient, Usage } from "../src/dry-run.ts";
import { report } from "../src/report.ts";
import { loadSdk } from "../src/sdk.ts";
import bsc from "../src/snapshot/bsc-config.json" with { type: "json" };
for (const [kind, fee, bytes, values] of [
  ["mint", false, 1904, [1]],
  ["transfer", false, 2857, [1, 4]],
  ["transfer", true, 3766, [1, 0, 4]],
] as const) {
  test(kind + " " + bytes, async () => {
    const r = report("dry-run", "offline");
    const body = await dryRun(r, amounts(kind, "1", "5"), undefined, fee);
    expect(body?.length).toBe(bytes);
    expect(r.result?.created).toEqual(values.map((n) => String(BigInt(n) * 10n ** 18n)));
    expect(r.result?.consumed).toEqual([units(kind === "mint" ? "1" : "5").toString()]);
    for (const field of [
      "witnessData",
      "nullifierKey",
      "is_ephemeral",
      "logic_ref",
      "feeToken",
      bsc.tokens[0]?.address ?? "",
    ])
      expect(body).toContain(field);
    expect(body).not.toContain("logicRef");
  });
}
test("equal balance omits change, only GET config", async () => {
  const r = report("dry-run", "live");
  const calls: string[] = [];
  await dryRun(r, amounts("transfer", "1", "1"), undefined, true, async (_, init) => {
    calls.push(init.method ?? "GET");
    return Response.json({ configurations: [bsc] });
  });
  expect(calls).toEqual(["GET"]);
  expect(r.result?.created).toHaveLength(2);
});
test("u128, invalid amounts, insufficient balance, bad and self addresses", async () => {
  expect(units("340282366920938463463.374607431768211455")).toBe((1n << 128n) - 1n);
  for (const value of ["340282366920938463463.374607431768211456", "0", "-1", "1e3", "1.0000000000000000001", "+1"])
    expect(() => units(value)).toThrow(Usage);
  expect(() => amounts("transfer", "6")).toThrow(Usage);
  const loaded = await loadSdk(),
    sender = loaded.sdk.createUserKeyring();
  for (const to of ["bad", loaded.sdk.getPayAddressFromKeyring(sender)])
    expect(() => recipient(loaded, sender, to)).toThrow(Usage);
});
