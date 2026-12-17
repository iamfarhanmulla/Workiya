const { FIRST_NAMES, LAST_NAMES } = require("./names");

// Values for a client's custom fields (accounts.extra_fields). The industry template decides
// which fields a client type has; this only fills them with believable values. Known field
// keys get a tailored value, other fields one that fits their type, and free-text fields
// without a known key stay empty. Values match the checks in customFields.service.

const pad = (n) => String(n).padStart(2, "0");

function dayMonth(dice) {
  return `${pad(dice.int(1, 12))}-${pad(dice.int(1, 28))}`;
}

// A date between `fromDays` and `toDays` days after `today` ("YYYY-MM-DD").
function dateAround(dice, today, fromDays, toDays) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + dice.int(fromDays, toDays));
  return date.toISOString().slice(0, 10);
}

function letters(dice, count) {
  return Array.from({ length: count }, () => String.fromCharCode(65 + dice.int(0, 25))).join("");
}

// GSTIN shape: state code, PAN (5 letters, 4 digits, letter), entity number, Z, check char.
function gstNumber(dice) {
  return `27${letters(dice, 5)}${dice.digits(4)}${letters(dice, 1)}1Z${dice.int(1, 9)}`;
}

const BY_KEY = {
  qualification: (dice) => dice.pick(["MBBS", "MBBS, MD", "MBBS, MS", "MBBS, DNB", "BDS", "MD"]),
  hospital: (dice, ctx) => dice.pick([
    `${ctx.lastName} Clinic`, `${ctx.area} Hospital`, `${ctx.city} Care Centre`,
  ]),
  drug_licence_no: (dice) => `MH-${letters(dice, 2)}${dice.int(1, 9)}-${dice.digits(6)}`,
  gst_no: (dice) => gstNumber(dice),
  owner_name: (dice) => `${dice.pick(FIRST_NAMES)} ${dice.pick(LAST_NAMES)}`,
  equipment: (dice) => dice.pick([
    "Split AC 1.5 TR", "Window AC 1 TR", "Cassette AC 2 TR", "Rooftop solar 5 kW",
    "Solar inverter 3 kW", "RO water purifier", "Commercial chiller",
  ]),
  warranty_end: (dice, ctx) => dateAround(dice, ctx.today, -120, 540),
  renewal_date: (dice, ctx) => dateAround(dice, ctx.today, 5, 330),
  policy_no: (dice) => `POL${dice.digits(8)}`,
  credit_limit: (dice) => dice.int(5, 50) * 10000,
};

const BY_TYPE = {
  SELECT: (dice, ctx, field) => (field.options?.length ? dice.pick(field.options) : undefined),
  MULTI_SELECT: (dice, ctx, field) => (field.options?.length
    ? [dice.pick(field.options)] : undefined),
  DAY_MONTH: (dice) => dayMonth(dice),
  DATE: (dice, ctx) => dateAround(dice, ctx.today, -365, 365),
  NUMBER: (dice) => dice.int(1, 100),
  BOOLEAN: (dice) => dice.chance(0.5),
};

// fields: the template's fields of the client's type. ctx: { today, lastName, area, city }.
// Returns the extra_fields object, or null when nothing applies.
function fieldValues(dice, fields, ctx) {
  const entries = fields
    .map((field) => {
      const make = BY_KEY[field.key] ?? BY_TYPE[field.type];
      return [field.key, make ? make(dice, ctx, field) : undefined];
    })
    .filter(([, value]) => value !== undefined);
  return entries.length > 0 ? Object.fromEntries(entries) : null;
}

module.exports = { fieldValues, gstNumber, dayMonth };
