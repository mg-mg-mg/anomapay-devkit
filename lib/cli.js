#!/usr/bin/env node

// src/cli.ts
import { parseArgs } from "node:util";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";

// src/sdk.ts
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
var pkg = "@anomaorg/anoma-app-sdk";
async function loadSdk() {
  const url = new URL(import.meta.resolve(pkg + "/package.json"));
  const meta = JSON.parse(readFileSync(url, "utf8"));
  if (!/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(meta.version))
    throw Error();
  return { url, meta, sdk: await import("@anomaorg/anoma-app-sdk") };
}
async function localWasm(run) {
  const native = globalThis.fetch;
  const arm = createRequire(import.meta.resolve(pkg)).resolve("@anomaorg/arm-bindings/package.json");
  const wasm = new URL("./generated/web/wasm-bindgen/index_bg.wasm", pathToFileURL(arm));
  const local = async (input) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== wasm.href)
      throw Error();
    return new Response(await readFile(wasm), { headers: { "content-type": "application/wasm" } });
  };
  try {
    Object.assign(globalThis, { fetch: local });
    return await run();
  } finally {
    globalThis.fetch = native;
  }
}
function addressCheck({ sdk }) {
  const sender = sdk.createUserKeyring();
  const address = sdk.getPayAddressFromKeyring(sender);
  const decoded = sdk.decodePayAddress(address);
  if (!sdk.isValidPayAddress(address) || address.length !== 184 || Object.keys(decoded).length !== 4 || sdk.encodePayAddress(decoded) !== address)
    throw Error();
  return "184 characters · valid=true · 4 fields round-tripped";
}

// src/drift.ts
import { existsSync, readFileSync as readFileSync2 } from "node:fs";
// src/snapshot/docs-imports.json
var docs_imports_default = {
  unique: [
    "AppResource",
    "EnvioClient",
    "FeedbackClient",
    "IndexerClient",
    "NullifierKey",
    "ParametersDraftResolver",
    "PayloadBuilder",
    "Resource",
    "ResponseError",
    "SupportedChain",
    "TRANSFER_LOGIC_VERIFYING_KEY",
    "TokenRegistry",
    "TransferBackendClient",
    "TransferBuilder",
    "UserKeyring",
    "allSupportedChains",
    "buildAppResources",
    "buildTransactionLookup",
    "createUserKeyring",
    "createUserKeyringFromPasskey",
    "decodePayAddress",
    "deserializeUserKeyring",
    "encodePayAddress",
    "extractUserPublicKeys",
    "formatTokenAmount",
    "getFirstErrorMessage",
    "getPayAddressFromKeyring",
    "getPermit2Data",
    "initWasm",
    "isValidPayAddress",
    "parseIndexerResourceResponse",
    "pickNonEphemeralResources",
    "selectTransferResources",
    "serializeUserKeyring",
    "signPermit",
    "toDeadline",
    "toHex"
  ],
  subpaths: [
    "/api",
    "/constants",
    "/domain",
    "/lib",
    "/wasm"
  ],
  docsDate: "2026-04-02"
};

// src/drift.ts
function namedExports(source) {
  const names = new Set;
  const clean = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  for (const [, list] of clean.matchAll(/\bexport\s+(?:type\s*)?\{([^}]*)\}/g)) {
    for (const entry of list?.split(",") ?? []) {
      const name = entry.trim().replace(/^type\s+/, "").split(/\s+as\s+/).at(-1);
      if (name)
        names.add(name);
    }
  }
  for (const [, name] of clean.matchAll(/\bexport\s+(?:declare\s+)?(?:class|function|const|interface|type|enum|let|var)\s+(\w+)/g))
    if (name)
      names.add(name);
  if (!names.size)
    throw Error();
  return names;
}
function compare(runtime, types, exists) {
  const absent = docs_imports_default.unique.filter((n) => !runtime.has(n));
  return {
    docsDate: docs_imports_default.docsDate,
    symbols: docs_imports_default.unique.length,
    paths: docs_imports_default.subpaths.length,
    missing: absent.filter((n) => !types.has(n)),
    typeOnly: absent.filter((n) => types.has(n)),
    missingPaths: docs_imports_default.subpaths.filter((p) => !exists(p))
  };
}
async function audit({ sdk, meta, url }) {
  const runtime = new Set(Object.keys(sdk)), types = new Set;
  for (const key of [".", "./primitives"]) {
    if (key !== "." && !meta.exports[key])
      continue;
    const entry = pkg + key.slice(1);
    if (key !== ".")
      for (const n of Object.keys(await import(entry)))
        runtime.add(n);
    const declaration = meta.exports[key]?.types ?? import.meta.resolve(entry).replace(/\.m?js$/, ".d.ts");
    for (const n of namedExports(readFileSync2(new URL(declaration, url), "utf8")))
      types.add(n);
  }
  return compare(runtime, types, (p) => {
    try {
      return existsSync(new URL(import.meta.resolve(pkg + p)));
    } catch {
      return false;
    }
  });
}

