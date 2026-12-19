"use client";

import { useEffect, useState } from "react";
import { checkDuplicates } from "@/lib/clientChanges";
import { worthChecking } from "./askForm";

export const DUP_DELAY_MS = 400;

// Asks the server for possible duplicates while the person types (after a pause). input: from
// askForm.dupInput; enabled: the company's duplicate check is on. Returns { candidates,
// checked (a check ran for the current input), dismissed, dismiss() }. Failures stay quiet.
export default function useDuplicateCheck(input, enabled = true) {
  const key = JSON.stringify(input);
  const [result, setResult] = useState({ key: null, candidates: [] });
  const [dismissedKey, setDismissedKey] = useState(null);
  const worth = enabled && worthChecking(input);
  useEffect(() => {
    if (!worth) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      checkDuplicates(JSON.parse(key))
        .then((data) => active && setResult({ key, candidates: data?.candidates || [] }))
        .catch(() => active && setResult({ key, candidates: [] }));
    }, DUP_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, worth]);
  const fresh = worth && result.key === key;
  const candidates = fresh ? result.candidates : [];
  return {
    candidates,
    checked: fresh,
    dismissed: candidates.length > 0 && dismissedKey === key,
    dismiss: () => setDismissedKey(key),
  };
}
