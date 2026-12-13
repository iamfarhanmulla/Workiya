"use client";

import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { selectUser } from "@/store/authSlice";
import { api } from "@/lib/apiClient";
import { goTo } from "@/lib/navigate";

const MINUTE_MS = 60 * 1000;
const TICK_MS = 15 * 1000;

const minutesLeft = (expiresAt, now) => Math.max(
  0,
  Math.ceil((Date.parse(expiresAt) - now) / MINUTE_MS),
);

// Ends the view and goes back to the company's page in the Super Admin's own account (a full
// page load, so nothing of the admin's view stays in memory).
export async function exitViewAs(companyId) {
  try {
    await api.post("/auth/view-as/exit");
  } finally {
    goTo(companyId ? `/dashboard/companies/${companyId}` : "/dashboard");
  }
}

// While the Super Admin views a company as its admin: who, read-only, time left and Exit.
// When the time runs out the view ends by itself.
export default function ViewAsBanner() {
  const user = useSelector(selectUser);
  const view = user?.viewAs;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!view) return undefined;
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, [view]);
  const left = view ? minutesLeft(view.expiresAt, now) : null;
  useEffect(() => {
    if (view && left === 0) exitViewAs(user.companyId);
  }, [view, left, user?.companyId]);
  if (!view) return null;
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email;
  return (
    <div className="wk-viewas" role="status">
      <span className="material-symbols-outlined" aria-hidden="true">visibility</span>
      <span>
        <b>{`Viewing ${view.companyName} as ${name} (Company Admin)`}</b>
        {` · read-only · ends in ${left} min`}
      </span>
      <button
        type="button"
        className="wk-btn wk-btn--sm wk-viewas-exit"
        onClick={() => exitViewAs(user.companyId)}
      >
        Exit
      </button>
    </div>
  );
}