// src/network.ts
import { setTimeout as sleep } from "node:timers/promises";
import { isIPv4 } from "node:net";
// src/snapshot/bsc-config.json
var bsc_config_default = {
  chain: "bsc",
  chainId: 56,
  caip2ChainId: "eip155:56",
  enabled: true,
  testnet: false,
  protocolAdapterAddress: "0x96F77C57a9fD3C3bD9fa249dEd3D81335BFD053b",
  trivialLogicVerifyingKey: "f89e46714963f36128f3954890e30e6c85212c3a33c57714664d85741e7cc78e",
  transferLogicVerifyingKey: "bcab4a348e091a47923a602d09d79077ff8a31f227355c9acdf628b6900db9f3",
  forwarderAddress: "0x4902fdf89caa9f5957892367fe6ef2fa65daa607",
  percentageFee: 0,
  feeDiscoveryPk: "02fd2a878febe36d6f57169e690bcaf8a928c677e41c6e6217a605d6a4b89a960d",
  feeEncryptionPk: "023b99eaf171f57ff084294bdaf344b38b432a33b3e1398d750b3ce37ff3f269dd",
  feeAuthorityPk: "03686d8de6a67b1a968341f0905262a14390ed15fe3cd162ceb81b3d4fdf47fd5c",
  feeNullifierKeyCommitment: "74df491f5ab2a755887cb75e4c6d6562d237bd13a9ae72f9539e6cd290de994b",
  genericCallForwarderAddress: "0xd6809e7fee86a353986ddda268d081559b722bcc",
  genericCallLogicVerifyingKey: "3f3c5332e8a24ab34a30884f6761e1cb4eca8293f991e5a3a141b8e5a3ccf09f",
  tokens: [
    { symbol: "USDC", name: "USD Coin", decimals: 18, address: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d", feeEnabled: true, swapProviders: ["bebop", "fynd"], kind: "token" },
    { symbol: "USDT", name: "Tether USD", decimals: 18, address: "0x55d398326f99059ff775485246999027b3197955", feeEnabled: true, swapProviders: ["bebop", "fynd"], kind: "token" },
    { symbol: "XAN", name: "Anoma", decimals: 18, address: "0x7427bd9542e64d1ac207a540cfce194b7390a07f", feeEnabled: true, swapProviders: ["fynd"], kind: "token" }
  ],
  settings: { maxResources: 50 }
};
// src/snapshot/config-kr-2026-12-27.json
var config_kr_2026_12_27_default = {
  measuredAtKst: "2026-12-27T12:40:00+09:00",
  via: "browser (exit KR) — GET https://pay.v2.prod.heliax.app/configuration/all → HTTP 200",
  sandboxUS: 'same URL from sandbox (US-AWS Oregon) → HTTP 451 {"message":"service not available in your region"}',
  bodyBytes: 18939,
  chainCount: 5,
  allEnabled: true,
  allTestnetFalse: true,
  allPercentageFeeZero: true,
  maxResources: 50,
  transferLogicVerifyingKey: "bcab4a348e091a47923a602d09d79077ff8a31f227355c9acdf628b6900db9f3",
  chains: [
    {
      chain: "ethereum",
      chainId: 1,
      enabled: true,
      testnet: false,
      percentageFee: 0,
      tokens: 20,
      usdc: {
        address: "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
        decimals: 6
      },
      forwarderAddress: "0xe1bde27c185744139c7cb11c7779f6492d88f121",
      protocolAdapterAddress: "0xA0E02D8F2da05A53Dc563F142BEF3BD4A4Cb27A3"
    },
    {
      chain: "base",
      chainId: 8453,
      enabled: true,
      testnet: false,
      percentageFee: 0,
      tokens: 20,
      usdc: {
        address: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913",
        decimals: 6
      },
      forwarderAddress: "0xbb8271de03007c0d117c9380d9705a2f087b1fe2",
      protocolAdapterAddress: "0xA9aA67D47688DAD3617F769f35565e1d57460Dd7"
    },
    {
      chain: "arbitrum",
      chainId: 42161,
      enabled: true,
      testnet: false,
      percentageFee: 0,
      tokens: 4,
      usdc: {
        address: "0xaf88d065e77c8cc2239327c5edb3a432268e5831",
        decimals: 6
      },
      forwarderAddress: "0xbb8271de03007c0d117c9380d9705a2f087b1fe2",
      protocolAdapterAddress: "0xA9aA67D47688DAD3617F769f35565e1d57460Dd7"
    },
    {
      chain: "bsc",
      chainId: 56,
      enabled: true,
      testnet: false,
      percentageFee: 0,
      tokens: 35,
      usdc: {
        address: "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d",
        decimals: 18
      },
      forwarderAddress: "0x4902fdf89caa9f5957892367fe6ef2fa65daa607",
      protocolAdapterAddress: "0x96F77C57a9fD3C3bD9fa249dEd3D81335BFD053b",
      genericCallForwarderAddress: "0xd6809e7fee86a353986ddda268d081559b722bcc"
    },
    {
      chain: "monad",
      chainId: 143,
      enabled: true,
      testnet: false,
      percentageFee: 0,
      tokens: 4,
      usdc: {
        address: "0x754704bc059f8c67012fed69bc8a327a5aafb603",
        decimals: 6
      },
      forwarderAddress: "0x76602954699ace9575c6db3c4acbcfed9c693b0c",
      protocolAdapterAddress: "0x44a11599673B44E9731Bb1b07265105d8b06b5fd"
    }
  ],
  totalTokens: 83
};

// src/config.ts
function record(value) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error();
  return Object.fromEntries(Object.entries(value));
}
function address(v) {
  if (typeof v !== "string" || !/^0x[0-9a-f]{40}$/i.test(v))
    throw Error();
  return `0x${v.slice(2)}`;
}
function hex(v, size = 64) {
  if (typeof v !== "string" || v.length !== size || !/^[0-9a-f]+$/i.test(v))
    throw Error();
  return v;
}
function fee(v = 0) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0)
    throw Error();
  return v;
}
var date = config_kr_2026_12_27_default.measuredAtKst.slice(0, 10);
function validate(input, bundled = false) {
  const rows = bundled ? [bsc_config_default] : Array.isArray(input) ? input : [];
  const chains = rows.map(record);
  if (chains.some((c) => typeof c.testnet !== "boolean" || typeof c.percentageFee !== "number"))
    throw Error();
  const matches = chains.filter((c) => c.chain === "bsc" && c.chainId === 56 && c.enabled === true);
  const [c] = matches;
  if (!c || matches.length !== 1 || !Array.isArray(c.tokens) || c.testnet !== false)
    throw Error();
  const tokens = c.tokens.map(record).filter((t) => t.symbol === "USDC" && t.feeEnabled === true);
  const [t] = tokens;
  if (!t || tokens.length !== 1 || t.decimals !== 18 || typeof t.name !== "string")
    throw Error();
  const token = {
    network: "bsc",
    symbol: "USDC",
    name: t.name,
    feeEnabled: true,
    address: address(t.address),
    decimals: 18
  };
  const fields = {
    network: "bsc",
    chainId: 56,
    enabled: true,
    testnet: false,
    protocolAdapterAddress: address(c.protocolAdapterAddress),
    forwarderAddress: address(c.forwarderAddress),
    genericCallForwarderAddress: address(c.genericCallForwarderAddress),
    transferLogicVerifyingKey: hex(c.transferLogicVerifyingKey),
    genericCallLogicVerifyingKey: hex(c.genericCallLogicVerifyingKey),
    percentageFee: fee(c.percentageFee),
    baseFee: fee(c.baseFee),
    resourceFee: fee(c.resourceFee),
    tokens: [token]
  };
  const keys = {
    authorityPublicKey: hex(c.feeAuthorityPk, 66),
    discoveryPublicKey: hex(c.feeDiscoveryPk, 66),
    encryptionPublicKey: hex(c.feeEncryptionPk, 66),
    nullifierKeyCommitment: hex(c.feeNullifierKeyCommitment)
  };
  const count = bundled ? config_kr_2026_12_27_default.chainCount : chains.length;
  const tests = bundled ? config_kr_2026_12_27_default.chains.filter((x) => x.testnet).length : chains.filter((x) => x.testnet).length;
  const percentages = [...new Set((bundled ? config_kr_2026_12_27_default.chains : chains).map((x) => fee(x.percentageFee)))];
  const detail = count + " chains · " + tests + " testnets · percentageFee " + percentages.join(", ") + " · BSC 56 · USDC 18 decimals";
  return { fields, keys, token, detail };
}
async function convert({ fields, keys }) {
  const { fromHex } = await import("@anomaorg/anoma-app-sdk/primitives");
  return {
    ...fields,
    feePublicKeys: {
      authorityPublicKey: fromHex(`0x${keys.authorityPublicKey}`),
      discoveryPublicKey: fromHex(`0x${keys.discoveryPublicKey}`),
      encryptionPublicKey: fromHex(`0x${keys.encryptionPublicKey}`),
      nullifierKeyCommitment: fromHex(`0x${keys.nullifierKeyCommitment}`)
    }
  };
}

