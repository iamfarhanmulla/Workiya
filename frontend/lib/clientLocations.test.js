import { askClientChange } from "@/lib/clientChanges";
import {
  accuracyPct, askLocation, checksText, DEFAULT_LOCATION_RULES, distanceM, gpsGoodEnough,
  locationKpiTiles, mapsUrl, metresText, visitCardKind, visitLocationTags,
} from "./clientLocations";

jest.mock("@/lib/clientChanges", () => ({
  ...jest.requireActual("@/lib/clientChanges"),
  askClientChange: jest.fn(async (body) => ({ request: { id: 1, ...body } })),
}));

const SAVED = { latitude: 12.9421, longitude: 77.5689 };
const visit = (extra = {}) => ({
  id: 5, accountId: 9, accountHasLocation: true, accountLocation: SAVED, ...extra,
});
const card = (extra = {}) => visitCardKind({
  activity: visit(),
  rules: DEFAULT_LOCATION_RULES,
  farM: 500,
  checkIn: null,
  canAsk: true,
  dismissed: false,
  sent: null,
  tagRequired: false,
  ...extra,
});

describe("distances and text", () => {
  it("measures metres between two points and prints them", () => {
    // Arrange
    const east = { latitude: 12.9421, longitude: 77.5689 + 0.01 };
    // Act
    const m = distanceM(SAVED, east);
    // Assert
    expect(m).toBeGreaterThan(1080);
    expect(m).toBeLessThan(1090);
    expect(metresText(80.4)).toBe("80 m");
    expect(metresText(1400)).toBe("1.4 km");
    expect(metresText(null)).toBe("");
    expect(mapsUrl(1.5, 2.5)).toBe("https://www.google.com/maps?q=1.5,2.5");
  });

  it("fills the GPS bar and gates on the accuracy limit", () => {
    // Arrange
    const limit = 50;
    // Act
    const pct = accuracyPct(12, limit);
    // Assert
    expect(pct).toBe(88);
    expect(accuracyPct(500, limit)).toBe(4);
    expect(gpsGoodEnough(50, limit)).toBe(true);
    expect(gpsGoodEnough(51, limit)).toBe(false);
    expect(gpsGoodEnough(undefined, limit)).toBe(false);
  });
});

describe("visitCardKind", () => {
  it("offers a tag for a client with no location, unless switched off or dismissed", () => {
    // Arrange
    const untagged = visit({ accountHasLocation: false, accountLocation: null });
    // Act
    const ask = card({ activity: untagged });
    // Assert
    expect(ask).toBe("TAG");
    expect(card({ activity: untagged, dismissed: true })).toBeNull();
    expect(card({
      activity: untagged,
      dismissed: true,
      rules: { ...DEFAULT_LOCATION_RULES, untaggedVisitMode: "MUST" },
    })).toBe("TAG");
    expect(card({ activity: untagged, dismissed: true, tagRequired: true })).toBe("TAG");
    expect(card({
      activity: untagged, rules: { ...DEFAULT_LOCATION_RULES, untaggedVisitMode: "NONE" },
    })).toBeNull();
    expect(card({ activity: untagged, canAsk: false })).toBeNull();
  });

  it("warns only when the check-in is farther than the far-visit distance", () => {
    // Arrange
    const far = { latitude: SAVED.latitude + 0.0126, longitude: SAVED.longitude };
    const near = { latitude: SAVED.latitude + 0.001, longitude: SAVED.longitude };
    // Act
    const kind = card({ checkIn: far });
    // Assert
    expect(kind).toBe("FAR");
    expect(card({ checkIn: near })).toBeNull();
    expect(card({ checkIn: far, dismissed: true })).toBeNull();
  });

  it("shows what is waiting or saved, and nothing without a client", () => {
    // Arrange
    const pending = visit({ pendingLocationRequest: { id: 3, kind: "MOVE" } });
    // Act
    const kind = card({ activity: pending });
    // Assert
    expect(kind).toBe("PENDING");
    expect(card({ sent: { status: "PENDING" } })).toBe("PENDING");
    expect(card({ sent: { status: "APPROVED" } })).toBe("SAVED");
    expect(card({ activity: visit({ accountId: null }) })).toBeNull();
  });
});

describe("askLocation", () => {
  it("posts a LOCATION request with the trimmed reason and address", async () => {
    // Arrange
    const position = { latitude: 1, longitude: 2, accuracyM: 9 };
    // Act
    await askLocation(visit(), position, { reason: " Moved ", address: "  " });
    // Assert
    expect(askClientChange).toHaveBeenCalledWith({
      type: "LOCATION",
      accountId: 9,
      activityId: 5,
      latitude: 1,
      longitude: 2,
      accuracyM: 9,
      reason: "Moved",
    });
  });
});

describe("checksText", () => {
  it("writes the evidence, or the warnings that need a look", () => {
    // Arrange
    const first = {
      kind: "FIRST", accuracyM: 12, checks: [], evidence: { near: 4, withGps: 4, maxNearM: 80 },
    };
    const move = {
      kind: "MOVE",
      accuracyM: 9,
      checks: [],
      distanceFromSavedM: 1400,
      evidence: { last3Near: true },
    };
    const weak = {
      kind: "FIRST",
      accuracyM: 64,
      checks: ["WEAK_GPS", "NEAR_CLIENT"],
      nearestClient: { id: 2, name: "Asha Rao", distanceM: 8 },
    };
    // Act
    const text = checksText(first);
    // Assert
    expect(text).toEqual({ ok: true, text: "4 of 4 earlier check-ins within 80 m" });
    expect(checksText(move).text).toBe("Moved 1.4 km · last 3 check-ins near the new spot");
    expect(checksText(weak)).toEqual({
      ok: false, text: "Weak GPS (±64 m) · 8 m from Asha Rao's saved location",
    });
  });
});

describe("locationKpiTiles", () => {
  it("builds the four Locations tiles", () => {
    // Arrange
    const kpis = {
      waiting: 8,
      waitingByKind: { FIRST: 6, MOVE: 2 },
      needsLook: 2,
      clientsWithLocation: 412,
      clientsTotal: 480,
      farVisitsThisMonth: 37,
      farVisitMeters: 500,
    };
    // Act
    const tiles = locationKpiTiles(kpis);
    // Assert
    expect(tiles.map((t) => t.value)).toEqual([8, 412, 37, 2]);
    expect(tiles[0].note).toBe("6 first tags · 2 moves");
    expect(tiles[1].note).toBe("86% · 68 still to tag");
    expect(tiles[2].note).toBe("Checked in more than 500 m away");
  });
});

describe("visitLocationTags", () => {
  it("tags a first tag, a move and a client with no location", () => {
    // Arrange
    const first = { locationRequest: { id: 1, kind: "FIRST", status: "PENDING" } };
    // Act
    const tags = visitLocationTags(first);
    // Assert
    expect(tags.map((t) => t.label)).toEqual(["Location tagged · waiting"]);
    expect(visitLocationTags({ locationRequest: { kind: "MOVE", status: "PENDING" } })[0].label)
      .toBe("Move asked");
    expect(visitLocationTags({ hasSavedLocation: false })[0].label).toBe("No saved location");
    expect(visitLocationTags({ hasSavedLocation: true })).toEqual([]);
  });
});
