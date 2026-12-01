// Detects - and can apply - migration 0003 (class availability) on the
// database this deployment is actually bound to.
//
// Why this lives in the app: running the migration from a terminal or the D1
// console can land in a different database/account than the one the live site
// reads. Doing it through the site's own `DB` binding cannot.
//
// Detection uses plain SELECTs (a missing column/table throws) instead of
// PRAGMA, so it behaves the same on every D1/SQLite version. A positive answer
// is cached for the life of the isolate (columns never go away); a negative
// answer is re-checked on each call, so the site starts using the new columns
// as soon as the migration has been applied, without a redeploy.

// column -> definition used by ALTER TABLE (matches db/migrations/0003).
const BATCH_COLUMNS = {
  is_available: 'INTEGER NOT NULL DEFAULT 1',
  start_time: "TEXT NOT NULL DEFAULT ''",
  end_time: "TEXT NOT NULL DEFAULT ''",
  seat_capacity: 'INTEGER',
  updated_by: "TEXT NOT NULL DEFAULT ''",
};

// Start/end times for the labels already on the site. Only batches whose
// start_time is still empty are touched; the label itself is never changed.
const TIME_BACKFILL = [
  ['9:00 AM - 11:00 AM', '09:00', '11:00'],
  ['11:00 AM - 1:00 PM', '11:00', '13:00'],
  ['1:00 PM - 3:00 PM', '13:00', '15:00'],
  ['2:00 PM - 4:00 PM', '14:00', '16:00'],
  ['3:00 PM - 5:00 PM', '15:00', '17:00'],
  ['4:00 PM - 6:00 PM', '16:00', '18:00'],
  ['5:00 PM - 7:00 PM', '17:00', '19:00'],
  ['6:00 PM - 8:00 PM', '18:00', '20:00'],
  ['7:00 PM - 9:00 PM', '19:00', '21:00'],
  ['9:00 PM - 10:30 PM', '21:00', '22:30'],
];

let columnsReady = false;
let auditReady = false;

async function works(db, sql) {
  try {
    await db.prepare(sql).first();
    return true;
  } catch {
    return false;
  }
}

async function missingBatchColumns(db) {
  const missing = [];
  for (const col of Object.keys(BATCH_COLUMNS)) {
    if (!(await works(db, `SELECT ${col} FROM batches LIMIT 1`))) missing.push(col);
  }
  return missing;
}

export async function availabilityColumnsReady(db) {
  if (columnsReady) return true;
  columnsReady = (await missingBatchColumns(db)).length === 0;
  return columnsReady;
}

export async function auditLogReady(db) {
  if (auditReady) return true;
  auditReady = await works(db, 'SELECT id FROM batch_audit_log LIMIT 1');
  return auditReady;
}

export async function migrationStatus(db) {
  const missingColumns = columnsReady ? [] : await missingBatchColumns(db);
  const columns = missingColumns.length === 0;
  if (columns) columnsReady = true;
  const audit = await auditLogReady(db);
  const roleColumn = await works(db, 'SELECT role FROM admins LIMIT 1');
  return { migrated: columns && audit, columns, auditLog: audit, roleColumn, missingColumns };
}

function isDuplicateColumn(err) {
  return /duplicate column/i.test(String(err?.message || err));
}

// Applies whatever part of migration 0003 is missing. Safe to run any number
// of times, on an empty, half-migrated or fully migrated database: every step
// is skipped if already done, nothing is deleted, no existing value changes
// (other than empty start/end times being filled from the existing label).
export async function applyAvailabilityMigration(db) {
  const applied = [];

  for (const [col, definition] of Object.entries(BATCH_COLUMNS)) {
    if (await works(db, `SELECT ${col} FROM batches LIMIT 1`)) continue;
    try {
      await db.prepare(`ALTER TABLE batches ADD COLUMN ${col} ${definition}`).run();
      applied.push(`batches.${col}`);
    } catch (err) {
      if (!isDuplicateColumn(err)) throw err;
    }
  }

  const cases = (idx) => TIME_BACKFILL.map(([label, ...t]) => `WHEN '${label}' THEN '${t[idx]}'`).join(' ');
  const labels = TIME_BACKFILL.map(([label]) => `'${label}'`).join(', ');
  const filled = await db
    .prepare(
      `UPDATE batches SET start_time = CASE time_label ${cases(0)} END, end_time = CASE time_label ${cases(1)} END
       WHERE start_time = '' AND time_label IN (${labels})`
    )
    .run();
  if (filled.meta?.changes) applied.push(`start/end times for ${filled.meta.changes} batch(es)`);

  if (!(await works(db, 'SELECT id FROM batch_audit_log LIMIT 1'))) {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS batch_audit_log (
          id TEXT PRIMARY KEY,
          batch_id TEXT NOT NULL,
          admin_id TEXT NOT NULL DEFAULT '',
          admin_email TEXT NOT NULL DEFAULT '',
          action TEXT NOT NULL CHECK (action IN ('create', 'update', 'availability', 'delete')),
          changes TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
        )`
      )
      .run();
    applied.push('batch_audit_log table');
  }
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_batch_audit_batch ON batch_audit_log(batch_id, created_at)').run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_batch_audit_created ON batch_audit_log(created_at)').run();

  if (!(await works(db, 'SELECT role FROM admins LIMIT 1'))) {
    try {
      await db.prepare("ALTER TABLE admins ADD COLUMN role TEXT NOT NULL DEFAULT 'admin'").run();
      applied.push('admins.role');
    } catch (err) {
      if (!isDuplicateColumn(err)) throw err;
    }
  }

  columnsReady = false;
  auditReady = false;
  return { applied, status: await migrationStatus(db) };
}

export const MIGRATION_REQUIRED_MESSAGE =
  'The class-availability database update (migration 0003) has not been applied yet, so availability switches are unavailable. ' +
  'Open Admin → Class Availability and click "Apply database update".';
