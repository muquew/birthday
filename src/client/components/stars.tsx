import { useId } from "react";
import dipperData from "../../shared/dipper.json";

/**
 * 北斗七星 — projected from real J2000 coordinates
 * (src/shared/dipper.json), never hand-placed. Facing north as the
 * eye sees it: east right, north up, so the bowl （斗魁：
 * 天枢天璇天玑天权） sits left as a closed quadrilateral and the
 * handle （斗杓： 玉衡开阳摇光） arcs away to the lower right.
 * Connecting lines come from dipper.json edges only: ladle chain 天枢-天璇-天玑-天权-玉衡-开阳-摇光 only, no 天枢-天权,
 * no diagonals. Star radius follows visual magnitude
 * （天权 dimmest/smallest, 玉衡 brightest).
 */
const RA0 = dipperData.stars.reduce((sum, s) => sum + s.raHours, 0) / dipperData.stars.length;
const COS_DEC = Math.cos((55 * Math.PI) / 180);

function project(raHours: number, decDeg: number) {
  return {
    x: (raHours - RA0) * 15 * COS_DEC,
    y: -(decDeg - 55)
  };
}

// Label side per star, chosen so names clear the connecting lines.
const LABEL_DY = [-18, 5, 28, -18, -18, -18, 28];
const LABEL_DX = [0, -24, 0, 0, 0, 0, 0];

const STARS = dipperData.stars.map((star, i) => {
  const { x, y } = project(star.raHours, star.decDeg);
  return {
    name: star.name,
    x: 220 + x * 13,
    y: 122 + y * 13,
    // Magnitude 1.77..3.31 -> radius 5..2.7
    r: 5 - (star.mag - 1.77) * 1.5,
    labelDx: LABEL_DX[i],
    labelDy: LABEL_DY[i]
  };
});
const ALCOR = (() => {
  const { x, y } = project(dipperData.alcor.raHours, dipperData.alcor.decDeg);
  return { x: 220 + x * 13, y: 122 + y * 13 };
})();

// Deterministic stardust field (seeded, same every render).
const DUST = (() => {
  let seed = 20261212;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  return Array.from({ length: 46 }, () => ({
    x: 8 + rand() * 424,
    y: 8 + rand() * 216,
    r: 0.7 + rand() * 1.5,
    delay: rand() * 4
  }));
})();

export function BigDipper({ litCount = 0, compact = false }: { litCount?: number; compact?: boolean }) {
  const glowId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const lines = dipperData.edges.map(
    ([a, b]) => `M${STARS[a].x} ${STARS[a].y} L${STARS[b].x} ${STARS[b].y}`
  );
  return (
    <svg
      className={`dipper${compact ? " is-compact" : ""}`}
      viewBox="0 0 440 232"
      role="img"
      aria-label={litCount > 0 ? `北斗七星，今日点亮 ${Math.min(litCount, 7)} 颗` : "北斗七星"}
    >
      <defs>
        <radialGradient id={`star-glow-${glowId}`}>
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.55" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Depth layers for hero pointer parallax (CSS vars --px/--py):
          dust drifts most, the constellation least. */}
      <g className="dipper-dust">
      {DUST.map((d, i) => (
        <circle key={i} className="dust" cx={d.x} cy={d.y} r={d.r} style={{ animationDelay: `${d.delay}s` }} />
      ))}
      </g>
      <g className="dipper-main">
      {lines.map((d, i) => (
        <path
          key={d}
          className="dipper-line"
          d={d}
          pathLength={1}
          style={{ animationDelay: `${0.14 + i * 0.09}s` }}
        />
      ))}
      <circle className="alcor" cx={ALCOR.x} cy={ALCOR.y} r="2.1">
        <title>辅星（开阳伴星）</title>
      </circle>
      {STARS.map((star, i) => {
        const lit = i < Math.min(litCount, STARS.length);
        const r = star.r;
        const sparkle = `M${star.x} ${star.y - r * 2.7} L${star.x + r * 0.68} ${star.y - r * 0.68} L${star.x + r * 2.7} ${star.y} L${star.x + r * 0.68} ${star.y + r * 0.68} L${star.x} ${star.y + r * 2.7} L${star.x - r * 0.68} ${star.y + r * 0.68} L${star.x - r * 2.7} ${star.y} L${star.x - r * 0.68} ${star.y - r * 0.68} Z`;
        return (
          <g
            key={star.name}
            className={`dipper-star${lit ? " is-lit" : ""}`}
            style={
              {
                "--pop-delay": `${0.05 + i * 0.09}s`,
                // Lit stars ignite in ladle order after the draw-in,
                // one per today's birthday.
                "--ignite-delay": `${0.75 + i * 0.16}s`,
                animationDelay: `${i * 0.35}s`
              } as React.CSSProperties
            }
          >
            <circle className="star-halo" cx={star.x} cy={star.y} r={r * 3.6} fill={`url(#star-glow-${glowId})`} />
            <path className="star-sparkle" d={sparkle} />
            <circle className="star-core" cx={star.x} cy={star.y} r={r * 0.52} />
            {!compact && (
              <text
                className="star-name"
                x={star.x + star.labelDx}
                y={star.y + star.labelDy}
                textAnchor="middle"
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

// Logo mark: 星尘蜡滴 — gradient night sky,
// gold four-point star flame, sky stardust, white candle with wax drip.
// Same geometry as scripts/generate-brand-assets.mjs mark() — keep in sync.
function sparkPath(x: number, y: number, r: number) {
  return `M${x} ${y - r} L${x + r * 0.2} ${y - r * 0.2} L${x + r} ${y} L${x + r * 0.2} ${y + r * 0.2} L${x} ${y + r} L${x - r * 0.2} ${y + r * 0.2} L${x - r} ${y} L${x - r * 0.2} ${y - r * 0.2} Z`;
}

export function BrandMark() {
  const gradId = `brand-sky-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg className="brand-mark" viewBox="0 0 100 100" aria-hidden>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1a3a6e" />
          <stop offset="100%" stopColor="#0a1a36" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="96" height="96" rx="22" fill={`url(#${gradId})`} />
      <path className="brand-star brand-star-main" d={sparkPath(50, 25, 17)} fill="#e0aa3e" />
      <path className="brand-star" d={sparkPath(23, 30, 6)} fill="#7db3ff" />
      <path className="brand-star" d={sparkPath(79, 20, 5)} fill="#7db3ff" />
      <path className="brand-star" d={sparkPath(74, 48, 4)} fill="#7db3ff" />
      <path d="M50 39v5" stroke="#f7f1de" strokeWidth="4" strokeLinecap="round" />
      <path d="M39 50q0-6 6-6h10q6 0 6 6v28q0 6-6 6H45q-6 0-6-6Z" fill="#ffffff" />
      <path d="M39 52q5 7 10 0q5 7 12 0v-2q0-6-6-6H45q-6 0-6 6Z" fill="#7db3ff" />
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
