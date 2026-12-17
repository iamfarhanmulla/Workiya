import {
  DEFAULT_TYPE_ICON, TYPE_TONES, typeIcon, typeLook, typeTone,
} from "./clientTypeLook";

const TYPES = [
  { id: 1, icon: "stethoscope" }, { id: 2, icon: null }, { id: 3 }, { id: 4 }, { id: 5 }, { id: 6 },
];

describe("clientTypeLook", () => {
  it("uses the type's own icon, else the default", () => {
    // Arrange / Act
    const own = typeIcon(TYPES[0]);
    const none = typeIcon(TYPES[1]);

    // Assert
    expect(own).toBe("stethoscope");
    expect(none).toBe(DEFAULT_TYPE_ICON);
    expect(typeIcon(null)).toBe(DEFAULT_TYPE_ICON);
  });

  it("gives each type a tone by its position and wraps round", () => {
    // Arrange / Act
    const tones = TYPES.map((t) => typeTone(TYPES, t.id));

    // Assert
    expect(tones).toEqual([...TYPE_TONES, TYPE_TONES[0]]);
    expect(typeTone(TYPES, 99)).toBe(TYPE_TONES[0]);
  });

  it("returns the default look when there is no type", () => {
    // Arrange / Act
    const look = typeLook(TYPES, null);
    const second = typeLook(TYPES, TYPES[1]);

    // Assert
    expect(look).toEqual({ icon: DEFAULT_TYPE_ICON, tone: "acc" });
    expect(second).toEqual({ icon: DEFAULT_TYPE_ICON, tone: "or" });
  });
});
