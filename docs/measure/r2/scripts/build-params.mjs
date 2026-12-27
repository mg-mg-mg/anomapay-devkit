// Offline attempt to build a real `Parameters` payload for POST /transactions/bsc/estimate-fee
// using only the public SDK 2.0.1 and the config returned by GET /configuration/all (KR browser, 2026-12-27).
// No funds, no submit: this only constructs the request body.
import { readFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";

const origFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url ?? String(input);
  if (url.startsWith("file://")) {
    const bytes = await readFile(new URL(url));
    return new Response(bytes, { headers: { "content-type": "application/wasm" } });
  }
  return origFetch(input, init);
};

const sdk = await import("@anomaorg/anoma-app-sdk");
const { bigIntReplacer } = await import("@anomaorg/anoma-app-sdk/primitives");
await sdk.initSdk();

// BSC entry copied verbatim from GET https://pay.v2.prod.heliax.app/configuration/all (KR browser, 2026-12-27 12:40 KST).
const bscWire = JSON.parse(await readFile(new URL("../evidence/bsc-config.json", import.meta.url), "utf8"));
const chain = {
  ...bscWire,
  network: bscWire.chain,
  tokens: bscWire.tokens.map((t) => ({ ...t, network: bscWire.chain, feeEnabled: t.feeEnabled })),
  feePublicKeys: {
    authorityPublicKey: bscWire.feeAuthorityPk,
    discoveryPublicKey: bscWire.feeDiscoveryPk,
    encryptionPublicKey: bscWire.feeEncryptionPk,
    nullifierKeyCommitment: bscWire.feeNullifierKeyCommitment,
  },
};

const out = { attempts: [] };
const sender = sdk.createUserKeyring();
const receiver = sdk.createUserKeyring();
const usdc = chain.tokens.find((t) => t.symbol === "USDC");
console.log("usdc:", JSON.stringify({ address: usdc.address, decimals: usdc.decimals, chainId: chain.chainId }));

const builder = await sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);
console.log("TransferBuilder.init(verifyingKey): OK");

// Attempt 1 — transfer parameters with zero owned resources (what a fresh developer has).
try {
  const resolver = new sdk.ParametersDraftResolver(
    builder,
    sdk.getUserPublicKeysFromKeyring(sender),
    sender.nullifierKeyPair.nk,
    chain,
  )
    .addReceiver({
      type: "AnomaAddress",
      userPublicKeys: sdk.getUserPublicKeysFromKeyring(receiver),
      quantity: 1_000_000_000_000_000_000n, // 1 USDC (BSC USDC has 18 decimals)
      token: usdc,
    });
  const resolved = resolver.build([]);
  console.log("transfer build([]) OK:", JSON.stringify(resolved).slice(0, 200));
  out.attempts.push({ name: "transfer-with-zero-resources", ok: true });
} catch (error) {
  console.log("transfer build([]) ERROR ->", error?.name, "|", error?.message);
  out.attempts.push({ name: "transfer-with-zero-resources", ok: false, error: `${error?.name}: ${error?.message}` });
}

// Attempt 2 — mint (deposit) parameters. Mint consumes a created-by-mint resource, so no owned balance is needed.
try {
  const evmAddress = "0x000000000000000000000000000000000000dEaD";
  const mintResources = builder.client.createMintResources({
    userAddress: evmAddress,
    forwarderAddress: chain.forwarderAddress,
    token: usdc.address,
    quantity: 1_000_000_000_000_000_000n,
    keyring: sender,
  });
  console.log("createMintResources: OK", Object.keys(mintResources));
  const permit2Data = {
    deadline: String(Math.floor(Date.now() / 1000) + 1800),
    nonce: String(Date.now()),
    signature: "0x" + "00".repeat(65),
  };
  const parameters = builder.buildMintParameters(mintResources, permit2Data, evmAddress, usdc.address, sender);
  console.log("buildMintParameters: OK, resources =", parameters.resources.length);

  // snake_case conversion exactly like PR #90 examples/balance/src/api.ts toBackendParameters
  const format = (item) => ({
    ...item,
    resource: Object.fromEntries(
      Object.entries(item.resource).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), v]),
    ),
  });
  const body = {
    feeToken: usdc.address,
    transaction: {
      resources: parameters.resources.map((r) => ("consumed" in r ? { consumed: format(r.consumed) } : { created: format(r.created) })),
    },
  };
  writeFileSync(new URL("../evidence/estimate-fee-mint-body.json", import.meta.url), JSON.stringify(body, bigIntReplacer, 1));
  out.attempts.push({ name: "mint-parameters", ok: true, resources: parameters.resources.length, bodyBytes: JSON.stringify(body, bigIntReplacer).length });
  console.log("mint body bytes:", JSON.stringify(body, bigIntReplacer).length);
  console.log("first resource keys:", JSON.stringify(Object.keys(body.transaction.resources[0])));
} catch (error) {
  console.log("mint build ERROR ->", error?.name, "|", error?.message);
  out.attempts.push({ name: "mint-parameters", ok: false, error: `${error?.name}: ${error?.message}` });
}

writeFileSync(new URL("../evidence/build-params.json", import.meta.url), JSON.stringify(out, null, 1));
