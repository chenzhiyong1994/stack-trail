import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const assetsDirectory = join(process.cwd(), "dist", "assets");
const files = readdirSync(assetsDirectory);
const metrics = files.map((file) => {
  const bytes = readFileSync(join(assetsDirectory, file));
  return { file, raw: bytes.length, gzip: gzipSync(bytes).length };
});
const entry = metrics.find((item) => /^index-.*\.js$/.test(item.file));
const stylesheet = metrics.find((item) => /^index-.*\.css$/.test(item.file));
const scripts = metrics.filter((item) => item.file.endsWith(".js"));
const lazyScripts = scripts.filter((item) => item !== entry);
const stylesheets = metrics.filter((item) => item.file.endsWith(".css"));
const lazyStylesheets = stylesheets.filter((item) => item !== stylesheet);
const totalScriptGzip = scripts.reduce((total, item) => total + item.gzip, 0);
const totalStyleGzip = stylesheets.reduce((total, item) => total + item.gzip, 0);
const largestLazyScript = lazyScripts.sort((a, b) => b.gzip - a.gzip)[0];
const largestLazyStylesheet = lazyStylesheets.sort((a, b) => b.gzip - a.gzip)[0];

const limits = [
  { label: "首屏 JavaScript", value: entry?.gzip ?? Infinity, maximum: 100 * 1024 },
  { label: "全部 JavaScript", value: totalScriptGzip, maximum: 140 * 1024 },
  { label: `最大按需 JavaScript${largestLazyScript ? ` (${largestLazyScript.file})` : ""}`, value: largestLazyScript?.gzip ?? 0, maximum: 15 * 1024 },
  { label: "全局 CSS", value: stylesheet?.gzip ?? Infinity, maximum: 15 * 1024 },
  { label: "全部 CSS", value: totalStyleGzip, maximum: 22 * 1024 },
  { label: `最大按需 CSS${largestLazyStylesheet ? ` (${largestLazyStylesheet.file})` : ""}`, value: largestLazyStylesheet?.gzip ?? 0, maximum: 4 * 1024 },
];
const failures = limits.filter((item) => item.value > item.maximum);

for (const item of limits) {
  console.log(`${item.label}: ${(item.value / 1024).toFixed(1)} kB gzip / ${(item.maximum / 1024).toFixed(0)} kB budget`);
}
if (failures.length) {
  throw new Error(`Bundle budget exceeded: ${failures.map((item) => item.label).join(", ")}`);
}
