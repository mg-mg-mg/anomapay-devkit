import type { SupportedChainConfig } from "@anomaorg/anoma-app-sdk";
import snapshot from "./snapshot/bsc-config.json" with { type: "json" };
import summary from "./snapshot/config-kr-2026-12-27.json" with { type: "json" };

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error();
  return Object.fromEntries(Object.entries(value));
}
function address(v: unknown): `0x${string}` {
  if (typeof v !== "string" || !/^0x[0-9a-f]{40}$/i.test(v)) throw Error();
  return `0x${v.slice(2)}`;
}
function hex(v: unknown, size = 64) {
  if (typeof v !== "string" || v.length !== size || !/^[0-9a-f]+$/i.test(v)) throw Error();
  return v;
}
function fee(v: unknown = 0) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw Error();
  return v;
}
export const date = summary.measuredAtKst.slice(0, 10);
export function validate(input: unknown, bundled = false) {
  const rows: unknown[] = bundled ? [snapshot] : Array.isArray(input) ? input : [];
  const chains = rows.map(record);
  if (chains.some((c) => typeof c.testnet !== "boolean" || typeof c.percentageFee !== "number")) throw Error();
  const matches = chains.filter((c) => c.chain === "bsc" && c.chainId === 56 && c.enabled === true);
  const [c] = matches;
  if (!c || matches.length !== 1 || !Array.isArray(c.tokens) || c.testnet !== false) throw Error();
  const tokens = (c.tokens as unknown[]).map(record).filter((t) => t.symbol === "USDC" && t.feeEnabled === true);
  const [t] = tokens;
  if (!t || tokens.length !== 1 || t.decimals !== 18 || typeof t.name !== "string") throw Error();
  const token = {
    network: "bsc",
    symbol: "USDC",
    name: t.name,
    feeEnabled: true,
    address: address(t.address),
    decimals: 18,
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
    tokens: [token],
  };
  const keys = {
    authorityPublicKey: hex(c.feeAuthorityPk, 66),
    discoveryPublicKey: hex(c.feeDiscoveryPk, 66),
    encryptionPublicKey: hex(c.feeEncryptionPk, 66),
    nullifierKeyCommitment: hex(c.feeNullifierKeyCommitment),
  };
  const count = bundled ? summary.chainCount : chains.length;
  const tests = bundled ? summary.chains.filter((x) => x.testnet).length : chains.filter((x) => x.testnet).length;
  const percentages = [...new Set((bundled ? summary.chains : chains).map((x) => fee(x.percentageFee)))];
  const detail =
    count +
    " chains · " +
    tests +
    " testnets · percentageFee " +
    percentages.join(", ") +
    " · BSC 56 · USDC 18 decimals";
  return { fields, keys, token, detail };
}
export async function convert({ fields, keys }: ReturnType<typeof validate>): Promise<SupportedChainConfig> {
  const { fromHex } = await import("@anomaorg/anoma-app-sdk/primitives");
  return {
    ...fields,
    feePublicKeys: {
      authorityPublicKey: fromHex(`0x${keys.authorityPublicKey}`),
      discoveryPublicKey: fromHex(`0x${keys.discoveryPublicKey}`),
      encryptionPublicKey: fromHex(`0x${keys.encryptionPublicKey}`),
      nullifierKeyCommitment: fromHex(`0x${keys.nullifierKeyCommitment}`),
    },
  };
}
