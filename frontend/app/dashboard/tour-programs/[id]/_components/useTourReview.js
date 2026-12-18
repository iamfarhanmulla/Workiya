"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useLoad from "@/hooks/useLoad";
import { getErrorMessage } from "@/lib/apiClient";
import {
  addTourComment, deleteTourComment, getTourProgram, reviewTourProgram,
} from "@/lib/tourPrograms";

export const reviewHref = (id) => `/dashboard/tour-programs/${id}`;

// Runs one write with busy state; done(result) when it worked. Resolves true / false.
function useRun(notify) {
  const [busy, setBusy] = useState(false);
  const run = async (write, done, failText) => {
    setBusy(true);
    try {
      done(await write());
      return true;
    } catch (err) {
      notify(getErrorMessage(err, failText), "error");
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

// One program with the reviewer's actions. scope: useDayCompany(). Writes resolve to true
// when they worked (a toast says what happened either way).
export default function useTourReview(id, scope, notify) {
  const router = useRouter();
  const { companyId, ready } = scope;
  const load = useLoad(
    () => (ready ? getTourProgram(id, companyId) : Promise.resolve(null)),
    ready ? `${id}:${companyId || "own"}` : "",
    "Could not load this plan.",
  );
  const { busy, run } = useRun(notify);
  const nextId = load.data?.nav?.nextId;
  const decide = (decision, note) => run(
    () => reviewTourProgram(id, note ? { decision, note } : { decision }, companyId),
    () => {
      const approved = decision === "APPROVE";
      notify(approved ? "Plan approved." : "Plan sent back.", "success");
      if (approved && nextId) router.push(reviewHref(nextId));
      else load.reload();
    },
    "Could not save the review.",
  );
  const addComment = (date, body) => run(
    () => addTourComment(id, { date, body }, companyId),
    () => {
      notify("Comment added.", "success");
      load.reload();
    },
    "Could not add the comment.",
  );
  const deleteComment = (comment) => run(
    () => deleteTourComment(comment.id, companyId),
    () => {
      notify("Comment deleted.", "success");
      load.reload();
    },
    "Could not delete the comment.",
  );
  return {
    ...load, busy, decide, addComment, deleteComment,
  };
}
