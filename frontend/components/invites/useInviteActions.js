"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";

// Invite dialog plus the Resend / Cancel invite row actions of a people list.
// list: a useRecordList result (reloaded after each change).
export default function useInviteActions(list, showToast) {
  const [inviting, setInviting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);

  function sent(message, emailSent) {
    setInviting(false);
    showToast(message, emailSent ? "success" : "warning");
    list.reload();
  }

  async function resend(row) {
    try {
      const res = await api.post(`/invites/${row.Id}/resend`);
      showToast(res.data.message, res.data.data?.emailSent === false ? "warning" : "success");
      list.reload();
    } catch (err) {
      showToast(getErrorMessage(err, "Could not resend the invite."), "error");
    }
  }

  async function confirmCancel() {
    try {
      const res = await api.delete(`/invites/${cancelTarget.Id}`);
      showToast(res.data.message, "success");
      list.reload();
    } catch (err) {
      showToast(getErrorMessage(err, "Could not cancel the invite."), "error");
    } finally {
      setCancelTarget(null);
    }
  }

  return {
    inviting,
    openInvite: () => setInviting(true),
    closeInvite: () => setInviting(false),
    sent,
    resend,
    cancelTarget,
    askCancel: setCancelTarget,
    dismissCancel: () => setCancelTarget(null),
    confirmCancel,
  };
}
