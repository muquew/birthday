import { describe, expect, it } from "vitest";
import dipper from "./dipper.json";

const pts = dipper.stars.map((s) => ({
  name: s.name,
  mag: s.mag,
  x: (s.raHours - dipper.stars.reduce((a, b) => a + b.raHours, 0) / 7) * 15 * Math.cos((55 * Math.PI) / 180),
  y: -(s.decDeg - 55)
}));
const dist = (a: number, b: number) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);

describe("北斗七星真实坐标投影", () => {
  it("order is 天枢天璇天玑天权玉衡开阳摇光", () => {
    expect(pts.map((p) => p.name)).toEqual(["天枢", "天璇", "天玑", "天权", "玉衡", "开阳", "摇光"]);
  });
  it("bowl is a quadrilateral on the left: 天枢/天璇 outer edge, 天玑/天权 inner, 天枢 highest", () => {
    expect(pts[0].y).toBeLessThan(pts[1].y);
    expect(pts[0].y).toBe(Math.min(...pts.map((p) => p.y)));
    expect(Math.abs(pts[0].x - pts[1].x)).toBeLessThan(1); // 指极星近竖直
    expect(pts[2].y).toBeGreaterThan(pts[3].y);
    expect(dist(0, 1)).toBeGreaterThan(4.5); // 天枢-天璇 ~5.4°
    expect(dist(0, 1)).toBeLessThan(6.5);
  });
  it("handle arcs away to the lower right: 玉衡开阳摇光 progressively east and south", () => {
    expect(pts[4].x).toBeLessThan(pts[5].x);
    expect(pts[5].x).toBeLessThan(pts[6].x);
    expect(pts[6].x).toBe(Math.max(...pts.map((p) => p.x))); // 摇光最东（柄尖）
    expect(pts[0].x).toBeLessThan(pts[3].x); // 斗魁在左
    expect(pts[6].y).toBe(Math.max(...pts.map((p) => p.y))); // 摇光最南
  });
  it("span ratio matches the real asterism (~1.9:1), magnitudes sane", () => {
    const w = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    const h = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    expect(w / h).toBeGreaterThan(1.75);
    expect(w / h).toBeLessThan(2.05);
    expect(pts[3].mag).toBe(Math.max(...pts.map((p) => p.mag))); // 天权最暗
    expect(pts[4].mag).toBe(Math.min(...pts.map((p) => p.mag))); // 玉衡最亮
  });
  it("connecting lines lock the standard topology: bowl closed, handle chain, no diagonals", () => {
    // 斗魁天枢-天璇-天玑-天权-天枢闭合 + 斗杓天权-玉衡-开阳-摇光。
    // This is the ONLY line set any renderer may draw (dipper.json edges).
    expect(dipper.edges).toEqual([
      [0, 1], // 天枢-天璇（指极边）
      [1, 2], // 天璇-天玑
      [2, 3], // 天玑-天权
      [3, 0], // 天权-天枢（闭合边，缺了斗魁就不成斗）
      [3, 4], // 天权-玉衡（魁杓相接）
      [4, 5], // 玉衡-开阳
      [5, 6] //  开阳-摇光
    ]);
    const degree = pts.map(() => 0);
    for (const [a, b] of dipper.edges) { degree[a]++; degree[b]++; }
    expect(degree).toEqual([2, 2, 2, 3, 2, 2, 1]); // 天权三线交汇，摇光柄尖
    const has = (a: number, b: number) =>
      dipper.edges.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    expect(has(0, 2)).toBe(false); // 无天枢-天玑对角线
    expect(has(1, 3)).toBe(false); // 无天璇-天权对角线
    expect(has(2, 4)).toBe(false); // 斗杓只从天权接出
  });
});
