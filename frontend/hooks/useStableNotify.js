"use client";

import { useCallback, useEffect, useRef } from "react";

// useToast() returns a new showToast on every render; data hooks need a stable function for
// their effects. Pass useToast()'s result; returns { toasts, notify(message, type) }.
export default function useStableNotify({ toasts, showToast }) {
  const ref = useRef(showToast);
  useEffect(() => {
    ref.current = showToast;
  });
  const notify = useCallback((message, type) => ref.current(message, type), []);
  return { toasts, notify };
}
