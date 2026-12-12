// package.json is the single version source. CHANGELOG top entry,
// package-lock root version and service-worker cache version must match.
import fs from "node:fs";
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
const changelog = fs.readFileSync("CHANGELOG.md", "utf8");
const sw = fs.readFileSync("public/sw.js", "utf8");
const top = changelog.match(/^## ([0-9.]+) - /m)?.[1];
const errors = [];
if (top !== pkg.version) errors.push(`CHANGELOG top ${top} != ${pkg.version}`);
if (lock.version !== pkg.version || lock.packages[""].version !== pkg.version) errors.push("package-lock version drift");
if (!sw.includes(`xingxing-v${pkg.version}`)) errors.push("public/sw.js VERSION drift");
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`version ${pkg.version} in sync (CHANGELOG/lock/SW)`);