// src/report.ts
var notices = {
  online: "Doctor sends backend.anoma.money, indexer.anoma.money and envio.anoma.money to Google DNS over HTTPS, calls GET https://pay.v2.prod.heliax.app/configuration/all and calls GET /health and GET /tags on https://galileo.v2.prod.heliax.app.",
  key: "Doctor generates a disposable discovery key for diagnostics only. It sends the secret in the x-discovery-key header on both GET /tags requests and sends the public and secret keys to POST https://galileo.v2.prod.heliax.app/add_key after a 401. This key has no funds and is unrelated to your wallet.",
  noKey: "--no-register sends no keys. It checks /tags once without a header and skips /add_key.",
  dry: "Dry-run only requests GET https://pay.v2.prod.heliax.app/configuration/all. The payload stays local.",
  offline: "Offline. No network requests. Configuration comes from the bundled snapshot.",
  sign: "The SDK signs synthetic data locally with a disposable key.",
  file: "Keep this file private. It contains synthetic nullifier key material and may identify the recipient.",
  end: "No wallet signature. No transaction submitted. Real funds used: 0.",
  local: "Local explanation. No network requests."
};
var warnings = [
  "No testnet in the r2 configuration. Real transfers use real funds.",
  "BSC USDC uses 18 decimals. Self-transfers are unsupported.",
  "Fees come out of the sending token in addition to the amount. No quote obtained."
];
var explanations = {
  drift: "SDK 2.0.1 removed API clients. Use HTTP directly and see https://github.com/anoma/anoma-app-sdk/pull/90. Import toHex from @anomaorg/anoma-app-sdk/primitives.",
  wasm: "Node fetch cannot load file:// WASM. Load the local arm-bindings binary as application/wasm.",
  NXDOMAIN: "NXDOMAIN means the name does not exist. Use pay.v2.prod.heliax.app and galileo.v2.prod.heliax.app.",
  "401": "An absent or unregistered discovery key gets 401. Doctor registers a disposable diagnostic key only after 401.",
  "429": "Immediate duplicate registration returned 429 in r2. Wait retry_after_ms and retry once.",
  "451": "Region blocked. Doctor uses the KR snapshot. A separate KR browser returned configuration 200.",
  "400": "Synthetic transfer reached estimate-fee but fee estimation failed. Cause unconfirmed.",
  "422": "Synthetic mint with placeholder Permit2 reached estimate-fee. No quote obtained. Cause unconfirmed.",
  bsc: warnings.join(" ")
};
var version = "0.1.0";
function report(command, mode, sign = false, file = false) {
  const securityNotice = mode === "offline" ? [notices.offline] : mode === "local" ? [notices.local] : command === "doctor" ? [notices.online, mode === "live" ? notices.key : notices.noKey] : [notices.dry];
  if (sign)
    securityNotice.push(notices.sign);
  if (file)
    securityNotice.push(notices.file);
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
    exitCode: 0
  };
}
function render(r) {
  const { drift: d, result: t } = r;
  return [
    "# AnomaPay DevKit " + r.version,
    r.command + " · " + r.mode + " · Node " + r.node + " · SDK " + (r.sdk ?? "—"),
    "| Check | Status | Detail | ms |",
    "|---|---|---|---:|",
    ...r.checks.map((c) => [
      c.id + " · " + c.title,
      c.status,
      [c.http?.join(" → "), c.detail].filter(Boolean).join(" · "),
      c.ms ?? "—"
    ].join(" | ")),
    d && "Docs " + d.docsDate + " · Missing symbols: " + d.missing.join(", ") + " · Missing paths: " + d.missingPaths.join(", ") + " · Type only: " + d.typeOnly.join(", "),
    t && [
      t.kind,
      t.chain,
      t.token,
      t.bytes + " B",
      "Fee receiver: " + t.feeReceiver,
      "Consumed → created (base units): " + t.consumed.join(" + ") + " → " + t.created.join(" + ")
    ].join(" · "),
    r.explanation,
    r.error,
    ...r.warnings.length ? ["## Warnings", ...r.warnings] : [],
    "## What leaves your device",
    ...r.securityNotice,
    "Configuration: " + r.source + " " + (r.snapshotDate ?? ""),
    "No payment or quote verified. Exit " + r.exitCode
  ].filter(Boolean).join(`
`) + `
`;
}

