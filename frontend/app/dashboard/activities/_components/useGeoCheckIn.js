"use client";

import { useState } from "react";

const GEO_OPTIONS = { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 };
// The largest accuracy the API stores, in metres. Desktop browsers place by IP and can
// report hundreds of km; the place is still sent, with the accuracy capped.
export const MAX_ACCURACY_M = 100000;

// Browser accuracy -> whole metres (capped), or null when unknown.
export function toAccuracyM(accuracy) {
  return Number.isFinite(accuracy) ? Math.min(Math.round(accuracy), MAX_ACCURACY_M) : null;
}

function geoErrorMessage(error) {
  if (error?.code === 1) {
    return "Location permission was denied. Allow location access in your browser and try again.";
  }
  if (error?.code === 3) return "Getting your location timed out. Please try again.";
  return "Your location is not available right now. Please try again.";
}

// Reads the device position once on request; the check-in time is the moment it is read.
export default function useGeoCheckIn() {
  const [checkIn, setCheckIn] = useState(null);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);

  function locate() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError("This browser cannot share your location.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition((position) => {
      setCheckIn({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyM: toAccuracyM(position.coords.accuracy),
        at: new Date().toISOString(),
      });
      setLocating(false);
    }, (geoError) => {
      setError(geoErrorMessage(geoError));
      setLocating(false);
    }, GEO_OPTIONS);
  }

  return {
    checkIn, error, locating, locate,
  };
}
