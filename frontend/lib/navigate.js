// A full page load (not a client-side route change): used when who the app acts as changes,
// so nothing of the previous view stays in memory. A function so tests can replace it.
export function goTo(url) {
  window.location.assign(url);
}

export default goTo;