// src/network.ts
async function request(get, url, options = {}) {
  const response = await get(url, { ...options, redirect: "error", signal: AbortSignal.timeout(5000) });
  const text = await response.text();
  let data = {};
  try {
    data = record(JSON.parse(text));
  } catch {}
  return { status: response.status, data };
}
async function dns(r, get) {
  const start = performance.now(), details = [], http = [];
  let ok = true;
  for (const host of ["backend.anoma.money", "indexer.anoma.money", "envio.anoma.money"]) {
    try {
      const { status, data } = await request(get, "https://dns.google/resolve?name=" + host + "&type=A");
      http.push(status);
      const valid = status === 200 && data.Status === 0 && Array.isArray(data.Answer) && data.Answer.some((a) => record(a).type === 1 && isIPv4(String(record(a).data)));
      if (!valid)
        ok = false;
      details.push(host + " " + (data.Status === 3 ? "Status 3 NXDOMAIN" : valid ? "Status 0 A" : "no A response"));
    } catch {
      ok = false;
      details.push(host + " unavailable");
    }
  }
  if (!ok)
    r.warnings.push(explanations.NXDOMAIN);
  r.checks.push({
    id: "dns",
    title: "Documentation hosts",
    status: ok ? "pass" : "warn",
    detail: details.join(", "),
    http,
    ms: Math.round(performance.now() - start)
  });
}
async function configuration(r, get = fetch) {
  const start = performance.now();
  const c = { id: "config", title: "BSC configuration", status: "fail", detail: "Invalid configuration" };
  r.checks.push(c);
  try {
    let input;
    if (r.mode !== "offline") {
      const res = await request(get, "https://pay.v2.prod.heliax.app/configuration/all").catch(() => null);
      if (res)
        c.http = [res.status];
      if (res?.status === 200)
        input = res.data.configurations;
      else if (!res || res.status === 451) {
        c.status = "warn";
        c.detail = res ? "Region blocked" : "Connection unavailable";
        r.exitCode = 3;
      } else
        throw Error();
    }
    const bundled = r.mode === "offline" || c.status === "warn";
    const config = validate(input, bundled);
    r.source = bundled ? "snapshot" : "live";
    r.snapshotDate = bundled ? date : null;
    c.detail = (c.status === "warn" ? c.detail + " · KR snapshot · " : "") + config.detail;
    if (c.status !== "warn")
      c.status = "pass";
    return config;
  } catch {
    c.status = "fail";
    r.exitCode = 1;
    return null;
  } finally {
    c.ms = Math.round(performance.now() - start);
  }
}
var MAX_RETRY_WAIT_MS = 1e4;
async function indexer(r, loaded, get, wait = sleep) {
  const base = "https://galileo.v2.prod.heliax.app";
  let reason = r.mode === "offline" ? "Offline" : "";
  let headers = {};
  let body = "";
  for (const [id, title, path] of [
    ["health", "GET /health", "/health"],
    ["tagsBefore", "GET /tags before", "/tags"],
    ["register", "POST /add_key", "/add_key"],
    ["tagsAfter", "GET /tags after", "/tags"]
  ]) {
    if (id === "register" && r.mode === "no-register")
      reason = "--no-register";
    if (id === "tagsBefore" && !loaded && r.mode === "live")
      reason = "SDK unavailable";
    const c = { id, title, status: "skip", detail: reason };
    r.checks.push(c);
    if (reason)
      continue;
    const start = performance.now();
    try {
      if (id === "tagsBefore" && loaded && r.mode === "live") {
        const { toHex } = await import("@anomaorg/anoma-app-sdk/primitives");
        const key = loaded.sdk.createUserKeyring().discoveryKeyPair;
        const secret = toHex(key.privateKey);
        headers = { "x-discovery-key": secret };
        body = JSON.stringify({ public_key: toHex(key.publicKey), secret_key: secret });
      }
      const options = id === "register" ? { method: "POST", headers: { "content-type": "application/json" }, body } : { headers };
      const http = [];
      c.http = http;
      let valid = false;
      for (let i = 0;i < 2; i++) {
        const response = await request(get, base + path, options).catch(() => null);
        if (!response) {
          c.status = "warn";
          c.detail = "Indexer unavailable";
          if (!r.exitCode)
            r.exitCode = 3;
          break;
        }
        const { status, data } = response;
        http.push(status);
        if (id === "health") {
          valid = status === 200 && data.status === "ok" && Array.isArray(data.indexed_chains) && data.indexed_chains.some((x) => record(x).chain_id === 56);
          c.detail = "BSC 56 indexed" + (typeof data.version === "string" && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(data.version) ? " · v" + data.version : "");
        } else if (id === "tagsBefore") {
          valid = status === 401;
          c.detail = r.mode === "live" ? "Expected for unregistered key" : "Expected without key";
        } else if (id === "register") {
          if (status === 429 && i === 0) {
            const ms = record(data.errors).retry_after_ms;
            if (typeof ms !== "number" || !Number.isInteger(ms) || ms < 0 || ms > MAX_RETRY_WAIT_MS)
              throw Error();
            r.warnings.push(explanations["429"] + " Waited " + ms + " ms.");
            await wait(ms);
            continue;
          }
          valid = status === 200 && data.status === "ok";
          c.detail = "Registered";
        } else {
          valid = status === 200 && Array.isArray(data.resources);
          c.detail = Array.isArray(data.resources) ? data.resources.length + " resources" : "";
        }
        break;
      }
      if (valid)
        c.status = "pass";
      else if (c.status !== "warn")
        throw Error();
    } catch {
      c.status = "fail";
      c.detail = "Unexpected response or key generation failed";
      r.exitCode = 1;
    }
    if (c.status !== "pass")
      reason = id + " did not pass";
    c.ms = Math.round(performance.now() - start);
  }
}

