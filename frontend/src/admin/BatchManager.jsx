import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { MODE_META, DAY_TYPE_LABEL } from '../../shared/course.js';
import { formatDate } from '../components/BatchTimings.jsx';

const BLANK = {
  courseId: '',
  mode: 'offline',
  dayType: 'weekday',
  startTime: '',
  endTime: '',
  timeLabel: '',
  classroom: '',
  seatCapacity: '',
  seatsAvailable: '',
  startDate: '',
  status: 'open',
  isAvailable: true,
  displayOrder: 0,
};

// The example timetable from the brief - added in one click, editable after.
const STANDARD_TIMINGS = [
  ['09:00', '11:00'],
  ['11:00', '13:00'],
  ['14:00', '16:00'],
  ['16:00', '18:00'],
  ['18:00', '20:00'],
];

const STATUS_OPTIONS = [
  ['open', 'Open'],
  ['filling', 'Filling fast'],
  ['full', 'Full'],
  ['closed', 'Closed (hidden from website)'],
];

// "9:00 AM - 11:00 AM" -> ['09:00', '11:00'] so older free-text slots can be
// edited with the time pickers.
function parseLabel(label = '') {
  const m = label.match(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!m) return ['', ''];
  const to24 = (h, min, ap) => {
    let hour = Number(h) % 12;
    if (/pm/i.test(ap)) hour += 12;
    return `${String(hour).padStart(2, '0')}:${min}`;
  };
  return [to24(m[1], m[2], m[3]), to24(m[4], m[5], m[6])];
}

