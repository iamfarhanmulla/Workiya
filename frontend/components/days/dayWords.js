// The company's words for a daily report ("Daily report" / "DCR"). Falls back to the
// default words while the terminology keys are missing (t() then returns the key itself).
const DEFAULTS = { singular: "Daily report", plural: "Daily reports" };

function word(t, key, fallback) {
  const value = typeof t === "function" ? t(key) : null;
  return value && value !== key ? value : fallback;
}

export default function dayWords(t) {
  return {
    singular: word(t, "dailyReport.singular", DEFAULTS.singular),
    plural: word(t, "dailyReport.plural", DEFAULTS.plural),
  };
}
