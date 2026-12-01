import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { MODE_META, DAY_TYPE_LABEL, whatsappLink, shortTitle } from '../../shared/course.js';
import { formatDate } from './BatchTimings.jsx';

const REFRESH_MS = 60_000;

// Serialized batch (from /api/courses/:slug) -> the public slot shape returned
// by /api/public/class-availability. Used only for the first paint and the
// admin preview; both come from the same database rows.
export function toPublicSlot(b) {
  return {
    id: b._id,
    mode: b.mode,
    dayType: b.dayType,
    startTime: b.startTime || null,
    endTime: b.endTime || null,
    timeLabel: b.timeLabel,
    classroom: b.classroom || null,
    startDate: b.startDate || null,
    isAvailable: !!b.bookable,
    status: b.bookable ? (b.status === 'filling' ? 'filling' : 'available') : 'unavailable',
    seatsLeft: b.bookable ? b.seatsAvailable : null,
    seatCapacity: b.seatCapacity ?? null,
    sharedSlot: !b.courseId,
  };
}

function batchName(slot) {
  const h = Number((slot.startTime || '').slice(0, 2));
  if (!slot.startTime || Number.isNaN(h)) return `${DAY_TYPE_LABEL[slot.dayType] || 'Weekday'} batch`;
  const part = h < 11 ? 'Morning' : h < 14 ? 'Late morning' : h < 17 ? 'Afternoon' : 'Evening';
  return `${part} batch · ${DAY_TYPE_LABEL[slot.dayType] || 'Weekday'}`;
}

const STATUS_TEXT = { available: 'Available', filling: 'Filling fast', unavailable: 'Unavailable' };

