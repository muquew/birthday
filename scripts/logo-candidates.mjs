// Logo candidates sheet + dipper-lines verification image.
// Candidates ONLY — nothing here is applied to the site. Jason picks first.
// Run: node scripts/logo-candidates.mjs
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const NAVY = "#12294f";
const BLUE = "#1d5fd1";
const SKY = "#7db3ff";
const GOLD = "#d9a441";
const CREAM = "#f7f1de";
const INK = "#1c2433";

const dipper = JSON.parse(fs.readFileSync(path.join(root, "src/shared/dipper.json"), "utf8"));
const RA0 = dipper.stars.reduce((s, x) => s + x.raHours, 0) / 7;
// Facing north: east right, bowl left, handle arcs to lower right.
const RAW = dipper.stars.map((s) => ({
  name: s.name,
  x: (s.raHours - RA0) * 15 * Math.cos((55 * Math.PI) / 180),
  y: -(s.decDeg - 55),
  mag: s.mag
}));

// Fit the asterism into a box, equal aspect, returns points + edge lines SVG.
function dipperIn(cx, cy, w, { line, star, tip = star, lineW = 2, rScale = 1, lines = true } = {}) {
  const xs = RAW.map((p) => p.x), ys = RAW.map((p) => p.y);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  const k = w / spanX;
  const pts = RAW.map((p) => ({
    ...p,
    px: cx + (p.x - (Math.min(...xs) + spanX / 2)) * k,
    py: cy + (p.y - (Math.min(...ys) + spanY / 2)) * k,
    r: Math.max(1.1, (4.6 - (p.mag - 1.77) * 1.35) * rScale * (w / 64))
  }));
  const lineSvg = lines
    ? dipper.edges.map(([a, b]) =>
        `<line x1="${pts[a].px.toFixed(1)}" y1="${pts[a].py.toFixed(1)}" x2="${pts[b].px.toFixed(1)}" y2="${pts[b].py.toFixed(1)}" stroke="${line}" stroke-width="${lineW}" stroke-linecap="round"/>`
      ).join("")
    : "";
  const starSvg = pts.map((p, i) =>
    `<circle cx="${p.px.toFixed(1)}" cy="${p.py.toFixed(1)}" r="${p.r.toFixed(1)}" fill="${i === 6 ? tip : star}"/>`
  ).join("");
  return lineSvg + starSvg;
}

const sparkle = (cx, cy, r, fill) =>
  `<path d="M${cx} ${cy - r} L${cx + r * 0.22} ${cy - r * 0.22} L${cx + r} ${cy} L${cx + r * 0.22} ${cy + r * 0.22} L${cx} ${cy + r} L${cx - r * 0.22} ${cy + r * 0.22} L${cx - r} ${cy} L${cx - r * 0.22} ${cy - r * 0.22} Z" fill="${fill}"/>`;

