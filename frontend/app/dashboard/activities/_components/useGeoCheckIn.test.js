import { act, renderHook } from "@testing-library/react";
import useGeoCheckIn, { MAX_ACCURACY_M, toAccuracyM } from "./useGeoCheckIn";

function mockPosition(coords) {
  Object.defineProperty(global.navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: jest.fn((ok) => ok({ coords })) },
  });
}

describe("toAccuracyM", () => {
  it("rounds to whole metres, caps very large values and keeps unknown as null", () => {
    // Act / Assert
    expect(toAccuracyM(12.4)).toBe(12);
    expect(toAccuracyM(3500000)).toBe(MAX_ACCURACY_M);
    expect(toAccuracyM(undefined)).toBeNull();
    expect(toAccuracyM(NaN)).toBeNull();
  });
});

describe("useGeoCheckIn", () => {
  it("sends an IP-based desktop location with its accuracy capped", () => {
    // Arrange
    mockPosition({ latitude: 19.2, longitude: 72.9, accuracy: 250000 });
    const { result } = renderHook(() => useGeoCheckIn());

    // Act
    act(() => result.current.locate());

    // Assert
    expect(result.current.checkIn).toMatchObject({
      latitude: 19.2, longitude: 72.9, accuracyM: MAX_ACCURACY_M,
    });
    expect(result.current.error).toBe("");
  });
});
