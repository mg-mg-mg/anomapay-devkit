// DNS check for the three hostnames written in build-simple-app.html §3 (config.ts).
const hosts = ["backend.anoma.money", "indexer.anoma.money", "envio.anoma.money"];
for (const host of hosts) {
  const t0 = performance.now();
  const res = await fetch(`https://dns.google/resolve?name=${host}&type=A`);
  const json = await res.json();
  console.log(
    host,
    "| Status =",
    json.Status,
    "| Answer =",
    JSON.stringify(json.Answer ?? []),
    "| ms =",
    Math.round(performance.now() - t0),
  );
}
