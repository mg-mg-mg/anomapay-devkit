// Live probe of the AnomaPay indexer endpoints (public, no API key) from this sandbox (US-AWS Oregon).
// Flow exactly as PR #90 examples/balance/src/api.ts: GET /tags (x-discovery-key) -> 401 -> POST /add_key -> GET /tags 200.
import { writeFileSync } from "node:fs";
import { createUserKeyring } from "@anomaorg/anoma-app-sdk";
import { toHex } from "@anomaorg/anoma-app-sdk/primitives";

const INDEXER = "https://galileo.v2.prod.heliax.app";
const BACKEND = "https://pay.v2.prod.heliax.app";
const out = { startedAt: new Date().toISOString(), egress: null, indexer: {}, backend: {} };

async function timed(name, url, init) {
  const t0 = performance.now();
  let res, text;
  try {
    res = await fetch(url, init);
    text = await res.text();
  } catch (error) {
    const ms = Math.round(performance.now() - t0);
    const rec = { name, url, method: init?.method ?? "GET", error: String(error?.message ?? error), ms };
    console.log(JSON.stringify(rec));
    return rec;
  }
  const ms = Math.round(performance.now() - t0);
  const rec = {
    name,
    url,
    method: init?.method ?? "GET",
    status: res.status,
    ms,
    contentType: res.headers.get("content-type"),
    bodyPreview: text.slice(0, 400),
    bodyBytes: Buffer.byteLength(text),
  };
  console.log(JSON.stringify(rec));
  return { ...rec, text };
}

try {
  const ip = await (await fetch("https://ipinfo.io/json")).json();
  out.egress = { city: ip.city, region: ip.region, country: ip.country, org: ip.org };
  console.log("egress:", JSON.stringify(out.egress));
} catch (error) {
  console.log("egress lookup failed:", String(error));
}

const keyring = createUserKeyring();
const discovery = {
  publicKey: toHex(keyring.discoveryKeyPair.publicKey),
  privateKey: toHex(keyring.discoveryKeyPair.privateKey),
};
const payAddress = (await import("@anomaorg/anoma-app-sdk")).getPayAddressFromKeyring(keyring);
out.testKey = { payAddressLength: payAddress.length, discoveryPublicKeyPrefix: discovery.publicKey.slice(0, 14), discoveryPrivateKeyLength: discovery.privateKey.length };
console.log("test key:", JSON.stringify(out.testKey));

// 1. no discovery key header
out.indexer.tagsNoHeader = await timed("GET /tags (no header)", `${INDEXER}/tags`);
// 2. unknown discovery key
out.indexer.tagsUnknownKey = await timed("GET /tags (fresh key, not registered)", `${INDEXER}/tags`, {
  headers: { "x-discovery-key": discovery.privateKey },
});
// 3. register the discovery key (public + secret)
out.indexer.addKey = await timed("POST /add_key", `${INDEXER}/add_key`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ public_key: discovery.publicKey, secret_key: discovery.privateKey }),
});
// 4. retry /tags with the registered key
out.indexer.tagsAfterAddKey = await timed("GET /tags (after add_key)", `${INDEXER}/tags`, {
  headers: { "x-discovery-key": discovery.privateKey },
});
// 5. repeat add_key (docs: duplicate registrations are ignored)
out.indexer.addKeyAgain = await timed("POST /add_key (repeat)", `${INDEXER}/add_key`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ public_key: discovery.publicKey, secret_key: discovery.privateKey }),
});
// 6. indexer health/config
out.indexer.health = await timed("GET /health", `${INDEXER}/health`);
// 7. nullifying-transactions with an unused random nullifier
const randomNullifier = "0x" + Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("hex");
out.indexer.nullifyingTransactions = await timed("POST /nullifying-transactions", `${INDEXER}/nullifying-transactions`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ nullifiers: [randomNullifier] }),
});
// 8. backend configuration from this sandbox (expected 451 in US)
out.backend.configuration = await timed("GET /configuration/all", `${BACKEND}/configuration/all`);

out.finishedAt = new Date().toISOString();
const clean = JSON.parse(JSON.stringify(out, (k, v) => (k === "text" ? undefined : v)));
writeFileSync(new URL("../evidence/live-indexer.json", import.meta.url), JSON.stringify(clean, null, 1));
console.log("saved evidence/live-indexer.json");
