import { describe, expect, it } from "vitest";
import dipper from "./dipper.json";

const pts = dipper.stars.map((s) => ({
  name: s.name,
  mag: s.mag,
  x: -(s.raHours - dipper.stars.reduce((a, b) => a + b.raHours, 0) / 7) * 15 * Math.cos((55 * Math.PI) / 180),
  y: -(s.decDeg - 55)
}));
const dist = (a: number, b: number) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);

describe("北斗七星真实坐标投影", () => {
  it("order is 天枢天璇天玑天权玉衡开阳摇光", () => {
    expect(pts.map((p) => p.name)).toEqual(["天枢", "天璇", "天玑", "天权", "玉衡", "开阳", "摇光"]);
  });
  it("bowl is a quadrilateral: 天枢/天璇 east edge, 天玑/天权 west, 天枢 highest", () => {
    expect(pts[0].y).toBeLessThan(pts[1].y);
    expect(pts[0].y).toBe(Math.min(...pts.map((p) => p.y)));
    expect(Math.abs(pts[0].x - pts[1].x)).toBeLessThan(1); // 指极星近竖直
    expect(pts[2].y).toBeGreaterThan(pts[3].y);
    expect(dist(0, 1)).toBeGreaterThan(4.5); // 天枢-天璇 ~5.4°
    expect(dist(0, 1)).toBeLessThan(6.5);
  });
  it("handle arcs away: 玉衡开阳摇光 progressively west and south", () => {
    expect(pts[4].x).toBeGreaterThan(pts[5].x);
    expect(pts[5].x).toBeGreaterThan(pts[6].x);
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
});
