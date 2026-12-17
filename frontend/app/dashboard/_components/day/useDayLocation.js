"use client";

import { useEffect, useRef } from "react";
import useGeoCheckIn from "../../activities/_components/useGeoCheckIn";

// The device location, asked for once when `wanted` becomes true (the day card and the
// end-of-day page pick it up by themselves). Returns the check-in hook: { checkIn, error,
// locating, locate }.
export default function useDayLocation(wanted = true) {
  const geo = useGeoCheckIn();
  const asked = useRef(false);
  const { locate } = geo;
  useEffect(() => {
    if (!wanted || asked.current) return;
    asked.current = true;
    locate();
  }, [wanted, locate]);
  return geo;
}
