import { test, expect } from "bun:test";
import { notices, explanations } from "../src/report.ts";

test("static build embeds the saved capture, notices and guide without raw keys", async () => {
  expect(Bun.spawnSync(["bun", "scripts/build-web.ts"]).exitCode).toBe(0);
  const html = await Bun.file("dist/index.html").text();
  const json = html.match(/<script id="capture" type="application\/json">(.+?)<\/script>/)?.[1] ?? "";
  expect(JSON.parse(json)).toEqual({ demo: await Bun.file("site/data/demo.json").json(), notices, explanations });
  expect(html).not.toMatch(/secret_key|0x[\da-f]{40}|witnessData|payment completed|quote obtained successfully/i);
  for (const path of ["style.css", "llms.txt", "demo.js"]) {
    expect(html).toContain("./" + path);
    expect(await Bun.file("dist/" + path).text()).toBe(await Bun.file("site/" + path).text());
  }
  for (const link of ["issues/88", "issues/89", "pull/90", "What leaves your device", "No successful quote"])
    expect(html).toContain(link);
  const guide = await Bun.file("dist/llms.txt").text();
  for (const key of Object.keys(explanations)) expect(guide).toContain("#" + key + ")");
});
