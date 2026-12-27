import { setTimeout as sleep } from "node:timers/promises";
import { isIPv4 } from "node:net";
import { date, record, validate } from "./config.ts";
import { explanations } from "./report.ts";
import type { Report, Check } from "./report.ts";
import type { Loaded } from "./sdk.ts";
export type Requester = (url: string, options: RequestInit) => Promise<Response>;
async function request(get: Requester, url: string, options: RequestInit = {}) {
  const response = await get(url, { ...options, redirect: "error", signal: AbortSignal.timeout(5000) });
  const text = await response.text();
  let data: Record<string, unknown> = {};
  try {
    data = record(JSON.parse(text));
  } catch {
    /* HTTP status is still useful for non-JSON responses. */
  }
  return { status: response.status, data };
}
export async function dns(r: Report, get: Requester) {
  const start = performance.now(),
    details: string[] = [],
    http: number[] = [];
  let ok = true;
  for (const host of ["backend.anoma.money", "indexer.anoma.money", "envio.anoma.money"]) {
    try {
      const { status, data } = await request(get, "https://dns.google/resolve?name=" + host + "&type=A");
      http.push(status);
      const valid =
        status === 200 &&
        data.Status === 0 &&
        Array.isArray(data.Answer) &&
        data.Answer.some((a: unknown) => record(a).type === 1 && isIPv4(String(record(a).data)));
      if (!valid) ok = false;
      details.push(host + " " + (data.Status === 3 ? "Status 3 NXDOMAIN" : valid ? "Status 0 A" : "no A response"));
    } catch {
      ok = false;
      details.push(host + " unavailable");
    }
  }
  if (!ok) r.warnings.push(explanations.NXDOMAIN);
  r.checks.push({
    id: "dns",
    title: "Documentation hosts",
    status: ok ? "pass" : "warn",
    detail: details.join(", "),
    http,
    ms: Math.round(performance.now() - start),
  });
}
export async function configuration(r: Report, get: Requester = fetch) {
  const start = performance.now();
  const c: Check = { id: "config", title: "BSC configuration", status: "fail", detail: "Invalid configuration" };
  r.checks.push(c);
  try {
    let input: unknown;
    if (r.mode !== "offline") {
      const res = await request(get, "https://pay.v2.prod.heliax.app/configuration/all").catch(() => null);
      if (res) c.http = [res.status];
      if (res?.status === 200) input = res.data.configurations;
      else if (!res || res.status === 451) {
        c.status = "warn";
        c.detail = res ? "Region blocked" : "Connection unavailable";
        r.exitCode = 3;
      } else throw Error();
    }
    const bundled = r.mode === "offline" || c.status === "warn";
    const config = validate(input, bundled);
    r.source = bundled ? "snapshot" : "live";
    r.snapshotDate = bundled ? date : null;
    c.detail = (c.status === "warn" ? c.detail + " · KR snapshot · " : "") + config.detail;
    if (c.status !== "warn") c.status = "pass";
    return config;
  } catch {
    c.status = "fail";
    r.exitCode = 1;
    return null;
  } finally {
    c.ms = Math.round(performance.now() - start);
  }
}
const MAX_RETRY_WAIT_MS = 10_000;

export async function indexer(
  r: Report,
  loaded: Loaded | undefined,
  get: Requester,
  wait: (ms: number) => Promise<void> = sleep,
) {
  const base = "https://galileo.v2.prod.heliax.app";
  let reason = r.mode === "offline" ? "Offline" : "";
  let headers: Record<string, string> = {};
  let body = "";
  for (const [id, title, path] of [
    ["health", "GET /health", "/health"],
    ["tagsBefore", "GET /tags before", "/tags"],
    ["register", "POST /add_key", "/add_key"],
    ["tagsAfter", "GET /tags after", "/tags"],
  ] as const) {
    if (id === "register" && r.mode === "no-register") reason = "--no-register";
    if (id === "tagsBefore" && !loaded && r.mode === "live") reason = "SDK unavailable";
    const c: Check = { id, title, status: "skip", detail: reason };
    r.checks.push(c);
    if (reason) continue;
    const start = performance.now();
    try {
      if (id === "tagsBefore" && loaded && r.mode === "live") {
        const { toHex } = await import("@anomaorg/anoma-app-sdk/primitives");
        const key = loaded.sdk.createUserKeyring().discoveryKeyPair;
        const secret = toHex(key.privateKey);
        headers = { "x-discovery-key": secret };
        body = JSON.stringify({ public_key: toHex(key.publicKey), secret_key: secret });
      }
      const options =
        id === "register" ? { method: "POST", headers: { "content-type": "application/json" }, body } : { headers };
      const http: number[] = [];
      c.http = http;
      let valid = false;
      for (let i = 0; i < 2; i++) {
        const response = await request(get, base + path, options).catch(() => null);
        if (!response) {
          c.status = "warn";
          c.detail = "Indexer unavailable";
          if (!r.exitCode) r.exitCode = 3;
          break;
        }
        const { status, data } = response;
        http.push(status);
        if (id === "health") {
          valid =
            status === 200 &&
            data.status === "ok" &&
            Array.isArray(data.indexed_chains) &&
            data.indexed_chains.some((x: unknown) => record(x).chain_id === 56);
          c.detail =
            "BSC 56 indexed" +
            (typeof data.version === "string" && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(data.version)
              ? " · v" + data.version
              : "");
        } else if (id === "tagsBefore") {
          valid = status === 401;
          c.detail = r.mode === "live" ? "Expected for unregistered key" : "Expected without key";
        } else if (id === "register") {
          if (status === 429 && i === 0) {
            const ms = record(data.errors).retry_after_ms;
            if (typeof ms !== "number" || !Number.isInteger(ms) || ms < 0 || ms > MAX_RETRY_WAIT_MS) throw Error();
            r.warnings.push(explanations["429"] + " Waited " + ms + " ms.");
            await wait(ms);
            continue;
          }
          valid = status === 200 && data.status === "ok";
          c.detail = "Registered";
        } else {
          valid = status === 200 && Array.isArray(data.resources);
          c.detail = Array.isArray(data.resources) ? data.resources.length + " resources" : "";
        }
        break;
      }
      if (valid) c.status = "pass";
      else if (c.status !== "warn") throw Error();
    } catch {
      c.status = "fail";
      c.detail = "Unexpected response or key generation failed";
      r.exitCode = 1;
    }
    if (c.status !== "pass") reason = id + " did not pass";
    c.ms = Math.round(performance.now() - start);
  }
}