// Live class timings with their Available / Unavailable status. The status is
// ALWAYS whatever the backend returns - this component never decides
// availability itself. It re-fetches when the tab regains focus and once a
// minute, so an admin's toggle shows up without a page reload.
//
// Props:
//   course       course slug ('' = shared all-course timetable)
//   mode         'online' | 'offline' (fixed), or omit and pass `modes` for tabs
//   modes        modes to offer as tabs when `mode` is not fixed
//   courses      [{slug,title}] - shows a course picker (Home page)
//   initialSlots first-paint data from the course API (optional)
//   live         false = render initialSlots only (admin preview)
//   onEnroll     (slotId) => void - adds "Enrol" on available slots
//   whatsapp     number for the Enquire button
export default function ClassAvailability({
  course = '',
  mode: fixedMode,
  modes = ['offline', 'online'],
  courses,
  initialSlots,
  live = true,
  onEnroll,
  whatsapp,
  courseTitle,
}) {
  const [mode, setMode] = useState(fixedMode || modes[0]);
  const [selectedCourse, setSelectedCourse] = useState(course);
  const [data, setData] = useState(initialSlots ? { slots: initialSlots, updatedAt: null } : null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!initialSlots);
  const reqId = useRef(0);

  const activeMode = fixedMode || mode;
  const activeCourse = courses ? selectedCourse : course;

  useEffect(() => {
    if (fixedMode) setMode(fixedMode);
  }, [fixedMode]);

  useEffect(() => {
    if (!live) {
      setData(initialSlots ? { slots: initialSlots, updatedAt: null } : { slots: [] });
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    let lastLoad = 0;
    function load(showSpinner) {
      // Focus + visibilitychange often fire together; one request is enough.
      if (!showSpinner && Date.now() - lastLoad < 5000) return;
      lastLoad = Date.now();
      const id = ++reqId.current;
      if (showSpinner) setLoading(true);
      api
        .getClassAvailability({ course: activeCourse, mode: activeMode })
        .then((res) => {
          if (cancelled || id !== reqId.current) return;
          setData(res);
          setError('');
        })
        .catch((err) => {
          if (cancelled || id !== reqId.current) return;
          setError(err.message);
        })
        .finally(() => {
          if (!cancelled && id === reqId.current) setLoading(false);
        });
    }
    load(true);
    const onFocus = () => document.visibilityState === 'visible' && load(false);
    const timer = setInterval(() => document.visibilityState === 'visible' && load(false), REFRESH_MS);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCourse, activeMode, live]);

  const slots = (data?.slots || []).filter((s) => s.mode === activeMode);
  const availableCount = slots.filter((s) => s.isAvailable).length;
  const courseLabel =
    courseTitle || (activeCourse && courses ? shortTitle(courses.find((c) => c.slug === activeCourse)?.title || '') : '') || 'a course';

  function enquiryLink(slot) {
    const what = slot
      ? `the ${slot.timeLabel} ${MODE_META[activeMode].label.toLowerCase()} batch${activeCourse ? ` of ${courseLabel}` : ''}`
      : `${MODE_META[activeMode].label.toLowerCase()} batch timings`;
    const ask = slot && !slot.isAvailable ? 'When does the next batch open?' : 'Please share the details.';
    return whatsappLink(whatsapp, `Hi, I'd like to enquire about ${what}. ${ask}`);
  }

  return (
    <div className="ca">
      {(courses || !fixedMode) && (
        <div className="ca-controls">
          {courses && (
            <label className="ca-course">
              <span>Course</span>
              <select className="form-control" value={selectedCourse} onChange={(e) => setSelectedCourse(e.target.value)}>
                <option value="">All courses</option>
                {courses.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {shortTitle(c.title)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!fixedMode && (
            <div className="ca-tabs" role="tablist" aria-label="Class mode">
              {modes.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={activeMode === m}
                  className={activeMode === m ? 'active' : ''}
                  onClick={() => setMode(m)}
                >
                  <i className={`fas ${MODE_META[m].icon}`} aria-hidden="true" /> {MODE_META[m].label} classes
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <p className="ca-summary" aria-live="polite">
        {loading
          ? 'Checking live availability…'
          : slots.length
            ? `${availableCount} of ${slots.length} ${MODE_META[activeMode].label.toLowerCase()} batch${slots.length === 1 ? '' : 'es'} currently available`
            : ''}
      </p>

      {error && !slots.length ? (
        <div className="ca-empty">
          <p>We couldn't load live class timings right now.</p>
          <a className="btn btn-sm" href={enquiryLink(null)} target="_blank" rel="noreferrer">
            Ask about batch timings
          </a>
        </div>
      ) : !loading && !slots.length ? (
        <div className="ca-empty">
          <p>New {MODE_META[activeMode].label.toLowerCase()} batch timings will be announced soon.</p>
          <a className="btn btn-sm" href={enquiryLink(null)} target="_blank" rel="noreferrer">
            Enquire about the next batch
          </a>
        </div>
      ) : (
        <ul className={`ca-grid ${loading ? 'is-loading' : ''}`}>
          {slots.map((s) => (
            <li key={s.id} className={`ca-slot ca-${s.status}`}>
              <div className="ca-slot-head">
                <span className="ca-time">{s.timeLabel}</span>
                <span className={`ca-badge ca-badge-${s.status}`}>
                  <span className="ca-dot" aria-hidden="true" />
                  {STATUS_TEXT[s.status]}
                </span>
              </div>
              <p className="ca-name">{batchName(s)}</p>
              <p className="ca-meta">
                <span>
                  <i className={`fas ${MODE_META[s.mode].icon}`} aria-hidden="true" /> {MODE_META[s.mode].label}
                </span>
                {s.classroom && (
                  <span>
                    <i className="fas fa-location-dot" aria-hidden="true" /> {s.classroom}
                  </span>
                )}
                {s.startDate && <span>Starts {formatDate(s.startDate)}</span>}
                {s.isAvailable && s.seatsLeft !== null && s.seatsLeft !== undefined && (
                  <span className="ca-seats">
                    {s.seatsLeft} seat{s.seatsLeft === 1 ? '' : 's'} left
                  </span>
                )}
              </p>
              <div className="ca-actions">
                {onEnroll && s.isAvailable && (
                  <button type="button" className="btn btn-sm" onClick={() => onEnroll(s.id)}>
                    Enroll in this batch
                  </button>
                )}
                <a className="btn btn-sm btn-outline" href={enquiryLink(s)} target="_blank" rel="noreferrer">
                  {s.isAvailable ? 'Enquire' : 'Enquire for next batch'}
                  <span className="sr-only"> about {s.timeLabel} (opens WhatsApp)</span>
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && slots.length > 0 && <p className="ca-stale">Showing the last saved timings - live refresh failed.</p>}
    </div>
  );
}
