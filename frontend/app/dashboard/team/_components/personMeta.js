import { getInitials } from "@/hooks/useCurrentUser";

// Display helpers for a /team person, shared by the tree and the team cards.

export function initialsOf(name) {
  const [first = "", last = ""] = name.split(" ");
  return getInitials({ firstName: first, lastName: last });
}

// "Pune · 2 areas · 1,200 doctors": HQ, role note and how much they cover, in the
// company's own words (t from useTerminology).
export function metaOf(person, t) {
  const parts = [person.branchName];
  if (person.roleCode === "ADMIN") parts.push("Company admin");
  if (person.areaCount) parts.push(`${person.areaCount} ${t("area.plural").toLowerCase()}`);
  if (person.clientCount) {
    const accounts = t("account.plural").toLowerCase();
    parts.push(`${person.clientCount.toLocaleString("en-IN")} ${accounts}`);
  }
  return parts.filter(Boolean).join(" · ");
}

// Their designation, or "Admin" for a company admin without one; null otherwise.
export function titleOf(person) {
  return person.designationName || (person.roleCode === "ADMIN" ? "Admin" : null);
}
