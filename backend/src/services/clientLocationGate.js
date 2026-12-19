// "Tag the location first": with the client location rule untaggedVisitMode MUST, an Employee
// cannot send a visit report for a client that has no saved location and no location waiting
// for approval. Tagging must be possible (client changes on, tagging allowed), or nothing is
// asked.
const locationRepository = require("../repositories/clientLocation.repository");
const { rulesFor } = require("./clientChangeRules.service");
const { changeError } = require("./clientChangeErrors");
const { ROLES } = require("../constants/roles");
const { UNTAGGED_VISIT_MODES } = require("../constants/clientChanges");

const has = (value) => value !== null && value !== undefined;

// activity: submission.repository.findActivityForSubmission's row.
async function assertLocationTagged(user, activity) {
  if (!user || user.roleCode !== ROLES.EMPLOYEE || !activity || !activity.account_id) return;
  if (has(activity.account_latitude) && has(activity.account_longitude)) return;
  const rules = await rulesFor(activity.company_id);
  if (!rules.enabled || !rules.allowTag) return;
  if (rules.untaggedVisitMode !== UNTAGGED_VISIT_MODES.MUST) return;
  // Any waiting location counts: a second one cannot be asked for while it waits.
  if (await locationRepository.pendingFor(activity.company_id, activity.account_id)) return;
  throw changeError("LOCATION_TAG_REQUIRED");
}

module.exports = { assertLocationTagged };
