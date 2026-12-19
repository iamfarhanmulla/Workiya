const { toLocation, toCheckIns, toLocationKpis } = require("./clientLocationDto");

describe("clientLocationDto", () => {
  it("maps the stored changes of a location request", () => {
    // Arrange
    const row = {
      request_type: "LOCATION",
      changes: {
        kind: "MOVE",
        latitude: 19.11,
        longitude: 72.9,
        accuracyM: 8,
        from: { latitude: "19.1", longitude: "72.9" },
        address: "2 New Road",
        distanceFromSavedM: 1112,
        checks: ["NEAR_CLIENT"],
        evidence: {
          near: 2, withGps: 3, maxNearM: 40, last3Near: false,
        },
        nearestClient: { id: 8, name: "Beta", distanceM: 9 },
      },
    };

    // Act
    const location = toLocation(row);

    // Assert
    expect(location).toEqual({
      kind: "MOVE",
      latitude: 19.11,
      longitude: 72.9,
      accuracyM: 8,
      from: { latitude: 19.1, longitude: 72.9 },
      address: "2 New Road",
      distanceFromSavedM: 1112,
      checks: ["NEAR_CLIENT"],
      evidence: {
        near: 2, withGps: 3, maxNearM: 40, last3Near: false,
      },
      nearestClient: { id: 8, name: "Beta", distanceM: 9 },
    });
  });

  it("gives null for other request types and safe values for missing parts", () => {
    // Act
    const other = toLocation({ request_type: "EDIT", changes: {} });
    const bare = toLocation({ request_type: "LOCATION", changes: null });

    // Assert
    expect(other).toBeNull();
    expect(bare).toMatchObject({
      kind: null,
      from: null,
      checks: [],
      evidence: {
        near: 0, withGps: 0, maxNearM: null, last3Near: null,
      },
      nearestClient: null,
    });
  });

  it("measures each check-in from the new spot", () => {
    // Arrange
    const rows = [{
      latitude: "19.1", longitude: "72.9", at: "2026-12-18T05:00:00Z", by_name: null,
    }];

    // Act
    const withSpot = toCheckIns(rows, { latitude: 19.1, longitude: 72.9 });
    const withoutSpot = toCheckIns(rows, null);

    // Assert
    expect(withSpot).toEqual([{
      latitude: 19.1,
      longitude: 72.9,
      at: "2026-12-18T05:00:00.000Z",
      byName: null,
      distanceFromNewM: 0,
    }]);
    expect(withoutSpot[0].distanceFromNewM).toBeNull();
  });

  it("gives zero cards without a row", () => {
    // Act
    const kpis = toLocationKpis(null, null);

    // Assert
    expect(kpis).toEqual({
      waiting: 0,
      waitingByKind: { FIRST: 0, MOVE: 0 },
      needsLook: 0,
      clientsWithLocation: 0,
      clientsTotal: 0,
      farVisitsThisMonth: 0,
      farVisitMeters: null,
    });
  });
});