// src/doctor.ts
async function doctor(r, get = fetch) {
  const add = (id, title, status, detail) => r.checks.push({ id, title, status, detail });
  const ok = Number(r.node.slice(1).split(".")[0]) >= 22;
  add("node", "Node.js", ok ? "pass" : "fail", r.node);
  if (!ok) {
    r.exitCode = 1;
    return;
  }
  const loaded = await loadSdk().catch(() => {
    return;
  });
  r.sdk = loaded?.meta.version ?? null;
  add("sdk", "Installed SDK", !loaded ? "fail" : r.sdk === "2.0.1" ? "pass" : "warn", r.sdk ?? "Import failed");
  if (loaded) {
    try {
      const d = await audit(loaded);
      r.drift = d;
      const count = d.missing.length;
      add("drift", "Documentation", count || d.missingPaths.length ? "warn" : "pass", count + "/" + d.symbols + " missing (" + (100 * count / d.symbols).toFixed(1) + "%) · " + d.missingPaths.length + "/" + d.paths + " missing paths");
      if (count || d.missingPaths.length)
        r.warnings.push(explanations.drift);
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
  } else
    for (const id of ["drift", "wasm", "address"])
      add(id, id, "skip", "SDK unavailable");
  if (r.mode === "offline")
    add("dns", "Documentation hosts", "skip", "Offline");
  else
    await dns(r, get);
  await configuration(r, get);
  await indexer(r, loaded, get);
  if (r.checks.some((c) => c.status === "fail"))
    r.exitCode = 1;
}

// src/dry-run.ts
import { parseUnits } from "viem";
class Usage extends Error {
}
function units(value) {
  if (!/^\d+(?:\.\d{1,18})?$/.test(value))
    throw new Usage;
  const n = parseUnits(value, 18);
  if (n <= 0n || n >= 1n << 128n)
    throw new Usage;
  return n;
}
function recipient({ sdk }, sender, to) {
  if (!sdk.isValidPayAddress(to))
    throw new Usage;
  const decoded = sdk.decodePayAddress(to);
  if (sdk.encodePayAddress(decoded) === sdk.getPayAddressFromKeyring(sender))
    throw new Usage;
  return decoded;
}
function amounts(kind, amount, owned = "5") {
  const quantity = units(amount), balance = units(owned);
  if (kind === "transfer" && quantity > balance)
    throw new Usage;
  return { kind, quantity, balance };
}
async function dryRun(r, { kind, quantity, balance }, to, feeReceiver = kind === "transfer", get = fetch) {
  const loaded = await loadSdk(), { sdk } = loaded;
  r.sdk = loaded.meta.version;
  const sender = sdk.createUserKeyring();
  const receiver = to === undefined ? undefined : recipient(loaded, sender, to);
  const config = await configuration(r, get);
  if (!config)
    return;
  const { token } = config, chain = await convert(config);
  const builder = await localWasm(async () => {
    await sdk.initSdk();
    return sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);
  });
  const common = { forwarderAddress: chain.forwarderAddress, token: token.address };
  let parameters;
  if (kind === "mint") {
    const userAddress = "0x000000000000000000000000000000000000dEaD";
    const mint = builder.client.createMintResources({ ...common, userAddress, quantity, keyring: sender });
    parameters = builder.buildMintParameters(mint, { deadline: 1798344750, nonce: "1798342950335", signature: "0x" + "00".repeat(65) }, userAddress, token.address, sender);
  } else {
    const keys = sdk.getUserPublicKeysFromKeyring(sender);
    const resource = builder.client.createTransferResource({ ...common, quantity: balance, receiverPublicKeys: keys });
    const resolver = new sdk.ParametersDraftResolver(builder, keys, sender.nullifierKeyPair.nk, chain);
    resolver.addReceiver({
      type: "AnomaAddress",
      token,
      quantity,
      userPublicKeys: receiver ?? sdk.getUserPublicKeysFromKeyring(sdk.createUserKeyring())
    });
    if (feeReceiver)
      resolver.addReceiver({ type: "AnomaAddress", token, quantity: 0n, userPublicKeys: chain.feePublicKeys });
    const draft = resolver.build([
      {
        ...resource.encode(),
        chainId: 56,
        network: "bsc",
        erc20TokenAddress: token.address,
        forwarder: chain.forwarderAddress
      }
    ]);
    parameters = new sdk.PayloadBuilder(draft).withAuthorization(sender.authorityKeyPair.privateKey).build();
  }
  const consumed = [], created = [];
  const resources = parameters.resources.map((row) => {
    const item = "consumed" in row ? row.consumed : row.created;
    const resource = Object.fromEntries(Object.entries(item.resource).map(([k, v]) => [k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()), v]));
    const formatted = { ...item, resource };
    if ("consumed" in row) {
      consumed.push(String(item.resource.quantity));
      return { consumed: formatted };
    }
    created.push(String(item.resource.quantity));
    return { created: formatted };
  });
  const { bigIntReplacer } = await import("@anomaorg/anoma-app-sdk/primitives");
  const body = JSON.stringify({ feeToken: token.address, transaction: { resources } }, (key, value) => key === "deadline" ? String(value) : bigIntReplacer(key, value));
  r.result = { kind, chain: "bsc", token: "USDC", feeReceiver, bytes: Buffer.byteLength(body), consumed, created };
  return body;
}

