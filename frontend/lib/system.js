// WorKiya's System page (SUPER_ADMIN) and the announcement banners everyone sees.
import { api } from "@/lib/apiClient";

const unwrap = (res) => res.data.data;

export const getHealth = async () => unwrap(await api.get("/system/health"));
export const getFailedEmails = async () => unwrap(await api.get("/system/failed-emails"));
export const getSecurity = async () => unwrap(await api.get("/system/security"));
export const unlockUser = (id) => api.post(`/system/users/${id}/unlock`);
export const getSessions = async () => unwrap(await api.get("/auth/sessions"));
export const revokeOtherSessions = async () => (
  await api.post("/auth/sessions/revoke-others")
).data;

export const listAnnouncements = async () => unwrap(await api.get("/system/announcements"));
export const saveAnnouncement = async (id, body) => unwrap(id
  ? await api.put(`/system/announcements/${id}`, body)
  : await api.post("/system/announcements", body));
export const deleteAnnouncement = (id) => api.delete(`/system/announcements/${id}`);
export const currentAnnouncements = async () => unwrap(await api.get("/announcements"));
export const dismissAnnouncement = (id) => api.post(`/announcements/${id}/dismiss`);

export const LEVELS = Object.freeze({
  INFO: { label: "Info", tone: "info", icon: "info" },
  WARNING: { label: "Warning", tone: "warning", icon: "warning" },
  IMPORTANT: { label: "Important", tone: "danger", icon: "campaign" },
});

export const ROLE_TARGETS = Object.freeze([
  { value: "ADMIN", label: "Company Admins" },
  { value: "MANAGER", label: "Managers" },
  { value: "EMPLOYEE", label: "Employees" },
]);

// Live / Scheduled / Ended / Paused, for the announcement list.
export function announcementState(a, now = new Date()) {
  if (!a.isActive) return "Paused";
  if (a.startsAt && new Date(a.startsAt) > now) return "Scheduled";
  if (a.endsAt && new Date(a.endsAt) <= now) return "Ended";
  return "Live";
}

// "Everyone", "Managers in Medilife, Sawant", "Company Admins and Managers in all companies".
export function audienceText(a, companies = []) {
  const roles = a.roleCodes?.length
    ? ROLE_TARGETS.filter((r) => a.roleCodes.includes(r.value)).map((r) => r.label)
    : null;
  const names = a.companyIds?.length
    ? a.companyIds.map((id) => companies.find((c) => c.Id === id)?.Name || `company ${id}`)
    : null;
  if (!roles && !names) return "Everyone";
  const who = roles ? roles.join(" and ") : "Everyone";
  return names ? `${who} in ${names.join(", ")}` : `${who} in all companies`;
}

export const HEALTH_STATE = Object.freeze({
  OK: { tone: "success", icon: "check_circle" },
  WARN: { tone: "warning", icon: "warning" },
  DOWN: { tone: "danger", icon: "error" },
});
