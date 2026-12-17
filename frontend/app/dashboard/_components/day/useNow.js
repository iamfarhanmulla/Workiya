"use client";

import { useEffect, useState } from "react";

// The current time, refreshed every `everyMs` (default 30 s) while mounted.
export default function useNow(everyMs = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
