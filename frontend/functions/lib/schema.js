// Detects whether migration 0003 (class availability) has been applied to the
// database this deployment is bound to. Deploying the code before running the
// migration used to make the dashboard, the availability API and checkout fail
// with "no such column"; with this check they keep working on the old schema
// and the admin panel shows a clear "run the migration" notice instead.
//
// A positive answer is cached for the life of the isolate (columns never go
// away); a negative answer is re-checked on each call so the site starts using
// the new columns as soon as the migration has been run, without a redeploy.
const NEW_BATCH_COLUMNS = ['is_available', 'start_time', 'end_time', 'seat_capacity', 'updated_by'];

let columnsReady = false;
let auditReady = false;

export async function availabilityColumnsReady(db) {
  if (columnsReady) return true;
  try {
    const { results } = await db.prepare('PRAGMA table_info(batches)').all();
    const have = new Set(results.map((r) => r.name));
    columnsReady = NEW_BATCH_COLUMNS.every((c) => have.has(c));
  } catch {
    columnsReady = false;
  }
  return columnsReady;
}

export async function auditLogReady(db) {
  if (auditReady) return true;
  try {
    const row = await db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'batch_audit_log'").first();
    auditReady = !!row;
  } catch {
    auditReady = false;
  }
  return auditReady;
}

export async function migrationStatus(db) {
  const [columns, audit] = await Promise.all([availabilityColumnsReady(db), auditLogReady(db)]);
  return { migrated: columns && audit, columns, auditLog: audit };
}

export const MIGRATION_REQUIRED_MESSAGE =
  'The class-availability database migration (0003) has not been applied to this database yet, so availability switches are unavailable. ' +
  'Run db/migrations/0003_class_availability.sql against the production database (see the README).';
