"use client";

import { useState } from "react";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import {
  autoFillMonth, cancelTourChange, clearTourDay, copyLastMonth, getMyTourClients,
  getMyTourProgram, requestTourChange, saveTourDay, sendTourProgram, withdrawTourProgram,
} from "@/lib/tourPrograms";

const filledText = (n, what) => (n
  ? `${what} ${n} empty day${n === 1 ? "" : "s"}.` : "There were no empty days to fill.");

// Runs one write with busy state and a toast, then reloads the plan and the clients.
// Resolves to the write's result, or null when it failed.
function useWrites(notify, reloadAll) {
  const [busy, setBusy] = useState(false);
  const run = async (write, okText, failText) => {
    setBusy(true);
    try {
      const result = await write();
      notify(typeof okText === "function" ? okText(result) : okText, "success");
      reloadAll();
      return result || {};
    } catch (err) {
      notify(getErrorMessage(err, failText), "error");
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

const sentText = (r) => (r?.program?.status === "APPROVED"
  ? "Done. This is now your plan." : "Sent for approval.");

// Every planner write for the month shown. run(write, okText, failText).
function plannerActions(run, month) {
  return {
    saveDay: (date, body) => run(
      () => saveTourDay(date, body),
      "Day saved.",
      "Could not save the day.",
    ),
    clearDay: (date) => run(() => clearTourDay(date), "Day cleared.", "Could not clear the day."),
    copyLast: () => run(
      () => copyLastMonth(month),
      (r) => filledText(r?.filled, "Copied into"),
      "Could not copy last month.",
    ),
    autoFill: () => run(
      () => autoFillMonth(month),
      (r) => filledText(r?.filled, "Filled"),
      "Could not fill the month.",
    ),
    send: () => run(() => sendTourProgram(month), sentText, "Could not send it."),
    withdraw: () => run(
      () => withdrawTourProgram(month),
      "Taken back. You can edit it again.",
      "Could not take it back.",
    ),
    requestChange: (body) => run(
      () => requestTourChange(body),
      "Change request sent.",
      "Could not send the change request.",
    ),
    cancelChange: (id) => run(
      () => cancelTourChange(id),
      "Change request cancelled.",
      "Could not cancel the request.",
    ),
  };
}

// The signed-in person's own program for one month (null = the API's default, next month),
// their clients for the drawer, and every planner action.
export default function usePlanner(notify, enabled = true) {
  const [month, setMonth] = useState(null);
  const mine = useLoad(
    () => (enabled ? getMyTourProgram(month) : Promise.resolve(null)),
    enabled ? month || "default" : "",
    "Could not load your plan.",
  );
  const shown = mine.data?.program?.month || null;
  const clients = useLoad(
    () => (shown ? getMyTourClients(shown) : Promise.resolve(null)),
    shown || "",
    "Could not load your clients.",
  );
  const { busy, run } = useWrites(notify, () => {
    mine.reload();
    clients.reload();
  });
  return {
    ...mine,
    clients: clients.data,
    month: shown,
    setMonth,
    busy,
    ...plannerActions(run, shown),
  };
}
