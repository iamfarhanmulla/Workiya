// Usernames and emails only have to be unique within one company (usernames in any case,
// emails are citext). Checked before saving, with friendly 409s; a unique violation from the
// database (two saves at once) is turned into the same answer.
const identities = require("../repositories/userIdentity.repository");
const { isUniqueViolation } = require("../config/dbErrors");
const AppError = require("../utils/AppError");
const { ERROR_CODES, ERROR_MESSAGES } = require("../constants/errorCodes");

const USERNAME_TAKEN_MESSAGE = ERROR_MESSAGES.USERNAME_TAKEN;
const EMAIL_TAKEN_MESSAGE = ERROR_MESSAGES.EMAIL_TAKEN;

const usernameTaken = () => new AppError(
  409,
  ERROR_CODES.USERNAME_TAKEN,
  USERNAME_TAKEN_MESSAGE,
);
const emailTaken = (message = EMAIL_TAKEN_MESSAGE) => new AppError(
  409,
  ERROR_CODES.EMAIL_TAKEN,
  message,
);

// The unique indexes on users (ux_users_company_username is the name before the
// 20261217100000 migration made it case-insensitive).
const CONSTRAINT_ERRORS = Object.freeze({
  ux_users_company_username: usernameTaken,
  ux_users_company_username_ci: usernameTaken,
  ux_users_platform_username: usernameTaken,
  ux_users_company_email: () => emailTaken(),
  ux_users_platform_email: () => emailTaken(),
});

const text = (value) => (typeof value === "string" ? value.trim() : "");

// Throws 409 USERNAME_TAKEN / EMAIL_TAKEN when another live account of the company (null: the
// company-less Super Admins) already uses the username or email. Blank values are skipped.
async function assertAvailable({
  companyId, username, email, excludeUserId = null,
}) {
  const name = text(username) || null;
  const mail = text(email) || null;
  if (!name && !mail) return;
  const taken = await identities.findTaken({
    companyId: companyId ?? null, username: name, email: mail, excludeUserId,
  });
  if (taken.usernameTaken) throw usernameTaken();
  if (taken.emailTaken) throw emailTaken();
}

// The friendly AppError for a unique violation on one of the users indexes, else null.
function fromUniqueViolation(err) {
  if (!isUniqueViolation(err)) return null;
  const make = CONSTRAINT_ERRORS[err.constraint];
  return make ? make() : null;
}

// An error the people screens answer with its own status and message: any AppError, or a
// username / email unique violation. Null for anything else (a real database error).
function knownError(err) {
  if (err instanceof AppError) return err;
  return fromUniqueViolation(err);
}

// The username for screens without a username field: the email's local part, or the whole
// email when someone in the company already has that local part (two "john@" addresses).
async function defaultUsername(companyId, email) {
  const mail = text(email);
  const local = mail.split("@")[0];
  if (!local || local === mail) return mail;
  const taken = await identities.findTaken({
    companyId: companyId ?? null, username: local, email: null, excludeUserId: null,
  });
  return taken.usernameTaken ? mail : local;
}

module.exports = {
  USERNAME_TAKEN_MESSAGE,
  EMAIL_TAKEN_MESSAGE,
  usernameTaken,
  emailTaken,
  assertAvailable,
  fromUniqueViolation,
  knownError,
  defaultUsername,
};
