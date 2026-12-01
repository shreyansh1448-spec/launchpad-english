import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api.js';
import BatchManager, { formatDateTime } from '../../admin/BatchManager.jsx';

const FIELD_LABEL = {
  isAvailable: 'Availability',
  timeLabel: 'Time',
  startTime: 'Start',
  endTime: 'End',
  seatsAvailable: 'Seats left',
  seatCapacity: 'Capacity',
  status: 'Status',
  dayType: 'Days',
  classroom: 'Classroom',
  startDate: 'Start date',
  courseId: 'Course',
  mode: 'Mode',
  displayOrder: 'Order',
};

function describe(entry) {
  const c = entry.changes || {};
  if (entry.action === 'availability') return `Set ${c.isAvailable?.to ? 'Available' : 'Unavailable'}`;
  if (entry.action === 'create') return `Added ${c.timeLabel?.to || 'a timing'}`;
  if (entry.action === 'delete') return `Deleted ${c.timeLabel?.from || 'a timing'}`;
  const fields = Object.keys(c).map((k) => FIELD_LABEL[k] || k);
  return `Edited ${fields.join(', ') || 'timing'}`;
}

// Courses → Class Availability: the single place administrators control which
// class timings show as Available / Unavailable on the website.
export default function AdminBatches() {
  const [courses, setCourses] = useState([]);
  const [audit, setAudit] = useState([]);
  const [auditError, setAuditError] = useState('');
  const [schema, setSchema] = useState(null); // { migrated, columns, auditLog, missingColumns }
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] = useState(null); // { ok, text }

  const loadAudit = useCallback(() => {
    api.admin
      .slotAudit('', 25)
      .then((rows) => {
        setAudit(rows);
        setAuditError('');
      })
      .catch((err) => setAuditError(err.message));
  }, []);

  useEffect(() => {
    api.admin.listCourses().then(setCourses).catch(() => setCourses([]));
    api.admin.slotStatus().then(setSchema).catch(() => setSchema(null));
    loadAudit();
  }, [loadAudit]);

  async function applyMigration() {
    const ok = window.confirm(
      'Apply the class-availability database update?\n\nThis only adds new columns, fills in start/end times from the existing batch times, and creates a change-log table. No existing batch, course, price or order is changed or deleted. It is safe to run more than once.'
    );
    if (!ok) return;
    setApplying(true);
    setApplyResult(null);
    try {
      const res = await api.admin.applySlotMigration();
      setSchema(res.status);
      setApplyResult({
        ok: res.status.migrated,
        text: res.status.migrated
          ? `Database updated${res.applied.length ? ` (${res.applied.join(', ')})` : ''}. Reloading…`
          : 'The update ran but the database still looks incomplete - please tell your developer.',
      });
      if (res.status.migrated) setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      setApplyResult({ ok: false, text: err.message });
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="cms-page">
      <div className="cms-page-head">
        <div>
          <h1>Class Availability</h1>
          <p className="muted">
            Switch each class timing on or off and the course pages update immediately - the website only ever shows what is saved here. Shared slots apply
            to every course in that mode; course-specific slots show only on that course. Seats go down automatically with each paid enrolment.
          </p>
        </div>
      </div>
      {schema && !schema.migrated && (
        <div className="form-alert warning" role="alert">
          <strong>Database update needed.</strong> The class-availability migration (<code>0003</code>) has not been applied to this website's database yet,
          so the Available / Unavailable switches, seat capacity and the change log are switched off. Timings can still be edited.
          {schema.missingColumns?.length > 0 && (
            <p className="slot-migration-missing">
              Missing in this database: {schema.missingColumns.join(', ')}
              {!schema.auditLog ? ', change-log table' : ''}.
            </p>
          )}
          <p className="slot-migration-help">Click the button to apply the update to this website's database. It is additive and safe to repeat.</p>
          <button type="button" className="btn btn-sm" onClick={applyMigration} disabled={applying}>
            {applying ? <span className="spinner" /> : <><i className="fas fa-database" /> Apply database update</>}
          </button>
          {applyResult && (
            <p className={`slot-migration-result ${applyResult.ok ? 'ok' : 'bad'}`} role="status">
              {applyResult.text}
            </p>
          )}
        </div>
      )}
      <div className="admin-panel">
        <BatchManager courses={courses} onChange={loadAudit} />
      </div>

      <div className="admin-panel">
        <h2 className="slot-audit-title">Recent changes</h2>
        {auditError && <p className="form-alert error">{auditError}</p>}
        {!auditError && audit.length === 0 && <p className="muted">No changes recorded yet.</p>}
        {audit.length > 0 && (
          <ul className="slot-audit">
            {audit.map((a) => (
              <li key={a._id}>
                <span className="slot-audit-when">{formatDateTime(a.createdAt)}</span>
                <span className="slot-audit-what">{describe(a)}</span>
                <span className="slot-audit-who">{a.adminEmail || 'unknown admin'}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
