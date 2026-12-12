// Vite builds with base=/xingxing/, so asset URLs are /xingxing/assets/...
// Workers Assets serves files at their path under dist/, therefore the
// build output is nested into dist/xingxing/ after `vite build`.
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const nested = path.join(dist, "xingxing");
const staging = path.resolve(".dist-staging");

fs.rmSync(staging, { recursive: true, force: true });
fs.renameSync(dist, staging);
fs.mkdirSync(dist, { recursive: true });
fs.renameSync(staging, nested);
console.log("assets prepared at dist/xingxing/");
