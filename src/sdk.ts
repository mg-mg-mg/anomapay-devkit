import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

export const pkg = "@anomaorg/anoma-app-sdk";
export async function loadSdk() {
  const url = new URL(import.meta.resolve(pkg + "/package.json"));
  const meta: { version: string; exports: Record<string, { types?: string }> } = JSON.parse(readFileSync(url, "utf8"));
  if (!/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(meta.version)) throw Error();
  return { url, meta, sdk: await import("@anomaorg/anoma-app-sdk") };
}
export type Loaded = Awaited<ReturnType<typeof loadSdk>>;
export async function localWasm<T>(run: () => Promise<T>) {
  const native = globalThis.fetch;
  const arm = createRequire(import.meta.resolve(pkg)).resolve("@anomaorg/arm-bindings/package.json");
  const wasm = new URL("./generated/web/wasm-bindgen/index_bg.wasm", pathToFileURL(arm));
  const local = async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== wasm.href) throw Error();
    return new Response(await readFile(wasm), { headers: { "content-type": "application/wasm" } });
  };
  try {
    Object.assign(globalThis, { fetch: local });
    return await run();
  } finally {
    globalThis.fetch = native;
  }
}
export function addressCheck({ sdk }: Loaded) {
  const sender = sdk.createUserKeyring();
  const address = sdk.getPayAddressFromKeyring(sender);
  const decoded = sdk.decodePayAddress(address);
  if (
    !sdk.isValidPayAddress(address) ||
    address.length !== 184 ||
    Object.keys(decoded).length !== 4 ||
    sdk.encodePayAddress(decoded) !== address
  )
    throw Error();
  return "184 characters · valid=true · 4 fields round-tripped";
}
