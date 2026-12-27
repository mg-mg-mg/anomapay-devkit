# AnomaPay DevKit — r2 measurements and evidence (2026-12-27)

> Every measurement below is an actual execution result. Real funds, gas and paid APIs used: 0.
> Environment: a US-region sandbox (AWS Oregon, Node v22.24.0) and a browser with KR egress.

## Contents

- `scripts/docs-follow.mjs` — the import list transcribed from the official docs (docs.anoma.net, 2026-04-02 version)
- `scripts/step2-init.mjs` — calls `initSdk()` (present in 2.0.1) in Node plus an offline keyring
- `scripts/docs-hosts.mjs` — DNS (DoH) check for the three hostnames in the docs §3
- `scripts/doctor.mjs` — minimal `doctor` prototype (126 lines) — a one-command checklist
- `scripts/probe-indexer.mjs` — indexer `/tags` 401 → `/add_key` → `/tags` 200 measurement
- `scripts/build-params.mjs` — builds mint `Parameters` for `estimate-fee` offline
- `scripts/build-transfer-params.mjs` — builds transfer `Parameters` (synthetic owned resource) offline
- `scripts/build-transfer-fee0-params.mjs` — the above plus a fee receiver (quantity 0, PR #90 `build(0n)`)
- `evidence/*.log|json|txt` — run logs, measurement JSON, request bodies, cURL commands and configuration summaries

## Reproduce

Install dependencies at the project root first (`bun install --frozen-lockfile --ignore-scripts`), then:

```sh
# Before: the docs import list fails with SDK 2.0.1; initSdk fails in Node; the documented hosts do not resolve
cd docs/measure/r2/scripts && node docs-follow.mjs; node step2-init.mjs; node docs-hosts.mjs

# After: the minimal doctor prototype (US sandbox)
node doctor.mjs

# Indexer measurement (from a network where the backend is reachable)
node probe-indexer.mjs

# estimate-fee request bodies built offline
node build-params.mjs
node build-transfer-params.mjs
node build-transfer-fee0-params.mjs
```

- From the US sandbox, backend `pay.v2.prod.heliax.app` returns **451** `{"message":"service not available in your region"}`.
- From a KR-egress browser, `GET /configuration/all` returns **200** (18,939 B, 5 chains). The POST requests were sent by importing the cURL commands into the Hoppscotch web client (see `evidence/estimate-fee-transfer-fee0.curl.txt`).

## Results

| Measurement | Result |
| --- | --- |
| Docs import (37 names, 5 subpaths) | 18 of 37 names and all 5 subpaths missing from SDK 2.0.1 |
| `initSdk()` in Node 22 | Fails with `fetch failed` on a `file://` WASM URL |
| Documented hosts | `backend.anoma.money`, `indexer.anoma.money`, `envio.anoma.money` → NXDOMAIN |
| Minimal doctor (US sandbox) | 7 of 9 checks pass in 2,473 ms after installation |
| KR browser `GET /configuration/all` | HTTP 200 (5 chains, all `testnet:false`, `percentageFee:0`) |
| Indexer flow | `GET /tags` 401 → `POST /add_key` 200 (193 ms) → `GET /tags` 200 (178 ms); repeat `add_key` 429 with `retry_after_ms:475` |
| Synthetic mint `estimate-fee` | 422 (1,904 B body) |
| Synthetic transfer `estimate-fee` | 400 after 8.4 s (2,857 B body); 400 after 8.2 s with the zero-value fee receiver (3,766 B body) |

No successful fee quote or payment was verified. A 200 quote was not obtained with synthetic resources and the failure cause is unconfirmed.
