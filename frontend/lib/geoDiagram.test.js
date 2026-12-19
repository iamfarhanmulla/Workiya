import {
  layoutDiagram, lineLabel, MAP_H, MAP_W, niceScale, PAD,
} from "./geoDiagram";

const SAVED = { latitude: 12.9421, longitude: 77.5689 };
// About 1.4 km east of the saved spot.
const MOVED = { latitude: 12.9421, longitude: 77.5689 + 0.0129, accuracyM: 9 };

const inside = (p) => p.x >= PAD.x - 0.5 && p.x <= MAP_W - PAD.x + 0.5
  && p.y >= PAD.top - 0.5 && p.y <= MAP_H - PAD.bottom + 0.5;

describe("niceScale", () => {
  it("rounds the scale bar to 1, 2 or 5 times a power of ten", () => {
    // Arrange
    const mPerPx = 3.7;
    // Act
    const scale = niceScale(mPerPx);
    // Assert
    expect(scale.metres).toBe(500);
    expect(scale.label).toBe("500 m");
    expect(scale.px).toBeCloseTo(500 / 3.7);
    expect(niceScale(20).label).toBe("2 km");
  });
});

describe("layoutDiagram", () => {
  it("draws a move to scale with both pins inside the box", () => {
    // Arrange
    const checkIns = [{ latitude: 12.9425, longitude: 77.5815 }];
    // Act
    const map = layoutDiagram({ spot: MOVED, from: SAVED, checkIns });
    // Assert
    const px = Math.hypot(map.spot.x - map.from.x, map.spot.y - map.from.y);
    expect(px * map.mPerPx).toBeGreaterThan(1390);
    expect(px * map.mPerPx).toBeLessThan(1410);
    expect([map.spot, map.from, ...map.checkIns].every(inside)).toBe(true);
    expect(map.line.text).toBe("1.4 km");
    expect(map.from.side).toBe("left");
    expect(map.spot.side).toBe("right");
  });

  it("keeps north up and the same scale both ways", () => {
    // Arrange
    const north = { latitude: SAVED.latitude + 0.001, longitude: SAVED.longitude };
    // Act
    const map = layoutDiagram({ spot: SAVED, checkIns: [north] });
    // Assert
    expect(map.checkIns[0].y).toBeLessThan(map.spot.y);
    expect(map.checkIns[0].x).toBeCloseTo(map.spot.x);
    expect((map.spot.y - map.checkIns[0].y) * map.mPerPx).toBeCloseTo(111.3, 0);
  });

  it("zooms a lone spot to a minimum span and rings its accuracy", () => {
    // Arrange
    const spot = { ...SAVED, accuracyM: 12 };
    // Act
    const map = layoutDiagram({ spot });
    // Assert
    expect(map.spot.x).toBeCloseTo(MAP_W / 2);
    expect(map.mPerPx).toBeCloseTo(120 / (MAP_W - 2 * PAD.x));
    expect(map.ring.r).toBeCloseTo(12 / map.mPerPx);
    expect(map.line).toBeNull();
    expect(map.scale.label).toBe("20 m");
  });

  it("uses the given distance on the line when the API sent one", () => {
    // Arrange
    const given = 1432;
    // Act
    const map = layoutDiagram({ spot: MOVED, from: SAVED, distance: given });
    // Assert
    expect(map.line.text).toBe("1.4 km");
  });
});

describe("lineLabel", () => {
  it("puts the label above a flat line and beside a steep one", () => {
    // Arrange
    const a = { x: 100, y: 100 };
    // Act
    const flat = lineLabel(a, { x: 300, y: 100 });
    const steep = lineLabel(a, { x: 100, y: 200 });
    // Assert
    expect(flat).toEqual({ x: 200, y: 86, anchor: "middle" });
    expect(steep.anchor).toBe("start");
    expect(steep.x).toBeGreaterThan(100);
  });
});
