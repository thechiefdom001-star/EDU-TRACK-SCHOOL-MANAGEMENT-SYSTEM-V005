/* Host packaging: copying the standalone files preserves repository-relative PWA paths. */
import fs from "node:fs";
const files = [
  "index.html",
  "Code.gs",
  "manifest.json",
  "sw.js",
  "favicon.svg",
  "icon-192.png",
  "icon-512.png",
  "EduTrack.zip",
  "README.md",
  "FONT-LICENSE.txt",
];
fs.rmSync("dist", { recursive: true, force: true });
fs.mkdirSync("dist", { recursive: true });
for (const path of files) fs.copyFileSync(path, "dist/" + path);
console.log(
  "EduTrack: static production distribution ready (" +
    files.length +
    " files).",
);