// src/cli.ts
var help = `AnomaPay DevKit
anomapay-doctor [doctor] [--offline] [--no-register]
anomapay-doctor dry-run mint <amount> [--offline] [--out <file>]
anomapay-doctor dry-run transfer <amount> [--owned <amount>] [--to <payAddress>]
  [--fee-receiver | --no-fee-receiver] [--offline] [--out <file>]
  Both dry-runs accept --chain bsc --token USDC. Use positive decimals (up to 18 places).
anomapay-doctor explain <${Object.keys(explanations).join("|")}>
All commands accept --json and --md <new-file>. Use --help or --version.
Default doctor sends a disposable discovery secret to the indexer. Use --offline for zero requests.
This DevKit cannot submit transactions.`;
var flag = { type: "boolean" };
var value = { type: "string" };
function parse(args) {
  const {
    values: v,
    positionals: p,
    tokens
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
      "no-fee-receiver": flag
    }
  });
  const [cmd = "doctor", kind, amount] = p;
  const allowed = new Set(["md", "json"]);
  if (cmd === "doctor" && p.length <= 1) {
    allowed.add("offline").add("no-register");
  } else if (cmd === "dry-run" && p.length === 3 && (kind === "transfer" || kind === "mint")) {
    allowed.add("offline").add("chain").add("token").add("out");
    if (kind === "transfer")
      allowed.add("owned").add("to").add("fee-receiver").add("no-fee-receiver");
  } else if (cmd !== "explain" || p.length !== 2 || !kind || !Object.hasOwn(explanations, kind))
    throw new Usage;
  for (const token of tokens) {
    if (token.kind === "option-terminator" || token.kind === "option" && (!allowed.delete(token.name) || token.value === "" || token.value?.startsWith("--")))
      throw new Usage;
  }
  if ((v.chain ?? "bsc") !== "bsc" || (v.token ?? "USDC") !== "USDC" || v["fee-receiver"] && v["no-fee-receiver"] || v.md && v.out && resolve(v.md) === resolve(v.out))
    throw new Usage;
  const values = cmd === "dry-run" && (kind === "mint" || kind === "transfer") ? amounts(kind, amount ?? "", v.owned) : undefined;
  return { cmd, kind, values, v };
}
function save(path, text) {
  writeFileSync(path, text, { flag: "wx", mode: 384 });
}
async function main(args) {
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
  const r = report(cmd, cmd === "explain" ? "local" : v.offline ? "offline" : v["no-register"] ? "no-register" : "live", cmd === "dry-run" && kind === "transfer", Boolean(v.out));
  for (const line of r.securityNotice.slice(0, -1))
    console.error(line);
  let saved = false;
  try {
    if (cmd === "doctor")
      await doctor(r);
    else if (cmd === "explain")
      r.explanation = Object.entries(explanations).find(([key]) => key === kind)?.[1] ?? "";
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
    r.error = r.result ? "Payload file creation failed. Use a new writable path." : "SDK initialization or payload build failed.";
  }
  if (v.md) {
    try {
      save(v.md, render(r));
    } catch {
      r.exitCode = 1;
      r.error = [r.error, saved ? "Payload saved." : "", "Report file creation failed. Use a new writable path."].filter(Boolean).join(" ");
    }
  }
  console.log(v.json ? JSON.stringify(r) : render(r));
  console.error(notices.end);
  return r.exitCode;
}
process.exitCode = await main(process.argv.slice(2));
