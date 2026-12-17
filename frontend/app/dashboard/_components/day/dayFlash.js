// A one-time message carried from the end-of-day page back to the dashboard (this tab only),
// shown there as a toast.
const KEY = "wk-day-flash";

export function setDayFlash(message) {
  try {
    window.sessionStorage.setItem(KEY, message);
  } catch {
    // Storage can be blocked (private mode); the toast is only a nicety.
  }
}

export function takeDayFlash() {
  try {
    const message = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return message || null;
  } catch {
    return null;
  }
}
