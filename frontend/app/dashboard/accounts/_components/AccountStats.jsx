"use client";

import StatStrip from "@/components/StatStrip";
import { typeIcon } from "./clientTypeLook";

// Strip cells for the types; the strip has room for the first three next to the total.
const MAX_TYPE_CELLS = 3;

// Companies with client types: the total and the first types, from /accounts/type-counts.
// counts: { [clientTypeId]: total } (key "null" for clients without a type).
export function TypeStats({ types, counts, plural }) {
  const total = Object.values(counts).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const items = [
    {
      label: `All ${plural.toLowerCase()}`, value: total, icon: "contacts", tone: "acc",
    },
    ...types.slice(0, MAX_TYPE_CELLS).map((t) => ({
      label: t.plural, value: Number(counts[t.id] || 0), icon: typeIcon(t), tone: "gr",
    })),
  ];
  return <StatStrip items={items} label={`${plural} summary`} />;
}

// Companies without types. Total comes from the server; the other figures describe the page
// being shown, and say so.
export default function AccountStats({ items, total, plural }) {
  const active = items.filter((a) => a.isActive).length;
  const unassigned = items.filter((a) => !(a.assignedUsers || []).length).length;
  const cities = new Set(items.map((a) => a.city).filter(Boolean)).size;
  const page = (label, value, icon) => ({
    label, value, icon, tone: "gr", note: "on this page",
  });
  const cells = [
    { ...page(`Total ${plural}`, total, "contacts"), tone: "acc", note: "matching the filters" },
    page(`Active ${plural}`, active, "check_circle"),
    {
      ...page("Unassigned", unassigned, "person_off"),
      note: "no rep, on this page",
      ...(unassigned ? { tone: "rd", noteTone: "down" } : {}),
    },
    page("Cities covered", cities, "location_city"),
  ];
  return <StatStrip items={cells} label={`${plural} summary`} />;
}