export function formatDateTime(value) {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

// Why a slot the admin switched ON can still show as Unavailable publicly.
function publicNote(b) {
  if (b.status === 'closed') return 'Hidden from the website (status: Closed)';
  if (!b.isAvailable) return '';
  if (b.status === 'full') return 'Shown as Unavailable - status is Full';
  if (b.seatsAvailable !== null && b.seatsAvailable <= 0) return 'Shown as Unavailable - no seats left';
  return '';
}

// Manage class timings and their availability. With `courseId` it manages only
// that course's own slots (course editor's Batches tab); without it, every
// slot, filterable by course and mode (Courses → Class Availability page).
// `onChange` fires after any successful write (used to refresh the audit log).
export default function BatchManager({ courseId, courses = [], onChange }) {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [courseFilter, setCourseFilter] = useState(''); // '' all | 'shared' | course id
  const [mode, setMode] = useState('offline');
  const [form, setForm] = useState(null); // null = closed
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState({}); // slot id -> true while a toggle saves
  const formRef = useRef(null);

  const scope = courseId || courseFilter;

  function load() {
    setLoading(true);
    api.admin
      .listSlots({ course: scope, mode: mode === 'all' ? '' : mode })
      .then(setSlots)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }
  useEffect(load, [scope, mode]);

  useEffect(() => {
    if (form) formRef.current?.querySelector('input, select')?.focus();
  }, [form?._id, !!form]);

  const courseName = (id) => (id ? courses.find((c) => c._id === id)?.title || 'Unknown course' : 'All courses (shared)');

  function changed(message) {
    setNotice(message);
    onChange?.();
  }

  function startAdd() {
    setError('');
    setForm({
      ...BLANK,
      mode: mode === 'all' ? 'offline' : mode,
      courseId: courseId || (courseFilter && courseFilter !== 'shared' ? courseFilter : ''),
      classroom: (mode === 'all' ? 'offline' : mode) === 'offline' ? 'Green Park Campus' : '',
    });
  }

  function startEdit(b) {
    setError('');
    const [s, e] = b.startTime ? [b.startTime, b.endTime] : parseLabel(b.timeLabel);
    setForm({
      ...BLANK,
      ...b,
      startTime: s,
      endTime: e,
      courseId: b.courseId || '',
      seatsAvailable: b.seatsAvailable ?? '',
      seatCapacity: b.seatCapacity ?? '',
    });
  }

  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        courseId: courseId || form.courseId || null,
        mode: form.mode,
        dayType: form.dayType,
        classroom: form.classroom,
        seatCapacity: form.seatCapacity,
        seatsAvailable: form.seatsAvailable,
        startDate: form.startDate,
        status: form.status,
        isAvailable: !!form.isAvailable,
        displayOrder: form.displayOrder,
      };
      if (form.startTime || form.endTime) Object.assign(payload, { startTime: form.startTime, endTime: form.endTime });
      else payload.timeLabel = form.timeLabel;

      if (form._id) await api.admin.updateSlot(form._id, payload);
      else await api.admin.createSlot(payload);
      changed(form._id ? 'Timing updated.' : 'Timing added.');
      setForm(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(b) {
    if (!window.confirm(`Delete the ${MODE_META[b.mode].label} ${b.timeLabel} timing? This cannot be undone.`)) return;
    try {
      await api.admin.deleteSlot(b._id);
      setSlots((prev) => prev.filter((x) => x._id !== b._id));
      changed('Timing deleted.');
    } catch (err) {
      setError(err.message);
    }
  }

  // Optimistic switch: flips immediately, rolls back if the server refuses.
  async function toggle(b) {
    const next = !b.isAvailable;
    setPending((p) => ({ ...p, [b._id]: true }));
    setSlots((prev) => prev.map((x) => (x._id === b._id ? { ...x, isAvailable: next } : x)));
    setError('');
    try {
      const updated = await api.admin.updateSlot(b._id, { isAvailable: next });
      setSlots((prev) => prev.map((x) => (x._id === b._id ? updated : x)));
      changed(`${b.timeLabel} is now ${next ? 'Available' : 'Unavailable'} on the website.`);
    } catch (err) {
      setSlots((prev) => prev.map((x) => (x._id === b._id ? b : x)));
      setError(err.message);
    } finally {
      setPending((p) => {
        const { [b._id]: _drop, ...rest } = p;
        return rest;
      });
    }
  }

  async function addStandard() {
    const target = mode === 'all' ? 'offline' : mode;
    const course = courseId || (courseFilter && courseFilter !== 'shared' ? courseFilter : '');
    const existing = new Set(slots.filter((s) => s.mode === target).map((s) => `${s.startTime}-${s.endTime}`));
    const toAdd = STANDARD_TIMINGS.filter(([s, e]) => !existing.has(`${s}-${e}`));
    if (!toAdd.length) return setNotice('All standard timings already exist here.');
    if (
      !window.confirm(
        `Add ${toAdd.length} standard ${MODE_META[target].label.toLowerCase()} timing(s) for ${courseName(course)}?\n\nThey are created as Unavailable - switch on the batches you are actually running.`
      )
    ) {
      return;
    }
    setError('');
    try {
      for (const [startTime, endTime] of toAdd) {
        await api.admin.createSlot({
          courseId: course || null,
          mode: target,
          dayType: 'weekday',
          startTime,
          endTime,
          classroom: target === 'offline' ? 'Green Park Campus' : '',
          isAvailable: false,
        });
      }
      changed(`Added ${toAdd.length} timing(s).`);
      load();
    } catch (err) {
      setError(err.message);
      load();
    }
  }

  return (
    <div className="batch-manager">
      <div className="admin-toolbar">
        {!courseId && (
          <select className="form-control slot-course-filter" value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)} aria-label="Course">
            <option value="">All courses &amp; shared slots</option>
            <option value="shared">Shared slots (every course)</option>
            {courses.map((c) => (
              <option key={c._id} value={c._id}>
                {c.title}
              </option>
            ))}
          </select>
        )}
        <div className="segmented" role="group" aria-label="Learning mode">
          {['offline', 'online', 'all'].map((m) => (
            <button key={m} type="button" className={mode === m ? 'active' : ''} aria-pressed={mode === m} onClick={() => setMode(m)}>
              {m === 'all' ? 'Both' : MODE_META[m].label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-sm btn-outline" onClick={addStandard} disabled={mode === 'all'} title={mode === 'all' ? 'Pick Online or Offline first' : ''}>
          <i className="fas fa-wand-magic-sparkles" /> Add standard timings
        </button>
        <button type="button" className="btn btn-sm" onClick={startAdd}>
          <i className="fas fa-plus" /> Add Timing
        </button>
      </div>

      <div className="sr-only" aria-live="polite">
        {notice}
      </div>
      {notice && (
        <div className="form-alert success slot-notice">
          {notice}
          <button type="button" className="icon-btn" onClick={() => setNotice('')} aria-label="Dismiss">
            <i className="fas fa-xmark" />
          </button>
        </div>
      )}
      {error && <div className="form-alert error" role="alert">{error}</div>}

      {form && (
        <form className="admin-panel batch-form" onSubmit={save} ref={formRef}>
          <h3>{form._id ? 'Edit Class Timing' : 'New Class Timing'}</h3>
          <div className="form-grid">
            {!courseId && (
              <div className="form-group">
                <label htmlFor="slot-course">Course</label>
                <select id="slot-course" className="form-control" value={form.courseId} onChange={(e) => set('courseId', e.target.value)}>
                  <option value="">All courses (shared time slot)</option>
                  {courses.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="form-group">
              <label htmlFor="slot-mode">Mode</label>
              <select id="slot-mode" className="form-control" value={form.mode} onChange={(e) => set('mode', e.target.value)}>
                <option value="offline">Offline (classroom)</option>
                <option value="online">Online (live)</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="slot-days">Days</label>
              <select id="slot-days" className="form-control" value={form.dayType} onChange={(e) => set('dayType', e.target.value)}>
                <option value="weekday">Weekday (Mon - Fri)</option>
                <option value="weekend">Weekend (Sat - Sun)</option>
                <option value="daily">Daily</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="slot-start">Start time</label>
              <input id="slot-start" className="form-control" type="time" value={form.startTime} onChange={(e) => set('startTime', e.target.value)} required={!form.timeLabel} />
            </div>
            <div className="form-group">
              <label htmlFor="slot-end">End time</label>
              <input id="slot-end" className="form-control" type="time" value={form.endTime} onChange={(e) => set('endTime', e.target.value)} required={!form.timeLabel || !!form.startTime} />
            </div>
            {form.mode === 'offline' && (
              <div className="form-group">
                <label htmlFor="slot-room">Classroom</label>
                <input id="slot-room" className="form-control" value={form.classroom} placeholder="e.g. Green Park Campus - Room 2" onChange={(e) => set('classroom', e.target.value)} />
              </div>
            )}
            <div className="form-group">
              <label htmlFor="slot-cap">Seat capacity</label>
              <input id="slot-cap" className="form-control" type="number" min="0" value={form.seatCapacity} placeholder="Optional" onChange={(e) => set('seatCapacity', e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="slot-seats">Seats left</label>
              <input id="slot-seats" className="form-control" type="number" min="0" value={form.seatsAvailable} placeholder="Blank = not tracked" onChange={(e) => set('seatsAvailable', e.target.value)} />
              <p className="form-hint">Goes down by 1 with every paid enrolment; at 0 the batch shows Unavailable.</p>
            </div>
            <div className="form-group">
              <label htmlFor="slot-date">Start date</label>
              <input id="slot-date" className="form-control" type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} />
            </div>
            <div className="form-group">
              <label htmlFor="slot-status">Status</label>
              <select id="slot-status" className="form-control" value={form.status} onChange={(e) => set('status', e.target.value)}>
                {STATUS_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="slot-order">Display order</label>
              <input id="slot-order" className="form-control" type="number" value={form.displayOrder} onChange={(e) => set('displayOrder', e.target.value)} />
            </div>
          </div>
          <label className="toggle">
            <input type="checkbox" checked={!!form.isAvailable} onChange={(e) => set('isAvailable', e.target.checked)} />
            <span className="toggle-track" />
            <span>
              <strong>{form.isAvailable ? 'Available' : 'Unavailable'}</strong>
              <span className="toggle-desc">Shown on the course pages exactly as set here.</span>
            </span>
          </label>
          <div className="form-actions">
            <button className="btn btn-sm" disabled={saving}>
              {saving ? <span className="spinner" /> : form._id ? 'Save Timing' : 'Create Timing'}
            </button>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="muted">Loading class timings…</p>
      ) : slots.length === 0 ? (
        <div className="empty-panel">
          <p>No class timings here yet.</p>
          <button type="button" className="btn btn-sm" onClick={startAdd}>
            <i className="fas fa-plus" /> Add Timing
          </button>
        </div>
      ) : (
        <ul className="slot-list">
          {slots.map((b) => {
            const note = publicNote(b);
            return (
              <li key={b._id} className={`slot-row ${b.isAvailable ? 'is-on' : 'is-off'} ${b.status === 'closed' ? 'is-closed' : ''}`}>
                <div className="slot-main">
                  <div className="slot-time">{b.timeLabel}</div>
                  <div className="slot-meta">
                    <span className={`mode-pill mode-pill-${b.mode}`}>{MODE_META[b.mode].label}</span>
                    <span>{DAY_TYPE_LABEL[b.dayType]}</span>
                    {!courseId && <span>{courseName(b.courseId)}</span>}
                    {b.classroom && <span>{b.classroom}</span>}
                    {b.startDate && <span>Starts {formatDate(b.startDate)}</span>}
                    <span>
                      {b.seatsAvailable === null ? 'Seats not tracked' : `${b.seatsAvailable}${b.seatCapacity !== null ? ` / ${b.seatCapacity}` : ''} seats left`}
                    </span>
                  </div>
                  <div className="slot-updated">
                    {b.updatedAt && <>Updated {formatDateTime(b.updatedAt)}</>}
                    {b.updatedBy && <> by {b.updatedBy}</>}
                    {note && <span className="slot-note"> · {note}</span>}
                  </div>
                </div>
                <div className="slot-actions">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={b.isAvailable}
                    aria-label={`${b.timeLabel} ${MODE_META[b.mode].label} availability`}
                    className={`avail-switch ${b.isAvailable ? 'on' : ''}`}
                    onClick={() => toggle(b)}
                    disabled={!!pending[b._id]}
                  >
                    <span className="avail-switch-track" aria-hidden="true" />
                    <span className="avail-switch-label">{b.isAvailable ? 'Available' : 'Unavailable'}</span>
                  </button>
                  <button type="button" className="icon-btn" onClick={() => startEdit(b)} aria-label={`Edit ${b.timeLabel}`} title="Edit">
                    <i className="fas fa-pen" />
                  </button>
                  <button type="button" className="icon-btn danger" onClick={() => remove(b)} aria-label={`Delete ${b.timeLabel}`} title="Delete">
                    <i className="fas fa-trash" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
