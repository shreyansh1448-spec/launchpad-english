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
    loadAudit();
  }, [loadAudit]);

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
