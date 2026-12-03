"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";

// Sends saved invites in batches (the API answers within its time limit) until none are left,
// the daily email limit is reached, or a batch sends nothing.
async function sendUntilDone(onBatch) {
  let total = 0;
  let last = { notSent: 1, quotaLeft: 1, sent: 1 };
  /* eslint-disable no-await-in-loop -- each batch must finish before the next one */
  while (last.notSent > 0 && last.quotaLeft > 0 && last.sent > 0) {
    const res = await api.post("/invites/send-pending");
    last = res.data.data;
    total += last.sent;
    onBatch(total);
  }
  /* eslint-enable no-await-in-loop */
  return { total, ...last };
}

function resultMessage(result) {
  if (result.notSent === 0) return [`${result.total} invite(s) sent.`, "success"];
  if (result.quotaLeft === 0) {
    const message = `${result.total} sent. Today's email limit is reached; send the rest tomorrow.`;
    return [message, "warning"];
  }
  return [`${result.total} sent. The others could not be sent; try again later.`, "warning"];
}

// "N invites are not sent yet" with Send now (admins). count: rows with InviteStatus NotSent.
export default function NotSentBanner({ count, onDone, showToast }) {
  const [sending, setSending] = useState(null);
  if (count === 0) return null;

  async function sendNow() {
    setSending(0);
    try {
      const result = await sendUntilDone(setSending);
      const [message, tone] = resultMessage(result);
      showToast(message, tone);
    } catch (err) {
      showToast(getErrorMessage(err, "Could not send the invites."), "error");
    } finally {
      setSending(null);
      onDone();
    }
  }

  return (
    <div className="wk-banner wk-banner--warning" style={{ marginBottom: 16 }}>
      <span className="material-symbols-outlined" aria-hidden="true">schedule_send</span>
      <span style={{ flex: 1 }}>
        <b>{`${count} ${count === 1 ? "invite is" : "invites are"} not sent yet.`}</b>
        {" Send them when you're ready. Up to about 450 emails go out per day."}
      </span>
      <button
        type="button"
        className="wk-btn wk-btn--secondary wk-btn--sm"
        disabled={sending !== null}
        onClick={sendNow}
      >
        <span className="material-symbols-outlined" aria-hidden="true">send</span>
        {sending === null ? "Send now" : `Sending… ${sending} sent`}
      </button>
    </div>
  );
}
