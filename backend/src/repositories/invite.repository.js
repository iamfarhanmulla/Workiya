const db = require("../config/db");
const { companyFilter } = require("../services/tenantScope");
const passwordResetCodes = require("./passwordResetCode.repository");

const PURPOSE = "INVITE";
const PENDING = "u.invited_at IS NOT NULL AND u.invite_accepted_at IS NULL";
const LIVE_CODE = `p.purpose = '${PURPOSE}' AND p.used_at IS NULL AND NOT p.is_deleted
  AND p.expires_at > now()`;

// Who in the company already has this email (citext: any case), ignoring deleted rows; emails
// are unique per company only. pendingInvite: the match is an invite that was never
// accepted, so the caller can suggest "Resend".
async function findEmailOwner(companyId, email) {
  const { rows } = await db.query(`
    SELECT u.id, (${PENDING}) AS pending_invite
    FROM users u
    WHERE u.company_id = @companyId AND u.email = @email AND NOT u.is_deleted
    ORDER BY u.id
    LIMIT 1
  `, { companyId, email });
  return rows[0] ? { id: rows[0].id, pendingInvite: rows[0].pending_invite } : null;
}

// Inserts one person. invited: the account stays pending until the invite is accepted.
// mustChangePassword: the password is a temporary one an admin hands out.
async function insertPerson(tx, user, { invited = true, mustChangePassword = false } = {}) {
  const { rows } = await tx.query(`
    INSERT INTO users
      (company_id, role_id, manager_id, username, email,
       password_hash, password_salt, password_iterations,
       first_name, last_name, display_name, phone_number, designation_id, branch_id,
       status, is_active, invited_at, must_change_password, created_by, updated_by)
    VALUES
      (@companyId, @roleId, @managerId, @username, @email,
       @passwordHash, '', 0,
       @firstName, @lastName, @displayName, @phoneNumber, @designationId, @branchId,
       1, true, CASE WHEN @invited THEN now() END, @mustChangePassword, @createdBy, @createdBy)
    RETURNING id
  `, {
    companyId: user.companyId,
    roleId: user.roleId,
    managerId: user.managerId ?? null,
    // The whole email: unique, unlike its local part (two "john@" in one company).
    username: user.email.slice(0, 100),
    email: user.email,
    passwordHash: user.passwordHash,
    firstName: user.firstName,
    lastName: user.lastName || "",
    displayName: [user.firstName, user.lastName].filter(Boolean).join(" "),
    phoneNumber: user.phoneNumber || null,
    designationId: user.designationId ?? null,
    branchId: user.branchId ?? null,
    invited,
    mustChangePassword,
    createdBy: user.createdBy,
  });
  return rows[0].id;
}

// Creates the invited account and its link in one transaction. user.passwordHash is a hash
// of a random secret nobody knows, so the account cannot sign in before it is accepted.
// link: { tokenHash, validMinutes, ip, userAgent }.
async function create(user, link) {
  return db.withTransaction(async (tx) => {
    const userId = await insertPerson(tx, user);
    await passwordResetCodes.replaceIn(tx, {
      userId,
      companyId: user.companyId,
      purpose: PURPOSE,
      codeHash: link.tokenHash,
      validMinutes: link.validMinutes,
      ip: link.ip,
      userAgent: link.userAgent,
      createdBy: user.createdBy,
    });
    return userId;
  });
}

// Whether managerId is a current manager of companyId (the "Reports to" choice).
async function isManagerOf(managerId, companyId) {
  const { rowCount } = await db.query(`
    SELECT 1 FROM users u
    JOIN roles r ON r.id = u.role_id
    WHERE u.id = @managerId AND u.company_id = @companyId AND r.code = 'MANAGER'
      AND NOT u.is_deleted
  `, { managerId, companyId });
  return rowCount > 0;
}

// A new link for a pending invite; the old one stops working.
async function renewLink(invite, link, actorId) {
  return passwordResetCodes.replace({
    userId: invite.id,
    companyId: invite.companyId,
    purpose: PURPOSE,
    codeHash: link.tokenHash,
    validMinutes: link.validMinutes,
    ip: link.ip,
    userAgent: link.userAgent,
    createdBy: actorId,
  });
}

