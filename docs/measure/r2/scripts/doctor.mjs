#!/usr/bin/env node
// AnomaPay DevKit — `doctor` (A안 30초 훅 실증용 최소 구현, 2026-12-27)
// 한 명령으로: SDK 초기화(file:// wasm 셰임) → 184자 Pay Address → 문서 죽은 호스트 → 라이브 설정 →
// indexer /tags 401 → add_key → 200 → "테스트넷 없음·dry-run 기본" 경고.
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const t0 = performance.now();
const rows = [];
const log = (ok, name, detail) => {
  rows.push({ ok, name, detail });
  console.log(`${ok ? "✓" : "✗"} ${name} — ${detail}`);
};

// 0. Node ≥ 22
const major = Number(process.versions.node.split(".")[0]);
log(major >= 22, "Node.js ≥ 22", process.version);

// 1. SDK import
const require = createRequire(import.meta.url);
const sdkPkg = require("@anomaorg/anoma-app-sdk/package.json");
const sdk = await import("@anomaorg/anoma-app-sdk");
const { toHex } = await import("@anomaorg/anoma-app-sdk/primitives");
log(true, "@anomaorg/anoma-app-sdk", `v${sdkPkg.version} (exports: "." + "./primitives")`);

// 2. file:// wasm for Node — issue #88. 5줄 셰임.
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : (input?.url ?? String(input));
  if (url.startsWith("file://")) {
    const bytes = await readFile(new URL(url));
    return new Response(bytes, { headers: { "content-type": "application/wasm" } });
  }
  return nativeFetch(input, init);
};
try {
  await sdk.initSdk();
  const hash = sdk.hashBytes(new Uint8Array([1, 2, 3]));
  log(true, "initSdk() + hashBytes()", `WASM OK (${String(hash).slice(0, 16)}…)`);
} catch (error) {
  log(false, "initSdk()", String(error?.message ?? error));
}

// 3. offline keyring → 184-char Pay Address
try {
  const keyring = sdk.createUserKeyring();
  const payAddress = sdk.getPayAddressFromKeyring(keyring);
  const valid = sdk.isValidPayAddress(payAddress);
  const decoded = sdk.decodePayAddress(payAddress);
  log(
    valid && payAddress.length === 184,
    "Pay Address (offline)",
    `${payAddress.length}자 · isValidPayAddress=${valid} · decodePayAddress=${Object.keys(decoded).join("/")}`,
  );
} catch (error) {
  log(false, "Pay Address", String(error?.message ?? error));
}

// 4. dead hosts written in docs.anoma.net/build-simple-app §3
const deadHosts = ["backend.anoma.money", "indexer.anoma.money", "envio.anoma.money"];
const deadStatus = [];
for (const host of deadHosts) {
  try {
    const res = await nativeFetch(`https://dns.google/resolve?name=${host}&type=A`);
    const j = await res.json();
    deadStatus.push(`${host}=${j.Status === 3 ? "NXDOMAIN" : JSON.stringify(j.Status)}`);
  } catch {
    deadStatus.push(`${host}=DNS?`);
  }
}
log(false, "공식 문서 호스트", `${deadStatus.join(", ")} → 문서가 낡음. 아래 라이브 호스트를 쓴다`);

// 5. live backend configuration (451 in some regions, 200 in KR)
const BACKEND = "https://pay.v2.prod.heliax.app";
const INDEXER = "https://galileo.v2.prod.heliax.app";
try {
  const res = await nativeFetch(`${BACKEND}/configuration/all`);
  if (res.ok) {
    const j = await res.json();
    const chains = j.configurations.map((c) => `${c.chain}:${c.chainId}${c.testnet ? "(testnet)" : ""}`).join(" ");
    const bsc = j.configurations.find((c) => c.chainId === 56);
    const usdc = bsc?.tokens.find((t) => t.symbol === "USDC");
    log(true, "GET /configuration/all", `200 · ${j.configurations.length}체인 [${chains}] · BSC USDC decimals=${usdc?.decimals} · percentageFee=${bsc?.percentageFee}`);
  } else if (res.status === 451) {
    log(false, "GET /configuration/all", `451 region blocked — 이 네트워크에서는 차단(한국은 200). 실측 스냅샷을 쓴다`);
  } else {
    log(false, "GET /configuration/all", `${res.status} ${(await res.text()).slice(0, 80)}`);
  }
} catch (error) {
  log(false, "GET /configuration/all", String(error?.message ?? error));
}

// 6. indexer discovery key: /tags 401 → POST /add_key → /tags 200
try {
  const keyring = sdk.createUserKeyring();
  const priv = toHex(keyring.discoveryKeyPair.privateKey);
  const pub = toHex(keyring.discoveryKeyPair.publicKey);
  const tagsBefore = await nativeFetch(`${INDEXER}/tags`, { headers: { "x-discovery-key": priv } });
  log(tagsBefore.status === 401, "GET /tags (새 discovery key)", `${tagsBefore.status} ${(await tagsBefore.text()).slice(0, 60)}`);
  let addRes = await nativeFetch(`${INDEXER}/add_key`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ public_key: pub, secret_key: priv }),
  });
  if (addRes.status === 429) {
    const j = await addRes.json().catch(() => ({}));
    const wait = Number(j?.errors?.retry_after_ms ?? 500);
    await new Promise((r) => setTimeout(r, wait + 50));
    addRes = await nativeFetch(`${INDEXER}/add_key`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ public_key: pub, secret_key: priv }),
    });
  }
  log(addRes.ok, "POST /add_key", `${addRes.status} ${(await addRes.text()).slice(0, 60)}`);
  const tagsAfter = await nativeFetch(`${INDEXER}/tags`, { headers: { "x-discovery-key": priv } });
  log(tagsAfter.ok, "GET /tags (after add_key)", `${tagsAfter.status} ${(await tagsAfter.text()).slice(0, 60)}`);
} catch (error) {
  log(false, "indexer discovery", String(error?.message ?? error));
}

console.log("─".repeat(64));
console.log("⚠ 테스트넷 없음(5체인 모두 testnet:false) · 모든 전송은 실자금 · BSC 수수료 ~$0.013");
console.log("⚠ 자기 주소로 전송 불가 · 수수료는 보내는 토큰에서 추가 차감 · BSC USDC 18 decimals");
console.log("⚠ send는 dry-run 기본, --live 명시 플래그일 때만 제출");
console.log(`완료: ${rows.filter((r) => r.ok).length}/${rows.length} 통과 · ${Math.round(performance.now() - t0)} ms`);
