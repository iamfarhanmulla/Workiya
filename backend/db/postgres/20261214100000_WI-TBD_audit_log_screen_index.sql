-- Migration: 20261214100000_WI-TBD_audit_log_screen_index
-- Purpose : The Super Admin's Audit log screen lists every company's entries newest first
--           (optionally for a time range). The existing index starts with company_id, so it
--           cannot serve that order; this one can. No data changes.
-- Requires: 20261213100000_WI-TBD_modules_and_plans.sql
-- Apply   : cd backend && node scripts/run-pg-migration.js up --yes
-- Revert  : cd backend && node scripts/run-pg-migration.js down <this file> --yes

-- ==== UP ====

CREATE INDEX IF NOT EXISTS ix_audit_logs_performed_at
  ON audit_logs (performed_at DESC, id DESC);

-- ==== DOWN ====

DROP INDEX IF EXISTS ix_audit_logs_performed_at;
