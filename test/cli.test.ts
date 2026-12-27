import { expect, test, beforeAll, afterAll } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { explanations, notices, version, type Report } from "../src/report.ts";

const dir = mkdtempSync(join(tmpdir(), "anomapay-"));
beforeAll(() => {
  expect(Bun.spawnSync(["bun", "run", "build"]).exitCode).toBe(0);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function cli(code: number, ...args: string[]) {
  const stub =
    code === 3 ? "globalThis.fetch=async()=>new Response(null,{status:451})" : "globalThis.fetch=()=>process.exit(99)";
  const child = Bun.spawnSync([
    "node",
    "--import",
    "data:text/javascript," + encodeURIComponent(stub),
    "lib/cli.js",
    ...args,
  ]);
  expect(child.exitCode).toBe(code);
  return { out: child.stdout.toString(), err: child.stderr.toString() };
}

test("Node help, version and local explanations", () => {
  expect(cli(0, "--help").out).toContain("--no-register");
  expect(cli(0, "--version").out.trim()).toBe(version);
  for (const [topic, explanation] of Object.entries(explanations))
    expect(cli(0, "explain", topic).out).toContain(explanation);
});
test("offline JSON and private Markdown exclude key material", () => {
  const path = join(dir, "report.md");
  const { out, err } = cli(0, "doctor", "--offline", "--json", "--md", path);
  const r: Report = JSON.parse(out);
  expect(r.schemaVersion).toBe(1);
  expect(r.source).toBe("snapshot");
  expect(r.securityNotice).toEqual([notices.offline, notices.end]);
  const md = readFileSync(path, "utf8");
  expect(md).toContain("18/37");
  expect(statSync(path).mode & 0o777).toBe(0o600);
  for (const line of r.securityNotice) {
    expect(err).toContain(line);
    expect(md).toContain(line);
  }
  expect(out + err + md).not.toMatch(/0x[\da-f]{40}|secret_key|[\w-]{184}/i);
  expect(cli(1, "explain", "451", "--md", path).out).toContain("Report file creation failed");
  expect(readFileSync(path, "utf8")).toBe(md);
});
test("451 still writes the complete private payload once", () => {
  const path = join(dir, "payload.json");
  const { out, err } = cli(3, "dry-run", "transfer", "1", "--out", path, "--json");
  const r: Report = JSON.parse(out);
  expect(r.exitCode).toBe(3);
  expect(err).toContain(notices.file);
  expect(r.result?.bytes).toBe(3766);
  expect(statSync(path).size).toBe(3766);
  expect(statSync(path).mode & 0o777).toBe(0o600);
  expect(out + err).not.toMatch(/nullifierKey|witnessData|0x[\da-f]{40}/i);
  expect(cli(1, "dry-run", "mint", "1", "--offline", "--out", path).out).toContain("Payload file creation failed");
  expect(statSync(path).size).toBe(3766);
});
test("reject unsupported and conflicting flags before requests", () => {
  for (const args of [
    "send",
    "doctor --live",
    "--json --json",
    "dry-run transfer 1 --chain eth",
    "dry-run transfer 1 --fee-receiver --no-fee-receiver",
    "dry-run mint 1 --out x --md ./x",
    "explain constructor",
  ])
    expect(cli(2, ...args.split(" ")).err).toContain("cannot submit transactions");
});
test("invalid amounts print only help before requests or writes", () => {
  const help = cli(0, "--help").out;
  const md = join(dir, "invalid.md");
  const out = join(dir, "invalid.json");
  for (const args of ["mint 0", "transfer 1.0000000000000000001", "transfer 1 --owned 0", "transfer 2 --owned 1"]) {
    expect(cli(2, "dry-run", ...args.split(" "), "--md", md, "--out", out)).toEqual({ out: "", err: help });
  }
  expect(existsSync(md) || existsSync(out)).toBe(false);
});
