import { useId } from "react";
import dipperData from "../../shared/dipper.json";

/**
 * 北斗七星 — projected from real J2000 coordinates
 * (src/shared/dipper.json), never hand-placed. Chart convention:
 * north up, east left, so the bowl （斗魁： 天枢天璇天玑天权） sits
 * right as a quadrilateral and the handle （斗杓： 玉衡开阳摇光）
 * arcs away to the lower left. Star radius follows visual magnitude
 * （天权 dimmest/smallest, 玉衡 brightest).
 */
const RA0 = dipperData.stars.reduce((sum, s) => sum + s.raHours, 0) / dipperData.stars.length;
const COS_DEC = Math.cos((55 * Math.PI) / 180);

function project(raHours: number, decDeg: number) {
  return {
    x: -(raHours - RA0) * 15 * COS_DEC,
    y: -(decDeg - 55)
  };
}

// Label side per star, chosen so names clear the connecting lines.
const LABEL_DY = [-16, 4, 24, -16, -16, -16, 24];
const LABEL_DX = [0, 22, 0, 0, 0, 0, 4];

const STARS = dipperData.stars.map((star, i) => {
  const { x, y } = project(star.raHours, star.decDeg);
  return {
    name: star.name,
    x: 220 + x * 13,
    y: 109 + y * 13,
    // Magnitude 1.77..3.31 -> radius 5..2.7
    r: 5 - (star.mag - 1.77) * 1.5,
    labelDx: LABEL_DX[i],
    labelDy: LABEL_DY[i]
  };
});
const ALCOR = (() => {
  const { x, y } = project(dipperData.alcor.raHours, dipperData.alcor.decDeg);
  return { x: 220 + x * 13, y: 109 + y * 13 };
})();

// Deterministic stardust field (seeded, same every render).
const DUST = (() => {
  let seed = 20261212;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  return Array.from({ length: 46 }, () => ({
    x: 8 + rand() * 424,
    y: 8 + rand() * 202,
    r: 0.7 + rand() * 1.5,
    delay: rand() * 4
  }));
})();

export function BigDipper({ litCount = 0, compact = false }: { litCount?: number; compact?: boolean }) {
  const glowId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const bowl = [0, 1, 2, 3, 0].map((i, k) => `${k === 0 ? "M" : "L"}${STARS[i].x} ${STARS[i].y}`).join(" ");
  const handle = [3, 4, 5, 6].map((i, k) => `${k === 0 ? "M" : "L"}${STARS[i].x} ${STARS[i].y}`).join(" ");
  return (
    <svg
      className={`dipper${compact ? " is-compact" : ""}`}
      viewBox="0 0 440 218"
      role="img"
      aria-label={litCount > 0 ? `北斗七星，今日点亮 ${Math.min(litCount, 7)} 颗` : "北斗七星"}
    >
      <defs>
        <radialGradient id={`star-glow-${glowId}`}>
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.55" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Whole chart rotated 16deg for presentation; relative star
          positions stay true to the real coordinates. */}
      <g transform="rotate(16 220 109)">
      {DUST.map((d, i) => (
        <circle key={i} className="dust" cx={d.x} cy={d.y} r={d.r} style={{ animationDelay: `${d.delay}s` }} />
      ))}
      <path className="dipper-line" d={bowl} />
      <path className="dipper-line" d={handle} />
      <circle className="alcor" cx={ALCOR.x} cy={ALCOR.y} r="2.1">
        <title>辅星（开阳伴星）</title>
      </circle>
      {STARS.map((star, i) => {
        const lit = i < Math.min(litCount, STARS.length);
        const r = star.r;
        const sparkle = `M${star.x} ${star.y - r * 2.7} L${star.x + r * 0.68} ${star.y - r * 0.68} L${star.x + r * 2.7} ${star.y} L${star.x + r * 0.68} ${star.y + r * 0.68} L${star.x} ${star.y + r * 2.7} L${star.x - r * 0.68} ${star.y + r * 0.68} L${star.x - r * 2.7} ${star.y} L${star.x - r * 0.68} ${star.y - r * 0.68} Z`;
        return (
          <g key={star.name} className={`dipper-star${lit ? " is-lit" : ""}`} style={{ animationDelay: `${i * 0.35}s` }}>
            <circle className="star-halo" cx={star.x} cy={star.y} r={r * 3.6} fill={`url(#star-glow-${glowId})`} />
            <path className="star-sparkle" d={sparkle} />
            <circle className="star-core" cx={star.x} cy={star.y} r={r * 0.52} />
            {!compact && (
              <text
                className="star-name"
                x={star.x + star.labelDx}
                y={star.y + star.labelDy}
                textAnchor="middle"
                transform={`rotate(-16 ${star.x + star.labelDx} ${star.y + star.labelDy})`}
              >
                {star.name}
              </text>
            )}
          </g>
        );
      })}
      </g>
    </svg>
  );
}

// Logo mark: same projection, fitted into the almanac leaf.
const MARK_STARS = dipperData.stars.map((star) => {
  const { x, y } = project(star.raHours, star.decDeg);
  return { x: 50 + x * 2.05, y: 50 + y * 1.9, r: 3.9 - (star.mag - 1.77) * 0.75 };
});

export function BrandMark() {
  // V + 北斗 + 星历页 (docs/design-redesign.md §7): bold V tribute to
  // 行星文化's V mark (own geometry, not the official logo), real-coordinate
  // dipper across it, almanac binding holes on top, planet orbit behind.
  const bowl = [0, 1, 2, 3, 0].map((i) => `${MARK_STARS[i].x},${MARK_STARS[i].y}`).join(" ");
  const handle = [3, 4, 5, 6].map((i) => `${MARK_STARS[i].x},${MARK_STARS[i].y}`).join(" ");
  return (
    <svg className="brand-mark" viewBox="0 0 100 100" aria-hidden>
      <rect x="4" y="4" width="92" height="92" rx="20" fill="#12294f" />
      <ellipse cx="50" cy="52" rx="42" ry="15" transform="rotate(-16 50 52)" fill="none" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="2.5" />
      <path d="M27 26 50 80 73 26" fill="none" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="32" cy="15" r="3" fill="#d9a441" />
      <circle cx="68" cy="15" r="3" fill="#d9a441" />
      <polyline points={bowl} fill="none" stroke="var(--star)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points={handle} fill="none" stroke="var(--star)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {MARK_STARS.map((star, i) => (
        <circle key={i} cx={star.x} cy={star.y} r={star.r} fill={i === 6 ? "#7db3ff" : "var(--star)"} />
      ))}
      <circle cx="87" cy="38" r="3.6" fill="#d9a441" />
    </svg>
  );
}

/** Small four-point star, shared material for empty states / dividers. */
export function Sparkle({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="sparkle-mark">
      <path d="M12 1 L14.2 9.8 L23 12 L14.2 14.2 L12 23 L9.8 14.2 L1 12 L9.8 9.8 Z" fill="currentColor" />
    </svg>
  );
}
