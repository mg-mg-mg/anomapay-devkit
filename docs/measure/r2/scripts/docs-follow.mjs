// Literal transcription of the imports in the official docs (docs.anoma.net, last updated 2026-04-02):
//   sdk-overview.html §Package exports, getting-started.html §WASM/Quick start,
//   build-simple-app.html §3-§12, api-clients.html.
// A developer following the docs writes exactly this import list.
import {
  initWasm, // getting-started.html §WebAssembly initialization
  createUserKeyring, // getting-started.html §1
  encodePayAddress, // getting-started.html §2
  extractUserPublicKeys, // getting-started.html §2
  isValidPayAddress, // getting-started.html §3
  decodePayAddress, // getting-started.html §3
  serializeUserKeyring, // getting-started.html §4
  deserializeUserKeyring, // getting-started.html §4
  allSupportedChains, // build-simple-app.html §3
  IndexerClient, // build-simple-app.html §6, §7 / api-clients.html
  EnvioClient, // build-simple-app.html §7 / api-clients.html
  TransferBackendClient, // build-simple-app.html §8-§11 / api-clients.html
  FeedbackClient, // api-clients.html
  parseIndexerResourceResponse, // build-simple-app.html §7
  buildAppResources, // build-simple-app.html §7
  buildTransactionLookup, // build-simple-app.html §7
  TRANSFER_LOGIC_VERIFYING_KEY, // build-simple-app.html §7 / api-clients.html
  NullifierKey, // build-simple-app.html §7
  toHex, // build-simple-app.html §6, §7
  getPermit2Data, // build-simple-app.html §8
  signPermit, // build-simple-app.html §8
  toDeadline, // build-simple-app.html §8
  ResponseError, // api-clients.html §Error handling
  getFirstErrorMessage, // api-clients.html §Error handling
} from "@anomaorg/anoma-app-sdk";

console.log("docs import OK; initWasm =", typeof initWasm);
