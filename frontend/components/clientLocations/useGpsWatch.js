"use client";

import { useEffect, useState } from "react";
import { toAccuracyM } from "@/app/dashboard/activities/_components/useGeoCheckIn";

const WATCH_OPTIONS = { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 };

function watchError(error) {
  if (error?.code === 1) {
    return "Location is blocked for this site. Allow location in your browser's settings to tag.";
  }
  if (error?.code === 3) return "Still waiting for your GPS. Moving outdoors usually helps.";
  return "Your location is not available right now.";
}

// The phone's live position while active (high accuracy), cleared when it stops or the screen
// closes. -> { position: { latitude, longitude, accuracyM } | null, error, denied }.
export default function useGpsWatch(active) {
  const [state, setState] = useState({ position: null, error: "", denied: false });
  const supported = typeof navigator !== "undefined" && Boolean(navigator.geolocation);
  useEffect(() => {
    if (!active || !supported) return undefined;
    const id = navigator.geolocation.watchPosition(
      (p) => setState({
        position: {
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          accuracyM: toAccuracyM(p.coords.accuracy),
        },
        error: "",
        denied: false,
      }),
      (err) => setState((s) => ({
        position: err?.code === 1 ? null : s.position,
        error: watchError(err),
        denied: err?.code === 1,
      })),
      WATCH_OPTIONS,
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active, supported]);
  if (!supported) {
    return { position: null, error: "This browser can't share your location.", denied: true };
  }
  return state;
}
