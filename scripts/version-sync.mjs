// package.json is the single version source; CHANGELOG must carry a
// matching "## X.Y.Z" section. `--check` fails CI when they drift.
import fs from "node:fs";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const changelog = fs.readFileSync("CHANGELOG.md", "utf8");
const heading = new RegExp(`^## ${pkg.version.replace(/\./g, "\\.")} - `, "m");
if (!heading.test(changelog)) {
  console.error(`CHANGELOG.md has no "## ${pkg.version} - <date>" section`);
  process.exit(1);
}
console.log(`version ${pkg.version} in sync with CHANGELOG.md`);
