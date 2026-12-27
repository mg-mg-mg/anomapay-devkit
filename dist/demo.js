const byId = (id) => document.getElementById(id);
const { demo, notices, explanations } = JSON.parse(byId("capture").textContent);
const { r2, doctorLive, doctorOffline, mint, transfer, fee0 } = demo;
const bytes = (r) => r.result.bytes.toLocaleString("en-US") + " B";
byId("timing").textContent =
  `US sandbox · ${r2.usPassed}/${r2.usTotal} checks in ${r2.diagnosticMs.toLocaleString("en-US")} ms after installation. A separate KR browser received HTTP ${r2.krConfigStatus} for /configuration/all.`;
byId("indexer").textContent = "GET /tags → POST /add_key → GET /tags returned " + r2.indexerStatuses.join(" → ") + ".";
byId("sizes").textContent =
  `Mint ${bytes(mint)} · Transfer ${bytes(transfer)} without the fee receiver or ${bytes(fee0)} with it.`;
byId("estimates").textContent =
  "Synthetic mint and both transfer requests reached estimate-fee. HTTP responses were " +
  r2.estimateStatuses.join(", ") +
  ".";
for (const notice of Object.values(notices)) {
  const p = document.createElement("p");
  p.textContent = notice;
  byId("notices").append(p);
}
for (const [topic, text] of Object.entries(explanations)) {
  const item = document.createElement("details");
  item.id = topic;
  const title = document.createElement("summary");
  title.textContent = "explain " + topic;
  item.append(title, text);
  byId("topics").append(item);
}
function openTopic() {
  const target = document.querySelector("details:target");
  if (target) target.open = true;
}
window.addEventListener("hashchange", openTopic);
openTopic();

const steps = [...document.querySelectorAll(".steps button")];
const play = byId("play"),
  fee = byId("fee");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let time = 0,
  timer,
  stage;
function row(text, status) {
  const line = document.createElement("div");
  line.textContent = text;
  line.className = status;
  byId("output").append(line);
}
function show(next) {
  stage = next;
  steps.forEach((button, i) => button.setAttribute("aria-pressed", String(i === stage)));
  byId("output").replaceChildren();
  byId("option").hidden = stage !== 2;
  let command, summary;
  if (stage === 0) {
    command = "node quickstart.mjs";
    demo.before.forEach((text) => row("× " + text, "error"));
    summary = "3 setup errors · SDK exports, WASM and DNS";
  } else if (stage === 1) {
    const r = doctorLive ?? doctorOffline;
    command = "anomapay-doctor doctor" + (doctorLive ? "" : " --offline");
    for (const c of r.checks) {
      const value = [c.http?.join(" → "), c.detail].filter(Boolean).join(" · ");
      row(c.status.toUpperCase().padEnd(6) + c.title + "  " + value, c.status);
    }
    summary = doctorLive
      ? `Live capture · ${demo.capturedAt} · ${demo.diagnosticMs} ms · Config: ${r.source} · Exit ${r.exitCode}`
      : "Offline capture · Network unavailable";
  } else {
    const r = fee.checked ? fee0 : transfer;
    command = "anomapay-doctor dry-run transfer 1 --offline" + (fee.checked ? "" : " --no-fee-receiver");
    const amounts = (values) => values.map((v) => BigInt(v) / 10n ** 18n).join(" + ");
    row("BSC · USDC · " + bytes(r), "pass");
    row(amounts(r.result.consumed) + " → " + amounts(r.result.created) + " USDC\n", "pass");
    r.warnings.forEach((w) => row("! " + w, "warn"));
    summary = notices.end;
  }
  byId("command").textContent = "$ " + command;
  byId("summary").textContent = summary;
}
function update() {
  const next = time < 8 ? 0 : time < 18 ? 1 : 2;
  if (stage !== next) show(next);
  if (next === 1 && timer && !reduced.matches) {
    const cmd = "$ anomapay-doctor doctor" + (doctorLive ? "" : " --offline");
    byId("command").textContent = cmd.slice(0, 2 + Math.floor((time - 8) * 24));
  }
  byId("clock").textContent = "00:" + String(Math.floor(time)).padStart(2, "0") + " / 00:30";
  document.querySelector("progress").value = time;
  play.textContent = timer ? "Ⅱ Pause" : time === 30 ? "↻ Replay" : "▶ Play demo";
}
function stop(at) {
  clearInterval(timer);
  timer = undefined;
  time = at;
  update();
}
steps.forEach((button, i) => button.addEventListener("click", () => stop([0, 8, 18][i])));
fee.addEventListener("change", () => show(2));
play.addEventListener("click", () => {
  if (timer) return stop(time);
  if (time === 30) time = 0;
  const start = performance.now() - time * 1000;
  timer = setInterval(() => {
    time = (performance.now() - start) / 1000;
    if (time >= 30) stop(30);
    else update();
  }, 50);
  update();
});
update();
