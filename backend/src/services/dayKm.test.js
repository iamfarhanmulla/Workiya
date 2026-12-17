const {
  kmFromPoints, dayKm, shownKm, kmEdited, roundKm, withLiveKm,
} = require("./dayKm");

// About 1.11 km per 0.01 degree of latitude.
const A = { latitude: 19.0, longitude: 72.8 };
const B = { latitude: 19.01, longitude: 72.8 };
const C = { latitude: 19.02, longitude: 72.8 };

describe("dayKm", () => {
  it("adds straight lines between the points in order, rounded to 0.1 km", () => {
    // Act
    const km = kmFromPoints([A, B, C]);

    // Assert
    expect(km).toBe(2.2);
  });

  it("skips points without coordinates and returns null with none, 0 with one", () => {
    // Act / Assert
    expect(kmFromPoints([A, { latitude: null, longitude: 1 }, null, C])).toBe(2.2);
    expect(kmFromPoints([])).toBeNull();
    expect(kmFromPoints(undefined)).toBeNull();
    expect(kmFromPoints([{ latitude: "x", longitude: 1 }])).toBeNull();
    expect(kmFromPoints([A])).toBe(0);
  });

  it("goes start -> visits by check-in time -> end", () => {
    // Arrange
    const visits = [
      { at: "2026-12-17T08:00:00Z", ...C },
      { at: "2026-12-17T06:00:00Z", ...B },
    ];

    // Act
    const km = dayKm(A, visits, A);

    // Assert
    expect(km).toBe(4.4);
    expect(dayKm(null, null, null)).toBeNull();
  });

  it("shows the reported km when given and flags a change by hand", () => {
    // Act / Assert
    expect(shownKm(10, 12)).toBe(12);
    expect(shownKm(10, null)).toBe(10);
    expect(shownKm(null, undefined)).toBeNull();
    expect(kmEdited(10, 12)).toBe(true);
    expect(kmEdited(10, 10)).toBe(false);
    expect(kmEdited(10, null)).toBe(false);
    expect(kmEdited(null, 12)).toBe(false);
    expect(roundKm(1.26)).toBe(1.3);
  });

  it("fills an open day's km from its start and visits so far, not other days", () => {
    // Arrange
    const open = {
      status: "IN_PROGRESS",
      start_latitude: A.latitude,
      start_longitude: A.longitude,
      km_auto: null,
    };
    const points = [{ at: "2026-12-17T06:00:00Z", ...B }];
    const ended = { ...open, status: "SUBMITTED", km_auto: 9.9 };

    // Act
    const live = withLiveKm(open, points);
    const off = withLiveKm(open, points, false);
    const kept = withLiveKm(ended, points);

    // Assert
    expect(live.km_auto).toBe(dayKm(A, points, null));
    expect(live.km_auto).toBeGreaterThan(0);
    expect(open.km_auto).toBeNull();
    expect(off).toBe(open);
    expect(kept).toBe(ended);
    expect(withLiveKm(null, points)).toBeNull();
  });
});
