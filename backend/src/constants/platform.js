// The reserved company code a Super Admin signs in with. Super Admins belong to no company
// (users.company_id IS NULL), so no real company may ever use this code: company create and
// update refuse it and the database has a CHECK (ck_companies_key_not_platform).
const PLATFORM_CODE = "WORKIYA-ADMIN";

// A typed company code as it is compared: trimmed and lower-cased (codes are case-insensitive).
function normalizeCompanyCode(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isPlatformCode(value) {
  return normalizeCompanyCode(value) === PLATFORM_CODE.toLowerCase();
}

module.exports = { PLATFORM_CODE, normalizeCompanyCode, isPlatformCode };
