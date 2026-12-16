// Gives each company a steady badge colour, so the same company looks the same on every page.
export const COMPANY_TONES = [
  "#1E8A6E", "#4E63C9", "#B4610A", "#7C3AED", "#C2362B", "#0369A1", "#4D7C0F", "#BE185D",
];

export function companyTone(id) {
  const key = String(id ?? "");
  if (!key) return COMPANY_TONES[0];
  const sum = [...key].reduce((total, ch) => total + ch.charCodeAt(0), 0);
  return COMPANY_TONES[sum % COMPANY_TONES.length];
}
