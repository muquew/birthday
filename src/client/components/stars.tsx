import { useId } from "react";

/**
 * 北斗七星 — hand-placed constellation. Star positions follow the
 * familiar dipper silhouette (天枢 → 摇光), sizes vary like magnitudes.
 */
const STARS = [
  { name: "天枢", x: 118, y: 62, r: 6.4 },
  { name: "天璇", x: 96, y: 118, r: 5.2 },
  { name: "天玑", x: 150, y: 150, r: 4.8 },
  { name: "天权", x: 205, y: 128, r: 6.8 },
  { name: "玉衡", x: 262, y: 152, r: 5.8 },
  { name: "开阳", x: 318, y: 118, r: 4.4 },
  { name: "摇光", x: 368, y: 66, r: 5.6 }
];

const DUST = [
  [40, 40], [70, 185], [180, 60], [240, 198], [330, 180], [400, 140],
  [28, 130], [150, 205], [290, 40], [410, 40], [210, 96], [60, 190]
] as const;

export function BigDipper({ litCount = 0, compact = false }: { litCount?: number; compact?: boolean }) {
  const glowId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const path = STARS.map((s, i) => `${i === 0 ? "M" : "L"}${s.x} ${s.y}`).join(" ");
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
      {DUST.map(([x, y], i) => (
        <circle key={i} className="dust" cx={x} cy={y} r={i % 3 === 0 ? 1.8 : 1.2} style={{ animationDelay: `${i * 0.45}s` }} />
      ))}
      <path className="dipper-line" d={path} />
      {STARS.map((star, i) => {
        const lit = i < Math.min(litCount, STARS.length);
        return (
          <g key={star.name} className={`dipper-star${lit ? " is-lit" : ""}`} style={{ animationDelay: `${i * 0.35}s` }}>
            <circle className="star-halo" cx={star.x} cy={star.y} r={star.r * 4.4} fill={`url(#star-glow-${glowId})`} />
            <circle className="star-core" cx={star.x} cy={star.y} r={star.r} />
            {!compact && (
              <text className="star-name" x={star.x} y={star.y + star.r + 17} textAnchor="middle">
                {star.name}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 40 40" aria-hidden>
      <path d="M7 27 L13 15 L21 19 L27 10 L34 13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
      <circle cx="7" cy="27" r="2.6" fill="currentColor" />
      <circle cx="13" cy="15" r="2" fill="currentColor" />
      <circle cx="21" cy="19" r="1.8" fill="currentColor" />
      <circle cx="27" cy="10" r="2.2" fill="currentColor" />
      <path d="M34 6 l1.4 4.2 L39.6 11.6 l-4.2 1.4 L34 17.2 l-1.4-4.2 L28.4 11.6 l4.2-1.4 Z" fill="currentColor" />
    </svg>
  );
}