// Each candidate: one idea, drawn in a 100x100 box.
const CANDIDATES = [
  {
    id: "A", name: "星海 V", idea: "深蓝星海 + 粗白 V，金北斗横贯。",
    svg: `<rect x="2" y="2" width="96" height="96" rx="22" fill="${NAVY}"/>
      <path d="M24 34 50 84 76 34" fill="none" stroke="#ffffff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
      ${dipperIn(50, 30, 58, { line: GOLD, star: GOLD, tip: SKY, lineW: 2.2 })}`
  },
  {
    id: "B", name: "星历页", idea: "暖纸册页 + 装订孔，折角藏 V。",
    svg: `<rect x="8" y="4" width="84" height="92" rx="8" fill="${CREAM}"/>
      <circle cx="28" cy="14" r="3.4" fill="${GOLD}"/><circle cx="50" cy="14" r="3.4" fill="${GOLD}"/><circle cx="72" cy="14" r="3.4" fill="${GOLD}"/>
      ${dipperIn(50, 46, 64, { line: BLUE, star: NAVY, tip: GOLD, lineW: 2.4, rScale: 0.78 })}
      <path d="M92 72 72 96 92 96 Z" fill="${BLUE}"/>
      <path d="M79 82 84 91 89 82" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
  },
  {
    id: "C", name: "负空间 V", idea: "蓝圆挖白 V，北斗在两臂间。",
    svg: `<circle cx="50" cy="50" r="47" fill="${BLUE}"/>
      <path d="M26 26 50 78 74 26 L62 26 50 54 38 26 Z" fill="#ffffff"/>
      ${dipperIn(50, 34, 44, { line: GOLD, star: GOLD, tip: "#ffffff", lineW: 2 })}`
  },
  {
    id: "D", name: "极简北斗", idea: "只有北斗，摇光一点应援蓝。",
    svg: `<rect x="2" y="2" width="96" height="96" rx="22" fill="${NAVY}"/>
      ${dipperIn(50, 50, 72, { line: GOLD, star: "#ffffff", tip: SKY, lineW: 2.6, rScale: 0.8 })}`
  },
  {
    id: "E", name: "V 双带", idea: "白底双带 V + 四芒星。",
    svg: `<rect x="2" y="2" width="96" height="96" rx="22" fill="#ffffff"/>
      <path d="M22 22 50 82 58 82 34 22 Z" fill="${NAVY}"/>
      <path d="M78 22 50 82 42 82 66 22 Z" fill="${GOLD}"/>
      ${sparkle(50, 16, 8, BLUE)}`
  },
  {
    id: "F", name: "行星轨道", idea: "右臂是行星轨道，金行星停靠。",
    svg: `<rect x="2" y="2" width="96" height="96" rx="22" fill="${NAVY}"/>
      <path d="M26 26 50 80" stroke="#ffffff" stroke-width="9" stroke-linecap="round"/>
      <ellipse cx="58" cy="52" rx="34" ry="13" transform="rotate(-38 58 52)" fill="none" stroke="${SKY}" stroke-width="3.4"/>
      <circle cx="82" cy="30" r="6" fill="${GOLD}"/>
      ${sparkle(30, 70, 6, GOLD)}`
  },
  {
    id: "G", name: "斗柄成 V", idea: "淡 V 打底，北斗压在上面。",
    svg: `<rect x="2" y="2" width="96" height="96" rx="22" fill="${NAVY}"/>
      <path d="M20 30 46 84 74 30" fill="none" stroke="#ffffff" stroke-opacity="0.32" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
      ${dipperIn(56, 42, 66, { line: GOLD, star: GOLD, tip: SKY, lineW: 2.4 })}`
  },
  {
    id: "H", name: "年册书脊", idea: "书脊 + 暖纸页，V 与北斗叠印。",
    svg: `<rect x="10" y="6" width="80" height="88" rx="7" fill="${CREAM}"/>
      <rect x="10" y="6" width="12" height="88" rx="6" fill="${NAVY}"/>
      <path d="M36 30 58 76 80 30" fill="none" stroke="${BLUE}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
      ${dipperIn(58, 34, 48, { line: GOLD, star: GOLD, tip: BLUE, lineW: 2 })}`
  }
];

function sheet() {
  const W = 1560, rowH = 292, headH = 150;
  const H = headH + CANDIDATES.length * rowH + 40;
  const rows = CANDIDATES.map((c, i) => {
    const y = headH + i * rowH;
    const cell = (x, size, bg) =>
      `<rect x="${x - 14}" y="${y + 108 - size / 2}" width="${size + 28}" height="${size + 28}" rx="14" fill="${bg}"/>
       <g transform="translate(${x} ${y + 122 - size / 2}) scale(${size / 100})">${c.svg}</g>`;
    return `
    <text x="48" y="${y + 62}" font-size="40" font-weight="bold" fill="${INK}">${c.id} · ${c.name}</text>
    <text x="48" y="${y + 102}" font-size="25" fill="#5a6474">${c.idea}</text>
    ${cell(560, 216, "#eef1f6")}
    ${cell(880, 96, "#eef1f6")}
    ${cell(1060, 48, "#ffffff")}
    ${cell(1180, 32, "#ffffff")}
    ${cell(1280, 16, "#ffffff")}
    ${cell(1380, 48, NAVY)}
    <text x="880" y="${y + 252}" font-size="20" fill="#8a93a3" text-anchor="middle">96px</text>
    <text x="1084" y="${y + 252}" font-size="20" fill="#8a93a3" text-anchor="middle">48</text>
    <text x="1196" y="${y + 252}" font-size="20" fill="#8a93a3" text-anchor="middle">32</text>
    <text x="1288" y="${y + 252}" font-size="20" fill="#8a93a3" text-anchor="middle">16</text>
    <text x="1404" y="${y + 252}" font-size="20" fill="#8a93a3" text-anchor="middle">48 深底</text>
    <line x1="48" y1="${y + rowH - 18}" x2="${W - 48}" y2="${y + rowH - 18}" stroke="#e3e7ee"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Noto Serif CJK SC, sans-serif">
  <rect width="${W}" height="${H}" fill="#ffffff"/>
  <text x="48" y="72" font-size="46" font-weight="bold" fill="${INK}">星星生日墙 · Logo 候选（未应用，等选定）</text>
  <text x="48" y="116" font-size="26" fill="#5a6474">每行：大图 / 96 / 48 / 32 / 16 实际像素 / 深底 48。北斗连线均为斗魁闭合 + 斗杓，无对角线。</text>
  ${rows}</svg>`;
}

// Enlarged dipper verification: labels, closure edge highlighted, bowl zoom.
function verify() {
  const W = 1500, H = 820;
  const xs = RAW.map((p) => p.x), ys = RAW.map((p) => p.y);
  const k = 34, cx = 700, cy = 400;
  const pts = RAW.map((p) => ({
    ...p,
    px: cx + (p.x - (Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) / 2)) * k,
    py: cy + (p.y - (Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) / 2)) * k,
    r: 17 - (p.mag - 1.77) * 5
  }));
  const labelPos = [[0, -34], [-52, 8], [0, 52], [6, -36], [0, -38], [0, -38], [10, 54]];
  const edges = dipper.edges.map(([a, b]) => {
    const closure = a === 3 && b === 0;
    return `<line x1="${pts[a].px}" y1="${pts[a].py}" x2="${pts[b].px}" y2="${pts[b].py}" stroke="${closure ? "#ff5d5d" : GOLD}" stroke-width="${closure ? 7 : 5}" stroke-linecap="round"/>`;
  }).join("");
  const stars = pts.map((p, i) => `
    <circle cx="${p.px}" cy="${p.py}" r="${p.r}" fill="${i === 6 ? SKY : "#ffffff"}"/>
    <text x="${p.px + labelPos[i][0]}" y="${p.py + labelPos[i][1]}" font-size="34" fill="#ffffff" text-anchor="middle">${p.name}</text>`).join("");
  // Bowl zoom inset (2.2x) bottom-left, same geometry, closure edge red.
  const zx = 120, zy = 505, zk = 32;
  const zpts = pts.slice(0, 4).map((p) => ({
    px: zx + (p.x - Math.min(...xs)) * zk,
    py: zy + (p.y - Math.min(...ys)) * zk
  }));
  const zEdges = dipper.edges.slice(0, 4).map(([a, b]) =>
    `<line x1="${zpts[a].px}" y1="${zpts[a].py}" x2="${zpts[b].px}" y2="${zpts[b].py}" stroke="${a === 3 ? "#ff5d5d" : GOLD}" stroke-width="6" stroke-linecap="round"/>`
  ).join("");
  const zStars = zpts.map((p, i) =>
    `<circle cx="${p.px}" cy="${p.py}" r="13" fill="#ffffff"/><text x="${p.px}" y="${p.py - 24}" font-size="26" fill="#ffffff" text-anchor="middle">${RAW[i].name}</text>`
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Noto Serif CJK SC, sans-serif">
  <rect width="${W}" height="${H}" fill="${NAVY}"/>
  <text x="60" y="76" font-size="42" font-weight="bold" fill="#ffffff">北斗七星连线验证（放大）</text>
  <text x="60" y="124" font-size="27" fill="${SKY}">斗魁 天枢-天璇-天玑-天权-天枢 闭合（红线为闭合边 天权-天枢） · 斗杓 天权-玉衡-开阳-摇光 · 无对角线</text>
  ${edges}${stars}
  <rect x="40" y="440" width="520" height="340" rx="18" fill="none" stroke="${SKY}" stroke-opacity="0.5" stroke-width="2"/>
  <text x="300" y="482" font-size="25" fill="${SKY}">斗魁放大：四边形闭合</text>
  ${zEdges}${zStars}
  </svg>`;
}

for (const [file, svg] of [
  ["docs/assets/mocks/logo-candidates-v2.png", sheet()],
  ["docs/assets/mocks/dipper-lines-verify.png", verify()]
]) {
  const out = path.join(root, file);
  await sharp(Buffer.from(svg)).png().toFile(out);
  console.log(out);
}
