export const notices = {
  online:
    "Doctor sends backend.anoma.money, indexer.anoma.money and envio.anoma.money to Google DNS over HTTPS, calls GET https://pay.v2.prod.heliax.app/configuration/all and calls GET /health and GET /tags on https://galileo.v2.prod.heliax.app.",
  key: "Doctor generates a disposable discovery key for diagnostics only. It sends the secret in the x-discovery-key header on both GET /tags requests and sends the public and secret keys to POST https://galileo.v2.prod.heliax.app/add_key after a 401. This key has no funds and is unrelated to your wallet.",
  noKey: "--no-register sends no keys. It checks /tags once without a header and skips /add_key.",
  dry: "Dry-run only requests GET https://pay.v2.prod.heliax.app/configuration/all. The payload stays local.",
  offline: "Offline. No network requests. Configuration comes from the bundled snapshot.",
  sign: "The SDK signs synthetic data locally with a disposable key.",
  file: "Keep this file private. It contains synthetic nullifier key material and may identify the recipient.",
  end: "No wallet signature. No transaction submitted. Real funds used: 0.",
  local: "Local explanation. No network requests.",
};
import type { audit } from "./drift.ts";
export const warnings = [
  "No testnet in the r2 configuration. Real transfers use real funds.",
  "BSC USDC uses 18 decimals. Self-transfers are unsupported.",
  "Fees come out of the sending token in addition to the amount. No quote obtained.",
];
export const explanations = {
  drift:
    "SDK 2.0.1 removed API clients. Use HTTP directly and see https://github.com/anoma/anoma-app-sdk/pull/90. Import toHex from @anomaorg/anoma-app-sdk/primitives.",
  wasm: "Node fetch cannot load file:// WASM. Load the local arm-bindings binary as application/wasm.",
  NXDOMAIN: "NXDOMAIN means the name does not exist. Use pay.v2.prod.heliax.app and galileo.v2.prod.heliax.app.",
  "401":
    "An absent or unregistered discovery key gets 401. Doctor registers a disposable diagnostic key only after 401.",
  "429": "Immediate duplicate registration returned 429 in r2. Wait retry_after_ms and retry once.",
  "451": "Region blocked. Doctor uses the KR snapshot. A separate KR browser returned configuration 200.",
  "400": "Synthetic transfer reached estimate-fee but fee estimation failed. Cause unconfirmed.",
  "422": "Synthetic mint with placeholder Permit2 reached estimate-fee. No quote obtained. Cause unconfirmed.",
  bsc: warnings.join(" "),
};
export type Check = {
  id: string;
  title: string;
  status: "pass" | "warn" | "fail" | "skip";
  detail: string;
  ms?: number;
  http?: number[];
};
export type Report = {
  schemaVersion: 1;
  version: string;
  command: "doctor" | "dry-run" | "explain";
  mode: "live" | "offline" | "local" | "no-register";
  node: string;
  sdk: string | null;
  source: "live" | "snapshot" | "none";
  snapshotDate: string | null;
  checks: Check[];
  warnings: string[];
  securityNotice: string[];
  exitCode: 0 | 1 | 3;
  error?: string;
  explanation?: string;
  drift?: Awaited<ReturnType<typeof audit>>;
  result?: {
    kind: "mint" | "transfer";
    chain: "bsc";
    token: "USDC";
    feeReceiver: boolean;
    bytes: number;
    consumed: string[];
    created: string[];
  };
};
export const version = "0.1.0";
export function report(command: Report["command"], mode: Report["mode"], sign = false, file = false): Report {
  const securityNotice =
    mode === "offline"
      ? [notices.offline]
      : mode === "local"
        ? [notices.local]
        : command === "doctor"
          ? [notices.online, mode === "live" ? notices.key : notices.noKey]
          : [notices.dry];
  if (sign) securityNotice.push(notices.sign);
  if (file) securityNotice.push(notices.file);
  securityNotice.push(notices.end);
  return {
    schemaVersion: 1,
    version,
    command,
    mode,
    node: process.version,
    sdk: null,
    source: "none",
    snapshotDate: null,
    checks: [],
    warnings: command === "explain" ? [] : [...warnings],
    securityNotice,
    exitCode: 0,
  };
}
export function render(r: Report) {
  const d = r.drift,
    t = r.result;
  return (
    [
      "# AnomaPay DevKit " + r.version,
      r.command + " · " + r.mode + " · Node " + r.node + " · SDK " + (r.sdk ?? "—"),
      "| Check | Status | Detail | ms |",
      "|---|---|---|---:|",
      ...r.checks.map((c) =>
        [
          c.id + " · " + c.title,
          c.status,
          [c.http?.join(" → "), c.detail].filter(Boolean).join(" · "),
          c.ms ?? "—",
        ].join(" | "),
      ),
      d &&
        "Docs " +
          d.docsDate +
          " · Missing symbols: " +
          d.missing.join(", ") +
          " · Missing paths: " +
          d.missingPaths.join(", ") +
          " · Type only: " +
          d.typeOnly.join(", "),
      t &&
        [
          t.kind,
          t.chain,
          t.token,
          t.bytes + " B",
          "Fee receiver: " + t.feeReceiver,
          "Consumed → created (base units): " + t.consumed.join(" + ") + " → " + t.created.join(" + "),
        ].join(" · "),
      r.explanation,
      r.error,
      ...(r.warnings.length ? ["## Warnings", ...r.warnings] : []),
      "## What leaves your device",
      ...r.securityNotice,
      "Configuration: " + r.source + " " + (r.snapshotDate ?? ""),
      "No payment or quote verified. Exit " + r.exitCode,
    ]
      .filter(Boolean)
      .join("\n") + "\n"
  );
}
