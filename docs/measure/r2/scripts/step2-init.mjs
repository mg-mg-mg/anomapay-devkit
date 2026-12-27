// Step 2 after the export mismatch is discovered: use the export that actually exists in 2.0.1.
// getting-started.html says "In Node.js (e.g. tests or scripts) it works out of the box on Node.js 22+."
// build-simple-app.html and api-clients.html also point at backend.anoma.money / indexer.anoma.money / envio.anoma.money.
import * as sdk from "@anomaorg/anoma-app-sdk";

const t0 = performance.now();
let initOk = false;
try {
  await sdk.initSdk();
  initOk = true;
  console.log("initSdk: OK");
} catch (error) {
  console.log("initSdk: ERROR ->", error?.message ?? String(error));
  console.log("initSdk stack[0..2]:", String(error?.stack ?? "").split("\n").slice(0, 3).join(" | "));
}

const keyring = sdk.createUserKeyring();
const payAddress = sdk.getPayAddressFromKeyring(keyring);
console.log("keyring: payAddress length =", payAddress.length, "| isValidPayAddress =", sdk.isValidPayAddress(payAddress));
const decoded = sdk.decodePayAddress(payAddress);
console.log("decodePayAddress keys =", Object.keys(decoded).join(","));

if (initOk) {
  try {
    const h = sdk.hashBytes(new Uint8Array([1, 2, 3]));
    console.log("hashBytes OK:", String(h).slice(0, 24));
  } catch (error) {
    console.log("hashBytes ERROR ->", error?.message ?? String(error));
  }
}
console.log("elapsed_ms =", Math.round(performance.now() - t0));
