import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { api, getErrorMessage } from "@/lib/apiClient";
import { setUser } from "@/store/authSlice";
import { MIN_PASSWORD_LENGTH, MESSAGES } from "@/hooks/usePasswordReset";

export const INVALID_LINK = "This invite link no longer works. "
  + "Ask your manager or admin to send a new one.";

// The token sits after "#" in the emailed link (never sent to a server). Read it once, then
// drop it from the address bar so it does not end up in screenshots or shared links.
export function takeTokenFromHash() {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
  if (window.location.hash) {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  return token;
}

function passwordProblem(password, confirm) {
  if (password.length < MIN_PASSWORD_LENGTH) return MESSAGES.password;
  if (password !== confirm) return MESSAGES.confirm;
  return "";
}

// Loads the invite behind the link; status: "loading" | "ready" | "invalid". The token is kept
// in a ref: React's development double-run must not lose it once the hash is cleared.
function useInviteDetails() {
  const tokenRef = useRef("");
  const [invite, setInvite] = useState(null);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    if (!tokenRef.current) tokenRef.current = takeTokenFromHash();
    const lookup = tokenRef.current
      ? api.post("/auth/invite/details", { token: tokenRef.current })
      : Promise.reject(new Error("No invite token in the link."));
    lookup
      .then((res) => {
        setInvite(res.data.data.invite);
        setStatus("ready");
      })
      .catch(() => setStatus("invalid"));
  }, []);

  return { tokenRef, invite, status };
}

// "Accept invite": the person sets their own password and lands on the dashboard.
export default function useAcceptInvite() {
  const router = useRouter();
  const dispatch = useDispatch();
  const details = useInviteDetails();
  const [fields, setFields] = useState({ password: "", confirm: "" });
  const [submit, setSubmit] = useState({ status: "idle", error: "" });
  const setField = (name) => (value) => setFields((f) => ({ ...f, [name]: value }));

  async function accept(e) {
    e.preventDefault();
    const problem = passwordProblem(fields.password, fields.confirm);
    if (problem) {
      setSubmit({ status: "idle", error: problem });
      return;
    }
    setSubmit({ status: "loading", error: "" });
    try {
      const res = await api.post("/auth/invite/accept", {
        token: details.tokenRef.current, newPassword: fields.password,
      });
      dispatch(setUser(res.data.data.user));
      setSubmit({ status: "done", error: "" });
      router.push("/dashboard");
    } catch (err) {
      setSubmit({ status: "idle", error: getErrorMessage(err, "Could not create your account.") });
    }
  }

  return {
    invite: details.invite, status: details.status, fields, setField, submit, accept,
  };
}
