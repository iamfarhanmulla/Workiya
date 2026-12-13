"use client";

import { useEffect, useState } from "react";
import { getTeam } from "@/lib/companySetup";
import { useCurrentUser } from "@/hooks/useCurrentUser";

// How many people work under the signed-in manager (GET /team returns them and their team).
function useTeamSize(enabled) {
  const [size, setSize] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    getTeam()
      .then((people) => active && setSize(Math.max(0, people.length - 1)))
      .catch(() => active && setSize(null));
    return () => {
      active = false;
    };
  }, [enabled]);
  return size;
}

export function teamNote(size) {
  if (size === null) return "Showing your team";
  return `Showing your team · ${size} ${size === 1 ? "person" : "people"}`;
}

// A manager sees only themselves and the people below them. This one-line note says why
// someone may be missing. Nothing for other roles.
export default function TeamScopeNote() {
  const isManager = useCurrentUser()?.roleCode === "MANAGER";
  const size = useTeamSize(isManager);
  if (!isManager) return null;
  return (
    <div className="wk-banner wk-banner--info" role="note" style={{ marginBottom: 14 }}>
      <span className="material-symbols-outlined" aria-hidden="true">groups</span>
      <span>{`${teamNote(size)}. People in other teams are not listed.`}</span>
    </div>
  );
}
