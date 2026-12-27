# AnomaPay DevKit

**Build your first AnomaPay payment on BSC, without risking real funds.**

Diagnose SDK setup errors and inspect a synthetic USDC payment before connecting a wallet. The DevKit uses `@anomaorg/anoma-app-sdk@2.0.1` to build the payload locally. It cannot submit transactions.

## 30-second demo

Open the [live demo](https://mg-mg-mg.github.io/anomapay-devkit/), or run `bun scripts/build-web.ts` after installation and open `dist/index.html`. Press **Play demo** or select a step. The page replays the [saved capture](site/data/demo.json) without contacting AnomaPay.

| Time    | What to look for                                                                                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0–8 s   | **Before** shows a missing export, a failed WASM load and a retired hostname.                                                                                 |
| 8–18 s  | **Doctor** checks the installed SDK, validates a Pay Address and shows which services responded.                                                              |
| 18–30 s | **Dry-run** turns 5 synthetic USDC into 1 for the recipient, 0 for the fee receiver and 4 in change. Toggle the fee receiver to compare 3,766 B with 2,857 B. |

## Install and start offline

Use Node.js 22 or later and Bun. From the project directory, run these commands.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run build
node lib/cli.js doctor --offline
node lib/cli.js dry-run transfer 1 --offline
node lib/cli.js explain 451
```

The offline doctor checks the SDK and local WASM, round-trips a 184-character Pay Address and validates the bundled BSC configuration. Network checks appear as skipped.

## Commands

Append the arguments below to `node lib/cli.js`. The package executable is `anomapay-doctor`.

| Arguments                                | Behavior                                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- |
| `doctor --offline`                       | Run local checks only.                                                                       |
| `doctor --no-register`                   | Check DNS, configuration, health and unauthenticated tags without sending a key.             |
| `doctor` or no arguments                 | Run live checks **and send a disposable discovery secret**. Read the disclosure below first. |
| `dry-run mint 1 --offline`               | Build a 1,904 B mint with a placeholder Permit2 signature.                                   |
| `dry-run transfer 1 --owned 5 --offline` | Build a transfer to a fresh recipient. Use `--to <payAddress>` to specify one.               |
| `explain 451`                            | Print a local explanation. See the field guide for all topics.                               |
| `--help` or `--version`                  | Print usage or version.                                                                      |

Both dry-runs accept positive decimal amounts with up to 18 fractional digits. Only `--chain bsc --token USDC` is supported. Transfer includes `--fee-receiver` by default. Use `--no-fee-receiver` to omit it. The default synthetic balance is 5 USDC.

Use `--json` for a single v1 report on stdout and `--md <new-file>` for a Markdown copy. Notices go to stderr. Dry-runs can save the sensitive body with `--out <new-file>`. Files are created with mode 0600 and never overwritten.

```sh
node lib/cli.js doctor --offline --json --md report.md
```

Check `source`, `snapshotDate`, `checks` and `exitCode` before using a report. Quantities are decimal strings in base units. Exit 0 means required checks passed, 1 means a check or file operation failed, 2 means invalid usage, and 3 means degraded connectivity or a configuration fallback. A dry-run can still write a complete body on exit 3.

## What leaves your device

Never supply wallet secrets. Both demo capture commands run the default live doctor. Use the saved capture for an offline site build.

- Doctor sends backend.anoma.money, indexer.anoma.money and envio.anoma.money to Google DNS over HTTPS, calls GET https://pay.v2.prod.heliax.app/configuration/all and calls GET /health and GET /tags on https://galileo.v2.prod.heliax.app.
- Doctor generates a disposable discovery key for diagnostics only. It sends the secret in the x-discovery-key header on both GET /tags requests and sends the public and secret keys to POST https://galileo.v2.prod.heliax.app/add_key after a 401. This key has no funds and is unrelated to your wallet.
- --no-register sends no keys. It checks /tags once without a header and skips /add_key.
- Dry-run only requests GET https://pay.v2.prod.heliax.app/configuration/all. The payload stays local.
- Offline. No network requests. Configuration comes from the bundled snapshot.
- The SDK signs synthetic data locally with a disposable key.
- Keep this file private. It contains synthetic nullifier key material and may identify the recipient.
- No wallet signature. No transaction submitted. Real funds used: 0.
- Local explanation. No network requests.

## Honest limits

In the [December 27, 2026 measurements](docs/measure/r2/README.md), the US sandbox passed 7 of 9 checks in 2,473 ms after installation. This measures diagnostic runtime only. A separate KR browser received HTTP 200 for `/configuration/all`. The indexer returned 401 → 200 → 200 for the initial lookup, registration and second lookup.

All five measured chains had testnets disabled. The synthetic mint reached `estimate-fee` and returned 422. Both transfer variants returned 400. The cause remains unconfirmed. We have no successful fee quote, completed payment, external adoption rate or end-to-end onboarding time. The CLI never requests a quote. Never submit the generated bodies.

## Field guide

Run `node lib/cli.js explain <topic>` for any topic below.

| Topic        | What to check                                                                                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `drift`      | SDK 2.0.1 lacks 18 of 37 names and all five subpaths in the April 2 documentation sample. Import `toHex` from `@anomaorg/anoma-app-sdk/primitives`.                                |
| `wasm`       | Node fetch failed on a local file URL. The DevKit reads the SDK WASM file locally during initialization and restores fetch afterward.                                              |
| `NXDOMAIN`   | The three documented hosts failed DNS resolution. The measured backend and indexer hosts appear in the disclosure above.                                                           |
| `401`        | A missing or unregistered discovery key is expected on the first tags request.                                                                                                     |
| `429`        | Registration was rate limited. Doctor waits for the reported retry delay and retries once.                                                                                         |
| `451`        | Regional access was blocked. Check the snapshot date before relying on the fallback.                                                                                               |
| `400`, `422` | Review the synthetic transfer and mint limitations above.                                                                                                                          |
| `bsc`        | Chain 56 uses 18 decimals for USDC. Self-transfers are unsupported. Fees come from the sending token in addition to the amount. A zero fee placeholder does not establish the fee. |

## Reproduce

```sh
bun run typecheck && bun run lint && bun run fmt:check
bun test
bun scripts/build-web.ts
```

The default suite skips live registration. To explicitly run it, use `ANOMAPAY_LIVE=1 bun test test/live.test.ts`. Use `bun run capture-demo` to refresh the saved JSON or `bun run build:web` to refresh it and rebuild the site in one step.

## Links

[AnomaPay](https://anomapay.app/) · [SDK](https://github.com/anoma/anoma-app-sdk) · [Issue #88](https://github.com/anoma/anoma-app-sdk/issues/88) · [Issue #89](https://github.com/anoma/anoma-app-sdk/issues/89) · [PR #90](https://github.com/anoma/anoma-app-sdk/pull/90) · [Agent guide](site/llms.txt)

Repository — https://github.com/mg-mg-mg/anomapay-devkit · Live demo — https://mg-mg-mg.github.io/anomapay-devkit/

mg_nomad / Independent · [MIT](LICENSE)
