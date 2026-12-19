"use client";

import { useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";

// Sends one request: busy while it runs, the server's message as error when it fails.
// run() returns what the call returned, or null after a failure.
export default function useSend(failMessage = "Could not send the request.") {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (call) => {
    setBusy(true);
    setError("");
    try {
      return await call();
    } catch (err) {
      setError(getErrorMessage(err, failMessage));
      return null;
    } finally {
      setBusy(false);
    }
  };
  return {
    busy, error, setError, run,
  };
}