// company_key: the company code the person signs in with.
const INVITE_COLUMNS = `u.id, u.company_id, u.manager_id, u.email, u.username, u.first_name,
  u.last_name, r.code AS role_code, r.name AS role_name, c.name AS company_name,
  c.key AS company_key`;

function toInvite(row) {
  return {
    id: row.id,
    companyId: row.company_id,
    managerId: row.manager_id,
    email: row.email,
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    roleCode: row.role_code,
    roleName: row.role_name,
    companyName: row.company_name,
    companyCode: row.company_key,
  };
}

// A pending invite the actor's company owns (any company for a SUPER_ADMIN).
async function findPending(actor, userId) {
  const params = { userId };
  const scope = companyFilter(actor, "u.company_id", params);
  const { rows } = await db.query(`
    SELECT ${INVITE_COLUMNS}
    FROM users u
    JOIN companies c ON c.id = u.company_id
    LEFT JOIN roles r ON r.id = u.role_id
    WHERE u.id = @userId AND NOT u.is_deleted AND ${PENDING} AND ${scope}
  `, params);
  return rows[0] ? toInvite(rows[0]) : null;
}

// Removes a pending invite: the account is soft-deleted and its link retired.
async function cancel(userId, actorId) {
  return db.withTransaction(async (tx) => {
    const { rowCount } = await tx.query(`
      UPDATE users u SET is_deleted = true, is_active = false,
        deleted_at = now(), deleted_by = @actorId, updated_at = now(), updated_by = @actorId
      WHERE u.id = @userId AND NOT u.is_deleted AND ${PENDING}
    `, { userId, actorId });
    await tx.query(`
      UPDATE password_reset_codes SET is_deleted = true, updated_at = now()
      WHERE user_id = @userId AND purpose = '${PURPOSE}' AND used_at IS NULL AND NOT is_deleted
    `, { userId });
    return rowCount > 0;
  });
}

// The invite behind a link, while the link still works and the account is still pending.
async function findByTokenHash(tokenHash) {
  const { rows } = await db.query(`
    SELECT p.id AS code_id, ${INVITE_COLUMNS},
      nullif(trim(concat(i.first_name, ' ', i.last_name)), '') AS inviter_name,
      nullif(trim(concat(m.first_name, ' ', m.last_name)), '') AS manager_name
    FROM password_reset_codes p
    JOIN users u ON u.id = p.user_id
    JOIN companies c ON c.id = u.company_id
    LEFT JOIN roles r ON r.id = u.role_id
    LEFT JOIN users i ON i.id = p.created_by
    LEFT JOIN users m ON m.id = u.manager_id
    WHERE p.code_hash = @tokenHash AND ${LIVE_CODE}
      AND NOT u.is_deleted AND u.is_active AND ${PENDING}
  `, { tokenHash });
  if (!rows[0]) return null;
  return {
    ...toInvite(rows[0]),
    codeId: rows[0].code_id,
    inviterName: rows[0].inviter_name,
    managerName: rows[0].manager_name,
  };
}

// Sets the person's own password and marks the invite accepted, inside the caller's
// transaction. False when the account is no longer pending.
async function accept(tx, entry) {
  const { rowCount } = await tx.query(`
    UPDATE users u SET
      password_hash = @passwordHash,
      password_salt = @passwordSalt,
      password_iterations = @passwordIterations,
      last_password_changed_at = now(),
      invite_accepted_at = now(),
      must_change_password = false,
      failed_login_count = 0,
      lockout_end_at = NULL,
      updated_at = now(),
      updated_by = @userId
    WHERE u.id = @userId AND NOT u.is_deleted AND ${PENDING}
  `, {
    userId: entry.userId,
    passwordHash: entry.passwordHash,
    passwordSalt: entry.passwordSalt,
    passwordIterations: entry.passwordIterations,
  });
  return rowCount > 0;
}

module.exports = {
  PURPOSE,
  insertPerson,
  findEmailOwner,
  isManagerOf,
  create,
  renewLink,
  findPending,
  cancel,
  findByTokenHash,
  accept,
};
