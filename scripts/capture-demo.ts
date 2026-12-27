import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { notices, type Report } from "../src/report.ts";
import kr from "../docs/measure/r2/evidence/config-kr-2026-12-27.summary.json" with { type: "json" };
import measured from "../docs/measure/r2/evidence/live-indexer.json" with { type: "json" };
import estimates from "../docs/measure/r2/evidence/estimate-fee-measurements.json" with { type: "json" };

function line(name: string, pattern: RegExp) {
  const log = readFileSync("docs/measure/r2/evidence/" + name + ".log", "utf8");
  const match = log.match(pattern);
  assert(match, name);
  return match;
}

function evidence() {
  const before = [
    line("before-step1-docs-import", /^SyntaxError: .*'EnvioClient'$/m)[0],
    line("before-step2-init", /^initSdk: ERROR -> fetch failed$/m)[0],
    line("before-step3-hosts", /^backend\.anoma\.money .*Status = 3.*$/m)[0],
  ];
  const [, passed, total, ms] = line("after-doctor", /(\d+)\/(\d+) 통과 · (\d+) ms/);
  const { indexer, startedAt } = measured;
  const r2 = {
    date: startedAt.slice(0, 10),
    usPassed: Number(passed),
    usTotal: Number(total),
    diagnosticMs: Number(ms),
    krConfigStatus: Number(kr.via.match(/HTTP (\d+)/)?.[1]),
    indexerStatuses: [indexer.tagsUnknownKey.status, indexer.addKey.status, indexer.tagsAfterAddKey.status],
    estimateStatuses: estimates.attempts.filter((a) => a.requestBytes).map((a) => a.status),
  };
  assert.deepEqual(r2, {
    date: "2026-12-27",
    usPassed: 7,
    usTotal: 9,
    diagnosticMs: 2473,
    krConfigStatus: 200,
    indexerStatuses: [401, 200, 200],
    estimateStatuses: [422, 400, 400],
  });
  return { before, r2 };
}

function run(...args: string[]) {
  const child = Bun.spawnSync(["node", "lib/cli.js", ...args, "--json"], { stderr: "inherit" });
  const r: Report = JSON.parse(child.stdout.toString());
  assert.equal(r.exitCode, child.exitCode);
  assert.equal(r.command, args[0]);
  assert.equal(r.mode, args.includes("--offline") ? "offline" : "live");
  assert(r.exitCode === 0 || (r.mode === "live" && r.exitCode === 3));
  return r;
}

function capture() {
  const data = evidence();
  const capturedAt = new Date().toISOString();
  const start = performance.now();
  const live = run("doctor");
  const diagnosticMs = Math.round(performance.now() - start);
  const doctorLive = live.checks.some((c) => c.http?.length) ? live : null;
  return {
    schemaVersion: 1,
    ...data,
    capturedAt,
    diagnosticMs,
    doctorLive,
    doctorOffline: run("doctor", "--offline"),
    mint: run("dry-run", "mint", "1", "--offline"),
    transfer: run("dry-run", "transfer", "1", "--no-fee-receiver", "--offline"),
    fee0: run("dry-run", "transfer", "1", "--fee-receiver", "--offline"),
  };
}

export function validateDemo(data: ReturnType<typeof capture>) {
  assert.equal(data.schemaVersion, 1);
  assert.deepEqual({ before: data.before, r2: data.r2 }, evidence());
  assert(Number.isFinite(Date.parse(data.capturedAt)) && data.diagnosticMs > 0);
  for (const r of [data.doctorOffline, data.doctorLive, data.mint, data.transfer, data.fee0]) {
    if (!r) continue;
    assert(r.schemaVersion === 1 && r.sdk === "2.0.1" && r.securityNotice.includes(notices.end));
    assert(
      r.checks.length &&
        r.checks.every(
          (c) => c.id && c.title && typeof c.detail === "string" && ["pass", "warn", "skip"].includes(c.status),
        ),
    );
    assert(r.warnings.length >= 3);
  }
  assert(data.doctorOffline.drift && data.doctorOffline.mode === "offline");
  assert(data.doctorLive === null || data.doctorLive.mode === "live");
  assert.deepEqual(
    [data.mint, data.transfer, data.fee0].map((r) => r.result?.bytes),
    [1904, 2857, 3766],
  );
  assert(!/0x[\da-f]{40}|secret_key|nullifierKey"|witnessData|[\w-]{184}/i.test(JSON.stringify(data)));
}

if (import.meta.main) {
  const data = capture();
  validateDemo(data);
  await Bun.write("site/data/demo.json", JSON.stringify(data, null, 2) + "\n");
}
