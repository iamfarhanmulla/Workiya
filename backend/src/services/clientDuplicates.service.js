// Possible duplicates of a client someone asks to add: the same phone number, or a similar
// name of the same client type. Shown live while the form is filled, stored on the request
// when it is sent (duplicate_hint) and checked again when an approver opens it.
const infoRepository = require("../repositories/clientChangeInfo.repository");
const { requireCompanyId } = require("./companyContext");
const { MAX_CANDIDATES } = require("../constants/clientChanges");

// Names at least this similar (pg_trgm similarity, 0..1) count as possible duplicates.
const MIN_NAME_SCORE = 0.45;
const MIN_PHONE_DIGITS = 6;

// The last 10 digits of a phone number, or "" when too short to compare.
function phoneKey(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= MIN_PHONE_DIGITS ? digits.slice(-10) : "";
}

function toCandidate(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category_name ?? null,
    area: row.area_name ?? null,
    phone: row.phone_number ?? null,
    reason: row.same_phone ? "SAME_PHONE" : "SIMILAR_NAME",
    visitsThisMonth: row.visits_this_month ?? 0,
    ownerName: row.owner_name ?? null,
  };
}

// input: { name, phoneNumber?, areaId?, clientTypeId?, excludeAccountId? } -> Candidate[].
async function findCandidates(companyId, input) {
  const name = String(input.name || "").trim();
  const phone = phoneKey(input.phoneNumber);
  if (!name && !phone) return [];
  const rows = await infoRepository.candidates(companyId, {
    name,
    phone,
    areaId: input.areaId ?? null,
    clientTypeId: input.clientTypeId ?? null,
    excludeAccountId: input.excludeAccountId ?? null,
    minScore: name ? MIN_NAME_SCORE : 2,
  }, MAX_CANDIDATES);
  return rows.map(toCandidate);
}

// POST /client-changes/check-duplicates.
async function checkDuplicates(user, body) {
  const companyId = requireCompanyId(user, body.companyId);
  return { candidates: await findCandidates(companyId, body) };
}

// What is stored on a request: enough to flag it in the list.
function toHint(candidates) {
  return candidates.map((c) => ({ id: c.id, name: c.name, reason: c.reason }));
}

module.exports = {
  phoneKey, toCandidate, findCandidates, checkDuplicates, toHint, MIN_NAME_SCORE,
};
