// Brand assets are generated, never hand-edited. One geometry source:
// the V + 北斗七星 + 星历页 mark (docs/design-redesign.md §7).
// Run: npm run assets:brand
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const BLUE = "#12294f";
const ACCENT = "#1d5fd1";
const GOLD = "#d9a441";
const CREAM = "#f5e9c8";

// 北斗七星 from real J2000 coordinates (src/shared/dipper.json),
// chart projection north-up/east-left, fitted into the almanac leaf.
// Same geometry as src/client/components/stars.tsx — never hand-place.
const dipper = JSON.parse(fs.readFileSync(path.join(root, "src/shared/dipper.json"), "utf8"));
const RA0 = dipper.stars.reduce((sum, s) => sum + s.raHours, 0) / dipper.stars.length;
const STARS = dipper.stars.map((star) => {
  const x = -(star.raHours - RA0) * 15 * Math.cos((55 * Math.PI) / 180);
  const y = -(star.decDeg - 55);
  return [50 + x * 2.05, 50 + y * 1.9, 3.9 - (star.mag - 1.77) * 0.75];
});

function mark({ x = 0, y = 0, size = 100 } = {}) {
  // V + 北斗 + 星历页: bold V (tribute interpretation of 行星文化's V,
  // own geometry), real-coordinate dipper, binding holes, planet orbit.
  const s = size / 100;
  const bowl = [0, 1, 2, 3, 0].map((i) => `${STARS[i][0]},${STARS[i][1]}`).join(" ");
  const handle = [3, 4, 5, 6].map((i) => `${STARS[i][0]},${STARS[i][1]}`).join(" ");
  const circles = STARS.map(([px, py, r], i) =>
    `<circle cx="${px}" cy="${py}" r="${r}" fill="${i === 6 ? "#7db3ff" : GOLD}"/>`
  ).join("");
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="4" y="4" width="92" height="92" rx="20" fill="${BLUE}"/>
    <ellipse cx="50" cy="52" rx="42" ry="15" transform="rotate(-16 50 52)" fill="none" stroke="#ffffff" stroke-opacity="0.4" stroke-width="2.5"/>
    <path d="M27 26 50 80 73 26" fill="none" stroke="#ffffff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="32" cy="15" r="3" fill="${GOLD}"/>
    <circle cx="68" cy="15" r="3" fill="${GOLD}"/>
    <polyline points="${bowl}" fill="none" stroke="${GOLD}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <polyline points="${handle}" fill="none" stroke="${GOLD}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    ${circles}
    <circle cx="87" cy="38" r="3.6" fill="${GOLD}"/>
  </g>`;
}

function dust(width, height, count = 90) {
  // Deterministic pseudo-random starfield (seeded LCG) so regeneration
  // is byte-stable and diffs stay meaningful.
  let seed = 20261212;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  return Array.from({ length: count }, () => {
    const cx = (rand() * width).toFixed(1);
    const cy = (rand() * height).toFixed(1);
    const r = (0.8 + rand() * 1.9).toFixed(2);
    const o = (0.18 + rand() * 0.62).toFixed(2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff" opacity="${o}"/>`;
  }).join("");
}

function scene(width, height, { titleSize, sloganSize, markSize, compact = false }) {
  const markX = compact ? width * 0.08 : width * 0.09;
  const markY = (height - markSize) / 2;
  const textX = markX + markSize + width * 0.045;
  const titleY = height / 2 - sloganSize * 0.35;
  const sloganY = height / 2 + sloganSize * 1.72;
  const ruleY = height / 2 + sloganSize * 0.28;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1b3a6e"/>
      <stop offset="0.55" stop-color="${BLUE}"/>
      <stop offset="1" stop-color="#0a1a36"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.82" cy="0.08" r="0.75">
      <stop offset="0" stop-color="#3d6fc4" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#3d6fc4" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#sky)"/>
  <rect width="${width}" height="${height}" fill="url(#glow)"/>
  ${dust(width, height, 150)}
  <g fill="none" stroke="#ffffff" stroke-opacity="0.16">
    <ellipse cx="${width * 0.72}" cy="${height * 0.52}" rx="${width * 0.42}" ry="${height * 0.34}" transform="rotate(-14 ${width * 0.72} ${height * 0.52})"/>
    <ellipse cx="${width * 0.72}" cy="${height * 0.52}" rx="${width * 0.33}" ry="${height * 0.26}" transform="rotate(-14 ${width * 0.72} ${height * 0.52})"/>
  </g>
  <circle cx="${width * 0.93}" cy="${height * 0.16}" r="${height * 0.022}" fill="${GOLD}"/>
  <circle cx="${width * 0.93}" cy="${height * 0.16}" r="${height * 0.042}" fill="none" stroke="${GOLD}" stroke-opacity="0.55" stroke-width="2"/>
  <g stroke="#ffffff" stroke-opacity="0.05">${Array.from({length:9},(_,i)=>`<line x1="0" y1="${height*(i+1)/10}" x2="${width}" y2="${height*(i+1)/10}"/>`).join("")}</g>
  <circle cx="${markX + markSize / 2}" cy="${height / 2}" r="${markSize * 0.62}" fill="#ffffff" opacity="0.07"/>
  ${mark({ x: markX, y: markY, size: markSize })}
  <text x="${textX}" y="${titleY}" font-family="'Noto Serif CJK SC','Songti SC',serif" font-weight="700" font-size="${titleSize}" letter-spacing="${titleSize * 0.08}" fill="#ffffff">星星生日墙</text>
  <rect x="${textX + 2}" y="${ruleY}" width="${titleSize * 1.15}" height="4" rx="2" fill="${GOLD}"/>
  <text x="${textX}" y="${sloganY}" font-family="'Noto Sans CJK SC','PingFang SC',sans-serif" font-size="${sloganSize}" letter-spacing="${sloganSize * 0.12}" fill="${CREAM}">每位星星的日子，都值得被记得</text>
</svg>`;
}

function iconSvg(size, { maskable = false } = {}) {
  const inset = maskable ? size * 0.14 : 0;
  const inner = size - inset * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${maskable ? 0 : size * 0.2}" fill="${BLUE}"/>
  ${mark({ x: inset, y: inset, size: inner })}
</svg>`;
}

async function png(svg, file) {
  const out = path.join(root, file);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
  console.log("wrote", file);
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="20" fill="${BLUE}"/>
${mark({})}
</svg>
`;
fs.writeFileSync(path.join(root, "public/favicon.svg"), favicon);
console.log("wrote public/favicon.svg");

await png(iconSvg(192), "public/icon-192.png");
await png(iconSvg(512), "public/icon-512.png");
await png(iconSvg(512, { maskable: true }), "public/icon-maskable-512.png");
await png(iconSvg(180), "public/icon-180.png");
await png(scene(1200, 630, { titleSize: 104, sloganSize: 40, markSize: 340 }), "public/og.png");
await png(scene(1200, 420, { titleSize: 92, sloganSize: 36, markSize: 270, compact: true }), "docs/assets/poster.png");
await png(scene(1280, 640, { titleSize: 108, sloganSize: 42, markSize: 350 }), "docs/assets/social-preview.png");
