"use client";

import useLoad from "@/hooks/useLoad";
import {
  announcementState, getFailedEmails, getHealth, getSecurity, listAnnouncements,
} from "@/lib/system";

// Everything the System tabs show, loaded once for the page so each tab can carry a count.
export default function useSystemData() {
  return {
    health: useLoad(getHealth, "health", "Could not check the health."),
    emails: useLoad(getFailedEmails, "emails", "Could not load the failed emails."),
    announcements: useLoad(listAnnouncements, "announcements", "Could not load the announcements."),
    security: useLoad(getSecurity, "security", "Could not load sign-in problems."),
  };
}

// The tabs with counts: emails that failed, announcements live now, accounts locked out.
// A count is left out until its data has loaded.
export function systemTabs(data) {
  const live = data.announcements.data
    ?.filter((a) => announcementState(a) === "Live").length;
  return [
    {
      key: "health", label: "Health", icon: "monitoring", count: data.emails.data?.length,
    },
    {
      key: "announcements", label: "Announcements", icon: "campaign", count: live,
    },
    {
      key: "security",
      label: "Security",
      icon: "verified_user",
      count: data.security.data?.lockedAccounts.length,
    },
  ];
}
