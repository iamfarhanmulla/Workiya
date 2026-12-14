"use client";

import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { selectUser } from "@/store/authSlice";
import { LEVELS, currentAnnouncements, dismissAnnouncement } from "@/lib/system";

// WorKiya's announcements for the signed-in person, one banner each, until they close it.
// The Super Admin writes them and does not get them.
export default function AnnouncementBanner() {
  const user = useSelector(selectUser);
  const [items, setItems] = useState([]);
  const userKey = user && user.roleCode !== "SUPER_ADMIN" ? user.id : null;
  useEffect(() => {
    if (!userKey) return undefined;
    let active = true;
    currentAnnouncements().then((list) => active && setItems(list)).catch(() => {});
    return () => {
      active = false;
    };
  }, [userKey]);
  if (!userKey || items.length === 0) return null;
  const close = (id) => {
    setItems((list) => list.filter((a) => a.id !== id));
    // Closed on screen even when it cannot be saved (for example while viewing as an admin).
    dismissAnnouncement(id).catch(() => {});
  };
  return (
    <div className="wk-announcements">
      {items.map((a) => {
        const level = LEVELS[a.level] || LEVELS.INFO;
        return (
          <div
            key={a.id}
            className={`wk-banner wk-banner--${level.tone} wk-announcement`}
            role="status"
          >
            <span className="material-symbols-outlined" aria-hidden="true">{level.icon}</span>
            <span><b>{a.title}</b>{` · ${a.body}`}</span>
            <button
              type="button"
              className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm"
              aria-label={`Close: ${a.title}`}
              onClick={() => close(a.id)}
            >
              <span className="material-symbols-outlined" aria-hidden="true">close</span>
            </button>
          </div>
        );
      })}
    </div>
  );
}
