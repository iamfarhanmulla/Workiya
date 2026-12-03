-- Migration: 20261203100000_WI-TBD_user_invites
-- Purpose : Invite people by email, and force a password change after an admin sets one.
--           - users.invited_at / invite_accepted_at: an invited account is "pending" until the
--             person opens the emailed link and chooses a password. Pending accounts cannot sign
--             in or use "Forgot password".
--           - users.must_change_password: set when an admin types a password for someone; the
--             API refuses everything but "change password" until they pick their own.
--           - Invite links reuse password_reset_codes (purpose INVITE). The link carries a
--             256-bit random token; only its SHA-256 is stored, so it is looked up by hash.
-- Requires: 20261119100000_WI-TBD_password_reset_codes.sql
-- Apply   : cd backend && node scripts/run-pg-migration.js up --yes
-- Revert  : cd backend && node scripts/run-pg-migration.js down <this file> --yes

-- ==== UP ====

ALTER TABLE users
  ADD COLUMN invited_at           timestamptz NULL,
  ADD COLUMN invite_accepted_at   timestamptz NULL,
  ADD COLUMN must_change_password boolean     NOT NULL DEFAULT false;

-- Finds the live invite for a link's token hash.
CREATE INDEX ix_password_reset_codes_invite_hash ON password_reset_codes (code_hash)
  WHERE purpose = 'INVITE' AND used_at IS NULL AND NOT is_deleted;

-- ==== DOWN ====

DROP INDEX IF EXISTS ix_password_reset_codes_invite_hash;
ALTER TABLE users
  DROP COLUMN IF EXISTS must_change_password,
  DROP COLUMN IF EXISTS invite_accepted_at,
  DROP COLUMN IF EXISTS invited_at;
