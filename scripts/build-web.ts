import { copyFile } from "node:fs/promises";
import { validateDemo } from "./capture-demo.ts";
import { explanations, notices } from "../src/report.ts";

const demo: Parameters<typeof validateDemo>[0] = await Bun.file("site/data/demo.json").json();
validateDemo(demo);
const json = JSON.stringify({ demo, notices, explanations }).replaceAll("<", "\\u003c");
const template = await Bun.file("site/index.html").text();
await Bun.write(
  "dist/index.html",
  template.replace("<!--CAPTURE-->", () => json),
);
for (const file of ["style.css", "demo.js", "llms.txt"]) await copyFile("site/" + file, "dist/" + file);
