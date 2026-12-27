import { parseUnits } from "viem";
import type { Parameters, UserKeyring } from "@anomaorg/anoma-app-sdk";
import { convert } from "./config.ts";
import { configuration } from "./network.ts";
import type { Requester } from "./network.ts";
import { loadSdk, localWasm } from "./sdk.ts";
import type { Loaded } from "./sdk.ts";
import type { Report } from "./report.ts";
export class Usage extends Error {}
export function units(value: string) {
  if (!/^\d+(?:\.\d{1,18})?$/.test(value)) throw new Usage();
  const n = parseUnits(value, 18);
  if (n <= 0n || n >= 1n << 128n) throw new Usage();
  return n;
}
export function recipient({ sdk }: Loaded, sender: UserKeyring, to: string) {
  if (!sdk.isValidPayAddress(to)) throw new Usage();
  const decoded = sdk.decodePayAddress(to);
  if (sdk.encodePayAddress(decoded) === sdk.getPayAddressFromKeyring(sender)) throw new Usage();
  return decoded;
}
export function amounts(kind: "mint" | "transfer", amount: string, owned = "5") {
  const quantity = units(amount),
    balance = units(owned);
  if (kind === "transfer" && quantity > balance) throw new Usage();
  return { kind, quantity, balance };
}
export async function dryRun(
  r: Report,
  { kind, quantity, balance }: ReturnType<typeof amounts>,
  to?: string,
  feeReceiver = kind === "transfer",
  get: Requester = fetch,
) {
  const loaded = await loadSdk(),
    { sdk } = loaded;
  r.sdk = loaded.meta.version;
  const sender = sdk.createUserKeyring();
  const receiver = to === undefined ? undefined : recipient(loaded, sender, to);
  const config = await configuration(r, get);
  if (!config) return undefined;
  const { token } = config,
    chain = await convert(config);
  const builder = await localWasm(async () => {
    await sdk.initSdk();
    return sdk.TransferBuilder.init(chain.transferLogicVerifyingKey);
  });
  const common = { forwarderAddress: chain.forwarderAddress, token: token.address };
  let parameters: Parameters;
  if (kind === "mint") {
    const userAddress = "0x000000000000000000000000000000000000dEaD";
    const mint = builder.client.createMintResources({ ...common, userAddress, quantity, keyring: sender });
    parameters = builder.buildMintParameters(
      mint,
      { deadline: 1798344750, nonce: "1798342950335", signature: "0x" + "00".repeat(65) },
      userAddress,
      token.address,
      sender,
    );
  } else {
    const keys = sdk.getUserPublicKeysFromKeyring(sender);
    const resource = builder.client.createTransferResource({ ...common, quantity: balance, receiverPublicKeys: keys });
    const resolver = new sdk.ParametersDraftResolver(builder, keys, sender.nullifierKeyPair.nk, chain);
    resolver.addReceiver({
      type: "AnomaAddress",
      token,
      quantity,
      userPublicKeys: receiver ?? sdk.getUserPublicKeysFromKeyring(sdk.createUserKeyring()),
    });
    if (feeReceiver)
      resolver.addReceiver({ type: "AnomaAddress", token, quantity: 0n, userPublicKeys: chain.feePublicKeys });
    const draft = resolver.build([
      {
        ...resource.encode(),
        chainId: 56,
        network: "bsc",
        erc20TokenAddress: token.address,
        forwarder: chain.forwarderAddress,
      },
    ]);
    parameters = new sdk.PayloadBuilder(draft).withAuthorization(sender.authorityKeyPair.privateKey).build();
  }
  const consumed: string[] = [],
    created: string[] = [];
  const resources = parameters.resources.map((row) => {
    const item = "consumed" in row ? row.consumed : row.created;
    const resource = Object.fromEntries(
      Object.entries(item.resource).map(([k, v]) => [k.replace(/[A-Z]/g, (m) => "_" + m.toLowerCase()), v]),
    );
    const formatted = { ...item, resource };
    if ("consumed" in row) {
      consumed.push(String(item.resource.quantity));
      return { consumed: formatted };
    }
    created.push(String(item.resource.quantity));
    return { created: formatted };
  });
  const { bigIntReplacer } = await import("@anomaorg/anoma-app-sdk/primitives");
  // SDK declares a numeric deadline. The r2 wire fixture uses a decimal string.
  const body = JSON.stringify({ feeToken: token.address, transaction: { resources } }, (key, value: unknown) =>
    key === "deadline" ? String(value) : bigIntReplacer(key, value),
  );
  r.result = { kind, chain: "bsc", token: "USDC", feeReceiver, bytes: Buffer.byteLength(body), consumed, created };
  return body;
}
