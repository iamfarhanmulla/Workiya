// How a client type looks in lists: its icon (set per type in Settings) and a steady tile tone
// picked by the type's position, so Doctors / Chemists / Stockists keep their colours.

export const TYPE_TONES = ["acc", "or", "bl", "ok", "gr"];
export const DEFAULT_TYPE_ICON = "storefront";

export function typeIcon(type) {
  return type?.icon || DEFAULT_TYPE_ICON;
}

export function typeTone(types, typeId) {
  const index = types.findIndex((t) => t.id === typeId);
  return TYPE_TONES[Math.max(index, 0) % TYPE_TONES.length];
}

// { icon, tone } for the chosen type; the default look when the company has no types.
export function typeLook(types, type) {
  if (!type) return { icon: DEFAULT_TYPE_ICON, tone: "acc" };
  return { icon: typeIcon(type), tone: typeTone(types, type.id) };
}
