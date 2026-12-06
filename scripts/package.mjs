/* Optional maintainer packaging only. The delivered site needs no build tools. */
import fs from "node:fs";
import {parse} from 'acorn';
import { execFileSync } from "node:child_process";
const read = (p) => fs.readFileSync(p, "utf8");
const readme = read("app/readme.txt") + "\n\nBUNDLED TYPEFACE LICENSE\n" + read("FONT-LICENSE.txt") + '\n\nBUNDLED PDF-LIB LICENSE\n' + read('assets/pdf-lib-LICENSE.md');
const style = read("app/style.css");
const font = fs.existsSync("assets/font.woff2")
  ? `@font-face{font-family:'DM Sans';font-style:normal;font-weight:100 1000;font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync("assets/font.woff2").toString("base64")}) format('woff2')}`
  : "";
const js = [
  "model",
  "mutations",
  "payroll-model",
  "art",
  "runtime",
  "dashboard",
  "records",
  "academics",
  "finance",
  "settings",
  "word-notation", "sketch-pad", "exam-tools", "exam-papers", "payroll", "employees", "table-print", "notifications",
  "boot",
]
  .map((k) => read("app/" + k + ".js"))
  .join("\n");
let html = `<!doctype html>\n<!--\n${readme.replaceAll("--", "—")}\n-->\n<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#192437"><meta name="description" content="EduTrack brings your school’s students, assessments, fees and calendar into one connected workspace."><meta name="referrer" content="no-referrer"><meta name="apple-mobile-web-app-capable" content="yes"><title>EduTrack · School workspace</title><link rel="icon" href="./favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="./icon-192.png"><link rel="manifest" href="./manifest.json"><style>${font}\n${style}</style></head><body><div id="root"><div class="loading"><span class="spin"></span><p>Opening your school workspace…</p></div></div><div id="print-root"></div><div id="toasts" class="toast-wrap" role="status" aria-live="polite"></div><noscript>Enable JavaScript to open the EduTrack school workspace.</noscript><script>\n'use strict';\n${js.replaceAll("</script", "<\\/script")}\n</script></body></html>`;
html=html.replace('</head>',()=>'<script>'+read('assets/pdf-lib.min.js').replaceAll('</script','<\\/script')+'\n</script></head>');
fs.writeFileSync("index.html", html);
// Both .gs entry points must work when pasted alone into a bound Apps Script project.
// Replace (rather than append to) the generated tail on subsequent releases.
const helperBoundary = "\n/* === Bundled model and seed helpers (generated) === */\n";
const backend = read("app/backend.gs").split(helperBoundary)[0].trimEnd() +
  helperBoundary + read("app/model.js") + "\n" + read("app/mutations.js") + '\n' + read('app/payroll-model.js');
// Apps Script's parser rejects ES2021 logical-assignment operators (including ||=).
parse(backend,{ecmaVersion:2020,sourceType:'script'});
fs.writeFileSync("Code.gs", backend);
fs.writeFileSync("app/backend.gs", backend);
fs.writeFileSync("README.md", "# EduTrack\n\n" + readme);
fs.copyFileSync("public/favicon.svg", "favicon.svg");
for (const f of ["Code.gs", "manifest.json", "sw.js"])
  fs.copyFileSync(f, "public/" + f);
const files = [
  "index.html",
  "Code.gs",
  "manifest.json",
  "sw.js",
  "favicon.svg",
  "icon-192.png",
  "icon-512.png",
  "README.md",
  "FONT-LICENSE.txt",
];
for (const f of ["icon-192.png", "icon-512.png"])
  if (fs.existsSync(f)) fs.copyFileSync(f, "public/" + f);
execFileSync("python", [
  "-c",
  `import zipfile,os\nwith zipfile.ZipFile('EduTrack.zip','w',zipfile.ZIP_DEFLATED,strict_timestamps=False) as z:\n for p in ${JSON.stringify(files)}:\n  if os.path.exists(p):z.write(p)\n`,
]);
fs.copyFileSync("EduTrack.zip", "public/EduTrack.zip");
console.log("Standalone SPA and source package assembled.");
