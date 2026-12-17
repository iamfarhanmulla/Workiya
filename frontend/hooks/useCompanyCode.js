import { useEffect, useState } from "react";
import { forgetCompanyCode, readCompanyCode } from "@/lib/companyCode";

// The "Company code" box of the sign-in and reset screens, pre-filled with the code saved on
// this device. `saved` is that code ("" when none); forget() clears the box and the device.
// canForget: the box still holds the saved code (offer "Not your company?").
export default function useCompanyCode() {
  const [code, setCode] = useState("");
  const [saved, setSaved] = useState("");

  // localStorage exists only in the browser; reading it during render would make the server
  // and client HTML differ (hydration mismatch), so it is read after mount.
  useEffect(() => {
    const stored = readCompanyCode();
    if (!stored) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only value
    setSaved(stored);
    setCode((current) => current || stored);
  }, []);

  function forget() {
    forgetCompanyCode();
    setSaved("");
    setCode("");
  }

  return {
    code, setCode, saved, forget, canForget: Boolean(saved) && code.trim() === saved,
  };
}
