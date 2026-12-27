// Build a transfer-shaped `Parameters` request body for POST /transactions/bsc/estimate-fee
// off-line using SDK 2.0.1 + the live BSC configuration (KR browser, 2026-12-27).
// A locally generated keyring owns a synthetic resource created with TransferLogic.createTransferResource
// (no on-chain balance, no funds). Nothing is submitted.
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
const { bigIntReplacer, fromHex } = await import("@anomaorg/anoma-app-sdk/primitives");
await sdk.initSdk();

const bscWire = JSON.parse(await readFile(new URL("../evidence/bsc-config.json", import.meta.url), "utf8"));
const chain = {
  ...bscWire,
  network: bscWire.chain,
  tokens: bscWire.tokens.map((t) => ({ ...t, network: bscWire.chain })),
  feePublicKeys: {
    authorityPublicKey: fromHex(`0x${bscWire.feeAuthorityPk}`),
    discoveryPublicKey: fromHex(`0x${bscWire.feeDiscoveryPk}`),
    encryptionPublicKey: fromHex(`0x${bscWire.feeEncryptionPk}`),
    nullifierKeyCommitment: fromHex(`0x${bscWire.feeNullifierKeyCommitment}`),
  },
};
const usdc = chain.tokens.find((t) => t.symbol === "USDC");
const sender = sdk.createUserKeyring();
const receiver = sdk.createUserKeyring();

const builder = await sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);

// Synthetic owned resource (owned by sender's keys), quantity 5 USDC (BSC USDC = 18 decimals).
const owned = builder.client.createTransferResource({
  forwarderAddress: chain.forwarderAddress,
  quantity: 5_000_000_000_000_000_000n,
  receiverPublicKeys: sdk.getUserPublicKeysFromKeyring(sender),
  token: usdc.address,
});
const encoded = owned.encode();
console.log("encoded keys:", Object.keys(encoded).join(","));
const appResource = {
  ...encoded,
  chainId: chain.chainId,
  network: chain.network,
  erc20TokenAddress: usdc.address,
  forwarder: chain.forwarderAddress,
};

const resolver = new sdk.ParametersDraftResolver(
  builder,
  sdk.getUserPublicKeysFromKeyring(sender),
  sender.nullifierKeyPair.nk,
  chain,
).addReceiver({
  type: "AnomaAddress",
  userPublicKeys: sdk.getUserPublicKeysFromKeyring(receiver),
  quantity: 1_000_000_000_000_000_000n, // 1 USDC
  token: usdc,
}).addReceiver({
  // Fee receiver, exactly as PR #90 examples/balance/src/transfer.ts build(0n)
  type: "AnomaAddress",
  userPublicKeys: chain.feePublicKeys,
  quantity: 0n,
  token: usdc,
});

const resolved = resolver.build([appResource]);
console.log("resolved intents:", resolved.intents.length);
const parameters = new sdk.PayloadBuilder(resolved).withAuthorization(sender.authorityKeyPair.privateKey).build();
console.log("parameters resources:", parameters.resources.length);

const format = (item) => ({
  ...item,
  resource: Object.fromEntries(
    Object.entries(item.resource).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), v]),
  ),
});
const body = {
  feeToken: usdc.address,
  transaction: {
    resources: parameters.resources.map((r) =>
      "consumed" in r ? { consumed: format(r.consumed) } : { created: format(r.created) },
    ),
  },
};
const compact = JSON.stringify(body, bigIntReplacer);
writeFileSync(new URL("../evidence/estimate-fee-transfer-fee0-body.json", import.meta.url), compact);
console.log("body bytes:", compact.length);
console.log("resource kinds:", body.transaction.resources.map((r) => Object.keys(r)[0] + ":" + r[Object.keys(r)[0]].resource.quantity).join(" "));
