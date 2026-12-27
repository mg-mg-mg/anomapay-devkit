#!/usr/bin/env node
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";
import { doctor } from "./doctor.ts";
import { amounts, dryRun, Usage } from "./dry-run.ts";
import { explanations, notices, render, report, version } from "./report.ts";

const help = `AnomaPay DevKit
anomapay-doctor [doctor] [--offline] [--no-register]
anomapay-doctor dry-run mint <amount> [--offline] [--out <file>]
anomapay-doctor dry-run transfer <amount> [--owned <amount>] [--to <payAddress>]
  [--fee-receiver | --no-fee-receiver] [--offline] [--out <file>]
  Both dry-runs accept --chain bsc --token USDC. Use positive decimals (up to 18 places).
anomapay-doctor explain <${Object.keys(explanations).join("|")}>
All commands accept --json and --md <new-file>. Use --help or --version.
Default doctor sends a disposable discovery secret to the indexer. Use --offline for zero requests.
This DevKit cannot submit transactions.`;
const flag = { type: "boolean" } as const,
  value = { type: "string" } as const;
function parse(args: string[]) {
  const {
    values: v,
    positionals: p,
    tokens,
  } = parseArgs({
    args,
    allowPositionals: true,
    tokens: true,
    options: {
      offline: flag,
      "no-register": flag,
      json: flag,
      md: value,
      out: value,
      chain: value,
      token: value,
      owned: value,
      to: value,
      "fee-receiver": flag,
      "no-fee-receiver": flag,
    },
  });
  const [cmd = "doctor", kind, amount] = p;
  const allowed = new Set(["md", "json"]);
  if (cmd === "doctor" && p.length <= 1) {
    allowed.add("offline").add("no-register");
  } else if (cmd === "dry-run" && p.length === 3 && (kind === "transfer" || kind === "mint")) {
    allowed.add("offline").add("chain").add("token").add("out");
    if (kind === "transfer") allowed.add("owned").add("to").add("fee-receiver").add("no-fee-receiver");
  } else if (cmd !== "explain" || p.length !== 2 || !kind || !Object.hasOwn(explanations, kind)) throw new Usage();
  for (const token of tokens) {
    if (
      token.kind === "option-terminator" ||
      (token.kind === "option" && (!allowed.delete(token.name) || token.value === "" || token.value?.startsWith("--")))
    )
      throw new Usage();
  }
  if (
    (v.chain ?? "bsc") !== "bsc" ||
    (v.token ?? "USDC") !== "USDC" ||
    (v["fee-receiver"] && v["no-fee-receiver"]) ||
    (v.md && v.out && resolve(v.md) === resolve(v.out))
  )
    throw new Usage();
  const values =
    cmd === "dry-run" && (kind === "mint" || kind === "transfer") ? amounts(kind, amount ?? "", v.owned) : undefined;
  return { cmd, kind, values, v } as const;
}
function save(path: string, text: string) {
  writeFileSync(path, text, { flag: "wx", mode: 0o600 });
}
async function main(args: string[]) {
  if (args.length === 1 && (args[0] === "--help" || args[0] === "--version")) {
    console.log(args[0] === "--help" ? help : version);
    return 0;
  }
  let parsed;
  try {
    parsed = parse(args);
  } catch {
    console.error(help);
    return 2;
  }
  const { cmd, kind, values, v } = parsed;
  const r = report(
    cmd,
    cmd === "explain" ? "local" : v.offline ? "offline" : v["no-register"] ? "no-register" : "live",
    cmd === "dry-run" && kind === "transfer",
    Boolean(v.out),
  );
  for (const line of r.securityNotice.slice(0, -1)) console.error(line);
  let saved = false;
  try {
    if (cmd === "doctor") await doctor(r);
    else if (cmd === "explain") r.explanation = Object.entries(explanations).find(([key]) => key === kind)?.[1] ?? "";
    else if (values) {
      const body = await dryRun(r, values, v.to, kind === "transfer" && !v["no-fee-receiver"]);
      if (body && v.out) {
        save(v.out, body);
        saved = true;
      }
    }
  } catch (error) {
    if (error instanceof Usage) {
      console.error(help);
      return 2;
    }
    r.exitCode = 1;
    r.error = r.result
      ? "Payload file creation failed. Use a new writable path."
      : "SDK initialization or payload build failed.";
  }
  if (v.md) {
    try {
      save(v.md, render(r));
    } catch {
      r.exitCode = 1;
      r.error = [r.error, saved ? "Payload saved." : "", "Report file creation failed. Use a new writable path."]
        .filter(Boolean)
        .join(" ");
    }
  }
  console.log(v.json ? JSON.stringify(r) : render(r));
  console.error(notices.end);
  return r.exitCode;
}
process.exitCode = await main(process.argv.slice(2));
