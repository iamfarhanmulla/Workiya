"use client";

import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";

// Calls load() and keeps { data, error, loading, reload }. key: load again when it changes.
// A reload of the same key keeps showing the old data until the new answer arrives (no
// flicker); a new key starts empty. failMessage: when the server gives no message of its own.
export default function useLoad(load, key = "", failMessage = "Could not load this.") {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({
    key: null, version: -1, data: null, error: "",
  });
  useEffect(() => {
    let active = true;
    load()
      .then((data) => active && setResult({
        key, version, data, error: "",
      }))
      .catch((err) => active && setResult({
        key, version, data: null, error: getErrorMessage(err, failMessage),
      }));
    return () => {
      active = false;
    };
  }, [key, version]); // eslint-disable-line react-hooks/exhaustive-deps -- load() read each time
  const sameKey = result.key === key;
  const fresh = sameKey && result.version === version;
  return {
    data: sameKey ? result.data : null,
    error: fresh ? result.error : "",
    loading: !fresh,
    reload: useCallback(() => setVersion((v) => v + 1), []),
  };
}
